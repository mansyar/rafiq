// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
pub mod commands;
pub mod scheduler;
pub mod tray;

// Domain logic lives in the Tauri-free `rafiq-core` crate; `storage` is
// re-exported so existing `rafiq_lib::storage` callers keep working.
pub use rafiq_core::storage;

use tauri::Manager;
use tauri_plugin_autostart::MacosLauncher;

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
                data_dir,
            });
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
