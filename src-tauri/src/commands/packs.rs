//! Content-pack IPC commands: list, inspect, install, rollback and reset.
//!
//! All five commands share the managed [`PackState`] mutex so a reader cannot
//! observe a mid-commit pack, and `PackManager`'s live variants reload the
//! Quran/City stores before returning (FR-10, NFR-5).

use std::sync::MutexGuard;

use rafiq_core::packs::{PackError, PackId, PackInspection, PackManager, PackStatus};
use serde::Serialize;
use tauri::State;

use crate::commands::PackState;

/// Serializable IPC failure: `code` is the stable key the UI localizes while
/// `message` repeats it for raw logs, matching `backup::CommandError`.
#[derive(Debug, Serialize)]
pub struct PackCommandError {
    pub code: String,
    pub message: String,
}

impl PackCommandError {
    fn new(code: &str, error: &PackError) -> Self {
        Self {
            code: code.to_string(),
            message: format!("{code}: {error}"),
        }
    }
}

/// Map every core failure to a stable code for Phase 5's EN/ID messages.
fn error_code(error: &PackError) -> &'static str {
    match error {
        PackError::Archive(_)
        | PackError::UnexpectedEntry(_)
        | PackError::UnsafePath(_)
        | PackError::TooLarge(_)
        | PackError::MissingEntry(_)
        | PackError::DuplicateEntry(_) => "E_ARCHIVE",
        PackError::Manifest(_)
        | PackError::UnsupportedFormatVersion(_)
        | PackError::UnknownPackId(_)
        | PackError::InvalidVersion(_)
        | PackError::Domain(_) => "E_VALIDATION",
        PackError::InvalidPublicKey(_)
        | PackError::MalformedSignature(_)
        | PackError::SignatureWrongKey
        | PackError::SignatureInvalid => "E_SIGNATURE",
        PackError::ChecksumMismatch(_) | PackError::PayloadBytesMismatch { .. } => "E_DIGEST",
        PackError::Io(_) | PackError::State(_) | PackError::BundledUnavailable(_) => "E_IO",
        PackError::Busy(_) => "E_BUSY",
        PackError::Downgrade { .. } => "E_DOWNGRADE",
        PackError::NoPrevious(_) => "E_NO_PREVIOUS",
    }
}

impl From<PackError> for PackCommandError {
    fn from(error: PackError) -> Self {
        Self::new(error_code(&error), &error)
    }
}

/// Hold the managed manager for one command. A poisoned guard is recovered:
/// the manager keeps its own lock, so a panic must not disable packs forever.
fn manager<'a>(state: &'a State<'a, PackState>) -> MutexGuard<'a, PackManager> {
    match state.0.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    }
}

#[tauri::command]
pub fn list_content_packs(
    state: State<'_, PackState>,
) -> Result<Vec<PackStatus>, PackCommandError> {
    Ok(manager(&state).list_statuses()?)
}

#[tauri::command]
pub fn inspect_content_pack(
    state: State<'_, PackState>,
    path: String,
) -> Result<PackInspection, PackCommandError> {
    Ok(manager(&state).inspect_pack(path)?)
}

#[tauri::command]
pub fn install_content_pack(
    state: State<'_, PackState>,
    path: String,
) -> Result<PackStatus, PackCommandError> {
    let (status, _) = manager(&state).install_pack_live(path)?;
    Ok(status)
}

#[tauri::command]
pub fn rollback_content_pack(
    state: State<'_, PackState>,
    pack_id: PackId,
) -> Result<PackStatus, PackCommandError> {
    let (status, _) = manager(&state).rollback_pack_live(pack_id)?;
    Ok(status)
}

#[tauri::command]
pub fn reset_content_pack(
    state: State<'_, PackState>,
    pack_id: PackId,
) -> Result<PackStatus, PackCommandError> {
    let (status, _) = manager(&state).reset_pack_live(pack_id)?;
    Ok(status)
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::{Path, PathBuf};
    use std::sync::{Arc, Mutex, MutexGuard};
    use std::time::{SystemTime, UNIX_EPOCH};

    use rafiq_core::packs::PackVerifier;
    use serde_json::{json, Value};
    use tauri::ipc::{CallbackFn, InvokeBody};
    use tauri::test::{get_ipc_response, mock_builder, mock_context, noop_assets, MockRuntime};
    use tauri::webview::InvokeRequest;
    use tauri::WebviewWindow;

    use super::*;

    const BASELINE_QURAN: &[u8] = include_bytes!("../../assets/packs/quran.rafiqpack");
    const BASELINE_CITIES: &[u8] = include_bytes!("../../assets/packs/cities.rafiqpack");
    const BASELINE_DAILY_HIJRI: &[u8] = include_bytes!("../../assets/packs/daily-hijri.rafiqpack");
    const LIVE_QURAN_110: &[u8] =
        include_bytes!("../../../crates/rafiq-core/src/packs/fixtures/live-quran-1.1.0.rafiqpack");
    const LIVE_CITIES_110: &[u8] =
        include_bytes!("../../../crates/rafiq-core/src/packs/fixtures/live-cities-1.1.0.rafiqpack");

    /// The live Quran/City stores are process-global; serialize every IPC test
    /// that constructs a manager or mutates a pack.
    static TEST_LOCK: Mutex<()> = Mutex::new(());

    fn lock_tests() -> MutexGuard<'static, ()> {
        match TEST_LOCK.lock() {
            Ok(guard) => guard,
            Err(poisoned) => poisoned.into_inner(),
        }
    }

    fn temp_root(tag: &str) -> PathBuf {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("clock before epoch")
            .as_nanos();
        let root = std::env::temp_dir().join(format!("rafiq_pack_ipc_{tag}_{stamp}"));
        let bundled = root.join("bundled");
        fs::create_dir_all(&bundled).expect("create bundled dir");
        fs::write(bundled.join("quran.rafiqpack"), BASELINE_QURAN).expect("write quran baseline");
        fs::write(bundled.join("cities.rafiqpack"), BASELINE_CITIES)
            .expect("write cities baseline");
        fs::write(bundled.join("daily-hijri.rafiqpack"), BASELINE_DAILY_HIJRI)
            .expect("write daily-hijri baseline");
        fs::create_dir_all(root.join("imports")).expect("create imports dir");
        root
    }

    fn import(root: &Path, name: &str, bytes: &[u8]) -> PathBuf {
        let path = root.join("imports").join(name);
        fs::write(&path, bytes).expect("write import");
        path
    }

    fn manager(root: &Path) -> PackManager {
        PackManager::new_and_sync_stores(
            root.join("bundled"),
            root.join("data"),
            PackVerifier::embedded().expect("embedded verifier"),
        )
        .expect("content packs start")
    }

    /// Seed the on-disk state a restart would see: an installed active pack and
    /// a previous one. No embedded-key 1.2.0 fixture exists, so this is how a
    /// rollback is given something to roll back to.
    fn seed_installed(root: &Path, id: &str, active: &[u8], previous: &[u8]) {
        let dir = root.join("data").join("content-packs").join(id);
        fs::create_dir_all(&dir).expect("create pack dir");
        fs::write(dir.join("active.rafiqpack"), active).expect("seed active");
        fs::write(dir.join("previous.rafiqpack"), previous).expect("seed previous");
    }

    fn mock_app(manager: PackManager) -> tauri::App<MockRuntime> {
        mock_builder()
            .manage(PackState(Mutex::new(manager)))
            .invoke_handler(tauri::generate_handler![
                list_content_packs,
                inspect_content_pack,
                install_content_pack,
                rollback_content_pack,
                reset_content_pack,
                crate::commands::quran::list_surahs,
                crate::commands::location::search_cities
            ])
            .build(mock_context(noop_assets()))
            .expect("build mock app")
    }

    fn webview(app: &tauri::App<MockRuntime>) -> WebviewWindow<MockRuntime> {
        WebviewWindow::builder(app, "main", Default::default())
            .build()
            .expect("build mock webview")
    }

    fn invoke(view: &WebviewWindow<MockRuntime>, cmd: &str, body: Value) -> Result<Value, Value> {
        let request = InvokeRequest {
            cmd: cmd.into(),
            callback: CallbackFn(0),
            error: CallbackFn(1),
            url: if cfg!(any(windows, target_os = "android")) {
                "http://tauri.localhost"
            } else {
                "tauri://localhost"
            }
            .parse()
            .expect("ipc url"),
            body: InvokeBody::Json(body),
            headers: Default::default(),
            invoke_key: tauri::test::INVOKE_KEY.to_string(),
        };
        match get_ipc_response(view, request) {
            Ok(response) => response
                .deserialize::<Value>()
                .map_err(|error| json!(error.to_string())),
            Err(error) => Err(error),
        }
    }

    fn status_for(list: &Value, id: &str) -> Value {
        list.as_array()
            .expect("pack status list")
            .iter()
            .find(|status| status["pack_id"] == id)
            .expect("pack status")
            .clone()
    }

    fn path_arg(path: &Path) -> Value {
        json!({ "path": path.to_str().expect("utf8 import path") })
    }

    #[test]
    fn pack_errors_map_to_stable_ipc_codes() {
        let cases = [
            (PackError::Archive("bad".into()), "E_ARCHIVE"),
            (PackError::UnexpectedEntry("x".into()), "E_ARCHIVE"),
            (PackError::Manifest("bad".into()), "E_VALIDATION"),
            (PackError::UnsupportedFormatVersion(9), "E_VALIDATION"),
            (PackError::SignatureInvalid, "E_SIGNATURE"),
            (PackError::ChecksumMismatch("bad".into()), "E_DIGEST"),
            (PackError::Io("bad".into()), "E_IO"),
            (PackError::Busy("bad".into()), "E_BUSY"),
            (
                PackError::Downgrade {
                    requested: "1.0.0".into(),
                    active: "1.1.0".into(),
                },
                "E_DOWNGRADE",
            ),
            (PackError::NoPrevious(PackId::Cities), "E_NO_PREVIOUS"),
        ];
        for (error, expected) in cases {
            let mapped: PackCommandError = error.into();
            assert_eq!(mapped.code, expected);
            assert!(
                mapped.message.starts_with(&format!("{expected}: ")),
                "message must carry its code: {}",
                mapped.message
            );
        }
    }

    #[test]
    fn list_and_inspect_packs_over_mock_ipc() {
        let _guard = lock_tests();
        let root = temp_root("list-inspect");
        let app = mock_app(manager(&root));
        let view = webview(&app);

        let list = invoke(&view, "list_content_packs", json!({})).expect("list packs");
        assert_eq!(list.as_array().expect("three packs").len(), 3);
        let quran = status_for(&list, "quran");
        assert_eq!(quran["active_version"].as_str(), Some("1.0.0"));
        assert_eq!(quran["active_source"].as_str(), Some("bundled"));
        assert_eq!(quran["bundled_version"].as_str(), Some("1.0.0"));
        assert_eq!(quran["can_rollback"], false);
        assert!(quran["recovery_notice"].is_null());
        assert_eq!(
            status_for(&list, "cities")["pack_id"].as_str(),
            Some("cities")
        );

        let candidate = import(&root, "quran-1.1.0.rafiqpack", LIVE_QURAN_110);
        let inspection = invoke(&view, "inspect_content_pack", path_arg(&candidate))
            .expect("inspect valid pack");
        assert_eq!(inspection["pack_id"].as_str(), Some("quran"));
        assert_eq!(inspection["version"].as_str(), Some("1.1.0"));
        assert_eq!(inspection["current_active_version"].as_str(), Some("1.0.0"));
        assert_eq!(inspection["is_upgrade"], true);
        assert!(inspection["payload_bytes"].as_u64().unwrap_or(0) > 0);

        let invalid = import(&root, "invalid.rafiqpack", b"not a zip archive");
        let error = invoke(&view, "inspect_content_pack", path_arg(&invalid)).unwrap_err();
        assert_eq!(error["code"].as_str(), Some("E_ARCHIVE"));

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn install_over_mock_ipc_reloads_live_quran_and_downgrade_is_rejected() {
        let _guard = lock_tests();
        let root = temp_root("install");
        let app = mock_app(manager(&root));
        let view = webview(&app);
        let before = rafiq_core::quran::all_surahs();
        let candidate = import(&root, "quran-1.1.0.rafiqpack", LIVE_QURAN_110);

        let installed = invoke(&view, "install_content_pack", path_arg(&candidate))
            .expect("install valid pack");
        assert_eq!(installed["active_version"].as_str(), Some("1.1.0"));
        assert_eq!(installed["active_source"].as_str(), Some("installed"));
        assert!(installed["previous_version"].is_null());
        assert_eq!(installed["can_reset"], true);

        let after = rafiq_core::quran::all_surahs();
        assert!(
            !Arc::ptr_eq(&before, &after),
            "install must swap the live quran store"
        );
        assert_eq!(after.len(), 114);
        let surahs = invoke(&view, "list_surahs", json!({})).expect("existing quran command");
        assert_eq!(surahs.as_array().expect("surah list").len(), 114);

        let error = invoke(&view, "install_content_pack", path_arg(&candidate)).unwrap_err();
        assert_eq!(error["code"].as_str(), Some("E_DOWNGRADE"));
        let list = invoke(&view, "list_content_packs", json!({})).expect("list after downgrade");
        assert_eq!(
            status_for(&list, "quran")["active_version"].as_str(),
            Some("1.1.0")
        );
        assert!(Arc::ptr_eq(&after, &rafiq_core::quran::all_surahs()));

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn rollback_over_mock_ipc_restores_previous_and_reports_no_previous() {
        let _guard = lock_tests();
        let fresh = temp_root("no-previous");
        let app = mock_app(manager(&fresh));
        let view = webview(&app);
        let error =
            invoke(&view, "rollback_content_pack", json!({ "packId": "quran" })).unwrap_err();
        assert_eq!(error["code"].as_str(), Some("E_NO_PREVIOUS"));
        let _ = fs::remove_dir_all(&fresh);

        let root = temp_root("rollback");
        seed_installed(&root, "quran", LIVE_QURAN_110, BASELINE_QURAN);
        let app = mock_app(manager(&root));
        let view = webview(&app);
        let before = rafiq_core::quran::all_surahs();

        let rolled = invoke(&view, "rollback_content_pack", json!({ "packId": "quran" }))
            .expect("rollback installed pack");
        assert_eq!(rolled["active_version"].as_str(), Some("1.0.0"));
        assert_eq!(rolled["active_source"].as_str(), Some("installed"));
        assert_eq!(rolled["previous_version"].as_str(), Some("1.1.0"));
        assert_eq!(rolled["can_rollback"], true);

        let after = rafiq_core::quran::all_surahs();
        assert!(
            !Arc::ptr_eq(&before, &after),
            "rollback must swap the live quran store"
        );
        let surahs = invoke(&view, "list_surahs", json!({})).expect("existing quran command");
        assert_eq!(surahs.as_array().expect("surah list").len(), 114);

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn reset_over_mock_ipc_restores_bundled_cities_and_live_location_results() {
        let _guard = lock_tests();
        let root = temp_root("reset");
        seed_installed(&root, "cities", LIVE_CITIES_110, BASELINE_CITIES);
        let app = mock_app(manager(&root));
        let view = webview(&app);
        let before = rafiq_core::city::all_cities();

        let reset = invoke(&view, "reset_content_pack", json!({ "packId": "cities" }))
            .expect("reset cities pack");
        assert_eq!(reset["active_version"].as_str(), Some("1.0.0"));
        assert_eq!(reset["active_source"].as_str(), Some("bundled"));
        assert!(reset["previous_version"].is_null());
        assert_eq!(reset["can_rollback"], false);
        assert_eq!(reset["can_reset"], false);
        assert!(reset["recovery_notice"].is_null());

        let after = rafiq_core::city::all_cities();
        assert!(
            !Arc::ptr_eq(&before, &after),
            "reset must swap the live city store"
        );
        let cities = invoke(
            &view,
            "search_cities",
            json!({ "query": "Jakarta", "limit": 5 }),
        )
        .expect("existing location command");
        assert!(!cities.as_array().expect("city results").is_empty());

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn startup_corruption_is_reported_as_a_recovery_notice_over_mock_ipc() {
        let _guard = lock_tests();
        let root = temp_root("startup-recovery");
        seed_installed(&root, "quran", LIVE_QURAN_110, BASELINE_QURAN);
        let pack_dir = root.join("data").join("content-packs").join("quran");
        fs::write(pack_dir.join("active.rafiqpack"), b"corrupt").expect("corrupt active");
        fs::write(
            pack_dir.join("state.json"),
            json!({
                "format_version": 1,
                "active": {
                    "version": "1.1.0",
                    "created_at": "2026-01-01T00:00:00Z",
                    "license": "CC BY-SA 3.0"
                },
                "previous": null
            })
            .to_string(),
        )
        .expect("write state hint");

        let app = mock_app(manager(&root));
        let view = webview(&app);
        let list = invoke(&view, "list_content_packs", json!({})).expect("list after recovery");
        let status = status_for(&list, "quran");
        assert_eq!(status["active_version"].as_str(), Some("1.0.0"));
        assert_eq!(status["active_source"].as_str(), Some("installed"));
        let notice = &status["recovery_notice"];
        assert_eq!(notice["pack_id"].as_str(), Some("quran"));
        assert_eq!(notice["failed_source"].as_str(), Some("installed"));
        assert_eq!(notice["failed_version"].as_str(), Some("1.1.0"));
        assert_eq!(notice["fallback_source"].as_str(), Some("installed"));
        assert_eq!(notice["fallback_version"].as_str(), Some("1.0.0"));
        assert!(notice["detected_at"].as_str().is_some());
        assert!(notice["reason"].as_str().is_some());

        // With no valid installed candidate at all, startup falls back to the
        // read-only bundled baseline and still surfaces a notice.
        fs::write(pack_dir.join("previous.rafiqpack"), b"corrupt").expect("corrupt previous");
        let app = mock_app(manager(&root));
        let view = webview(&app);
        let list = invoke(&view, "list_content_packs", json!({})).expect("list after fallback");
        let status = status_for(&list, "quran");
        assert_eq!(status["active_version"].as_str(), Some("1.0.0"));
        assert_eq!(status["active_source"].as_str(), Some("bundled"));
        assert_eq!(
            status["recovery_notice"]["fallback_source"].as_str(),
            Some("bundled")
        );

        let _ = fs::remove_dir_all(&root);
    }
}
