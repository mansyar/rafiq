//! Prayer-time calculation and notification commands.

use crate::commands::AppState;
use chrono::NaiveDate;
use rafiq_core::prayer::{calculate_prayer_times, CalculationMethod, Coordinates, PrayerTimes};
use rafiq_core::storage::SettingsRepo;
use rusqlite::Connection;
use serde::Serialize;
use tauri::{Manager, State};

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

    calculate_prayer_times(date, coordinates, method)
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
    use crate::commands::test_support::conn;
    use rafiq_core::prayer::{calculate_prayer_times, CalculationMethod, Coordinates};
    use rafiq_core::storage::SettingsRepo;

    fn prayer_coordinates() -> Coordinates {
        Coordinates {
            latitude: 35.7750,
            longitude: -78.6336,
        }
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
}
