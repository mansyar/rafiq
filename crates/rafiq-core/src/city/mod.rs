use serde::{Deserialize, Serialize};
#[cfg(any(test, debug_assertions))]
use std::path::Path;
use std::sync::{Arc, RwLock};

#[cfg(any(test, debug_assertions))]
use crate::packs::verify_pack;
use crate::prayer::preferences::TimezonePreference;

/// City entry bundled in `src-tauri/assets/cities.json`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct City {
    pub id: String,
    pub name: String,
    pub country: String,
    pub country_code: String,
    pub latitude: f64,
    pub longitude: f64,
    pub timezone: String,
}

static CITIES: RwLock<Option<Arc<[City]>>> = RwLock::new(None);

/// Workspace/dev fallback: load the committed, signed baseline pack from
/// the development workspace layout. Test and debug builds only —
/// production builds must never resolve that path, and production seeds
/// the store through `PackManager` from bundled resources instead.
#[cfg(any(test, debug_assertions))]
fn load_bundled_cities() -> Arc<[City]> {
    let packs_dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../src-tauri/assets/packs");
    let bytes = std::fs::read(packs_dir.join("cities.rafiqpack"))
        .expect("committed cities.rafiqpack baseline must be readable");
    let verified = verify_pack(&bytes).expect("committed cities.rafiqpack must verify");
    cities_from_payload(&verified.payload).expect("verified cities payload must parse")
}

/// Live city store. Returns a cheap `Arc` clone so callers keep a consistent
/// snapshot even while a pack install swaps the underlying data.
pub fn all_cities() -> Arc<[City]> {
    {
        let guard = CITIES.read().unwrap();
        if let Some(cities) = guard.as_ref() {
            return Arc::clone(cities);
        }
    }
    #[cfg(any(test, debug_assertions))]
    {
        let mut guard = CITIES.write().unwrap();
        Arc::clone(guard.get_or_insert_with(load_bundled_cities))
    }
    #[cfg(not(any(test, debug_assertions)))]
    {
        // Production: `PackManager` seeds the store from bundled resources
        // at startup, and `reload_cities` overwrites unconditionally. Until
        // seeding has run, return an empty snapshot without caching it, so
        // no workspace path is touched and a later seeding load is observed.
        Arc::from(Vec::<City>::new().into_boxed_slice())
    }
}

/// Replace the live store after a pack install, rollback or reset.
pub fn reload_cities(cities: Arc<[City]>) {
    *CITIES.write().unwrap() = Some(cities);
}

/// Parse an already-verified pack payload into the live store's data shape.
pub(crate) fn cities_from_payload(payload: &[u8]) -> Result<Arc<[City]>, serde_json::Error> {
    let cities: Vec<City> = serde_json::from_slice(payload)?;
    Ok(Arc::from(cities.into_boxed_slice()))
}

/// Return a cloned vec (convenience for callers that need ownership).
pub fn load_cities() -> Vec<City> {
    all_cities().to_vec()
}

/// Validate coordinate ranges — shared with commands validation.
pub fn validate_coordinates(latitude: f64, longitude: f64) -> Result<(), String> {
    if !latitude.is_finite() || !longitude.is_finite() {
        return Err("coordinates must be finite numbers".to_string());
    }
    if !(-90.0..=90.0).contains(&latitude) {
        return Err(format!("latitude {latitude} out of range -90..90"));
    }
    if !(-180.0..=180.0).contains(&longitude) {
        return Err(format!("longitude {longitude} out of range -180..180"));
    }
    Ok(())
}

/// Parse a coordinate string (e.g., from manual lat/long input) with friendly errors.
pub fn parse_coordinate(s: &str) -> Result<f64, String> {
    let trimmed = s.trim();
    if trimmed.is_empty() {
        return Err("coordinate must be a number".to_string());
    }
    trimmed
        .parse::<f64>()
        .map_err(|_| format!("coordinate '{trimmed}' must be a number"))
        .and_then(|v| {
            if !v.is_finite() {
                Err(format!("coordinate '{trimmed}' must be a finite number"))
            } else {
                Ok(v)
            }
        })
}

/// Search cities by name/country substring, case-insensitive, ranked, capped at `limit`.
pub fn search_cities(query: &str, limit: usize) -> Vec<City> {
    if limit == 0 {
        return Vec::new();
    }
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Vec::new();
    }
    let q = trimmed.to_lowercase();
    // score: lower is better
    // 0 = name exact, 1 = name prefix, 2 = name contains,
    // 3 = country exact, 4 = country prefix, 5 = country contains,
    // 6 = country_code exact
    let mut scored: Vec<(i32, usize, &City)> = Vec::new();
    let cities = all_cities();
    for city in cities.iter() {
        let name_lower = city.name.to_lowercase();
        let country_lower = city.country.to_lowercase();
        let cc_lower = city.country_code.to_lowercase();
        let score = if name_lower == q {
            Some(0)
        } else if name_lower.starts_with(&q) {
            Some(1)
        } else if name_lower.contains(&q) {
            Some(2)
        } else if country_lower == q {
            Some(3)
        } else if country_lower.starts_with(&q) {
            Some(4)
        } else if country_lower.contains(&q) {
            Some(5)
        } else if cc_lower == q {
            Some(6)
        } else {
            None
        };
        if let Some(s) = score {
            scored.push((s, city.name.len(), city));
        }
    }
    scored.sort_by(|a, b| {
        a.0.cmp(&b.0)
            .then_with(|| a.1.cmp(&b.1))
            .then_with(|| a.2.name.cmp(&b.2.name))
            .then_with(|| a.2.id.cmp(&b.2.id))
    });
    scored
        .into_iter()
        .take(limit)
        .map(|(_, _, c)| c.clone())
        .collect()
}

/// Find a city by its unique `id`.
pub fn find_city_by_id(city_id: &str) -> Option<City> {
    let trimmed = city_id.trim();
    if trimmed.is_empty() {
        return None;
    }
    all_cities().iter().find(|c| c.id == trimmed).cloned()
}

/// Where the resolved `timezone` came from.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TimezoneSource {
    /// The city's own IANA identifier.
    City,
    /// The device IANA zone, used for manual coordinates.
    ManualDevice,
    /// Explicit UTC fallback when no valid zone is available.
    UtcFallback,
    /// A user-selected fixed zone overriding the location zone.
    Override,
}

/// Result of `resolve_location` — either a city-backed or manual coordinate.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ResolvedLocation {
    pub city: Option<City>,
    pub latitude: f64,
    pub longitude: f64,
    /// Effective IANA timezone identifier (the location zone unless overridden).
    pub timezone: String,
    /// The location's own IANA timezone, untouched by user preferences.
    pub location_timezone: String,
    /// Provenance of `timezone`, so callers can label a device zone honestly.
    pub timezone_source: TimezoneSource,
    /// Base provenance of `location_timezone`, restored when an override is removed.
    pub location_timezone_source: TimezoneSource,
    /// True when a fixed override was invalid and the location zone was restored.
    pub timezone_fallback: bool,
}

/// Resolve a location: `city_id` → city coordinates, or manual `latitude`/`longitude` fallback.
/// `manual_timezone` is the device IANA zone injected by the caller; core never reads the
/// OS zone so results stay deterministic in tests. Invalid or absent zones fall back to UTC.
/// Returns friendly errors for missing/invalid inputs.
pub fn resolve_location(
    city_id: Option<&str>,
    latitude: Option<f64>,
    longitude: Option<f64>,
    manual_timezone: Option<&str>,
) -> Result<ResolvedLocation, String> {
    if let Some(cid) = city_id {
        let trimmed = cid.trim();
        if !trimmed.is_empty() {
            if let Some(city) = find_city_by_id(trimmed) {
                let (base_zone, base_source) = if jiff::tz::TimeZone::get(&city.timezone).is_ok() {
                    (city.timezone.clone(), TimezoneSource::City)
                } else {
                    ("UTC".to_string(), TimezoneSource::UtcFallback)
                };
                return Ok(ResolvedLocation {
                    latitude: city.latitude,
                    longitude: city.longitude,
                    timezone: base_zone.clone(),
                    location_timezone: base_zone,
                    timezone_source: base_source,
                    location_timezone_source: base_source,
                    timezone_fallback: false,
                    city: Some(city),
                });
            } else {
                return Err(format!("city not found: {trimmed}"));
            }
        }
    }
    match (latitude, longitude) {
        (Some(lat), Some(lon)) => {
            validate_coordinates(lat, lon)?;
            let (base_zone, base_source) = match manual_timezone {
                Some(zone) if jiff::tz::TimeZone::get(zone).is_ok() => {
                    (zone.to_string(), TimezoneSource::ManualDevice)
                }
                _ => ("UTC".to_string(), TimezoneSource::UtcFallback),
            };
            Ok(ResolvedLocation {
                city: None,
                latitude: lat,
                longitude: lon,
                timezone: base_zone.clone(),
                location_timezone: base_zone,
                timezone_source: base_source,
                location_timezone_source: base_source,
                timezone_fallback: false,
            })
        }
        (None, None) => Err("no location provided: set city_id or manual coordinates".to_string()),
        _ => Err("both latitude and longitude are required for manual location".to_string()),
    }
}

/// Applies a user timezone preference to an already resolved location.
///
/// The location's own zone (`location_timezone`) is never changed. `Location`
/// restores it with its original provenance; a valid fixed zone overrides the
/// effective zone with [`TimezoneSource::Override`]; an invalid or empty fixed
/// zone also restores the location zone, but sets `timezone_fallback` so callers
/// can explain the failure honestly.
pub fn apply_timezone_preference(
    mut resolved: ResolvedLocation,
    preference: &TimezonePreference,
) -> ResolvedLocation {
    match preference {
        TimezonePreference::Location => {
            resolved.timezone = resolved.location_timezone.clone();
            resolved.timezone_source = resolved.location_timezone_source;
            resolved.timezone_fallback = false;
        }
        TimezonePreference::Fixed { .. } => match preference.valid_zone() {
            Some(zone) => {
                resolved.timezone = zone.to_string();
                resolved.timezone_source = TimezoneSource::Override;
                resolved.timezone_fallback = false;
            }
            None => {
                resolved.timezone = resolved.location_timezone.clone();
                resolved.timezone_source = resolved.location_timezone_source;
                resolved.timezone_fallback = true;
            }
        },
    }
    resolved
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn dataset_loads_and_has_at_least_3000_entries() {
        let cities = all_cities();
        assert!(
            cities.len() >= 3000,
            "expected >=3000 cities, got {}",
            cities.len()
        );
    }

    #[test]
    fn dataset_required_fields_present_and_coordinates_in_range() {
        let cities = all_cities();
        for city in cities.iter() {
            assert!(!city.id.trim().is_empty(), "empty id for {:?}", city);
            assert!(
                !city.name.trim().is_empty(),
                "empty name for id {}",
                city.id
            );
            assert!(
                !city.country.trim().is_empty(),
                "empty country for id {}",
                city.id
            );
            assert!(
                !city.country_code.trim().is_empty(),
                "empty country_code for id {}",
                city.id
            );
            assert!(
                !city.timezone.trim().is_empty(),
                "empty timezone for id {}",
                city.id
            );
            assert!(
                (-90.0..=90.0).contains(&city.latitude),
                "latitude out of range for {}: {}",
                city.id,
                city.latitude
            );
            assert!(
                (-180.0..=180.0).contains(&city.longitude),
                "longitude out of range for {}: {}",
                city.id,
                city.longitude
            );
            assert!(
                city.latitude.is_finite() && city.longitude.is_finite(),
                "non-finite coordinates for {}",
                city.id
            );
        }
    }

    #[test]
    fn dataset_unique_city_ids() {
        let cities = all_cities();
        let mut seen = HashSet::new();
        for city in cities.iter() {
            assert!(
                seen.insert(&city.id),
                "duplicate city id found: {}",
                city.id
            );
        }
    }

    #[test]
    fn validate_coordinates_accepts_valid_and_rejects_invalid() {
        assert!(validate_coordinates(-6.2088, 106.8456).is_ok());
        assert!(validate_coordinates(0.0, 0.0).is_ok());
        assert!(validate_coordinates(90.0, 180.0).is_ok());
        assert!(validate_coordinates(-90.0, -180.0).is_ok());
        assert!(validate_coordinates(91.0, 0.0).is_err());
        assert!(validate_coordinates(0.0, 181.0).is_err());
        assert!(validate_coordinates(f64::NAN, 0.0).is_err());
        assert!(validate_coordinates(f64::INFINITY, 0.0).is_err());
    }

    // ── 2.2 Red phase: search, parse, resolution ──────────────────────────

    #[test]
    fn search_returns_jakarta_for_jakarta_query() {
        let results = search_cities("Jakarta", 5);
        assert!(
            !results.is_empty(),
            "expected at least one result for 'Jakarta'"
        );
        assert!(
            results
                .iter()
                .any(|c| c.name == "Jakarta" && c.country == "Indonesia"),
            "expected Jakarta, Indonesia in results: got {:?}",
            results.iter().map(|c| &c.name).collect::<Vec<_>>()
        );
    }

    #[test]
    fn search_is_case_insensitive() {
        let lower = search_cities("jakarta", 5);
        let upper = search_cities("JAKARTA", 5);
        assert_eq!(
            lower.len(),
            upper.len(),
            "case-insensitive search should return same count"
        );
        assert!(!lower.is_empty(), "lower-case query should return results");
    }

    #[test]
    fn search_ranking_prefix_first() {
        let results = search_cities("jak", 5);
        assert!(!results.is_empty(), "expected results for 'jak'");
        // Jakarta should rank first for prefix "jak" over e.g., "Banjarmasin Jakarta"?
        assert_eq!(
            results[0].name, "Jakarta",
            "expected Jakarta first for prefix 'jak', got {:?}",
            results[0]
        );
    }

    #[test]
    fn search_by_country_substring_returns_indonesian_cities() {
        let results = search_cities("Indonesia", 10);
        assert_eq!(results.len(), 10, "expected 10 results for limit 10");
        for city in &results {
            assert_eq!(
                city.country, "Indonesia",
                "expected Indonesian city, got {:?}",
                city
            );
        }
    }

    #[test]
    fn search_empty_query_returns_empty() {
        assert!(search_cities("", 5).is_empty());
        assert!(search_cities("   ", 5).is_empty());
    }

    #[test]
    fn search_not_found_returns_empty() {
        assert!(search_cities("xyznotfound123", 5).is_empty());
    }

    #[test]
    fn search_respects_limit() {
        let results = search_cities("a", 5);
        assert_eq!(results.len(), 5, "expected exactly 5 results for limit 5");
        let results2 = search_cities("a", 2);
        assert_eq!(results2.len(), 2);
    }

    #[test]
    fn find_city_by_id_returns_correct_city() {
        // pick a known Jakarta id dynamically
        let cities = all_cities();
        let jakarta = cities
            .iter()
            .find(|c| c.name == "Jakarta" && c.country == "Indonesia")
            .expect("Jakarta must exist in dataset");
        let found = find_city_by_id(&jakarta.id);
        assert!(found.is_some(), "expected to find Jakarta by id");
        assert_eq!(found.unwrap().id, jakarta.id);
    }

    #[test]
    fn find_city_by_id_returns_none_for_unknown() {
        assert!(find_city_by_id("non-existent-id-99999").is_none());
    }

    #[test]
    fn parse_coordinate_valid() {
        assert_eq!(parse_coordinate("-6.2088").unwrap(), -6.2088);
        assert_eq!(parse_coordinate("106.8456").unwrap(), 106.8456);
        assert_eq!(parse_coordinate(" 0 ").unwrap(), 0.0);
    }

    #[test]
    fn parse_coordinate_invalid_returns_friendly_error() {
        let err = parse_coordinate("abc").unwrap_err();
        assert!(
            err.to_lowercase().contains("number") || err.to_lowercase().contains("parse"),
            "expected friendly parse error, got: {err}"
        );
        let err2 = parse_coordinate("").unwrap_err();
        assert!(!err2.is_empty());
    }

    #[test]
    fn resolve_location_city_id_valid() {
        let cities = all_cities();
        let jakarta = cities
            .iter()
            .find(|c| c.name == "Jakarta" && c.country == "Indonesia")
            .unwrap();
        let resolved =
            resolve_location(Some(&jakarta.id), None, None, None).expect("should resolve Jakarta");
        assert_eq!(resolved.latitude, jakarta.latitude);
        assert_eq!(resolved.longitude, jakarta.longitude);
        assert!(resolved.city.is_some());
        assert_eq!(resolved.city.unwrap().id, jakarta.id);
    }

    #[test]
    fn resolve_location_city_uses_city_timezone_and_source() {
        let cities = all_cities();
        let jakarta = cities
            .iter()
            .find(|c| c.name == "Jakarta" && c.country == "Indonesia")
            .unwrap();
        let resolved = resolve_location(Some(&jakarta.id), None, None, Some("Not/AZone"))
            .expect("should resolve Jakarta");
        assert_eq!(resolved.timezone, "Asia/Jakarta");
        assert_eq!(resolved.timezone_source, TimezoneSource::City);
    }

    #[test]
    fn resolve_location_city_id_invalid_returns_error() {
        let err = resolve_location(Some("does-not-exist-123"), None, None, None).unwrap_err();
        assert!(
            err.to_lowercase().contains("not found") || err.to_lowercase().contains("city"),
            "expected city not found error, got: {err}"
        );
    }

    #[test]
    fn resolve_location_manual_valid_with_device_zone() {
        let resolved = resolve_location(None, Some(-6.2), Some(106.8), Some("Asia/Jakarta"))
            .expect("manual should resolve");
        assert_eq!(resolved.latitude, -6.2);
        assert_eq!(resolved.longitude, 106.8);
        assert!(resolved.city.is_none());
        assert_eq!(resolved.timezone, "Asia/Jakarta");
        assert_eq!(resolved.timezone_source, TimezoneSource::ManualDevice);
    }

    #[test]
    fn resolve_location_manual_without_zone_falls_back_to_utc() {
        let resolved =
            resolve_location(None, Some(-6.2), Some(106.8), None).expect("manual should resolve");
        assert_eq!(resolved.timezone, "UTC");
        assert_eq!(resolved.timezone_source, TimezoneSource::UtcFallback);
    }

    #[test]
    fn resolve_location_manual_with_invalid_zone_falls_back_to_utc() {
        let resolved = resolve_location(None, Some(-6.2), Some(106.8), Some("Not/AZone"))
            .expect("manual should resolve");
        assert_eq!(resolved.timezone, "UTC");
        assert_eq!(resolved.timezone_source, TimezoneSource::UtcFallback);
    }

    #[test]
    fn resolve_location_manual_invalid_rejected() {
        assert!(resolve_location(None, Some(91.0), Some(0.0), None).is_err());
        assert!(resolve_location(None, Some(0.0), Some(200.0), None).is_err());
    }

    #[test]
    fn resolve_location_no_input_returns_error() {
        let err = resolve_location(None, None, None, None).unwrap_err();
        assert!(!err.is_empty());
    }

    #[test]
    fn resolve_location_city_takes_precedence_over_manual() {
        let cities = all_cities();
        let jakarta = cities
            .iter()
            .find(|c| c.name == "Jakarta" && c.country == "Indonesia")
            .unwrap();
        let resolved = resolve_location(Some(&jakarta.id), Some(0.0), Some(0.0), Some("UTC"))
            .expect("city should take precedence");
        assert_eq!(resolved.latitude, jakarta.latitude);
        assert_eq!(resolved.longitude, jakarta.longitude);
        assert_eq!(resolved.timezone, "Asia/Jakarta");
        assert_eq!(resolved.timezone_source, TimezoneSource::City);
    }

    #[test]
    fn city_base_sets_location_timezone_and_source() {
        let cities = all_cities();
        let jakarta = cities
            .iter()
            .find(|c| c.name == "Jakarta" && c.country == "Indonesia")
            .unwrap();
        let resolved = resolve_location(Some(&jakarta.id), None, None, None).unwrap();
        assert_eq!(resolved.timezone, "Asia/Jakarta");
        assert_eq!(resolved.location_timezone, "Asia/Jakarta");
        assert_eq!(resolved.timezone_source, TimezoneSource::City);
        assert_eq!(resolved.location_timezone_source, TimezoneSource::City);
        assert!(!resolved.timezone_fallback);
    }

    #[test]
    fn manual_device_base_sets_location_timezone_and_source() {
        let resolved = resolve_location(None, Some(-6.2), Some(106.8), Some("Asia/Jakarta"))
            .expect("manual should resolve");
        assert_eq!(resolved.timezone, "Asia/Jakarta");
        assert_eq!(resolved.location_timezone, "Asia/Jakarta");
        assert_eq!(resolved.timezone_source, TimezoneSource::ManualDevice);
        assert_eq!(
            resolved.location_timezone_source,
            TimezoneSource::ManualDevice
        );
        assert!(!resolved.timezone_fallback);
    }

    #[test]
    fn utc_fallback_base_sets_location_timezone_and_source() {
        let resolved =
            resolve_location(None, Some(-6.2), Some(106.8), None).expect("manual should resolve");
        assert_eq!(resolved.timezone, "UTC");
        assert_eq!(resolved.location_timezone, "UTC");
        assert_eq!(resolved.timezone_source, TimezoneSource::UtcFallback);
        assert_eq!(
            resolved.location_timezone_source,
            TimezoneSource::UtcFallback
        );
        assert!(!resolved.timezone_fallback);
    }

    #[test]
    fn valid_fixed_override_uses_trimmed_zone_and_override_source() {
        let base = resolve_location(None, Some(-6.2), Some(106.8), Some("Asia/Jakarta")).unwrap();
        let overridden = apply_timezone_preference(
            base,
            &TimezonePreference::Fixed {
                zone: "  Europe/London  ".to_string(),
            },
        );
        assert_eq!(overridden.timezone, "Europe/London");
        assert_eq!(overridden.location_timezone, "Asia/Jakarta");
        assert_eq!(overridden.timezone_source, TimezoneSource::Override);
        assert_eq!(
            overridden.location_timezone_source,
            TimezoneSource::ManualDevice
        );
        assert!(!overridden.timezone_fallback);
    }

    #[test]
    fn invalid_fixed_override_keeps_base_zone_and_flags_fallback() {
        let base = resolve_location(None, Some(-6.2), Some(106.8), Some("Asia/Jakarta")).unwrap();
        let overridden = apply_timezone_preference(
            base,
            &TimezonePreference::Fixed {
                zone: "Mars/Olympus".to_string(),
            },
        );
        assert_eq!(overridden.timezone, "Asia/Jakarta");
        assert_eq!(overridden.location_timezone, "Asia/Jakarta");
        assert_eq!(overridden.timezone_source, TimezoneSource::ManualDevice);
        assert!(overridden.timezone_fallback);
    }

    #[test]
    fn empty_fixed_override_keeps_base_zone_and_flags_fallback() {
        let base = resolve_location(None, Some(-6.2), Some(106.8), Some("Asia/Jakarta")).unwrap();
        let overridden = apply_timezone_preference(
            base,
            &TimezonePreference::Fixed {
                zone: "   ".to_string(),
            },
        );
        assert_eq!(overridden.timezone, "Asia/Jakarta");
        assert_eq!(overridden.location_timezone, "Asia/Jakarta");
        assert_eq!(overridden.timezone_source, TimezoneSource::ManualDevice);
        assert!(overridden.timezone_fallback);
    }

    #[test]
    fn location_preference_restores_base_zone_after_override() {
        let cities = all_cities();
        let jakarta = cities
            .iter()
            .find(|c| c.name == "Jakarta" && c.country == "Indonesia")
            .unwrap();
        let base = resolve_location(Some(&jakarta.id), None, None, None).unwrap();
        let overridden = apply_timezone_preference(
            base,
            &TimezonePreference::Fixed {
                zone: "Europe/London".to_string(),
            },
        );
        let restored = apply_timezone_preference(overridden, &TimezonePreference::Location);
        assert_eq!(restored.timezone, "Asia/Jakarta");
        assert_eq!(restored.location_timezone, "Asia/Jakarta");
        assert_eq!(restored.timezone_source, TimezoneSource::City);
        assert_eq!(restored.location_timezone_source, TimezoneSource::City);
        assert!(!restored.timezone_fallback);
    }

    #[test]
    fn timezone_preference_preserves_location_zone_across_dst_transition() {
        let base = resolve_location(
            None,
            Some(40.7128),
            Some(-74.0060),
            Some("America/New_York"),
        )
        .expect("manual should resolve");
        assert_eq!(base.location_timezone, "America/New_York");

        let overridden = apply_timezone_preference(
            base,
            &TimezonePreference::Fixed {
                zone: "Asia/Jakarta".to_string(),
            },
        );
        assert_eq!(overridden.location_timezone, "America/New_York");

        let restored = apply_timezone_preference(overridden, &TimezonePreference::Location);
        assert_eq!(restored.location_timezone, "America/New_York");
        assert_eq!(restored.timezone, "America/New_York");
        assert_eq!(restored.timezone_source, TimezoneSource::ManualDevice);
        assert!(!restored.timezone_fallback);

        // 2024-03-10 is the US spring-forward date: 01:00 EST becomes 03:00 EDT.
        let zone = jiff::tz::TimeZone::get("America/New_York").unwrap();
        let before: jiff::Timestamp = "2024-03-10T06:00:00Z".parse().unwrap();
        let after: jiff::Timestamp = "2024-03-10T07:30:00Z".parse().unwrap();
        assert_ne!(
            zone.to_offset(before).seconds(),
            zone.to_offset(after).seconds(),
            "America/New_York must cross a DST boundary on 2024-03-10"
        );
    }

    #[test]
    fn timezone_source_serializes_as_snake_case() {
        let value = |source| serde_json::to_value(source).unwrap();
        assert_eq!(value(TimezoneSource::City), serde_json::json!("city"));
        assert_eq!(
            value(TimezoneSource::ManualDevice),
            serde_json::json!("manual_device")
        );
        assert_eq!(
            value(TimezoneSource::UtcFallback),
            serde_json::json!("utc_fallback")
        );
        assert_eq!(
            value(TimezoneSource::Override),
            serde_json::json!("override")
        );
    }

    #[test]
    fn resolved_location_serializes_timezone_source() {
        let resolved = resolve_location(None, Some(-6.2), Some(106.8), Some("Asia/Jakarta"))
            .expect("manual should resolve");
        let json = serde_json::to_value(&resolved).unwrap();
        assert_eq!(json["timezone"], serde_json::json!("Asia/Jakarta"));
        assert_eq!(json["timezone_source"], serde_json::json!("manual_device"));
    }

    /// Architecture guard: the workspace fallback in the cities load path
    /// must stay test/debug-only (mirrors the Quran guard). Scans this
    /// module's non-test source with whitespace removed.
    #[test]
    fn workspace_fallback_is_test_or_debug_only() {
        let source = include_str!("mod.rs");
        let production = source
            .split("#[cfg(test)]")
            .next()
            .expect("module must have a cfg(test) section");
        let stripped: String = production.chars().filter(|c| !c.is_whitespace()).collect();

        let gate = "#[cfg(any(test,debug_assertions))]";
        let load_idx = stripped
            .find("fnload_bundled_cities")
            .expect("fallback loader definition must exist");
        let gate_idx = stripped[..load_idx]
            .rfind(gate)
            .expect("fallback loader must be cfg(test/debug)-gated");
        assert!(
            !stripped[gate_idx + gate.len()..load_idx].contains("fn"),
            "test/debug gate must apply to the loader itself, not an earlier item"
        );

        let all_idx = stripped
            .find("pubfnall_cities")
            .expect("live-store accessor definition must exist");
        assert!(load_idx < all_idx);

        // Every workspace-path lookup sits inside the gated loader, i.e.
        // before the accessor that production builds compile.
        let needle = concat!("CARGO", "_MANIFEST_DIR");
        let mut found = false;
        for (idx, _) in stripped.match_indices(needle) {
            assert!(
                idx > load_idx && idx < all_idx,
                "workspace fallback lookup outside the gated loader at {idx}"
            );
            found = true;
        }
        assert!(
            found,
            "workspace fallback lookup must exist inside the gated loader"
        );

        // The production accessor branch is the cfg'd-out counterpart.
        assert!(
            stripped[all_idx..].contains("#[cfg(not(any(test,debug_assertions)))]"),
            "production accessor path must be cfg(test/debug)-excluded"
        );
    }
}
