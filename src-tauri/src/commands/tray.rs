//! System tray command surface. Tray initialization stays in `lib.rs`.

#[tauri::command]
pub fn set_tray_labels(
    app: tauri::AppHandle,
    labels: crate::tray::TrayLabels,
) -> Result<(), String> {
    crate::tray::runtime::apply_labels(&app, labels);
    Ok(())
}
