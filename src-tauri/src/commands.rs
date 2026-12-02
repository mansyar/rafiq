//! Typed Tauri command handlers and their testable logic.

use chrono::NaiveDate;
use jiff::Timestamp;
use rafiq_core::city::{find_city_by_id, validate_coordinates, City};
use rafiq_core::log::{
    classify, compute_streaks, monthly_summary, selected_month_summary, selected_month_window,
    DayWindows, LogAnalytics, LogEntry, Prayer, PrayerLogMonth, PrayerLogRepo,
};
use rafiq_core::prayer::{calculate_prayer_times, CalculationMethod, Coordinates, PrayerTimes};
use rafiq_core::storage::{schema_version, CachedAudio, SettingsRepo};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::str::FromStr;
use std::sync::Mutex;
use tauri::{Manager, State};

/// The single Tauri handler registration point (FR-3). Every registered
/// command appears here exactly once, in the order fixed by the IPC contract.
/// Family modules are slotted in here as the command root shrinks.
///
/// Concrete `Wry` because `trigger_test_prayer` and `set_tray_labels` take the
/// desktop `tauri::AppHandle` (`AppHandle<Wry>`), which is not generic over the
/// runtime; the app has no other desktop runtime.
pub fn register(builder: tauri::Builder<tauri::Wry>) -> tauri::Builder<tauri::Wry> {
    builder.invoke_handler(tauri::generate_handler![
        get_setting,
        set_setting,
        db_status,
        get_prayer_times,
        get_location,
        set_location,
        search_cities,
        get_city_by_id,
        get_resolved_location,
        get_next_prayer,
        reschedule_prayer_notifications,
        trigger_test_prayer,
        list_surahs,
        get_surah,
        search_surahs,
        get_quran_translation,
        set_quran_translation,
        get_daily_content,
        log_prayer,
        delete_log_entry,
        get_prayer_log,
        get_log_month,
        get_log_analytics,
        hijri_from_gregorian,
        hijri_to_gregorian,
        hijri_month_grid,
        today_hijri,
        get_upcoming_hijri_events,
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

/// Health-check payload returned by `db_status`.
#[derive(Debug, Serialize)]
pub struct DbStatus {
    pub path: String,
    pub version: i64,
}

const MAX_KEY_LEN: usize = 256;

/// Settings key used for the persisted prayer calculation method.
pub const PRAYER_METHOD_SETTING_KEY: &str = "prayer_calculation_method";

/// Settings key used for the persisted prayer location (city or manual).
pub const LOCATION_SETTING_KEY: &str = "prayer_location";

/// Persisted location — either a bundled city or manual coordinates.
/// Serialized as JSON under `LOCATION_SETTING_KEY`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Location {
    /// Bundled city id (e.g., "jakarta-id-1"); when `Some`, manual coordinates are ignored.
    pub city_id: Option<String>,
    pub latitude: Option<f64>,
    pub longitude: Option<f64>,
}

impl Location {
    /// City-backed location.
    pub fn from_city(city_id: impl Into<String>) -> Self {
        Self {
            city_id: Some(city_id.into()),
            latitude: None,
            longitude: None,
        }
    }

    /// Manual coordinate location.
    pub fn from_manual(latitude: f64, longitude: f64) -> Self {
        Self {
            city_id: None,
            latitude: Some(latitude),
            longitude: Some(longitude),
        }
    }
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

/// Returns the persisted location, or `None` when unset.
pub fn get_location_impl(conn: &Connection) -> Result<Option<Location>, String> {
    let raw = SettingsRepo::new(conn)
        .get(LOCATION_SETTING_KEY)
        .map_err(|e| e.to_string())?;
    match raw {
        None => Ok(None),
        Some(json) => serde_json::from_str::<Location>(&json)
            .map(Some)
            .map_err(|e| format!("invalid location setting: {e}")),
    }
}

/// Validates and persists a location. Rejects invalid city ids and out-of-range coordinates
/// with friendly errors.
pub fn set_location_impl(conn: &Connection, location: Location) -> Result<(), String> {
    validate_location(&location)?;
    let json = serde_json::to_string(&location).map_err(|e| e.to_string())?;
    SettingsRepo::new(conn)
        .set(LOCATION_SETTING_KEY, &json)
        .map_err(|e| e.to_string())
}

/// Validates a `Location` without persisting it.
fn validate_location(location: &Location) -> Result<(), String> {
    let has_city = location
        .city_id
        .as_ref()
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);
    let has_manual = location.latitude.is_some() || location.longitude.is_some();

    if has_city {
        let cid = location.city_id.as_ref().unwrap().trim();
        if find_city_by_id(cid).is_none() {
            return Err(format!("city not found: {cid}"));
        }
        // city takes precedence — manual coordinates are ignored when city is set
        return Ok(());
    }

    if has_manual {
        let lat = location.latitude.ok_or_else(|| {
            "both latitude and longitude are required for manual location".to_string()
        })?;
        let lon = location.longitude.ok_or_else(|| {
            "both latitude and longitude are required for manual location".to_string()
        })?;
        validate_coordinates(lat, lon)?;
        return Ok(());
    }

    Err("no location provided: set city_id or manual coordinates".to_string())
}

/// Searches the bundled city dataset (case-insensitive, ranked).
pub fn search_cities_impl(query: &str, limit: Option<usize>) -> Vec<City> {
    let capped = limit.unwrap_or(10).clamp(1, 20);
    rafiq_core::city::search_cities(query, capped)
}

/// Settings key for the persisted Quran translation.
pub const QURAN_TRANSLATION_SETTING_KEY: &str = "quran_translation";

/// Returns all bundled surahs in Mushaf order.
pub fn list_surahs_impl() -> Vec<rafiq_core::quran::Surah> {
    rafiq_core::quran::list_surahs()
}

/// Returns the surah with `id`, or an error when not found.
pub fn get_surah_impl(id: u8) -> Result<rafiq_core::quran::Surah, String> {
    rafiq_core::quran::get_surah(id).ok_or_else(|| format!("surah not found: {id}"))
}

/// Searches bundled surahs (case-insensitive, ranked).
pub fn search_surahs_impl(query: &str, limit: Option<usize>) -> Vec<rafiq_core::quran::Surah> {
    let capped = limit.unwrap_or(10).clamp(1, 20);
    rafiq_core::quran::search_surahs(query, capped)
}

/// Returns the persisted Quran translation, defaulting to `Sahih` when unset.
pub fn get_quran_translation_impl(
    conn: &Connection,
) -> Result<rafiq_core::quran::QuranTranslation, String> {
    let value = SettingsRepo::new(conn)
        .get(QURAN_TRANSLATION_SETTING_KEY)
        .map_err(|e| e.to_string())?;
    value.map_or(Ok(rafiq_core::quran::QuranTranslation::default()), |v| {
        rafiq_core::quran::parse_quran_translation(&v)
            .map_err(|e| format!("invalid quran translation setting: {e}"))
    })
}

/// Persists the Quran translation choice.
pub fn set_quran_translation_impl(
    conn: &Connection,
    translation: rafiq_core::quran::QuranTranslation,
) -> Result<(), String> {
    let raw = match translation {
        rafiq_core::quran::QuranTranslation::Sahih => "sahih",
        rafiq_core::quran::QuranTranslation::Clear => "clear",
        rafiq_core::quran::QuranTranslation::Kemenag => "kemenag",
    };
    SettingsRepo::new(conn)
        .set(QURAN_TRANSLATION_SETTING_KEY, raw)
        .map_err(|e| e.to_string())
}

/// Returns today's daily ayah + hadith using the OS local date and the
/// persisted `quran_translation` setting (invalid → fallback to default).
/// On a bundled observance day the response carries a thematic `event`
/// override (spec FR-5); ordinary days keep the plain rotation.
pub fn get_daily_content_impl(
    conn: &Connection,
) -> Result<rafiq_core::daily::DailyContent, String> {
    let translation = get_quran_translation_impl(conn).unwrap_or_default();
    let date = chrono::Local::now().date_naive();
    rafiq_core::hijri_events::daily_content_with_event(date, translation)
}

/// Pure test helper: daily content for an explicit date (bypasses Local::now).
pub fn get_daily_content_for_date_impl(
    conn: &Connection,
    date: NaiveDate,
) -> Result<rafiq_core::daily::DailyContent, String> {
    let translation = get_quran_translation_impl(conn).unwrap_or_default();
    rafiq_core::hijri_events::daily_content_with_event(date, translation)
}

/// Resolves a persisted `Location` to concrete coordinates + timezone.
/// Used by callers that need validated lat/lon (e.g., prayer calculation).
pub fn resolve_stored_location(
    conn: &Connection,
) -> Result<Option<rafiq_core::city::ResolvedLocation>, String> {
    // `system` always yields a zone, but a non-IANA one has no name to inject.
    resolve_stored_location_with_zone(conn, jiff::tz::TimeZone::system().iana_name())
}

/// [`resolve_stored_location`] with an injectable device zone so the manual
/// coordinate path can be pinned to a fixed zone under test (NFR-1).
pub fn resolve_stored_location_with_zone(
    conn: &Connection,
    device_zone: Option<&str>,
) -> Result<Option<rafiq_core::city::ResolvedLocation>, String> {
    let loc = get_location_impl(conn)?;
    match loc {
        None => Ok(None),
        Some(location) => {
            // Manual coordinates use the device zone; core never reads it itself.
            let resolved = rafiq_core::city::resolve_location(
                location.city_id.as_deref(),
                location.latitude,
                location.longitude,
                device_zone,
            )
            .map_err(|e| format!("invalid stored location: {e}"))?;
            Ok(Some(resolved))
        }
    }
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
    let coords = Coordinates {
        latitude: resolved.latitude,
        longitude: resolved.longitude,
    };

    let date_str = date.format("%Y-%m-%d").to_string();
    let times = calculate_prayer_times(date, coords, method)?;
    let next = calculate_prayer_times(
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

// --- Hijri (Umm al-Qura) ---

/// Converts a Gregorian (ISO) date to the Umm al-Qura Hijri calendar.
pub fn hijri_from_gregorian_impl(
    year: i32,
    month: u8,
    day: u8,
) -> Result<rafiq_core::hijri::HijriDate, String> {
    rafiq_core::hijri::gregorian_to_hijri(year, month, day)
}

/// Converts an Umm al-Qura Hijri date to a Gregorian (ISO) date.
pub fn hijri_to_gregorian_impl(
    year: i32,
    month: u8,
    day: u8,
) -> Result<rafiq_core::hijri::GregorianDate, String> {
    rafiq_core::hijri::hijri_to_gregorian(year, month, day)
}

/// Grid of all days in the given Hijri month, with the local "today" day
/// flagged and bundled observances attached (spec FR-2).
pub fn hijri_month_grid_impl(year: i32, month: u8) -> Result<rafiq_core::hijri::MonthGrid, String> {
    let mut grid = rafiq_core::hijri::month_grid(year, month, rafiq_core::hijri::today())?;
    for day in &mut grid.days {
        let date = NaiveDate::from_ymd_opt(
            day.gregorian_year,
            day.gregorian_month as u32,
            day.gregorian_day as u32,
        )
        .ok_or("grid produced an invalid civil date")?;
        if let Some(def) = rafiq_core::hijri_events::event_def_for_date(date) {
            day.event_id = Some(def.id.to_string());
            day.event_estimated = def.estimated;
        }
    }
    Ok(grid)
}

/// Today's local date expressed in the Umm al-Qura Hijri calendar.
pub fn today_hijri_impl() -> Result<rafiq_core::hijri::HijriDate, String> {
    rafiq_core::hijri::today_hijri()
}

/// Upcoming Hijri observances starting today, chronological. `limit` defaults
/// to 3 when omitted (spec FR-2/FR-3).
pub fn get_upcoming_hijri_events_impl(
    limit: Option<usize>,
) -> Result<Vec<rafiq_core::hijri_events::UpcomingEvent>, String> {
    get_upcoming_hijri_events_on(rafiq_core::hijri::today(), limit)
}

/// Pure test helper: upcoming observances for an explicit date.
pub fn get_upcoming_hijri_events_on(
    today: NaiveDate,
    limit: Option<usize>,
) -> Result<Vec<rafiq_core::hijri_events::UpcomingEvent>, String> {
    Ok(rafiq_core::hijri_events::upcoming_events(
        today,
        limit.unwrap_or(3),
    ))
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
pub fn get_setting(state: State<'_, AppState>, key: String) -> Result<Option<String>, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_setting_impl(&conn, &key)
}

#[tauri::command]
pub fn set_setting(state: State<'_, AppState>, key: String, value: String) -> Result<(), String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    let res = set_setting_impl(&conn, &key, &value);
    if res.is_ok()
        && matches!(
            key.trim(),
            "prayer_calculation_method"
                | "notification_enabled"
                | "adhan_enabled"
                | "prayer_location"
                | "locale"
        )
    {
        crate::scheduler::request_reschedule();
    }
    res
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
pub fn db_status(state: State<'_, AppState>) -> Result<DbStatus, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    db_status_impl(&conn, &state.data_dir)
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
pub fn get_location(state: State<'_, AppState>) -> Result<Option<Location>, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_location_impl(&conn)
}

#[tauri::command]
pub fn set_location(state: State<'_, AppState>, location: Location) -> Result<(), String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    let res = set_location_impl(&conn, location);
    if res.is_ok() {
        crate::scheduler::request_reschedule();
    }
    res
}

#[tauri::command]
pub fn search_cities(query: String, limit: Option<usize>) -> Result<Vec<City>, String> {
    // pure function — no state needed, but keep Result for frontend consistency
    Ok(search_cities_impl(&query, limit))
}

#[tauri::command]
pub fn get_city_by_id(city_id: String) -> Result<Option<City>, String> {
    Ok(find_city_by_id(&city_id))
}

#[tauri::command]
pub fn get_resolved_location(
    state: State<'_, AppState>,
) -> Result<Option<rafiq_core::city::ResolvedLocation>, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    resolve_stored_location(&conn)
}

#[tauri::command]
pub fn list_surahs() -> Result<Vec<rafiq_core::quran::Surah>, String> {
    Ok(list_surahs_impl())
}

#[tauri::command]
pub fn get_surah(id: u8) -> Result<rafiq_core::quran::Surah, String> {
    get_surah_impl(id)
}

#[tauri::command]
pub fn search_surahs(
    query: String,
    limit: Option<usize>,
) -> Result<Vec<rafiq_core::quran::Surah>, String> {
    Ok(search_surahs_impl(&query, limit))
}

#[tauri::command]
pub fn get_quran_translation(
    state: State<'_, AppState>,
) -> Result<rafiq_core::quran::QuranTranslation, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_quran_translation_impl(&conn)
}

#[tauri::command]
pub fn set_quran_translation(
    state: State<'_, AppState>,
    translation: rafiq_core::quran::QuranTranslation,
) -> Result<(), String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    set_quran_translation_impl(&conn, translation)
}

#[tauri::command]
pub fn get_daily_content(
    state: State<'_, AppState>,
) -> Result<rafiq_core::daily::DailyContent, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_daily_content_impl(&conn)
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

#[derive(Debug, Serialize)]
pub struct NextPrayer {
    pub prayer: String,
    pub time: String,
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
        let v = get_setting_impl(&conn, "notification_enabled").unwrap_or(None);
        match v {
            None => true,
            Some(s) => s.trim() == "1" || s.trim() == "true" || s.trim() == "enabled",
        }
    };
    let adhan_enabled = {
        let v = get_setting_impl(&conn, "adhan_enabled").unwrap_or(None);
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

#[tauri::command]
pub fn hijri_from_gregorian(
    year: i32,
    month: u8,
    day: u8,
) -> Result<rafiq_core::hijri::HijriDate, String> {
    hijri_from_gregorian_impl(year, month, day)
}

#[tauri::command]
pub fn hijri_to_gregorian(
    year: i32,
    month: u8,
    day: u8,
) -> Result<rafiq_core::hijri::GregorianDate, String> {
    hijri_to_gregorian_impl(year, month, day)
}

#[tauri::command]
pub fn hijri_month_grid(year: i32, month: u8) -> Result<rafiq_core::hijri::MonthGrid, String> {
    hijri_month_grid_impl(year, month)
}

#[tauri::command]
pub fn today_hijri() -> Result<rafiq_core::hijri::HijriDate, String> {
    today_hijri_impl()
}

#[tauri::command]
pub fn get_upcoming_hijri_events(
    limit: Option<usize>,
) -> Result<Vec<rafiq_core::hijri_events::UpcomingEvent>, String> {
    get_upcoming_hijri_events_impl(limit)
}

#[cfg(test)]
mod tests {
    use chrono::Datelike;
    use rafiq_core::log::PrayerLogRepo;
    use rafiq_core::prayer::{calculate_prayer_times, CalculationMethod, Coordinates};
    use rafiq_core::storage::{init_db, SettingsRepo, SCHEMA_VERSION};
    use rusqlite::Connection;
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    /// Unique temp directory per test run (no extra dev-dependencies).
    fn test_dir(name: &str) -> PathBuf {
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

    fn conn(name: &str) -> Connection {
        init_db(&test_dir(name)).expect("init db")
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

    #[test]
    fn get_location_returns_none_initially() {
        let conn = conn("cmd-loc-none");
        assert_eq!(super::get_location_impl(&conn).unwrap(), None);
    }

    #[test]
    fn set_then_get_location_city_roundtrip() {
        let conn = conn("cmd-loc-city");
        let jakarta_id = rafiq_core::city::all_cities()
            .iter()
            .find(|c| c.name == "Jakarta" && c.country == "Indonesia")
            .unwrap()
            .id
            .clone();
        let loc = super::Location::from_city(jakarta_id.clone());
        super::set_location_impl(&conn, loc.clone()).unwrap();
        let fetched = super::get_location_impl(&conn).unwrap().unwrap();
        assert_eq!(fetched.city_id, Some(jakarta_id));
        assert_eq!(fetched.latitude, None);
    }

    #[test]
    fn set_then_get_location_manual_roundtrip() {
        let conn = conn("cmd-loc-manual");
        let loc = super::Location::from_manual(-6.2088, 106.8456);
        super::set_location_impl(&conn, loc.clone()).unwrap();
        let fetched = super::get_location_impl(&conn).unwrap().unwrap();
        assert_eq!(fetched.latitude, Some(-6.2088));
        assert_eq!(fetched.longitude, Some(106.8456));
        assert_eq!(fetched.city_id, None);
    }

    #[test]
    fn set_location_rejects_invalid_city() {
        let conn = conn("cmd-loc-bad-city");
        let loc = super::Location::from_city("does-not-exist-123");
        let err = super::set_location_impl(&conn, loc).unwrap_err();
        assert!(
            err.to_lowercase().contains("not found"),
            "unexpected: {err}"
        );
    }

    #[test]
    fn set_location_rejects_invalid_manual_coordinates() {
        let conn = conn("cmd-loc-bad-coord");
        let loc = super::Location::from_manual(91.0, 0.0);
        let err = super::set_location_impl(&conn, loc).unwrap_err();
        assert!(err.contains("latitude"), "unexpected: {err}");
        let loc2 = super::Location {
            city_id: None,
            latitude: Some(0.0),
            longitude: None,
        };
        let err2 = super::set_location_impl(&conn, loc2).unwrap_err();
        assert!(err2.contains("both"), "unexpected: {err2}");
    }

    #[test]
    fn set_location_rejects_empty_location() {
        let conn = conn("cmd-loc-empty");
        let loc = super::Location {
            city_id: None,
            latitude: None,
            longitude: None,
        };
        let err = super::set_location_impl(&conn, loc).unwrap_err();
        assert!(err.contains("no location"), "unexpected: {err}");
    }

    #[test]
    fn search_cities_returns_ranked_results() {
        let results = super::search_cities_impl("Jakarta", Some(5));
        assert!(!results.is_empty());
        assert!(results.iter().any(|c| c.name == "Jakarta"));
    }

    #[test]
    fn search_cities_limit_capped() {
        let results = super::search_cities_impl("a", Some(5));
        assert_eq!(results.len(), 5);
        let empty = super::search_cities_impl("", Some(5));
        assert!(empty.is_empty());
        let not_found = super::search_cities_impl("xyznotfound123", Some(5));
        assert!(not_found.is_empty());
    }

    #[test]
    fn resolve_stored_location_after_set() {
        let conn = conn("cmd-loc-resolve");
        let jakarta = rafiq_core::city::all_cities()
            .iter()
            .find(|c| c.name == "Jakarta" && c.country == "Indonesia")
            .unwrap()
            .clone();
        super::set_location_impl(&conn, super::Location::from_city(jakarta.id.clone())).unwrap();
        let resolved = super::resolve_stored_location(&conn).unwrap().unwrap();
        assert_eq!(resolved.latitude, jakarta.latitude);
        assert_eq!(resolved.longitude, jakarta.longitude);
        assert_eq!(resolved.city.unwrap().id, jakarta.id);
        assert_eq!(resolved.timezone, "Asia/Jakarta");
        assert_eq!(
            resolved.timezone_source,
            rafiq_core::city::TimezoneSource::City
        );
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

    #[test]
    fn manual_location_uses_injected_device_zone() {
        let conn = conn("cmd-loc-manual-zone");
        super::set_location_impl(&conn, super::Location::from_manual(-6.2, 106.8)).unwrap();

        let resolved = super::resolve_stored_location_with_zone(&conn, Some("America/New_York"))
            .unwrap()
            .unwrap();
        assert_eq!(resolved.timezone, "America/New_York");
        assert_eq!(
            resolved.timezone_source,
            rafiq_core::city::TimezoneSource::ManualDevice
        );
    }

    #[test]
    fn manual_location_follows_device_zone_change() {
        let conn = conn("cmd-loc-manual-zone-change");
        super::set_location_impl(&conn, super::Location::from_manual(-6.2, 106.8)).unwrap();

        let first = super::resolve_stored_location_with_zone(&conn, Some("America/New_York"))
            .unwrap()
            .unwrap();
        let second = super::resolve_stored_location_with_zone(&conn, Some("Europe/London"))
            .unwrap()
            .unwrap();

        assert_eq!(first.timezone, "America/New_York");
        assert_eq!(second.timezone, "Europe/London");
        assert_ne!(first.timezone, second.timezone);
    }

    #[test]
    fn resolve_stored_manual_location_reports_timezone_source() {
        let conn = conn("cmd-loc-resolve-manual");
        super::set_location_impl(&conn, super::Location::from_manual(-6.2, 106.8)).unwrap();
        let resolved = super::resolve_stored_location(&conn).unwrap().unwrap();
        let device_zone = jiff::tz::TimeZone::system();
        match device_zone.iana_name() {
            Some(name) => {
                assert_eq!(resolved.timezone, name);
                assert_eq!(
                    resolved.timezone_source,
                    rafiq_core::city::TimezoneSource::ManualDevice
                );
            }
            None => {
                assert_eq!(resolved.timezone, "UTC");
                assert_eq!(
                    resolved.timezone_source,
                    rafiq_core::city::TimezoneSource::UtcFallback
                );
            }
        }
    }

    #[test]
    fn location_serializes_as_expected_shape() {
        let loc = super::Location::from_manual(-6.2, 106.8);
        let json = serde_json::to_value(&loc).unwrap();
        assert!(json.get("city_id").is_some());
        assert!(json.get("latitude").is_some());
        assert!(json.get("longitude").is_some());
    }

    #[test]
    fn get_quran_translation_returns_default_sahih_initially() {
        let conn = conn("cmd-quran-trans-default");
        let tr = super::get_quran_translation_impl(&conn).unwrap();
        assert_eq!(tr, rafiq_core::quran::QuranTranslation::Sahih);
    }

    #[test]
    fn set_then_get_quran_translation_roundtrip() {
        let conn = conn("cmd-quran-trans-roundtrip");
        super::set_quran_translation_impl(&conn, rafiq_core::quran::QuranTranslation::Clear)
            .unwrap();
        assert_eq!(
            super::get_quran_translation_impl(&conn).unwrap(),
            rafiq_core::quran::QuranTranslation::Clear
        );
        super::set_quran_translation_impl(&conn, rafiq_core::quran::QuranTranslation::Kemenag)
            .unwrap();
        assert_eq!(
            super::get_quran_translation_impl(&conn).unwrap(),
            rafiq_core::quran::QuranTranslation::Kemenag
        );
        super::set_quran_translation_impl(&conn, rafiq_core::quran::QuranTranslation::Sahih)
            .unwrap();
        assert_eq!(
            super::get_quran_translation_impl(&conn).unwrap(),
            rafiq_core::quran::QuranTranslation::Sahih
        );
    }

    #[test]
    fn get_quran_translation_rejects_invalid_persisted_value() {
        let conn = conn("cmd-quran-trans-invalid");
        SettingsRepo::new(&conn)
            .set(super::QURAN_TRANSLATION_SETTING_KEY, "not-a-translation")
            .unwrap();
        let err = super::get_quran_translation_impl(&conn).unwrap_err();
        assert!(
            err.to_lowercase().contains("quran translation")
                || err.to_lowercase().contains("unknown"),
            "unexpected: {err}"
        );
    }

    #[test]
    fn list_surahs_returns_114() {
        let list = super::list_surahs_impl();
        assert_eq!(list.len(), 114);
        assert_eq!(list[0].id, 1);
        assert_eq!(list[113].id, 114);
    }

    #[test]
    fn get_surah_returns_valid_and_invalid() {
        let s = super::get_surah_impl(1).unwrap();
        assert_eq!(s.id, 1);
        assert_eq!(s.ayahs.len(), 7);
        assert!(s.ayahs[0].arabic.contains("بِسْمِ"));
        let s114 = super::get_surah_impl(114).unwrap();
        assert_eq!(s114.id, 114);
        assert!(super::get_surah_impl(0).is_err());
        assert!(super::get_surah_impl(115).is_err());
    }

    #[test]
    fn search_surahs_returns_ranked_and_respects_limit() {
        let r = super::search_surahs_impl("Al-Baqara", Some(5));
        assert!(!r.is_empty());
        assert!(r.iter().any(|s| s.id == 2));
        let r2 = super::search_surahs_impl("a", Some(3));
        assert!(r2.len() <= 3);
        assert!(super::search_surahs_impl("", Some(5)).is_empty());
        assert!(super::search_surahs_impl("xyznotfound999", Some(5)).is_empty());
    }

    #[test]
    fn quran_translation_serializes_as_snake_case() {
        let tr = rafiq_core::quran::QuranTranslation::Clear;
        let raw = serde_json::to_value(tr).unwrap();
        assert_eq!(raw, "clear");
        assert_eq!(
            rafiq_core::quran::parse_quran_translation("clear").unwrap(),
            rafiq_core::quran::QuranTranslation::Clear
        );
    }

    // ── Daily content command ───────────────────────────────────────────────

    #[test]
    fn get_daily_content_response_shape_and_resolves_arabic() {
        let conn = conn("daily-shape");
        let today = chrono::Local::now().date_naive();
        let content = super::get_daily_content_for_date_impl(&conn, today).unwrap();
        assert_eq!(content.date, today.format("%Y-%m-%d").to_string());
        assert!(
            !content.ayah.arabic.trim().is_empty(),
            "ayah arabic must be resolved"
        );
        assert!(
            !content.ayah.translation.trim().is_empty(),
            "ayah translation must be resolved"
        );
        assert!(!content.ayah.surah_name_en.trim().is_empty());
        assert!(!content.ayah.surah_name_ar.trim().is_empty());
        assert!(content.ayah.surah_id >= 1 && content.ayah.surah_id <= 114);
        assert!(content.hadith.id.starts_with("nawawi40-"));
        assert!(!content.hadith.arabic.trim().is_empty());
        assert!(!content.hadith.en.trim().is_empty());
        assert!(!content.hadith.id_translation.trim().is_empty());
        assert!(content.hadith.source.contains("Nawawi"));
    }

    #[test]
    fn get_daily_content_uses_local_date_and_is_deterministic() {
        let conn = conn("daily-local-date");
        let today = chrono::Local::now().date_naive();
        let c1 = super::get_daily_content_impl(&conn).unwrap();
        let c2 = super::get_daily_content_for_date_impl(&conn, today).unwrap();
        assert_eq!(
            c1, c2,
            "get_daily_content should use Local::now().date_naive()"
        );
        assert_eq!(c1.date, today.format("%Y-%m-%d").to_string());
    }

    #[test]
    fn get_daily_content_translation_follows_setting_and_fallback() {
        let conn = conn("daily-translation");
        let date = chrono::NaiveDate::from_ymd_opt(2026, 6, 15).unwrap();
        // default → Sahih
        let sahih = super::get_daily_content_for_date_impl(&conn, date).unwrap();
        assert!(!sahih.ayah.translation.is_empty());
        // override to Clear
        super::set_quran_translation_impl(&conn, rafiq_core::quran::QuranTranslation::Clear)
            .unwrap();
        let clear = super::get_daily_content_for_date_impl(&conn, date).unwrap();
        // override to Kemenag
        super::set_quran_translation_impl(&conn, rafiq_core::quran::QuranTranslation::Kemenag)
            .unwrap();
        let kemenag = super::get_daily_content_for_date_impl(&conn, date).unwrap();
        // At least one translation differs across variants (most ayahs differ)
        let all_same = sahih.ayah.translation == clear.ayah.translation
            && clear.ayah.translation == kemenag.ayah.translation;
        assert!(!all_same, "translations should vary across settings");
        // Same hadith id across translations (hadith not affected by quran_translation)
        assert_eq!(sahih.hadith.id, clear.hadith.id);
        assert_eq!(clear.hadith.id, kemenag.hadith.id);
        // Invalid setting → fallback to Sahih
        SettingsRepo::new(&conn)
            .set(super::QURAN_TRANSLATION_SETTING_KEY, "not-a-translation")
            .unwrap();
        let fallback = super::get_daily_content_for_date_impl(&conn, date).unwrap();
        assert_eq!(
            fallback.ayah.translation, sahih.ayah.translation,
            "invalid translation should fallback to Sahih"
        );
    }

    #[test]
    fn get_daily_content_deterministic_same_date_same_content() {
        let conn = conn("daily-deterministic");
        let date = chrono::NaiveDate::from_ymd_opt(2026, 3, 15).unwrap();
        let a = super::get_daily_content_for_date_impl(&conn, date).unwrap();
        let b = super::get_daily_content_for_date_impl(&conn, date).unwrap();
        assert_eq!(a, b);
    }

    // ── Prayer log commands ─────────────────────────────────────────────────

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

    // ── Recitation (audio recitation track) ──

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

    use std::path::Path;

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

    // ---- Hijri events: command surface (Phase 3) ----

    #[test]
    fn upcoming_hijri_events_on_leads_with_today_event() {
        let today = chrono::NaiveDate::from_ymd_opt(2026, 6, 16).unwrap();
        let up = super::get_upcoming_hijri_events_on(today, None).unwrap();
        assert_eq!(up.len(), 3, "default limit is 3");
        assert_eq!(up[0].id, "islamic_new_year");
        assert!(up[0].is_today);
        assert_eq!(up[0].gregorian_date, "2026-06-16");
        assert_eq!(up[0].hijri_year, 1448);
    }

    #[test]
    fn upcoming_hijri_events_impl_honors_limit() {
        let two = super::get_upcoming_hijri_events_impl(Some(2)).unwrap();
        assert_eq!(two.len(), 2);
        let none = super::get_upcoming_hijri_events_impl(Some(0)).unwrap();
        assert!(none.is_empty());
    }

    #[test]
    fn hijri_month_grid_flags_observance_days() {
        // Muharram 1448 hosts Islamic New Year (day 1) and Ashura (day 10).
        let grid = super::hijri_month_grid_impl(1448, 1).unwrap();
        let d1 = grid.days.iter().find(|d| d.hijri_day == 1).unwrap();
        assert_eq!(d1.event_id.as_deref(), Some("islamic_new_year"));
        let d10 = grid.days.iter().find(|d| d.hijri_day == 10).unwrap();
        assert_eq!(d10.event_id.as_deref(), Some("ashura"));
        let ordinary = grid.days.iter().find(|d| d.hijri_day == 5).unwrap();
        assert!(ordinary.event_id.is_none());
    }

    #[test]
    fn hijri_month_grid_ordinary_month_has_no_events() {
        // Safar has no bundled observances.
        let grid = super::hijri_month_grid_impl(1448, 2).unwrap();
        assert!(grid.days.iter().all(|d| d.event_id.is_none()));
    }

    #[test]
    fn hijri_month_grid_marks_qadr_estimated() {
        // Ramadan 1448: day 27 is Laylat al-Qadr (estimated), day 1 ordinary.
        let grid = super::hijri_month_grid_impl(1448, 9).unwrap();
        let d27 = grid.days.iter().find(|d| d.hijri_day == 27).unwrap();
        assert_eq!(d27.event_id.as_deref(), Some("laylat_al_qadr"));
        assert!(d27.event_estimated, "Qadr grid cell must be estimated");
        // Day 1 of Ramadan is itself the ramadan_begins observance.
        let d1 = grid.days.iter().find(|d| d.hijri_day == 1).unwrap();
        assert_eq!(d1.event_id.as_deref(), Some("ramadan_begins"));
        assert!(!d1.event_estimated);
        let d5 = grid.days.iter().find(|d| d.hijri_day == 5).unwrap();
        assert!(d5.event_id.is_none());
        assert!(!d5.event_estimated);
    }

    #[test]
    fn daily_content_command_includes_event_override_on_observance() {
        let conn = conn("daily-event");
        let event_day = chrono::NaiveDate::from_ymd_opt(2026, 6, 16).unwrap();
        let c = super::get_daily_content_for_date_impl(&conn, event_day).unwrap();
        let ev = c.event.expect("observance day must carry the override");
        assert_eq!(ev.event_id, "islamic_new_year");
        assert!(!ev.ayah.arabic.trim().is_empty());
        assert!(!ev.hadith.arabic.trim().is_empty());

        let adjacent = chrono::NaiveDate::from_ymd_opt(2026, 6, 17).unwrap();
        let adj = super::get_daily_content_for_date_impl(&conn, adjacent).unwrap();
        assert!(adj.event.is_none(), "ordinary days stay override-free");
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
