//! Generic settings key/value commands.

use crate::commands::AppState;
use rafiq_core::storage::{schema_version, SettingsRepo};
use rusqlite::Connection;
use serde::Serialize;
use std::path::Path;
use tauri::{Runtime, State};

/// Health-check payload returned by `db_status`.
#[derive(Debug, Serialize)]
pub struct DbStatus {
    pub path: String,
    pub version: i64,
}

const MAX_KEY_LEN: usize = 256;

/// Setting keys whose change affects prayer times or the resolved location.
/// Writes to these keys must reschedule and refresh the tray immediately
/// (FR-1 / FR-2); unrelated keys leave both paths untouched.
pub(crate) const SCHEDULE_AFFECTING_SETTING_KEYS: [&str; 5] = [
    "prayer_calculation_method",
    "notification_enabled",
    "adhan_enabled",
    "prayer_location",
    "locale",
];

/// Runs a mutation with a short-lived `AppState::conn` guard and, on success,
/// calls `on_sync` only after that guard has been dropped. This is the single
/// deadlock guard for every mutation → sync path: the tray refresh re-locks
/// `conn`, so it must never run while this guard is alive (FR-1 / FR-2).
pub(crate) fn mutate_then_sync<T>(
    state: &AppState,
    mutate: impl FnOnce(&Connection) -> Result<T, String>,
    on_sync: impl FnOnce(),
) -> Result<T, String> {
    let result = {
        let conn = state
            .conn
            .lock()
            .map_err(|_| "app state lock poisoned".to_string())?;
        mutate(&conn)
    };
    if result.is_ok() {
        on_sync();
    }
    result
}

/// Returns the stored value for `key`, or `None` when unset.
pub fn get_setting_impl(conn: &Connection, key: &str) -> Result<Option<String>, String> {
    let key = validate_key(key)?;
    SettingsRepo::new(conn).get(&key).map_err(|e| e.to_string())
}

/// Stores `key` = `value`, overwriting any previous value.
pub fn set_setting_impl(conn: &Connection, key: &str, value: &str) -> Result<(), String> {
    let key = validate_key(key)?;
    SettingsRepo::new(conn)
        .set(&key, value)
        .map_err(|e| e.to_string())
}

/// Reports the database file path and current schema version.
pub fn db_status_impl(conn: &Connection, data_dir: &Path) -> Result<DbStatus, String> {
    let version = schema_version(conn).map_err(|e| e.to_string())?;
    Ok(DbStatus {
        path: data_dir.join("rafiq.db").to_string_lossy().into_owned(),
        version,
    })
}

/// Trims and validates a settings key.
fn validate_key(key: &str) -> Result<String, String> {
    let trimmed = key.trim();
    if trimmed.is_empty() {
        return Err("key must not be empty".to_string());
    }
    if trimmed.chars().count() > MAX_KEY_LEN {
        return Err(format!("key must be {MAX_KEY_LEN} characters or fewer"));
    }
    Ok(trimmed.to_string())
}

#[tauri::command]
pub fn get_setting(state: State<'_, AppState>, key: String) -> Result<Option<String>, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_setting_impl(&conn, &key)
}

/// Testable seam for [`set_setting`]. `on_sync` fires only for a successful
/// write to a schedule-affecting key, with the DB lock already released.
pub(crate) fn set_setting_with_sync(
    state: &AppState,
    key: String,
    value: String,
    on_sync: impl FnOnce(),
) -> Result<(), String> {
    let affects_schedule = SCHEDULE_AFFECTING_SETTING_KEYS.contains(&key.trim());
    mutate_then_sync(
        state,
        |conn| set_setting_impl(conn, &key, &value),
        || {
            if affects_schedule {
                on_sync();
            }
        },
    )
}

#[tauri::command]
pub fn set_setting<R: Runtime>(
    app: tauri::AppHandle<R>,
    state: State<'_, AppState>,
    key: String,
    value: String,
) -> Result<(), String> {
    set_setting_with_sync(&state, key, value, || {
        crate::scheduler::request_reschedule();
        crate::tray::runtime::refresh_once(&app);
    })
}

#[tauri::command]
pub fn db_status(state: State<'_, AppState>) -> Result<DbStatus, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    db_status_impl(&conn, &state.data_dir)
}

#[cfg(test)]
mod tests {
    use crate::commands::test_support::{conn, test_dir};
    use crate::commands::AppState;
    use rafiq_core::storage::{init_db, SCHEMA_VERSION};
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::{Arc, Mutex};

    fn state_with_db(name: &str) -> AppState {
        AppState {
            conn: Mutex::new(conn(name)),
            data_dir: test_dir(name),
        }
    }

    #[test]
    fn get_setting_returns_none_for_unknown_key() {
        let conn = conn("cmd-get-none");
        assert_eq!(super::get_setting_impl(&conn, "missing").unwrap(), None);
    }

    #[test]
    fn set_then_get_setting_roundtrip() {
        let conn = conn("cmd-roundtrip");
        super::set_setting_impl(&conn, "locale", "id").unwrap();
        assert_eq!(
            super::get_setting_impl(&conn, "locale").unwrap(),
            Some("id".to_string())
        );
    }

    #[test]
    fn get_setting_rejects_empty_key() {
        let conn = conn("cmd-get-empty");
        let err = super::get_setting_impl(&conn, "  ").unwrap_err();
        assert!(err.contains("empty"), "unexpected error: {err}");
    }

    #[test]
    fn set_setting_rejects_empty_key() {
        let conn = conn("cmd-set-empty");
        let err = super::set_setting_impl(&conn, "", "x").unwrap_err();
        assert!(err.contains("empty"), "unexpected error: {err}");
    }

    #[test]
    fn set_setting_rejects_overlong_key() {
        let conn = conn("cmd-set-long");
        let long_key = "k".repeat(257);
        let err = super::set_setting_impl(&conn, &long_key, "x").unwrap_err();
        assert!(err.contains("256"), "unexpected error: {err}");
    }

    #[test]
    fn db_status_reports_path_and_version() {
        let dir = test_dir("cmd-status");
        let conn = init_db(&dir).unwrap();
        let status = super::db_status_impl(&conn, &dir).unwrap();

        assert_eq!(status.version, SCHEMA_VERSION);
        assert!(
            status.path.ends_with("rafiq.db"),
            "unexpected path: {}",
            status.path
        );

        // shape check: serializes to { path, version }
        let json = serde_json::to_value(&status).unwrap();
        assert!(json.get("path").is_some(), "missing path key");
        assert!(json.get("version").is_some(), "missing version key");
    }

    #[test]
    fn schema_version_is_four() {
        assert_eq!(
            SCHEMA_VERSION, 4,
            "settings schema version must remain v4 for this contract"
        );
    }

    #[test]
    fn schedule_affecting_setting_sync_runs_with_conn_unlocked() {
        let state = state_with_db("cmd-setting-sync-ok");
        let calls = Arc::new(AtomicUsize::new(0));
        let seen = calls.clone();
        super::set_setting_with_sync(&state, "locale".to_string(), "id".to_string(), || {
            assert!(
                state.conn.try_lock().is_ok(),
                "sync hook must run after the conn guard is dropped"
            );
            seen.fetch_add(1, Ordering::SeqCst);
        })
        .unwrap();

        assert_eq!(calls.load(Ordering::SeqCst), 1);
        assert_eq!(
            super::get_setting_impl(&state.conn.lock().unwrap(), "locale").unwrap(),
            Some("id".to_string())
        );
    }

    #[test]
    fn every_schedule_affecting_setting_key_syncs() {
        for key in super::SCHEDULE_AFFECTING_SETTING_KEYS {
            let state = state_with_db(&format!("cmd-setting-sync-{key}"));
            let mut calls = 0;
            super::set_setting_with_sync(&state, key.to_string(), "1".to_string(), || {
                assert!(state.conn.try_lock().is_ok());
                calls += 1;
            })
            .unwrap();
            assert_eq!(calls, 1, "key {key} must trigger the sync hook");
        }
    }

    #[test]
    fn unrelated_setting_write_does_not_sync() {
        let state = state_with_db("cmd-setting-sync-unrelated");
        let mut called = false;
        super::set_setting_with_sync(
            &state,
            "quran_translation".to_string(),
            "en".to_string(),
            || called = true,
        )
        .unwrap();
        assert!(!called, "unrelated keys must not trigger the sync hook");
    }

    #[test]
    fn failed_setting_write_does_not_sync() {
        let state = state_with_db("cmd-setting-sync-invalid-key");
        let mut called = false;
        let error = super::set_setting_with_sync(&state, "  ".to_string(), "x".to_string(), || {
            called = true
        })
        .unwrap_err();
        assert!(error.contains("empty"), "unexpected error: {error}");
        assert!(!called, "failed writes must not trigger the sync hook");
    }

    #[test]
    fn failed_setting_db_write_does_not_sync() {
        let db = conn("cmd-setting-sync-db-failure");
        db.execute_batch("DROP TABLE settings;").unwrap();
        let state = AppState {
            conn: Mutex::new(db),
            data_dir: test_dir("cmd-setting-sync-db-failure"),
        };
        let mut called = false;
        assert!(super::set_setting_with_sync(
            &state,
            "locale".to_string(),
            "id".to_string(),
            || called = true,
        )
        .is_err());
        assert!(!called, "failed DB writes must not trigger the sync hook");
    }

    #[test]
    fn poisoned_conn_does_not_sync() {
        let state = Arc::new(state_with_db("cmd-setting-sync-poisoned"));
        let poison = state.clone();
        let _ = std::thread::spawn(move || {
            let _guard = poison.conn.lock().unwrap();
            panic!("poison the state lock");
        })
        .join();
        assert!(state.conn.is_poisoned());

        let mut called = false;
        let error =
            super::set_setting_with_sync(&state, "locale".to_string(), "id".to_string(), || {
                called = true
            })
            .unwrap_err();
        assert!(error.contains("poisoned"), "unexpected error: {error}");
        assert!(!called, "failed lock acquisition must not trigger the hook");
    }
}
