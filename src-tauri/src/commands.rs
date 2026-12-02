//! Typed Tauri command handlers and their testable logic.
//!
//! Rust 2018 module layout: this file is the command root and the family
//! modules under `commands/` extend it (no `commands/mod.rs`).

mod hijri;
mod location;
mod prayer;
mod quran;
mod settings;

use chrono::NaiveDate;
use jiff::Timestamp;
use rafiq_core::log::{
    classify, compute_streaks, monthly_summary, selected_month_summary, selected_month_window,
    DayWindows, LogAnalytics, LogEntry, Prayer, PrayerLogMonth, PrayerLogRepo,
};
use rafiq_core::storage::{CachedAudio, SettingsRepo};
use rusqlite::Connection;
use serde::Serialize;
use std::path::Path;
use std::str::FromStr;
use std::sync::Mutex;
use tauri::State;

// Cross-module helpers stay reachable at `crate::commands::*`, the path the
// scheduler, tray runtime, and remaining root tests already import.
pub use location::{
    resolve_stored_location, resolve_stored_location_with_zone, set_location_impl, Location,
    LOCATION_SETTING_KEY,
};
pub use prayer::{resolve_prayer_method, PRAYER_METHOD_SETTING_KEY};
pub use quran::get_daily_content_for_date_impl;
pub use settings::{get_setting_impl, set_setting_impl};

/// The single Tauri handler registration point (FR-3). Every registered
/// command appears here exactly once, in the order fixed by the IPC contract.
/// Family modules are slotted in here as the command root shrinks.
///
/// Concrete `Wry` because `trigger_test_prayer` and `set_tray_labels` take the
/// desktop `tauri::AppHandle` (`AppHandle<Wry>`), which is not generic over the
/// runtime; the app has no other desktop runtime.
pub fn register(builder: tauri::Builder<tauri::Wry>) -> tauri::Builder<tauri::Wry> {
    builder.invoke_handler(tauri::generate_handler![
        settings::get_setting,
        settings::set_setting,
        settings::db_status,
        prayer::get_prayer_times,
        location::get_location,
        location::set_location,
        location::search_cities,
        location::get_city_by_id,
        location::get_resolved_location,
        prayer::get_next_prayer,
        prayer::reschedule_prayer_notifications,
        prayer::trigger_test_prayer,
        quran::list_surahs,
        quran::get_surah,
        quran::search_surahs,
        quran::get_quran_translation,
        quran::set_quran_translation,
        quran::get_daily_content,
        log_prayer,
        delete_log_entry,
        get_prayer_log,
        get_log_month,
        get_log_analytics,
        hijri::hijri_from_gregorian,
        hijri::hijri_to_gregorian,
        hijri::hijri_month_grid,
        hijri::today_hijri,
        hijri::get_upcoming_hijri_events,
        fetch_ayah_audio,
        get_recitation_state,
        report_played_position,
        get_recitation_cache_summary,
        delete_recitation_cache,
        set_tray_labels
    ])
}

/// Shared application state managed by Tauri.
pub struct AppState {
    pub conn: Mutex<Connection>,
    pub data_dir: std::path::PathBuf,
}

/// Converts an instant to its civil calendar date in the given IANA zone.
/// Host-independent: the device's local zone is never consulted.
fn date_in_zone(instant: Timestamp, timezone: &str) -> Result<NaiveDate, String> {
    let zone = jiff::tz::TimeZone::get(timezone)
        .map_err(|error| format!("invalid timezone '{timezone}': {error}"))?;
    let date = instant.to_zoned(zone).date();
    NaiveDate::from_ymd_opt(date.year() as i32, date.month() as u32, date.day() as u32)
        .ok_or_else(|| format!("could not convert '{date}' to a civil date"))
}

/// Current calendar date at the resolved location, falling back to the device
/// date when no location is stored or the stored one is unusable, so legacy
/// log callers keep working instead of dead-ending (FR-5/FR-7).
fn current_location_today(conn: &Connection) -> Result<NaiveDate, String> {
    match resolve_stored_location(conn) {
        Ok(Some(resolved)) => date_in_zone(Timestamp::now(), &resolved.timezone),
        Ok(None) | Err(_) => Ok(chrono::Local::now().date_naive()),
    }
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
    let coords = rafiq_core::prayer::Coordinates {
        latitude: resolved.latitude,
        longitude: resolved.longitude,
    };

    let date_str = date.format("%Y-%m-%d").to_string();
    let times = rafiq_core::prayer::calculate_prayer_times(date, coords, method)?;
    let next = rafiq_core::prayer::calculate_prayer_times(
        date.succ_opt()
            .ok_or("cannot compute the day after log_date")?,
        coords,
        method,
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

/// Reciter identity shown beside the player (FR-1.3).
#[derive(Debug, Serialize)]
pub struct ReciterInfo {
    pub name: String,
    pub edition: String,
}

/// A cached audio file inside one surah's global-ayah range.
#[derive(Debug, Serialize)]
pub struct CachedFile {
    pub global_ayah: u32,
    pub file_path: String,
}

/// Snapshot of recitation player state for one surah.
#[derive(Debug, Serialize)]
pub struct RecitationState {
    pub surah_id: u8,
    pub ayah_count: usize,
    pub first_global_ayah: u32,
    pub cached: Vec<CachedFile>,
    pub last_played_ayah: Option<u16>,
    pub reciter: ReciterInfo,
}

/// Returns the player state for a surah: cached ayahs, last played ayah,
/// and reciter identity.
pub fn get_recitation_state_impl(
    conn: &Connection,
    surah_id: u8,
) -> Result<RecitationState, String> {
    let surah = rafiq_core::quran::get_surah(surah_id)
        .ok_or_else(|| format!("unknown surah: {surah_id}"))?;
    let first_global = rafiq_core::quran::global_ayah(surah_id, 1)
        .ok_or_else(|| format!("unknown surah: {surah_id}"))?;
    let last_global = first_global + surah.ayah_count as u32 - 1;
    let repo = rafiq_core::storage::RecitationRepo::new(conn);
    let cached_globals = repo
        .cached_in_range(first_global, last_global)
        .map_err(|e| e.to_string())?;
    let cached = cached_globals
        .into_iter()
        .filter_map(|g| repo.get(g).ok().flatten())
        .map(|a| CachedFile {
            global_ayah: a.global_ayah,
            file_path: a.file_path,
        })
        .collect();
    let max_ayah = surah.ayah_count as u16;
    let last_played = SettingsRepo::new(conn)
        .get(&format!("recitation_position_{surah_id}"))
        .map_err(|e| e.to_string())?
        .and_then(|v| v.parse::<u16>().ok())
        .filter(|&a| (1..=max_ayah).contains(&a));
    Ok(RecitationState {
        surah_id,
        ayah_count: surah.ayah_count,
        first_global_ayah: first_global,
        cached,
        last_played_ayah: last_played,
        reciter: ReciterInfo {
            name: rafiq_core::recitation::RECITER_NAME.to_string(),
            edition: rafiq_core::recitation::EDITION.to_string(),
        },
    })
}

/// Persists the last played ayah for a surah (FR-4.1).
pub fn report_played_position_impl(
    conn: &Connection,
    surah_id: u8,
    ayah: u16,
) -> Result<(), String> {
    let count = rafiq_core::quran::get_surah(surah_id)
        .map(|s| s.ayah_count as u16)
        .ok_or_else(|| format!("unknown surah: {surah_id}"))?;
    if ayah == 0 || ayah > count {
        return Err(format!("invalid ayah number: {ayah}"));
    }
    SettingsRepo::new(conn)
        .set(
            &format!("recitation_position_{surah_id}"),
            &ayah.to_string(),
        )
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_tray_labels(
    app: tauri::AppHandle,
    labels: crate::tray::TrayLabels,
) -> Result<(), String> {
    crate::tray::runtime::apply_labels(&app, labels);
    Ok(())
}

#[tauri::command]
pub fn report_played_position(
    state: State<'_, AppState>,
    surah_id: u8,
    ayah: u16,
) -> Result<(), String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    report_played_position_impl(&conn, surah_id, ayah)
}

/// Fetches audio for one global ayah. A valid cache is returned without any
/// network access (FR-2.3, FR-5.1); otherwise the file is downloaded and
/// installed atomically, then recorded in the index.
#[tauri::command]
pub async fn fetch_ayah_audio(
    state: State<'_, AppState>,
    global_ayah: u32,
) -> Result<CachedAudio, String> {
    // Stage 1: cache check. The lock is released before any await.
    {
        let conn = state
            .conn
            .lock()
            .map_err(|_| "app state lock poisoned".to_string())?;
        if rafiq_core::recitation::cache_state(&state.data_dir, &conn, global_ayah)
            == rafiq_core::recitation::CacheState::Cached
        {
            return rafiq_core::storage::RecitationRepo::new(&conn)
                .get(global_ayah)
                .ok()
                .flatten()
                .ok_or_else(|| "recitation index row missing".to_string());
        }
    }
    // Stage 2: network fetch (no lock held while awaiting).
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .build()
        .map_err(|e| format!("recitation client error: {e}"))?;
    let bytes = rafiq_core::recitation::download(&client, global_ayah).await?;
    // Stage 3: install atomically and record in the index.
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    rafiq_core::recitation::complete_fetch(&state.data_dir, &conn, global_ayah, &bytes)
}

#[tauri::command]
pub fn get_recitation_state(
    state: State<'_, AppState>,
    surah_id: u8,
) -> Result<RecitationState, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_recitation_state_impl(&conn, surah_id)
}

// ── FR-5: recitation cache management ──────────────────────────────────────

pub fn get_recitation_cache_summary_impl(
    conn: &Connection,
) -> Result<rafiq_core::storage::RecitationCacheSummary, String> {
    rafiq_core::storage::cache_summary(conn).map_err(|e| e.to_string())
}

/// `surah_id: None` deletes the whole cache; `Some(id)` deletes one surah.
/// Returns the freed byte count reported by the index.
pub fn delete_recitation_cache_impl(
    data_dir: &Path,
    conn: &Connection,
    surah_id: Option<u8>,
) -> Result<u64, String> {
    match surah_id {
        Some(id) => rafiq_core::recitation::delete_surah_cache(data_dir, conn, id),
        None => rafiq_core::recitation::delete_all_cache(data_dir, conn),
    }
}

#[tauri::command]
pub fn get_recitation_cache_summary(
    state: State<'_, AppState>,
) -> Result<rafiq_core::storage::RecitationCacheSummary, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_recitation_cache_summary_impl(&conn)
}

#[tauri::command]
pub fn delete_recitation_cache(
    state: State<'_, AppState>,
    surah_id: Option<u8>,
) -> Result<u64, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    delete_recitation_cache_impl(state.data_dir.as_path(), &conn, surah_id)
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

/// Test-only helpers shared by more than one command family.
#[cfg(test)]
pub(crate) mod test_support {
    use rusqlite::Connection;
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    /// Unique temp directory per test run (no extra dev-dependencies).
    pub(crate) fn test_dir(name: &str) -> PathBuf {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("clock before epoch")
            .as_nanos();
        std::env::temp_dir().join(format!(
            "rafiq_test_{}_{}_{name}",
            std::process::id(),
            unique
        ))
    }

    pub(crate) fn conn(name: &str) -> Connection {
        rafiq_core::storage::init_db(&test_dir(name)).expect("init db")
    }
}

#[cfg(test)]
mod tests {
    use crate::commands::test_support::conn;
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
        super::set_location_impl(conn, super::Location::from_city(jakarta_id)).unwrap();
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
            .set(super::LOCATION_SETTING_KEY, &broken.to_string())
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

    // ── Recitation (audio recitation track) ──

    use std::path::Path;

    fn mark_audio(conn: &Connection, global_ayah: u32) {
        rafiq_core::storage::RecitationRepo::new(conn)
            .mark_cached(
                global_ayah,
                &format!("recitation/{global_ayah}.mp3"),
                100,
                "2026-08-20T00:00:00Z",
            )
            .unwrap();
    }

    #[test]
    fn get_recitation_state_unknown_surah_errors() {
        let conn = conn("rec-unknown");
        assert!(super::get_recitation_state_impl(&conn, 115).is_err());
        assert!(super::get_recitation_state_impl(&conn, 0).is_err());
    }

    #[test]
    fn get_recitation_state_empty_cache_no_position() {
        let conn = conn("rec-empty");
        let state = super::get_recitation_state_impl(&conn, 1).unwrap();
        assert_eq!(state.surah_id, 1);
        assert_eq!(state.ayah_count, 7);
        assert_eq!(state.first_global_ayah, 1);
        assert!(state.cached.is_empty());
        assert_eq!(state.last_played_ayah, None);
        assert_eq!(state.reciter.name, "Mishary Rashid Alafasy");
        assert_eq!(state.reciter.edition, "ar.alafasy");
    }

    #[test]
    fn get_recitation_state_maps_surah_range_and_cached_files() {
        let conn = conn("rec-range");
        // Surah 2 (Al-Baqarah, 286 ayahs) spans globals 8..=293.
        mark_audio(&conn, 8);
        mark_audio(&conn, 10);
        mark_audio(&conn, 300); // outside surah 2 — must not leak into its state
        super::set_setting_impl(&conn, "recitation_position_2", "5").unwrap();
        let state = super::get_recitation_state_impl(&conn, 2).unwrap();
        assert_eq!(state.first_global_ayah, 8);
        assert_eq!(state.ayah_count, 286);
        let cached_globals: Vec<u32> = state.cached.iter().map(|c| c.global_ayah).collect();
        assert_eq!(cached_globals, vec![8, 10]);
        assert_eq!(state.last_played_ayah, Some(5));
    }

    #[test]
    fn get_recitation_state_ignores_invalid_last_played() {
        let conn = conn("rec-invalid-pos");
        super::set_setting_impl(&conn, "recitation_position_1", "99").unwrap(); // > 7 ayahs
        assert_eq!(
            super::get_recitation_state_impl(&conn, 1)
                .unwrap()
                .last_played_ayah,
            None
        );
        super::set_setting_impl(&conn, "recitation_position_1", "garbage").unwrap();
        assert_eq!(
            super::get_recitation_state_impl(&conn, 1)
                .unwrap()
                .last_played_ayah,
            None
        );
        super::set_setting_impl(&conn, "recitation_position_1", "0").unwrap();
        assert_eq!(
            super::get_recitation_state_impl(&conn, 1)
                .unwrap()
                .last_played_ayah,
            None
        );
    }

    #[test]
    fn report_played_position_rejects_invalid_ayah() {
        let conn = conn("rec-report-invalid");
        assert!(super::report_played_position_impl(&conn, 1, 0).is_err());
        assert!(super::report_played_position_impl(&conn, 1, 8).is_err()); // surah 1 has 7
        assert!(super::report_played_position_impl(&conn, 115, 1).is_err());
    }

    // ── FR-5: cache summary & deletion (recitation-upgrades track) ──

    #[test]
    fn get_recitation_cache_summary_empty_on_fresh_db() {
        let conn = conn("rec-cache-summary-empty");
        let summary = super::get_recitation_cache_summary_impl(&conn).unwrap();
        assert_eq!(summary.total_bytes, 0);
        assert!(summary.surahs.is_empty());
    }

    #[test]
    fn delete_recitation_cache_none_clears_every_row_and_reports_freed_bytes() {
        let conn = conn("rec-cache-delete-all");
        mark_audio(&conn, 1);
        mark_audio(&conn, 9);
        // Indexed files do not exist on disk here; deletion must tolerate
        // missing files and still clear the rows.
        let freed = super::delete_recitation_cache_impl(Path::new("unused"), &conn, None).unwrap();
        assert_eq!(freed, 200, "freed bytes come from the index");
        let remaining: i64 = conn
            .query_row("SELECT COUNT(*) FROM recitation", [], |r| r.get(0))
            .unwrap();
        assert_eq!(remaining, 0);
    }

    #[test]
    fn delete_recitation_cache_some_only_clears_that_surah() {
        let conn = conn("rec-cache-delete-surah");
        mark_audio(&conn, 1); // surah 1
        mark_audio(&conn, 9); // surah 2
        let freed =
            super::delete_recitation_cache_impl(Path::new("unused"), &conn, Some(1)).unwrap();
        assert_eq!(freed, 100);
        assert!(
            super::get_recitation_state_impl(&conn, 2)
                .unwrap()
                .cached
                .len()
                == 1,
            "surah 2 cache must survive"
        );
        assert!(
            super::get_recitation_state_impl(&conn, 1)
                .unwrap()
                .cached
                .is_empty(),
            "surah 1 cache cleared"
        );
    }

    #[test]
    fn delete_recitation_cache_rejects_unknown_surah() {
        let conn = conn("rec-cache-delete-unknown");
        assert!(
            super::delete_recitation_cache_impl(Path::new("unused"), &conn, Some(115)).is_err()
        );
    }

    #[test]
    fn report_played_position_roundtrip() {
        let conn = conn("rec-report");
        super::report_played_position_impl(&conn, 1, 3).unwrap();
        assert_eq!(
            super::get_recitation_state_impl(&conn, 1)
                .unwrap()
                .last_played_ayah,
            Some(3)
        );
    }
}

/// Command contract: the handler list is the IPC surface, so its exact names
/// and order are frozen here. Any add, remove, rename, reorder, or duplicate
/// fails these tests (FR-4, FR-6, AC-1).
#[cfg(test)]
mod contract_tests {
    const EXPECTED_COMMANDS: [&str; 34] = [
        "get_setting",
        "set_setting",
        "db_status",
        "get_prayer_times",
        "get_location",
        "set_location",
        "search_cities",
        "get_city_by_id",
        "get_resolved_location",
        "get_next_prayer",
        "reschedule_prayer_notifications",
        "trigger_test_prayer",
        "list_surahs",
        "get_surah",
        "search_surahs",
        "get_quran_translation",
        "set_quran_translation",
        "get_daily_content",
        "log_prayer",
        "delete_log_entry",
        "get_prayer_log",
        "get_log_month",
        "get_log_analytics",
        "hijri_from_gregorian",
        "hijri_to_gregorian",
        "hijri_month_grid",
        "today_hijri",
        "get_upcoming_hijri_events",
        "fetch_ayah_audio",
        "get_recitation_state",
        "report_played_position",
        "get_recitation_cache_summary",
        "delete_recitation_cache",
        "set_tray_labels",
    ];

    /// Extracts the command names from the production `generate_handler!` list.
    /// Test code is stripped first so the expected list below cannot self-match.
    fn registered_command_names(source: &str) -> Vec<String> {
        let production = source
            .split("#[cfg(test)]")
            .next()
            .expect("split always yields at least one part");
        let macro_start = production
            .find("tauri::generate_handler![")
            .expect("register() must contain a tauri::generate_handler! list");
        let body_start = macro_start + "tauri::generate_handler![".len();
        let body_end = production[body_start..]
            .find(']')
            .map(|offset| body_start + offset)
            .expect("the generate_handler! list must be closed with ']'");
        production[body_start..body_end]
            .split(',')
            .map(str::trim)
            .filter(|entry| !entry.is_empty())
            .map(|entry| {
                entry
                    .rsplit("::")
                    .next()
                    .expect("split always yields at least one part")
                    .to_string()
            })
            .collect()
    }

    #[test]
    fn registration_list_matches_the_command_contract() {
        let names = registered_command_names(include_str!("commands.rs"));
        assert_eq!(
            names.len(),
            EXPECTED_COMMANDS.len(),
            "registered command count changed: {names:?}"
        );
        assert_eq!(names, EXPECTED_COMMANDS, "registered command list changed");
    }

    #[test]
    fn registration_list_has_no_duplicate_commands() {
        let names = registered_command_names(include_str!("commands.rs"));
        let mut seen = std::collections::HashSet::new();
        for name in &names {
            assert!(seen.insert(name.as_str()), "duplicate command: {name}");
        }
    }
}
