//! OS tray runtime wiring (FR-1..FR-8). Pure formatting/policy logic lives in
//! the parent module; this file maps it onto Tauri's tray APIs. OS-level
//! behavior is verified by the manual smoke checklist (NFR-4).

use std::sync::{Mutex, OnceLock};

use chrono::{Local, Utc};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, Runtime, State, Wry};
use tauri_plugin_notification::NotificationExt;

use super::{should_show_tray_hint, TrayLabels, ADHAN_STOP_EVENT, TRAY_HINT_SHOWN_KEY};
use crate::commands::{get_setting_impl, resolve_stored_location, set_setting_impl, AppState};
use crate::scheduler::compute_next_prayer;

/// Handles kept for live updates (info-row text, tooltip, label swaps).
pub struct TrayHandles {
    pub info: MenuItem<Wry>,
    pub show_item: MenuItem<Wry>,
    pub stop_item: MenuItem<Wry>,
    pub quit_item: MenuItem<Wry>,
    pub tray: TrayIcon<Wry>,
}

static LABELS: OnceLock<Mutex<TrayLabels>> = OnceLock::new();

fn labels() -> &'static Mutex<TrayLabels> {
    LABELS.get_or_init(|| Mutex::new(default_labels()))
}

/// English defaults; replaced by localized labels once the frontend sends
/// them via `set_tray_labels` (NFR-1).
fn default_labels() -> TrayLabels {
    TrayLabels {
        next_prefix: "Next:".into(),
        complete_setup: "Complete setup in Rafiq".into(),
        show: "Show Rafiq".into(),
        stop_adhan: "Stop adhan".into(),
        quit: "Quit Rafiq".into(),
        hint_body: "Rafiq is still running in the system tray — adhan reminders \
                    continue. You can quit anytime from the tray menu."
            .into(),
    }
}

/// Build the tray icon + menu and register event handlers. Called once from
/// `setup` in lib.rs.
pub fn init(app: &AppHandle) -> tauri::Result<()> {
    let l = labels().lock().unwrap();
    let info = MenuItem::with_id(app, "next-prayer", &l.complete_setup, false, None::<&str>)?;
    let show_item = MenuItem::with_id(app, "show", &l.show, true, None::<&str>)?;
    // Always enabled (FR-4): clicking while idle emits the stop event and
    // the frontend treats it as a safe no-op.
    let stop_item = MenuItem::with_id(app, "stop-adhan", &l.stop_adhan, true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", &l.quit, true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&info, &show_item, &stop_item, &quit_item])?;
    drop(l);

    let tray = TrayIconBuilder::with_id("rafiq-tray")
        .icon_templated(tauri::include_image!("icons/tray.png"))
        .menu(&menu)
        .show_menu_on_left_click(false)
        .tooltip("Rafiq")
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show_main(app),
            // Stop the currently playing adhan in the frontend (FR-4);
            // a safe no-op there when nothing is playing.
            "stop-adhan" => {
                let _ = app.emit(ADHAN_STOP_EVENT, ());
            }
            // Clean exit: detached scheduler thread dies with the process
            // (FR-3 / AC-5).
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            // Left-click shows/focuses the window; right-click opens the
            // menu (FR-4).
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main(tray.app_handle());
            }
        })
        .build(app)?;

    app.manage(TrayHandles {
        info,
        show_item,
        stop_item,
        quit_item,
        tray,
    });
    // Populate the info row/tooltip immediately, then keep them fresh on a
    // low-frequency tick (NFR-3).
    refresh_once(app);
    spawn_refresh(app.clone());
    Ok(())
}

/// Background tick refreshing the countdown row + tooltip every ~30 s from
/// the scheduler data path (FR-3 / FR-5 / NFR-3). Exits with the process.
fn spawn_refresh(app: AppHandle) {
    std::thread::spawn(move || loop {
        std::thread::sleep(std::time::Duration::from_secs(30));
        refresh_once(&app);
    });
}

/// Show, unminimize and focus the main window (also used by the
/// single-instance handler, FR-6).
pub fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

/// Called from the window close interceptor: hides instead of exiting and
/// shows the one-time explainer notification (FR-2 / AC-1 / AC-2).
pub fn on_close_requested(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
    maybe_show_tray_hint(app);
}

fn maybe_show_tray_hint(app: &AppHandle) {
    let state: State<AppState> = app.state();
    let stored = {
        let conn = state.conn.lock().unwrap();
        get_setting_impl(&conn, TRAY_HINT_SHOWN_KEY).ok().flatten()
    };
    if !should_show_tray_hint(stored.as_deref()) {
        return;
    }
    let body = labels().lock().unwrap().hint_body.clone();
    let _ = app
        .notification()
        .builder()
        .title("Rafiq")
        .body(body)
        .show();
    let conn = state.conn.lock().unwrap();
    let _ = set_setting_impl(&conn, TRAY_HINT_SHOWN_KEY, "1");
}

/// Recompute the next prayer and refresh the disabled info row + tooltip.
/// Runs on init, on the ~30 s refresh tick, and after successful location,
/// prayer-preference, and schedule-affecting setting writes, plus successful
/// backup and snapshot restores (FR-3 / FR-5 / NFR-3).
pub fn refresh_once<R: Runtime>(app: &AppHandle<R>) {
    let handles = match app.try_state::<TrayHandles>() {
        Some(h) => h,
        None => return,
    };
    let now = Utc::now();
    // One lock covers both reads: the next prayer and the stored location's
    // zone, so the row and tooltip agree with the prayer source (FR-2/FR-5).
    let (next, resolved) = {
        let state: State<AppState> = app.state();
        let conn = state.conn.lock().unwrap();
        let next = compute_next_prayer(&conn, now).ok().flatten();
        let resolved = resolve_stored_location(&conn);
        (next, resolved)
    };
    // A resolved location supplies the display zone; only a truly absent
    // location uses the device offset. An unresolvable stored location is an
    // error and must not leak the host zone into the display (FR-2 / FR-7).
    // The offset is taken at the next prayer instant inside `tray_texts`.
    let device_offset = *Local::now().offset();
    let l = labels().lock().unwrap();
    let (info_text, tooltip) = super::tray_texts(
        &l,
        next.as_ref()
            .map(|(prayer, instant)| (prayer.as_str(), *instant)),
        resolved,
        device_offset,
    );
    drop(l);
    let _ = handles.info.set_text(info_text);
    let _ = handles.tray.set_tooltip(Some(tooltip));
}

/// Swap in localized labels from the frontend catalog and refresh visible
/// texts immediately (NFR-1 / AC-6).
pub fn apply_labels(app: &AppHandle, new_labels: TrayLabels) {
    *labels().lock().unwrap() = new_labels;
    refresh_once(app);
    let handles = match app.try_state::<TrayHandles>() {
        Some(h) => h,
        None => return,
    };
    let l = labels().lock().unwrap();
    let _ = handles.show_item.set_text(l.show.clone());
    let _ = handles.stop_item.set_text(l.stop_adhan.clone());
    let _ = handles.quit_item.set_text(l.quit.clone());
}
