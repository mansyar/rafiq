//! Persisted prayer location commands.

use crate::commands::AppState;
use rafiq_core::city::{find_city_by_id, validate_coordinates, City};
use rafiq_core::storage::SettingsRepo;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use tauri::{Runtime, State};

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

/// Resolves a persisted `Location` to concrete coordinates + timezone and
/// applies the stored timezone preference (FR-4, FR-5).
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
    let Some(base) = resolve_stored_location_base_with_zone(conn, device_zone)? else {
        return Ok(None);
    };
    let preferences = rafiq_core::storage::load_prayer_preferences(conn)?;
    Ok(Some(rafiq_core::city::apply_timezone_preference(
        base,
        &preferences.timezone,
    )))
}

/// Base resolution without the stored timezone preference. Callers that need
/// the raw location/device zone (manual-device tests) use this.
// The effective resolver is the only production path today; this base variant
// is the documented seam for callers that must bypass the preference.
#[allow(dead_code)]
pub fn resolve_stored_location_base(
    conn: &Connection,
) -> Result<Option<rafiq_core::city::ResolvedLocation>, String> {
    resolve_stored_location_base_with_zone(conn, jiff::tz::TimeZone::system().iana_name())
}

/// [`resolve_stored_location_base`] with an injectable device zone.
pub fn resolve_stored_location_base_with_zone(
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

#[tauri::command]
pub fn get_location(state: State<'_, AppState>) -> Result<Option<Location>, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_location_impl(&conn)
}

/// Testable seam for [`set_location`]. `on_sync` runs after a successful
/// write with `AppState::conn` unlocked (FR-1 / FR-2).
pub(crate) fn set_location_with_sync(
    state: &AppState,
    location: Location,
    on_sync: impl FnOnce(),
) -> Result<(), String> {
    crate::commands::settings::mutate_then_sync(
        state,
        |conn| set_location_impl(conn, location),
        on_sync,
    )
}

#[tauri::command]
pub fn set_location<R: Runtime>(
    app: tauri::AppHandle<R>,
    state: State<'_, AppState>,
    location: Location,
) -> Result<(), String> {
    set_location_with_sync(&state, location, || {
        crate::scheduler::request_reschedule();
        crate::tray::runtime::refresh_once(&app);
    })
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

#[cfg(test)]
mod tests {
    use crate::commands::test_support::{conn, test_dir};
    use crate::commands::AppState;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::Mutex;

    fn state_with_db(name: &str) -> AppState {
        AppState {
            conn: Mutex::new(conn(name)),
            data_dir: test_dir(name),
        }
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
    fn manual_location_uses_injected_device_zone() {
        let conn = conn("cmd-loc-manual-zone");
        super::set_location_impl(&conn, super::Location::from_manual(-6.2, 106.8)).unwrap();

        let resolved =
            super::resolve_stored_location_base_with_zone(&conn, Some("America/New_York"))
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

        let first = super::resolve_stored_location_base_with_zone(&conn, Some("America/New_York"))
            .unwrap()
            .unwrap();
        let second = super::resolve_stored_location_base_with_zone(&conn, Some("Europe/London"))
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

    fn store_jakarta_location(conn: &rusqlite::Connection) {
        let jakarta_id = rafiq_core::city::all_cities()
            .iter()
            .find(|c| c.name == "Jakarta" && c.country == "Indonesia")
            .unwrap()
            .id
            .clone();
        super::set_location_impl(conn, super::Location::from_city(jakarta_id)).unwrap();
    }

    fn store_fixed_timezone(conn: &rusqlite::Connection, zone: &str) {
        rafiq_core::storage::save_prayer_preferences(
            conn,
            &rafiq_core::prayer::PrayerPreferences {
                timezone: rafiq_core::prayer::TimezonePreference::Fixed {
                    zone: zone.to_string(),
                },
                ..Default::default()
            },
        )
        .unwrap();
    }

    #[test]
    fn fixed_override_changes_effective_zone_and_preserves_location_zone() {
        use rafiq_core::city::TimezoneSource;

        let conn = conn("cmd-loc-override-effective");
        store_jakarta_location(&conn);
        store_fixed_timezone(&conn, "Europe/London");

        let resolved = super::resolve_stored_location(&conn).unwrap().unwrap();
        assert_eq!(resolved.timezone, "Europe/London");
        assert_eq!(resolved.timezone_source, TimezoneSource::Override);
        assert_eq!(resolved.location_timezone, "Asia/Jakarta");
        assert_eq!(resolved.location_timezone_source, TimezoneSource::City);
        assert!(!resolved.timezone_fallback);
    }

    #[test]
    fn invalid_fixed_zone_falls_back_to_location_zone() {
        use rafiq_core::city::TimezoneSource;

        let conn = conn("cmd-loc-override-invalid");
        store_jakarta_location(&conn);
        store_fixed_timezone(&conn, "Not/AZone");

        let resolved = super::resolve_stored_location(&conn).unwrap().unwrap();
        assert_eq!(resolved.timezone, "Asia/Jakarta");
        assert_eq!(resolved.timezone_source, TimezoneSource::City);
        assert_eq!(resolved.location_timezone, "Asia/Jakarta");
        assert!(resolved.timezone_fallback);
    }

    #[test]
    fn resolved_location_serializes_timezone_fields() {
        let conn = conn("cmd-loc-override-json");
        store_jakarta_location(&conn);
        store_fixed_timezone(&conn, "Europe/London");

        let resolved = super::resolve_stored_location(&conn).unwrap().unwrap();
        let json = serde_json::to_value(&resolved).unwrap();

        assert_eq!(json["location_timezone"], "Asia/Jakarta");
        assert_eq!(json["location_timezone_source"], "city");
        assert_eq!(json["timezone_fallback"], false);
        assert_eq!(json["timezone_source"], "override");
        assert_eq!(json["timezone"], "Europe/London");
    }

    #[test]
    fn set_location_sync_hook_runs_with_conn_unlocked() {
        let state = state_with_db("cmd-loc-sync-ok");
        let calls = AtomicUsize::new(0);
        let location = super::Location::from_manual(-6.2, 106.8);
        super::set_location_with_sync(&state, location.clone(), || {
            assert!(
                state.conn.try_lock().is_ok(),
                "sync hook must run after the conn guard is dropped"
            );
            calls.fetch_add(1, Ordering::SeqCst);
        })
        .unwrap();

        assert_eq!(calls.load(Ordering::SeqCst), 1);
        assert_eq!(
            super::get_location_impl(&state.conn.lock().unwrap()).unwrap(),
            Some(location)
        );
    }

    #[test]
    fn failed_location_write_does_not_sync() {
        let state = state_with_db("cmd-loc-sync-fail");
        let mut called = false;
        let error = super::set_location_with_sync(
            &state,
            super::Location::from_city("not-a-real-city"),
            || called = true,
        )
        .unwrap_err();
        assert!(error.contains("not found"), "unexpected error: {error}");
        assert!(!called, "failed writes must not trigger the sync hook");
    }
}
