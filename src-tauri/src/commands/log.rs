//! Prayer log commands and their location-local date helpers.

use crate::commands::location::resolve_stored_location;
use crate::commands::prayer::resolve_prayer_method;
use crate::commands::AppState;
use chrono::NaiveDate;
use jiff::Timestamp;
use rafiq_core::log::{
    classify, compute_streaks, monthly_summary, selected_month_summary, selected_month_window,
    DayWindows, LogAnalytics, LogEntry, Prayer, PrayerLogMonth, PrayerLogRepo,
};
use rusqlite::Connection;
use std::str::FromStr;
use tauri::State;

/// Converts an instant to its civil calendar date in the given IANA zone.
/// Host-independent: the device's local zone is never consulted.
pub(crate) fn date_in_zone(instant: Timestamp, timezone: &str) -> Result<NaiveDate, String> {
    let zone = jiff::tz::TimeZone::get(timezone)
        .map_err(|error| format!("invalid timezone '{timezone}': {error}"))?;
    let date = instant.to_zoned(zone).date();
    NaiveDate::from_ymd_opt(date.year() as i32, date.month() as u32, date.day() as u32)
        .ok_or_else(|| format!("could not convert '{date}' to a civil date"))
}

/// Current calendar date at the resolved location for `now`, falling back to
/// the device date when no location is stored or the stored one is unusable, so
/// legacy log callers keep working instead of dead-ending (FR-5/FR-7).
fn current_location_today_at(conn: &Connection, now: Timestamp) -> Result<NaiveDate, String> {
    match resolve_stored_location(conn) {
        Ok(Some(resolved)) => date_in_zone(now, &resolved.timezone),
        Ok(None) | Err(_) => Ok(chrono::Local::now().date_naive()),
    }
}

fn current_location_today(conn: &Connection) -> Result<NaiveDate, String> {
    current_location_today_at(conn, Timestamp::now())
}

/// Logs one prayer for `log_date` (today or one of the previous 7 days).
/// Resolves the stored location + calculation method, computes that date's
/// prayer windows, classifies the entry by the window rule, and persists it.
pub fn log_prayer_impl(
    conn: &Connection,
    prayer: &str,
    log_date: &str,
    logged_at: &str,
) -> Result<LogEntry, String> {
    let prayer = Prayer::parse(prayer).ok_or_else(|| {
        format!("unknown prayer '{prayer}' (expected one of: fajr, dhuhr, asr, maghrib, isha)")
    })?;
    let date = NaiveDate::parse_from_str(log_date, "%Y-%m-%d")
        .map_err(|error| format!("invalid log_date '{log_date}', expected YYYY-MM-DD: {error}"))?;
    let logged_at = Timestamp::from_str(logged_at)
        .map_err(|error| format!("invalid logged_at '{logged_at}': {error}"))?;

    // The window anchor is the tap instant's date at the location, matching
    // production "now" while staying deterministic under test.
    let resolved = resolve_stored_location(conn)?
        .ok_or("no location set — choose a city or manual coordinates in Settings")?;
    let today = date_in_zone(logged_at, &resolved.timezone)?;
    let age_days = (today - date).num_days();
    if !(0..=7).contains(&age_days) {
        return Err(format!(
            "log_date '{log_date}' is outside the 7-day lookback window ({} to {})",
            today - chrono::TimeDelta::try_days(7).expect("7 days"),
            today
        ));
    }

    let method = resolve_prayer_method(conn)?;
    let rule = crate::commands::prayer::resolve_high_latitude_rule(conn)?;
    let coords = rafiq_core::prayer::Coordinates {
        latitude: resolved.latitude,
        longitude: resolved.longitude,
    };

    let date_str = date.format("%Y-%m-%d").to_string();
    // Classification must use the same persisted rule as display/scheduling,
    // or an entry can land in the wrong Fajr/Isha window at high latitude.
    let times = rafiq_core::prayer::calculate_prayer_times_with_rule(date, coords, method, rule)?;
    let next = rafiq_core::prayer::calculate_prayer_times_with_rule(
        date.succ_opt()
            .ok_or("cannot compute the day after log_date")?,
        coords,
        method,
        rule,
    )?;
    let windows = DayWindows::from_rfc3339(
        &times.fajr,
        &times.sunrise,
        &times.dhuhr,
        &times.asr,
        &times.maghrib,
        &times.isha,
        &next.fajr,
    )?;

    let status = classify(prayer, logged_at, &windows);
    let logged_at_str = logged_at.to_string();
    PrayerLogRepo::new(conn)
        .insert(&date_str, prayer, &logged_at_str, status)
        .map_err(|e| format!("could not store prayer log entry: {e}"))?;

    Ok(LogEntry {
        log_date: date_str,
        prayer,
        logged_at: logged_at_str,
        status,
    })
}

/// Deletes a logged prayer; returns the number of rows removed (0 or 1).
pub fn delete_log_entry_impl(
    conn: &Connection,
    log_date: &str,
    prayer: &str,
) -> Result<usize, String> {
    let prayer = Prayer::parse(prayer).ok_or_else(|| {
        format!("unknown prayer '{prayer}' (expected one of: fajr, dhuhr, asr, maghrib, isha)")
    })?;
    NaiveDate::parse_from_str(log_date, "%Y-%m-%d")
        .map_err(|error| format!("invalid log_date '{log_date}', expected YYYY-MM-DD: {error}"))?;
    PrayerLogRepo::new(conn)
        .delete(log_date, prayer)
        .map_err(|e| format!("could not delete prayer log entry: {e}"))
}

/// Returns log entries for `from`..=`to` (YYYY-MM-DD, inclusive),
/// ordered by date, then by prayer order.
pub fn get_prayer_log_impl(
    conn: &Connection,
    from: &str,
    to: &str,
) -> Result<Vec<LogEntry>, String> {
    let from = NaiveDate::parse_from_str(from, "%Y-%m-%d")
        .map_err(|error| format!("invalid from date '{from}', expected YYYY-MM-DD: {error}"))?;
    let to = NaiveDate::parse_from_str(to, "%Y-%m-%d")
        .map_err(|error| format!("invalid to date '{to}', expected YYYY-MM-DD: {error}"))?;
    if from > to {
        return Err("from date must not be after to date".to_string());
    }
    PrayerLogRepo::new(conn)
        .range(
            &from.format("%Y-%m-%d").to_string(),
            &to.format("%Y-%m-%d").to_string(),
        )
        .map_err(|e| e.to_string())
}

/// Returns the selected month's stored entries and elapsed-month summary.
///
/// Past months include their complete calendar range; the current month is
/// limited through `today`, so future dates are not returned or counted.
pub fn get_log_month_impl(
    conn: &Connection,
    year: i32,
    month: u32,
    today: NaiveDate,
) -> Result<PrayerLogMonth, String> {
    let (from, to) = selected_month_window(year, month, today)?;
    let entries = PrayerLogRepo::new(conn)
        .range(
            &from.format("%Y-%m-%d").to_string(),
            &to.format("%Y-%m-%d").to_string(),
        )
        .map_err(|e| e.to_string())?;
    let summary = selected_month_summary(&entries, year, month, today)?;
    Ok(PrayerLogMonth { entries, summary })
}

/// Current/best streaks plus the current-month summary over the stored log.
pub fn get_log_analytics_impl(conn: &Connection) -> Result<LogAnalytics, String> {
    let today = current_location_today(conn)?;
    // Streaks span the whole stored history (the log is never pruned and is
    // bounded by ~5 entries/day); the monthly summary filters to its own
    // window internally.
    let entries = PrayerLogRepo::new(conn)
        .range("0001-01-01", &today.format("%Y-%m-%d").to_string())
        .map_err(|e| e.to_string())?;
    Ok(LogAnalytics {
        streaks: compute_streaks(&entries, today),
        month: monthly_summary(&entries, today),
    })
}

#[tauri::command]
pub fn log_prayer(
    state: State<'_, AppState>,
    prayer: String,
    log_date: String,
    logged_at: String,
) -> Result<LogEntry, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    log_prayer_impl(&conn, &prayer, &log_date, &logged_at)
}

#[tauri::command]
pub fn delete_log_entry(
    state: State<'_, AppState>,
    log_date: String,
    prayer: String,
) -> Result<usize, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    delete_log_entry_impl(&conn, &log_date, &prayer)
}

#[tauri::command]
pub fn get_prayer_log(
    state: State<'_, AppState>,
    from: String,
    to: String,
) -> Result<Vec<LogEntry>, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_prayer_log_impl(&conn, &from, &to)
}

#[tauri::command]
pub fn get_log_month(
    state: State<'_, AppState>,
    year: i32,
    month: u32,
) -> Result<PrayerLogMonth, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_log_month_impl(&conn, year, month, current_location_today(&conn)?)
}

#[tauri::command]
pub fn get_log_analytics(state: State<'_, AppState>) -> Result<LogAnalytics, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_log_analytics_impl(&conn)
}

#[cfg(test)]
mod tests {
    use crate::commands::location::{set_location_impl, Location, LOCATION_SETTING_KEY};
    use crate::commands::test_support::{
        conn, store_city, store_manual_location, store_preferences,
    };
    use chrono::Datelike;
    use rafiq_core::log::PrayerLogRepo;
    use rafiq_core::storage::SettingsRepo;
    use rusqlite::Connection;

    fn set_jakarta(conn: &Connection) {
        let jakarta_id = rafiq_core::city::all_cities()
            .iter()
            .find(|c| c.name == "Jakarta" && c.country == "Indonesia")
            .unwrap()
            .id
            .clone();
        set_location_impl(conn, Location::from_city(jakarta_id)).unwrap();
    }

    fn local_today() -> chrono::NaiveDate {
        chrono::Local::now().date_naive()
    }

    /// Today's date at the stored Jakarta location — the anchor
    /// `log_prayer_impl` validates retroactive entries against.
    fn jakarta_today() -> chrono::NaiveDate {
        super::date_in_zone(jiff::Timestamp::now(), "Asia/Jakarta").unwrap()
    }

    #[test]
    fn date_in_zone_is_host_independent() {
        let instant = "2026-08-20T17:30:00Z".parse::<jiff::Timestamp>().unwrap();
        assert_eq!(
            super::date_in_zone(instant, "Asia/Jakarta").unwrap(),
            chrono::NaiveDate::from_ymd_opt(2026, 8, 21).unwrap()
        );
        assert_eq!(
            super::date_in_zone(instant, "America/Los_Angeles").unwrap(),
            chrono::NaiveDate::from_ymd_opt(2026, 8, 20).unwrap()
        );
    }

    /// Computes the real prayer windows for `date` at the stored location,
    /// so tests can pick logged_at instants relative to the actual windows.
    fn windows_for(conn: &Connection, date: chrono::NaiveDate) -> rafiq_core::log::DayWindows {
        let resolved = super::resolve_stored_location(conn).unwrap().unwrap();
        let coords = rafiq_core::prayer::Coordinates {
            latitude: resolved.latitude,
            longitude: resolved.longitude,
        };
        let method = rafiq_core::prayer::CalculationMethod::default();
        let times = rafiq_core::prayer::calculate_prayer_times(date, coords, method).unwrap();
        let next =
            rafiq_core::prayer::calculate_prayer_times(date.succ_opt().unwrap(), coords, method)
                .unwrap();
        rafiq_core::log::DayWindows::from_rfc3339(
            &times.fajr,
            &times.sunrise,
            &times.dhuhr,
            &times.asr,
            &times.maghrib,
            &times.isha,
            &next.fajr,
        )
        .unwrap()
    }

    #[test]
    fn log_prayer_rejects_without_location() {
        let conn = conn("log-no-loc");
        let today = local_today();
        let err = super::log_prayer_impl(&conn, "fajr", &today.to_string(), "2026-08-20T04:30:00Z")
            .unwrap_err();
        assert!(err.to_lowercase().contains("location"), "unexpected: {err}");
    }

    #[test]
    fn log_prayer_rejects_unknown_prayer() {
        let conn = conn("log-bad-prayer");
        set_jakarta(&conn);
        let err = super::log_prayer_impl(&conn, "sunrise", "2026-08-20", "2026-08-20T12:00:00Z")
            .unwrap_err();
        assert!(err.contains("prayer"), "unexpected: {err}");
    }

    #[test]
    fn log_prayer_rejects_outside_seven_day_lookback() {
        let conn = conn("log-lookback");
        set_jakarta(&conn);
        let today = jakarta_today();
        let now = jiff::Timestamp::now().to_string();
        let too_old = today - chrono::TimeDelta::try_days(8).unwrap();
        let err = super::log_prayer_impl(&conn, "fajr", &too_old.to_string(), &now).unwrap_err();
        assert!(err.contains("7"), "unexpected: {err}");

        let in_future = today + chrono::TimeDelta::try_days(1).unwrap();
        let err = super::log_prayer_impl(&conn, "fajr", &in_future.to_string(), &now).unwrap_err();
        assert!(err.contains("7"), "unexpected: {err}");
    }

    #[test]
    fn log_prayer_window_anchor_uses_location_date_of_logged_at() {
        let conn = conn("log-lookback-jakarta");
        set_jakarta(&conn);
        // 00:30 on 21 August in Jakarta — still 20 August in UTC.
        let logged_at = "2026-08-20T17:30:00Z";

        let today = super::log_prayer_impl(&conn, "fajr", "2026-08-21", logged_at).unwrap();
        assert_eq!(today.log_date, "2026-08-21");

        // The oldest day inside the inclusive 7-day window is accepted.
        let oldest = super::log_prayer_impl(&conn, "dhuhr", "2026-08-14", logged_at).unwrap();
        assert_eq!(oldest.log_date, "2026-08-14");

        let err = super::log_prayer_impl(&conn, "asr", "2026-08-13", logged_at).unwrap_err();
        assert!(err.contains("7"), "unexpected: {err}");
    }

    #[test]
    fn current_location_today_at_honors_the_fixed_timezone_override() {
        let conn = conn("log-today-at-override");
        store_city(&conn, "Accra", "Africa/Accra");
        let instant = "2026-01-01T23:30:00Z".parse::<jiff::Timestamp>().unwrap();

        // 23:30Z is still 1 January in Accra (UTC).
        assert_eq!(
            super::current_location_today_at(&conn, instant).unwrap(),
            chrono::NaiveDate::from_ymd_opt(2026, 1, 1).unwrap()
        );

        store_preferences(
            &conn,
            &rafiq_core::prayer::PrayerPreferences {
                timezone: rafiq_core::prayer::TimezonePreference::Fixed {
                    zone: "Pacific/Kiritimati".to_string(),
                },
                ..Default::default()
            },
        );

        // UTC+14 makes the same instant 2 January.
        assert_eq!(
            super::current_location_today_at(&conn, instant).unwrap(),
            chrono::NaiveDate::from_ymd_opt(2026, 1, 2).unwrap()
        );
    }

    #[test]
    fn log_prayer_uses_timezone_override_for_lookback_and_stored_date() {
        // `current_location_today` reads the real clock, so it cannot be pinned
        // deterministically. The same resolver path is proven here through
        // `log_prayer_impl`, which anchors on the caller-supplied instant.
        let conn = conn("log-override-lookback");
        let accra_id = rafiq_core::city::all_cities()
            .iter()
            .find(|c| c.name == "Accra" && c.timezone == "Africa/Accra")
            .unwrap()
            .id
            .clone();
        set_location_impl(&conn, Location::from_city(accra_id)).unwrap();

        // 23:30Z is still 1 January in Accra, so 2 January is in the future.
        let logged_at = "2026-01-01T23:30:00Z";
        let err = super::log_prayer_impl(&conn, "dhuhr", "2026-01-02", logged_at).unwrap_err();
        assert!(err.contains("7"), "unexpected: {err}");

        rafiq_core::storage::save_prayer_preferences(
            &conn,
            &rafiq_core::prayer::PrayerPreferences {
                timezone: rafiq_core::prayer::TimezonePreference::Fixed {
                    zone: "Pacific/Kiritimati".to_string(),
                },
                ..Default::default()
            },
        )
        .unwrap();

        // UTC+14 makes the same instant 2 January, so the log is accepted.
        let entry = super::log_prayer_impl(&conn, "dhuhr", "2026-01-02", logged_at).unwrap();
        assert_eq!(entry.log_date, "2026-01-02");
    }

    #[test]
    fn log_prayer_classifies_with_the_persisted_high_latitude_rule() {
        use rafiq_core::log::{classify, DayWindows, Prayer as LogPrayer};
        use rafiq_core::prayer::{
            calculate_prayer_times_with_rule, CalculationMethod, Coordinates, HighLatitudeRule,
            PrayerPreferences, TimezonePreference,
        };

        let conn = conn("log-polar-rule");
        store_manual_location(&conn, 69.6492, 18.9553);
        store_preferences(
            &conn,
            &PrayerPreferences {
                high_latitude_rule: HighLatitudeRule::SeventhOfTheNight,
                timezone: TimezonePreference::Fixed {
                    zone: "Europe/Oslo".to_string(),
                },
                ..Default::default()
            },
        );

        let coordinates = Coordinates {
            latitude: 69.6492,
            longitude: 18.9553,
        };
        let date = chrono::NaiveDate::from_ymd_opt(2024, 6, 21).unwrap();
        let next_date = date.succ_opt().unwrap();
        let times = |date, rule| {
            calculate_prayer_times_with_rule(
                date,
                coordinates,
                CalculationMethod::MuslimWorldLeague,
                rule,
            )
            .unwrap()
        };
        let windows = |today: &rafiq_core::prayer::PrayerTimes,
                       next: &rafiq_core::prayer::PrayerTimes| {
            DayWindows::from_rfc3339(
                &today.fajr,
                &today.sunrise,
                &today.dhuhr,
                &today.asr,
                &today.maghrib,
                &today.isha,
                &next.fajr,
            )
            .unwrap()
        };

        let default_today = times(date, HighLatitudeRule::MiddleOfTheNight);
        let seventh_today = times(date, HighLatitudeRule::SeventhOfTheNight);
        let default_windows = windows(
            &default_today,
            &times(next_date, HighLatitudeRule::MiddleOfTheNight),
        );
        let seventh_windows = windows(
            &seventh_today,
            &times(next_date, HighLatitudeRule::SeventhOfTheNight),
        );

        // Find an instant inside Tromsø's local 21 June where the two rules
        // disagree, so the assertion cannot pass under the default rule.
        let local_midnight = "2024-06-20T22:00:00Z".parse::<jiff::Timestamp>().unwrap();
        let mut differing = None;
        for minute in 0..(24 * 60) {
            let instant =
                jiff::Timestamp::from_second(local_midnight.as_second() + i64::from(minute) * 60)
                    .unwrap();
            for &prayer in &LogPrayer::ALL {
                let seventh = classify(prayer, instant, &seventh_windows);
                let default = classify(prayer, instant, &default_windows);
                if seventh != default {
                    differing = Some((prayer, instant, seventh, default));
                    break;
                }
            }
            if differing.is_some() {
                break;
            }
        }
        let (prayer, instant, seventh_status, default_status) = differing.expect(
            "the seventh-of-the-night and default rules must classify an instant differently",
        );
        assert_ne!(seventh_status, default_status);

        let entry = super::log_prayer_impl(
            &conn,
            prayer.as_str(),
            &date.to_string(),
            &instant.to_string(),
        )
        .unwrap();
        assert_eq!(entry.status, seventh_status);
        assert_ne!(entry.status, default_status);
    }

    #[test]
    fn log_prayer_classifies_at_logged_instant_and_persists() {
        let conn = conn("log-classify");
        set_jakarta(&conn);
        let today = jakarta_today();
        let windows = windows_for(&conn, today);
        // Dhuhr exactly at its window start is on-time regardless of the real clock.
        let entry = super::log_prayer_impl(
            &conn,
            "dhuhr",
            &today.to_string(),
            &windows.dhuhr.to_string(),
        )
        .unwrap();
        assert_eq!(entry.prayer, rafiq_core::log::Prayer::Dhuhr);
        assert_eq!(entry.status, rafiq_core::log::LogStatus::OnTime);
        assert_eq!(entry.log_date, today.to_string());
        assert_eq!(entry.logged_at, windows.dhuhr.to_string());

        // Re-logging the same (date, prayer) is rejected (UNIQUE constraint).
        let dup = super::log_prayer_impl(
            &conn,
            "dhuhr",
            &today.to_string(),
            &windows.dhuhr.to_string(),
        );
        assert!(dup.is_err());
    }

    #[test]
    fn log_prayer_logs_qada_when_outside_window() {
        let conn = conn("log-qada");
        set_jakarta(&conn);
        let today = jakarta_today();
        let windows = windows_for(&conn, today);
        // The Fajr window ends at sunrise; one minute after is qada.
        let after_sunrise = jiff::Timestamp::from_second(windows.sunrise.as_second() + 60).unwrap();
        let entry = super::log_prayer_impl(
            &conn,
            "fajr",
            &today.to_string(),
            &after_sunrise.to_string(),
        )
        .unwrap();
        assert_eq!(entry.status, rafiq_core::log::LogStatus::Qada);
    }

    #[test]
    fn delete_log_entry_removes_and_counts_rows() {
        let conn = conn("log-delete");
        set_jakarta(&conn);
        let today = jakarta_today();
        let windows = windows_for(&conn, today);
        super::log_prayer_impl(&conn, "fajr", &today.to_string(), &windows.fajr.to_string())
            .unwrap();
        assert_eq!(
            super::delete_log_entry_impl(&conn, &today.to_string(), "fajr").unwrap(),
            1
        );
        assert_eq!(
            super::delete_log_entry_impl(&conn, &today.to_string(), "fajr").unwrap(),
            0
        );
    }

    #[test]
    fn get_prayer_log_returns_ordered_range() {
        let conn = conn("log-range");
        set_jakarta(&conn);
        let today = jakarta_today();
        let windows = windows_for(&conn, today);
        // Insert out of order; the query must return prayer order within the date.
        super::log_prayer_impl(
            &conn,
            "dhuhr",
            &today.to_string(),
            &windows.dhuhr.to_string(),
        )
        .unwrap();
        super::log_prayer_impl(&conn, "fajr", &today.to_string(), &windows.fajr.to_string())
            .unwrap();
        let entries =
            super::get_prayer_log_impl(&conn, &today.to_string(), &today.to_string()).unwrap();
        assert_eq!(entries.len(), 2);
        assert_eq!(entries[0].prayer, rafiq_core::log::Prayer::Fajr);
        assert_eq!(entries[1].prayer, rafiq_core::log::Prayer::Dhuhr);
    }

    #[test]
    fn get_log_month_returns_selected_history_and_summary() {
        let conn = conn("log-month");
        PrayerLogRepo::new(&conn)
            .insert(
                "2026-07-31",
                rafiq_core::log::Prayer::Fajr,
                "2026-07-31T04:30:00Z",
                rafiq_core::log::LogStatus::OnTime,
            )
            .unwrap();

        let month = super::get_log_month_impl(
            &conn,
            2026,
            7,
            chrono::NaiveDate::from_ymd_opt(2026, 8, 20).unwrap(),
        )
        .unwrap();

        assert_eq!(month.entries.len(), 1);
        assert_eq!(month.entries[0].log_date, "2026-07-31");
        assert_eq!(month.summary.days_elapsed, 31);
        assert_eq!(month.summary.on_time, 1);
        assert_eq!(month.summary.missed, 154);
    }

    #[test]
    fn get_log_month_rejects_invalid_or_future_month() {
        let conn = conn("log-month-invalid");
        let today = chrono::NaiveDate::from_ymd_opt(2026, 8, 20).unwrap();

        assert!(super::get_log_month_impl(&conn, 2026, 0, today).is_err());
        assert!(super::get_log_month_impl(&conn, 2026, 13, today).is_err());
        assert!(super::get_log_month_impl(&conn, 2026, 9, today).is_err());
    }

    #[test]
    fn get_log_month_excludes_current_month_future_entries() {
        let conn = conn("log-month-current");
        PrayerLogRepo::new(&conn)
            .insert(
                "2026-08-21",
                rafiq_core::log::Prayer::Fajr,
                "2026-08-21T04:30:00Z",
                rafiq_core::log::LogStatus::OnTime,
            )
            .unwrap();

        let month = super::get_log_month_impl(
            &conn,
            2026,
            8,
            chrono::NaiveDate::from_ymd_opt(2026, 8, 20).unwrap(),
        )
        .unwrap();

        assert!(month.entries.is_empty());
        assert_eq!(month.summary.days_elapsed, 20);
        assert_eq!(month.summary.missed, 100);
    }

    #[test]
    fn get_log_analytics_reports_streaks_and_month() {
        let conn = conn("log-analytics");
        set_jakarta(&conn);
        let today = jakarta_today();
        let windows = windows_for(&conn, today);
        // All five prayers at their own window starts -> complete, all on-time day.
        for (name, instant) in [
            ("fajr", windows.fajr),
            ("dhuhr", windows.dhuhr),
            ("asr", windows.asr),
            ("maghrib", windows.maghrib),
            ("isha", windows.isha),
        ] {
            super::log_prayer_impl(&conn, name, &today.to_string(), &instant.to_string()).unwrap();
        }
        let analytics = super::get_log_analytics_impl(&conn).unwrap();
        assert_eq!(analytics.streaks.current, 1);
        assert_eq!(analytics.month.complete_days, 1);
        assert_eq!(analytics.month.on_time, 5);
        assert_eq!(analytics.month.missed, analytics.month.days_elapsed * 5 - 5);
    }

    #[test]
    fn get_log_analytics_covers_full_history_for_streaks() {
        let conn = conn("log-analytics-history");
        let today = local_today();
        // Forty consecutive complete days. The analytics query must see the
        // whole history: the current streak necessarily reaches back before
        // the start of the current month (a month is at most 31 days long),
        // so a range capped at the month start would undercount it.
        let repo = PrayerLogRepo::new(&conn);
        for i in 0..40i64 {
            let date = today - chrono::TimeDelta::try_days(i).unwrap();
            for &prayer in &rafiq_core::log::Prayer::ALL {
                repo.insert(
                    &date.to_string(),
                    prayer,
                    &format!("{date}T12:00:00Z"),
                    rafiq_core::log::LogStatus::OnTime,
                )
                .unwrap();
            }
        }
        let analytics = super::get_log_analytics_impl(&conn).unwrap();
        assert_eq!(analytics.streaks.current, 40);
        assert_eq!(analytics.streaks.best, 40);
    }

    #[test]
    fn log_reads_survive_unresolvable_stored_location() {
        let conn = conn("cmd-log-bad-location");
        let broken = serde_json::json!({
            "city_id": "does-not-exist",
            "latitude": null,
            "longitude": null,
        });
        SettingsRepo::new(&conn)
            .set(LOCATION_SETTING_KEY, &broken.to_string())
            .unwrap();

        // The command wrapper derives today from the stored location; a broken
        // location must fall back to the device date, never fail the read.
        let today = super::current_location_today(&conn).unwrap();
        assert!(super::get_log_month_impl(&conn, today.year(), today.month(), today).is_ok());
        assert!(super::get_log_analytics_impl(&conn).is_ok());

        // Reads are lenient, but the write path stays strict: the same invalid
        // stored location must still reject a new log entry.
        let write_err =
            super::log_prayer_impl(&conn, "fajr", &today.to_string(), "2026-09-02T00:00:00Z")
                .expect_err("log_prayer must reject an invalid stored location");
        assert!(
            write_err.contains("invalid stored location"),
            "unexpected write error: {write_err}"
        );
    }
}
