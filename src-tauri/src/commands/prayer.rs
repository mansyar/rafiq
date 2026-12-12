//! Prayer-time calculation and notification commands.

use crate::commands::AppState;
use chrono::NaiveDate;
use rafiq_core::prayer::{
    calculate_prayer_times_with_rule, CalculationMethod, Coordinates, HighLatitudeRule,
    PrayerPreferences, PrayerTimes, PrayerToggles, TimezonePreference,
};
use rafiq_core::storage::{load_prayer_preferences, save_prayer_preferences, SettingsRepo};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use tauri::{Manager, Runtime, State};

/// Settings key used for the persisted prayer calculation method.
pub const PRAYER_METHOD_SETTING_KEY: &str = "prayer_calculation_method";

/// The prayer and instant returned by `get_next_prayer` and `trigger_test_prayer`.
#[derive(Debug, Serialize)]
pub struct NextPrayer {
    pub prayer: String,
    pub time: String,
}

/// Parses a date, resolves the configured calculation method, and calculates
/// prayer times without requiring a Tauri runtime.
pub fn get_prayer_times_impl(
    conn: &Connection,
    date: &str,
    coordinates: Coordinates,
    method: Option<CalculationMethod>,
) -> Result<PrayerTimes, String> {
    let date = NaiveDate::parse_from_str(date, "%Y-%m-%d")
        .map_err(|error| format!("invalid date '{date}', expected YYYY-MM-DD: {error}"))?;
    let method = match method {
        Some(method) => method,
        None => resolve_prayer_method(conn)?,
    };
    let rule = resolve_high_latitude_rule(conn)?;

    calculate_prayer_times_with_rule(date, coordinates, method, rule)
}

pub fn resolve_high_latitude_rule(conn: &Connection) -> Result<HighLatitudeRule, String> {
    load_prayer_preferences(conn).map(|preferences| preferences.high_latitude_rule)
}

pub fn resolve_prayer_method(conn: &Connection) -> Result<CalculationMethod, String> {
    let value = SettingsRepo::new(conn)
        .get(PRAYER_METHOD_SETTING_KEY)
        .map_err(|error| format!("could not read prayer calculation method: {error}"))?;

    value.map_or(Ok(CalculationMethod::default()), |value| {
        serde_json::from_value(serde_json::Value::String(value.trim().to_string()))
            .map_err(|_| format!("invalid prayer calculation method setting: {value}"))
    })
}

#[tauri::command]
pub fn get_prayer_times(
    state: State<'_, AppState>,
    date: String,
    coordinates: Coordinates,
    method: Option<CalculationMethod>,
) -> Result<PrayerTimes, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_prayer_times_impl(&conn, &date, coordinates, method)
}

/// Fields the UI may change. Absent fields keep their persisted value.
#[derive(Debug, Default, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PrayerPreferencesPatch {
    pub prayers: Option<PrayerToggles>,
    pub volume: Option<f64>,
    pub timezone: Option<TimezonePreference>,
    pub high_latitude_rule: Option<HighLatitudeRule>,
}

/// Applies a partial patch, persists it, and returns the normalized value.
pub fn set_prayer_preferences_impl(
    conn: &Connection,
    patch: PrayerPreferencesPatch,
) -> Result<PrayerPreferences, String> {
    let mut preferences = load_prayer_preferences(conn)?;

    if let Some(prayers) = patch.prayers {
        preferences.prayers = prayers;
    }
    if let Some(volume) = patch.volume {
        if volume.is_finite() {
            preferences.volume = volume.trunc().clamp(0.0, 100.0) as u8;
        }
    }
    if let Some(timezone) = patch.timezone {
        preferences.timezone = timezone;
    }
    if let Some(rule) = patch.high_latitude_rule {
        preferences.high_latitude_rule = rule;
    }

    save_prayer_preferences(conn, &preferences)?;
    // Round-trip through the stored JSON so the response reflects the same
    // sanitization (version, clamped volume, trimmed fixed zone) the DB holds.
    Ok(PrayerPreferences::from_json(Some(&preferences.to_json())))
}

#[tauri::command]
pub fn get_prayer_preferences(state: State<'_, AppState>) -> Result<PrayerPreferences, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    load_prayer_preferences(&conn)
}

/// Testable seam for [`set_prayer_preferences`]. `on_sync` runs after a
/// successful write with `AppState::conn` unlocked (FR-1 / FR-2).
pub(crate) fn set_prayer_preferences_with_sync(
    state: &AppState,
    patch: PrayerPreferencesPatch,
    on_sync: impl FnOnce(),
) -> Result<PrayerPreferences, String> {
    crate::commands::settings::mutate_then_sync(
        state,
        |conn| set_prayer_preferences_impl(conn, patch),
        on_sync,
    )
}

#[tauri::command]
pub fn set_prayer_preferences<R: Runtime>(
    app: tauri::AppHandle<R>,
    state: State<'_, AppState>,
    preferences: PrayerPreferencesPatch,
) -> Result<PrayerPreferences, String> {
    set_prayer_preferences_with_sync(&state, preferences, || {
        crate::scheduler::request_reschedule();
        crate::tray::runtime::refresh_once(&app);
    })
}

#[tauri::command]
pub fn get_next_prayer(state: State<'_, AppState>) -> Result<Option<NextPrayer>, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    let next = crate::scheduler::compute_next_prayer(&conn, chrono::Utc::now())?;
    Ok(next.map(|(prayer, dt)| NextPrayer {
        prayer,
        time: dt.to_rfc3339(),
    }))
}

#[tauri::command]
pub fn reschedule_prayer_notifications() -> Result<(), String> {
    crate::scheduler::request_reschedule();
    Ok(())
}

/// Asks the notification plugin for permission (FR-5) and reports whether it
/// was granted. Called when the user enables a non-zero pre-prayer reminder
/// lead, so any OS prompt appears at opt-in time, not at startup. On desktop
/// the plugin resolves `Granted` without prompting; the call still goes
/// through the one permission path the plugin exposes.
#[tauri::command]
pub fn request_notification_permission<R: Runtime>(
    app: tauri::AppHandle<R>,
) -> Result<bool, String> {
    use tauri_plugin_notification::{NotificationExt, PermissionState};

    let state = app
        .notification()
        .request_permission()
        .map_err(|error| format!("could not request notification permission: {error}"))?;
    Ok(matches!(state, PermissionState::Granted))
}

#[tauri::command]
pub fn trigger_test_prayer(
    app: tauri::AppHandle,
    prayer: Option<String>,
) -> Result<NextPrayer, String> {
    let state = app.state::<AppState>();
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    let notification_enabled = {
        let v = super::get_setting_impl(&conn, "notification_enabled").unwrap_or(None);
        match v {
            None => true,
            Some(s) => s.trim() == "1" || s.trim() == "true" || s.trim() == "enabled",
        }
    };
    let adhan_enabled = {
        let v = super::get_setting_impl(&conn, "adhan_enabled").unwrap_or(None);
        match v {
            None => true,
            Some(s) => s.trim() == "1" || s.trim() == "true" || s.trim() == "enabled",
        }
    };

    // Use requested prayer or fallback to Fajr for test trigger.
    let prayer_name = prayer.unwrap_or_else(|| "fajr".to_string());
    let now = chrono::Utc::now();
    let payload = serde_json::json!({
        "prayer": prayer_name,
        "time": now.to_rfc3339(),
    });

    if notification_enabled {
        use tauri_plugin_notification::NotificationExt;
        let _ = app
            .notification()
            .builder()
            .title(format!("Test — {}", prayer_name))
            .body(format!("Test prayer trigger for {}", prayer_name))
            .show();
    }

    use tauri::Emitter;

    if adhan_enabled {
        let _ = app.emit("prayer-time", payload.clone());
    }

    // Mirror the scheduler: the in-app prayer-time prompt is available
    // whenever a prayer fires, independent of the toggles.
    let _ = app.emit("prayer-fired", payload);

    if !notification_enabled && !adhan_enabled {
        return Err(
            "both notification and adhan are disabled — enable at least one toggle".to_string(),
        );
    }

    Ok(NextPrayer {
        prayer: prayer_name,
        time: now.to_rfc3339(),
    })
}

#[cfg(test)]
mod tests {
    use crate::commands::test_support::{conn, test_dir};
    use crate::commands::AppState;
    use rafiq_core::prayer::{
        calculate_prayer_times, calculate_prayer_times_with_rule, CalculationMethod, Coordinates,
        HighLatitudeRule, PrayerPreferences, PrayerToggles, TimezonePreference,
    };
    use rafiq_core::storage::{load_prayer_preferences, save_prayer_preferences, SettingsRepo};
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::Mutex;

    fn state_with_db(name: &str) -> AppState {
        AppState {
            conn: Mutex::new(conn(name)),
            data_dir: test_dir(name),
        }
    }

    fn prayer_coordinates() -> Coordinates {
        Coordinates {
            latitude: 35.7750,
            longitude: -78.6336,
        }
    }

    #[test]
    fn request_notification_permission_roundtrip_over_mock_ipc() {
        use tauri::test::{get_ipc_response, mock_builder, mock_context, noop_assets};
        use tauri::WebviewWindow;

        let app = mock_builder()
            .plugin(tauri_plugin_notification::init())
            .invoke_handler(tauri::generate_handler![
                super::request_notification_permission
            ])
            .build(mock_context(noop_assets()))
            .expect("mock app builds");
        let webview = WebviewWindow::builder(&app, "main", Default::default())
            .build()
            .expect("mock webview builds");

        #[allow(clippy::unwrap_used)]
        let granted: bool = get_ipc_response(
            &webview,
            tauri::webview::InvokeRequest {
                cmd: "request_notification_permission".into(),
                callback: tauri::ipc::CallbackFn(0),
                error: tauri::ipc::CallbackFn(1),
                url: if cfg!(any(windows, target_os = "android")) {
                    "http://tauri.localhost"
                } else {
                    "tauri://localhost"
                }
                .parse()
                .unwrap(),
                body: tauri::ipc::InvokeBody::Json(serde_json::json!({})),
                headers: Default::default(),
                invoke_key: tauri::test::INVOKE_KEY.to_string(),
            },
        )
        .expect("permission request succeeds over mock IPC")
        .deserialize()
        .expect("boolean payload");
        // The desktop plugin resolves Granted without prompting.
        assert!(granted);
    }

    #[test]
    fn get_prayer_times_uses_mwl_when_method_setting_is_unset() {
        let conn = conn("cmd-prayer-default");
        let actual =
            super::get_prayer_times_impl(&conn, "2015-07-12", prayer_coordinates(), None).unwrap();
        let expected = calculate_prayer_times(
            chrono::NaiveDate::from_ymd_opt(2015, 7, 12).unwrap(),
            prayer_coordinates(),
            CalculationMethod::MuslimWorldLeague,
        )
        .unwrap();

        assert_eq!(actual, expected);
    }

    #[test]
    fn get_prayer_times_uses_persisted_method_when_override_is_absent() {
        let conn = conn("cmd-prayer-setting");
        SettingsRepo::new(&conn)
            .set(super::PRAYER_METHOD_SETTING_KEY, "tehran")
            .unwrap();

        let actual =
            super::get_prayer_times_impl(&conn, "2015-07-12", prayer_coordinates(), None).unwrap();
        let expected = calculate_prayer_times(
            chrono::NaiveDate::from_ymd_opt(2015, 7, 12).unwrap(),
            prayer_coordinates(),
            CalculationMethod::Tehran,
        )
        .unwrap();

        assert_eq!(actual, expected);
    }

    #[test]
    fn get_prayer_times_method_override_takes_precedence_over_setting() {
        let conn = conn("cmd-prayer-override");
        SettingsRepo::new(&conn)
            .set(super::PRAYER_METHOD_SETTING_KEY, "tehran")
            .unwrap();

        let actual = super::get_prayer_times_impl(
            &conn,
            "2015-07-12",
            prayer_coordinates(),
            Some(CalculationMethod::Karachi),
        )
        .unwrap();
        let expected = calculate_prayer_times(
            chrono::NaiveDate::from_ymd_opt(2015, 7, 12).unwrap(),
            prayer_coordinates(),
            CalculationMethod::Karachi,
        )
        .unwrap();

        assert_eq!(actual, expected);
    }

    #[test]
    fn get_prayer_times_rejects_invalid_coordinates() {
        let conn = conn("cmd-prayer-invalid-coordinates");
        let error = super::get_prayer_times_impl(
            &conn,
            "2015-07-12",
            Coordinates {
                latitude: 91.0,
                longitude: 0.0,
            },
            None,
        )
        .unwrap_err();

        assert!(error.contains("latitude"), "unexpected error: {error}");
    }

    #[test]
    fn get_prayer_times_rejects_invalid_date() {
        let conn = conn("cmd-prayer-invalid-date");
        let error = super::get_prayer_times_impl(&conn, "12/07/2015", prayer_coordinates(), None)
            .unwrap_err();

        assert!(error.contains("YYYY-MM-DD"), "unexpected error: {error}");
    }

    #[test]
    fn get_prayer_times_rejects_invalid_persisted_method() {
        let conn = conn("cmd-prayer-invalid-method");
        SettingsRepo::new(&conn)
            .set(super::PRAYER_METHOD_SETTING_KEY, "not-a-method")
            .unwrap();

        let error = super::get_prayer_times_impl(&conn, "2015-07-12", prayer_coordinates(), None)
            .unwrap_err();

        assert!(
            error.contains("calculation method"),
            "unexpected error: {error}"
        );
    }

    fn polar_coordinates() -> Coordinates {
        Coordinates {
            latitude: 69.6492,
            longitude: 18.9553,
        }
    }

    #[test]
    fn default_rule_command_output_matches_pre_track_calculation_byte_for_byte() {
        let conn = conn("cmd-prayer-default-bytes");
        let actual =
            super::get_prayer_times_impl(&conn, "2024-06-21", polar_coordinates(), None).unwrap();
        // Frozen pre-track expectation, hand-copied from the release that
        // predates the high-latitude preference work. Comparing against a fresh
        // `calculate_prayer_times` call would only prove the command wraps it.
        let expected = rafiq_core::prayer::PrayerTimes {
            fajr: "2024-06-20T22:45:00Z".to_string(),
            sunrise: "2024-06-20T23:05:00Z".to_string(),
            dhuhr: "2024-06-21T10:47:00Z".to_string(),
            asr: "2024-06-21T15:44:00Z".to_string(),
            maghrib: "2024-06-21T22:26:00Z".to_string(),
            isha: "2024-06-21T22:46:00Z".to_string(),
        };

        assert_eq!(
            serde_json::to_vec(&actual).unwrap(),
            serde_json::to_vec(&expected).unwrap()
        );
    }

    #[test]
    fn non_default_high_latitude_rule_changes_polar_fajr_and_isha() {
        let conn = conn("cmd-prayer-polar-rule");
        let default =
            super::get_prayer_times_impl(&conn, "2024-06-21", polar_coordinates(), None).unwrap();

        save_prayer_preferences(
            &conn,
            &PrayerPreferences {
                high_latitude_rule: HighLatitudeRule::SeventhOfTheNight,
                ..Default::default()
            },
        )
        .unwrap();

        let seventh =
            super::get_prayer_times_impl(&conn, "2024-06-21", polar_coordinates(), None).unwrap();
        let expected = calculate_prayer_times_with_rule(
            chrono::NaiveDate::from_ymd_opt(2024, 6, 21).unwrap(),
            polar_coordinates(),
            CalculationMethod::MuslimWorldLeague,
            HighLatitudeRule::SeventhOfTheNight,
        )
        .unwrap();

        assert_eq!(seventh, expected);
        assert_ne!(default.fajr, seventh.fajr);
        assert_ne!(default.isha, seventh.isha);
    }

    #[test]
    fn preference_patch_only_changes_named_fields() {
        let conn = conn("cmd-prayer-patch-fields");

        let updated = super::set_prayer_preferences_impl(
            &conn,
            super::PrayerPreferencesPatch {
                volume: Some(55.9),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(updated.volume, 55);
        assert_eq!(updated.prayers, PrayerToggles::default());

        let updated = super::set_prayer_preferences_impl(
            &conn,
            super::PrayerPreferencesPatch {
                prayers: Some(PrayerToggles {
                    fajr: false,
                    ..Default::default()
                }),
                ..Default::default()
            },
        )
        .unwrap();
        assert!(!updated.prayers.fajr);
        assert_eq!(updated.volume, 55, "unmentioned fields are preserved");

        let loaded = load_prayer_preferences(&conn).unwrap();
        assert_eq!(loaded, updated);
        assert_eq!(loaded.version, 1);
    }

    #[test]
    fn volume_patch_truncates_then_clamps_and_normalizes_timezone() {
        let conn = conn("cmd-prayer-patch-volume");

        let high = super::set_prayer_preferences_impl(
            &conn,
            super::PrayerPreferencesPatch {
                volume: Some(100.99),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(high.volume, 100);

        let negative = super::set_prayer_preferences_impl(
            &conn,
            super::PrayerPreferencesPatch {
                volume: Some(-4.7),
                timezone: Some(TimezonePreference::Fixed {
                    zone: "  Asia/Jakarta  ".to_string(),
                }),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(negative.volume, 0);
        assert_eq!(
            negative.timezone,
            TimezonePreference::Fixed {
                zone: "Asia/Jakarta".to_string()
            }
        );
    }

    #[test]
    fn set_prayer_preferences_sync_hook_runs_with_conn_unlocked() {
        let state = state_with_db("cmd-prayer-sync-ok");
        let calls = AtomicUsize::new(0);
        let normalized = super::set_prayer_preferences_with_sync(
            &state,
            super::PrayerPreferencesPatch {
                volume: Some(42.9),
                ..Default::default()
            },
            || {
                assert!(
                    state.conn.try_lock().is_ok(),
                    "sync hook must run after the conn guard is dropped"
                );
                calls.fetch_add(1, Ordering::SeqCst);
            },
        )
        .unwrap();

        assert_eq!(calls.load(Ordering::SeqCst), 1);
        assert_eq!(normalized.volume, 42);
        assert_eq!(
            load_prayer_preferences(&state.conn.lock().unwrap())
                .unwrap()
                .volume,
            42
        );
    }

    #[test]
    fn failed_prayer_preferences_write_does_not_sync() {
        let db = conn("cmd-prayer-sync-fail");
        db.execute_batch("DROP TABLE settings;").unwrap();
        let state = AppState {
            conn: Mutex::new(db),
            data_dir: test_dir("cmd-prayer-sync-fail"),
        };
        let mut called = false;
        assert!(super::set_prayer_preferences_with_sync(
            &state,
            super::PrayerPreferencesPatch::default(),
            || called = true,
        )
        .is_err());
        assert!(!called, "failed writes must not trigger the sync hook");
    }

    #[test]
    fn preferences_roundtrip_over_mock_ipc() {
        use tauri::test::{get_ipc_response, mock_builder, mock_context, noop_assets};
        use tauri::webview::InvokeRequest;
        use tauri::{ipc::CallbackFn, ipc::InvokeBody, WebviewWindow};

        let app = mock_builder()
            .manage(crate::commands::AppState {
                conn: std::sync::Mutex::new(conn("cmd-prayer-preferences-ipc")),
                data_dir: crate::commands::test_support::test_dir("cmd-prayer-preferences-ipc"),
            })
            .invoke_handler(tauri::generate_handler![
                super::get_prayer_preferences,
                super::set_prayer_preferences,
                crate::commands::location::set_location,
                crate::commands::settings::set_setting,
                crate::commands::settings::get_setting
            ])
            .build(mock_context(noop_assets()))
            .expect("build mock app");

        let webview = WebviewWindow::builder(&app, "main", Default::default())
            .build()
            .expect("build mock webview");

        let invoke = |cmd: &str, body: serde_json::Value| -> serde_json::Value {
            let response = get_ipc_response(
                &webview,
                InvokeRequest {
                    cmd: cmd.into(),
                    callback: CallbackFn(0),
                    error: CallbackFn(1),
                    url: if cfg!(any(windows, target_os = "android")) {
                        "http://tauri.localhost"
                    } else {
                        "tauri://localhost"
                    }
                    .parse()
                    .unwrap(),
                    body: InvokeBody::Json(body),
                    headers: Default::default(),
                    invoke_key: tauri::test::INVOKE_KEY.to_string(),
                },
            )
            .unwrap_or_else(|err| panic!("{cmd} failed over mock IPC: {err}"));
            response
                .deserialize::<serde_json::Value>()
                .unwrap_or_else(|err| panic!("{cmd} returned non-JSON body: {err}"))
        };

        assert_eq!(
            invoke("get_prayer_preferences", serde_json::json!({})),
            serde_json::json!({
                "version": 1,
                "prayers": {
                    "fajr": true,
                    "dhuhr": true,
                    "asr": true,
                    "maghrib": true,
                    "isha": true
                },
                "volume": 100,
                "timezone": { "mode": "location" },
                "high_latitude_rule": "middle_of_the_night"
            })
        );

        let clamped = invoke(
            "set_prayer_preferences",
            serde_json::json!({ "preferences": { "volume": 101 } }),
        );
        assert_eq!(clamped["volume"], 100);
        assert_eq!(
            clamped["prayers"],
            serde_json::json!({ "fajr": true, "dhuhr": true, "asr": true, "maghrib": true, "isha": true })
        );

        let switched = invoke(
            "set_prayer_preferences",
            serde_json::json!({
                "preferences": {
                    "prayers": {
                        "fajr": false,
                        "dhuhr": true,
                        "asr": true,
                        "maghrib": true,
                        "isha": true
                    }
                }
            }),
        );
        assert_eq!(switched["prayers"]["fajr"], false);
        assert_eq!(switched["volume"], 100, "volume survives the second patch");

        let persisted = invoke("get_prayer_preferences", serde_json::json!({}));
        assert_eq!(persisted["prayers"]["fajr"], false);
        assert_eq!(persisted["volume"], 100);

        // Wrong types and unknown fields are rejected by typed deserialization,
        // and the rejection must surface as an IPC error rather than a panic.
        let webview_error = get_ipc_response(
            &webview,
            InvokeRequest {
                cmd: "set_prayer_preferences".into(),
                callback: CallbackFn(0),
                error: CallbackFn(1),
                url: if cfg!(any(windows, target_os = "android")) {
                    "http://tauri.localhost"
                } else {
                    "tauri://localhost"
                }
                .parse()
                .unwrap(),
                body: InvokeBody::Json(serde_json::json!({ "preferences": { "volume": "loud" } })),
                headers: Default::default(),
                invoke_key: tauri::test::INVOKE_KEY.to_string(),
            },
        );
        assert!(webview_error.is_err(), "wrong volume type must be rejected");

        let unknown = get_ipc_response(
            &webview,
            InvokeRequest {
                cmd: "set_prayer_preferences".into(),
                callback: CallbackFn(0),
                error: CallbackFn(1),
                url: if cfg!(any(windows, target_os = "android")) {
                    "http://tauri.localhost"
                } else {
                    "tauri://localhost"
                }
                .parse()
                .unwrap(),
                body: InvokeBody::Json(
                    serde_json::json!({ "preferences": { "unknown_field": 1 } }),
                ),
                headers: Default::default(),
                invoke_key: tauri::test::INVOKE_KEY.to_string(),
            },
        );
        assert!(unknown.is_err(), "unknown patch fields must be rejected");

        // No scheduler sender exists in tests; `set` must stay safe and usable.
        let after = invoke(
            "set_prayer_preferences",
            serde_json::json!({ "preferences": { "volume": 42 } }),
        );
        assert_eq!(after["volume"], 42);

        // All three mutation commands keep their JS-facing argument names and
        // run their production hooks safely on a MockRuntime app (NFR-1).
        assert_eq!(
            invoke(
                "set_location",
                serde_json::json!({
                    "location": { "city_id": null, "latitude": -6.2, "longitude": 106.8 }
                }),
            ),
            serde_json::Value::Null
        );
        assert_eq!(
            invoke(
                "set_setting",
                serde_json::json!({ "key": "locale", "value": "id" })
            ),
            serde_json::Value::Null
        );
        assert_eq!(
            invoke("get_setting", serde_json::json!({ "key": "locale" })),
            serde_json::json!("id")
        );
    }
}
