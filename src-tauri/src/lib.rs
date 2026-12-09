// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
pub mod commands;
pub mod scheduler;
pub mod tray;

// Domain logic lives in the Tauri-free `rafiq-core` crate; `storage` is
// re-exported so existing `rafiq_lib::storage` callers keep working.
pub use rafiq_core::storage;

#[cfg(any(test, debug_assertions))]
use std::path::Path;
use std::path::PathBuf;

use rafiq_core::packs::{PackManager, PackVerifier};
use tauri::Manager;
use tauri_plugin_autostart::MacosLauncher;

/// Resolve the read-only bundled pack directory used at startup.
///
/// A release bundle has the packs in its `Resource` directory; development
/// builds (`pnpm tauri:dev`) and tests have no such resource, so fall back to
/// the committed `src-tauri/assets/packs` directory. A resource dir that does
/// not contain all baselines is treated the same way.
fn resolve_bundled_packs_dir(resolved: PathBuf) -> PathBuf {
    const BASELINES: [&str; 3] = [
        "quran.rafiqpack",
        "cities.rafiqpack",
        "daily-hijri.rafiqpack",
    ];
    if BASELINES.iter().all(|name| resolved.join(name).is_file()) {
        resolved
    } else {
        #[cfg(any(test, debug_assertions))]
        {
            Path::new(env!("CARGO_MANIFEST_DIR")).join("assets/packs")
        }
        #[cfg(not(any(test, debug_assertions)))]
        {
            // Production: never fall back to the development workspace
            // layout. Return the resolved dir as-is so `PackManager` fails
            // cleanly on a broken bundle instead of reading a workspace path.
            resolved
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            // Second instance: restore + focus even if hidden in the tray
            // (FR-6 / AC-4).
            tray::runtime::show_main(app);
        }))
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            let base_dir = app.path().app_data_dir()?;
            let data_dir = storage::resolve_data_dir(&base_dir);
            let conn = storage::init_db(&data_dir)?;
            app.manage(commands::AppState {
                conn: std::sync::Mutex::new(conn),
                data_dir: data_dir.clone(),
            });
            // Verify the bundled baselines and any installed overrides once at
            // startup, seed the live Quran/City stores, and keep the manager in
            // managed state for the content-pack IPC commands (FR-9 / FR-10).
            let bundled_packs = app
                .path()
                .resolve("assets/packs", tauri::path::BaseDirectory::Resource)
                .map(resolve_bundled_packs_dir)
                .unwrap_or_else(|_| resolve_bundled_packs_dir(PathBuf::new()));
            let pack_manager = PackManager::new_and_sync_stores(
                bundled_packs,
                &data_dir,
                PackVerifier::embedded()?,
            )?;
            app.manage(commands::PackState(std::sync::Mutex::new(pack_manager)));
            // Spawn the adhan + notification scheduler (background thread).
            scheduler::spawn_scheduler(app.handle().clone());
            // System tray icon + menu (close-to-tray background presence).
            tray::runtime::init(app.handle())?;
            Ok(())
        })
        .on_window_event(|window, event| {
            // Close-to-tray: intercepting the X button keeps adhan reminders
            // alive; minimize is untouched (FR-2 / FR-8 / AC-1 / AC-8).
            // Scoped to the main window so any future auxiliary window
            // closes normally.
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    tray::runtime::on_close_requested(window.app_handle());
                }
            }
        });

    // Single command registration point; `lib.rs` holds no command list (FR-3).
    commands::register(builder)
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::time::{SystemTime, UNIX_EPOCH};

    use super::*;

    fn temp_bundled_dir() -> PathBuf {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("clock before epoch")
            .as_nanos();
        let dir = std::env::temp_dir().join(format!(
            "rafiq_bundled_packs_{}_{stamp}",
            std::process::id()
        ));
        fs::create_dir_all(&dir).expect("create temp bundled dir");
        dir
    }

    #[test]
    fn bundled_packs_dir_uses_a_complete_resource_dir() {
        let dir = temp_bundled_dir();
        fs::write(dir.join("quran.rafiqpack"), b"quran").expect("write quran pack");
        fs::write(dir.join("cities.rafiqpack"), b"cities").expect("write cities pack");
        fs::write(dir.join("daily-hijri.rafiqpack"), b"daily-hijri")
            .expect("write daily-hijri pack");
        assert_eq!(resolve_bundled_packs_dir(dir.clone()), dir);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn bundled_packs_dir_falls_back_when_resources_are_missing() {
        let expected = Path::new(env!("CARGO_MANIFEST_DIR")).join("assets/packs");
        assert!(expected.join("quran.rafiqpack").is_file());
        assert!(expected.join("cities.rafiqpack").is_file());
        assert!(expected.join("daily-hijri.rafiqpack").is_file());

        let incomplete = temp_bundled_dir();
        fs::write(incomplete.join("quran.rafiqpack"), b"quran").expect("write quran pack");
        assert_eq!(resolve_bundled_packs_dir(incomplete.clone()), expected);
        let _ = fs::remove_dir_all(&incomplete);

        let absent = temp_bundled_dir();
        let _ = fs::remove_dir_all(&absent);
        assert_eq!(resolve_bundled_packs_dir(absent), expected);
    }
}
