//! User prayer preferences: toggles, volume, timezone, and high-latitude rule.
//!
//! Preferences are persisted as one versioned JSON value under the
//! `prayer_preferences` settings key. Parsing is deliberately per-field
//! tolerant: a malformed field never discards valid siblings or prevents the
//! application from starting.

use adhan::HighLatitudeRule as AdhanHighLatitudeRule;
use jiff::tz::TimeZone;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::log::Prayer;

/// Version written by this build. Future versions are read field-by-field and
/// normalized back to this version on the next save.
pub const PREFERENCES_VERSION: u32 = 1;

/// Default playback volume (percent).
pub const DEFAULT_VOLUME: u8 = 100;

/// The five daily prayers and whether their adhaan is enabled.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PrayerToggles {
    /// Fajr adhaan enabled.
    pub fajr: bool,
    /// Dhuhr adhaan enabled.
    pub dhuhr: bool,
    /// Asr adhaan enabled.
    pub asr: bool,
    /// Maghrib adhaan enabled.
    pub maghrib: bool,
    /// Isha adhaan enabled.
    pub isha: bool,
}

impl Default for PrayerToggles {
    fn default() -> Self {
        Self {
            fajr: true,
            dhuhr: true,
            asr: true,
            maghrib: true,
            isha: true,
        }
    }
}

impl PrayerToggles {
    /// Returns whether `prayer` is enabled.
    pub fn get(&self, prayer: Prayer) -> bool {
        match prayer {
            Prayer::Fajr => self.fajr,
            Prayer::Dhuhr => self.dhuhr,
            Prayer::Asr => self.asr,
            Prayer::Maghrib => self.maghrib,
            Prayer::Isha => self.isha,
        }
    }

    /// Enables or disables `prayer`.
    pub fn set(&mut self, prayer: Prayer, enabled: bool) {
        match prayer {
            Prayer::Fajr => self.fajr = enabled,
            Prayer::Dhuhr => self.dhuhr = enabled,
            Prayer::Asr => self.asr = enabled,
            Prayer::Maghrib => self.maghrib = enabled,
            Prayer::Isha => self.isha = enabled,
        }
    }

    fn from_value(value: &Value) -> Self {
        let mut toggles = Self::default();
        let Some(object) = value.as_object() else {
            return toggles;
        };

        for (key, value) in object {
            let enabled = value.as_bool().unwrap_or(true);
            match key.to_ascii_lowercase().as_str() {
                "fajr" => toggles.fajr = enabled,
                "dhuhr" => toggles.dhuhr = enabled,
                "asr" => toggles.asr = enabled,
                "maghrib" => toggles.maghrib = enabled,
                "isha" => toggles.isha = enabled,
                _ => {}
            }
        }

        toggles
    }
}

/// Where prayer times are expressed for display.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "mode", rename_all = "snake_case")]
pub enum TimezonePreference {
    /// Follow the resolved location's timezone (the default).
    #[default]
    Location,
    /// Use a fixed IANA timezone name.
    Fixed {
        /// IANA timezone name, preserved verbatim (trimmed) even when invalid.
        zone: String,
    },
}

impl TimezonePreference {
    /// The valid fixed IANA zone, or `None` for `Location` and invalid zones.
    pub fn valid_zone(&self) -> Option<&str> {
        match self {
            Self::Fixed { zone } if is_valid_zone(zone) => Some(zone.trim()),
            _ => None,
        }
    }

    fn from_value(value: &Value) -> Self {
        match value {
            // Legacy tolerance: a bare string is treated as a fixed zone.
            Value::String(zone) => Self::Fixed {
                zone: zone.trim().to_string(),
            },
            Value::Object(object) => {
                let mode = object
                    .get("mode")
                    .and_then(Value::as_str)
                    .unwrap_or_default();
                if mode.eq_ignore_ascii_case("fixed") {
                    match object.get("zone").and_then(Value::as_str) {
                        Some(zone) => Self::Fixed {
                            zone: zone.trim().to_string(),
                        },
                        None => Self::Location,
                    }
                } else {
                    Self::Location
                }
            }
            _ => Self::Location,
        }
    }
}

/// High-latitude rule passed to the prayer calculator.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HighLatitudeRule {
    /// Middle of the night (the default).
    #[default]
    MiddleOfTheNight,
    /// One seventh of the night.
    SeventhOfTheNight,
    /// Twilight angle.
    TwilightAngle,
}

impl HighLatitudeRule {
    fn parse(value: &str) -> Option<Self> {
        match value {
            "middle_of_the_night" => Some(Self::MiddleOfTheNight),
            "seventh_of_the_night" => Some(Self::SeventhOfTheNight),
            "twilight_angle" => Some(Self::TwilightAngle),
            _ => None,
        }
    }
}

impl From<HighLatitudeRule> for AdhanHighLatitudeRule {
    fn from(rule: HighLatitudeRule) -> Self {
        match rule {
            HighLatitudeRule::MiddleOfTheNight => AdhanHighLatitudeRule::MiddleOfTheNight,
            HighLatitudeRule::SeventhOfTheNight => AdhanHighLatitudeRule::SeventhOfTheNight,
            HighLatitudeRule::TwilightAngle => AdhanHighLatitudeRule::TwilightAngle,
        }
    }
}

/// Complete prayer preference set persisted under `prayer_preferences`.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct PrayerPreferences {
    /// Persistence schema version.
    pub version: u32,
    /// Per-prayer adhaan toggles.
    pub prayers: PrayerToggles,
    /// Playback volume in percent, always persisted in `0..=100`.
    pub volume: u8,
    /// Display timezone preference.
    pub timezone: TimezonePreference,
    /// High-latitude calculation rule.
    pub high_latitude_rule: HighLatitudeRule,
}

impl Default for PrayerPreferences {
    fn default() -> Self {
        Self {
            version: PREFERENCES_VERSION,
            prayers: PrayerToggles::default(),
            volume: DEFAULT_VOLUME,
            timezone: TimezonePreference::default(),
            high_latitude_rule: HighLatitudeRule::default(),
        }
    }
}

impl PrayerPreferences {
    /// Parses stored JSON, falling back per field. This never fails: missing,
    /// empty, malformed, or non-object input yields defaults.
    pub fn from_json(raw: Option<&str>) -> Self {
        let Some(raw) = raw else {
            return Self::default();
        };
        let raw = raw.trim();
        if raw.is_empty() {
            return Self::default();
        }

        let Ok(value) = serde_json::from_str::<Value>(raw) else {
            return Self::default();
        };
        let Some(object) = value.as_object() else {
            return Self::default();
        };

        Self {
            version: PREFERENCES_VERSION,
            prayers: object
                .get("prayers")
                .map(PrayerToggles::from_value)
                .unwrap_or_default(),
            volume: object
                .get("volume")
                .map(parse_volume)
                .unwrap_or(DEFAULT_VOLUME),
            timezone: object
                .get("timezone")
                .map(TimezonePreference::from_value)
                .unwrap_or_default(),
            high_latitude_rule: object
                .get("high_latitude_rule")
                .and_then(Value::as_str)
                .and_then(HighLatitudeRule::parse)
                .unwrap_or_default(),
        }
    }

    /// Serializes a sanitized, version-1 value.
    pub fn to_json(&self) -> String {
        serde_json::to_string(&self.sanitized()).unwrap_or_else(|_| "{}".to_string())
    }

    /// Volume clamped to the persisted range.
    pub fn clamped_volume(&self) -> u8 {
        self.volume.min(100)
    }

    /// Whether the configured timezone can be resolved.
    ///
    /// `Location` always reports valid; a fixed zone is valid only when
    /// non-empty and known to the timezone database.
    pub fn timezone_is_valid(&self) -> bool {
        matches!(self.timezone, TimezonePreference::Location)
            || self.timezone.valid_zone().is_some()
    }

    /// The zone to display with: the valid fixed zone, else `location_zone`.
    pub fn effective_timezone(&self, location_zone: &str) -> String {
        self.timezone
            .valid_zone()
            .unwrap_or(location_zone)
            .to_string()
    }

    fn sanitized(&self) -> Self {
        let mut prefs = self.clone();
        prefs.version = PREFERENCES_VERSION;
        prefs.volume = prefs.clamped_volume();
        if let TimezonePreference::Fixed { zone } = &mut prefs.timezone {
            *zone = zone.trim().to_string();
        }
        prefs
    }
}

fn is_valid_zone(zone: &str) -> bool {
    let zone = zone.trim();
    !zone.is_empty() && TimeZone::get(zone).is_ok()
}

fn parse_volume(value: &Value) -> u8 {
    match value.as_f64() {
        Some(volume) if volume.is_finite() => volume.trunc().clamp(0.0, 100.0) as u8,
        _ => DEFAULT_VOLUME,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(raw: &str) -> PrayerPreferences {
        PrayerPreferences::from_json(Some(raw))
    }

    fn as_value(prefs: &PrayerPreferences) -> Value {
        serde_json::from_str(&prefs.to_json()).unwrap()
    }

    #[test]
    fn missing_or_malformed_json_uses_defaults() {
        for raw in [
            None,
            Some(""),
            Some("   "),
            Some("{}"),
            Some("not json"),
            Some("[]"),
            Some("null"),
        ] {
            assert_eq!(
                PrayerPreferences::from_json(raw),
                PrayerPreferences::default(),
                "raw: {raw:?}"
            );
        }
    }

    #[test]
    fn defaults_are_all_prayers_on_volume_100_location_and_middle_of_the_night() {
        let prefs = PrayerPreferences::default();
        assert_eq!(prefs.version, 1);
        assert_eq!(
            prefs.prayers,
            PrayerToggles {
                fajr: true,
                dhuhr: true,
                asr: true,
                maghrib: true,
                isha: true,
            }
        );
        assert_eq!(prefs.volume, 100);
        assert_eq!(prefs.timezone, TimezonePreference::Location);
        assert_eq!(prefs.high_latitude_rule, HighLatitudeRule::MiddleOfTheNight);
    }

    #[test]
    fn invalid_field_does_not_reset_valid_siblings() {
        let prefs = parse(
            r#"{
                "prayers": {"fajr": false},
                "volume": "loud",
                "timezone": {"mode": "fixed", "zone": "Mars/Olympus"},
                "high_latitude_rule": "nonsense"
            }"#,
        );

        assert!(!prefs.prayers.fajr);
        assert!(prefs.prayers.dhuhr);
        assert!(prefs.prayers.asr);
        assert!(prefs.prayers.maghrib);
        assert!(prefs.prayers.isha);
        assert_eq!(prefs.volume, 100);
        assert_eq!(
            prefs.timezone,
            TimezonePreference::Fixed {
                zone: "Mars/Olympus".to_string()
            }
        );
        assert_eq!(prefs.high_latitude_rule, HighLatitudeRule::MiddleOfTheNight);
    }

    #[test]
    fn volume_is_truncated_toward_zero_then_clamped() {
        let cases = [
            ("0", 0),
            ("100", 100),
            ("101", 100),
            ("-1", 0),
            ("55.9", 55),
            (r#""loud""#, 100),
            ("true", 100),
            ("null", 100),
        ];

        for (raw, expected) in cases {
            let prefs = parse(&format!(r#"{{"volume": {raw}}}"#));
            assert_eq!(prefs.volume, expected, "raw volume: {raw}");
        }
    }

    #[test]
    fn prayer_keys_are_case_insensitive_and_invalid_values_default_to_true() {
        let prefs = parse(
            r#"{"prayers": {
                "fajr": false,
                "DHUHR": false,
                "Asr": "not a bool",
                "MAGHRIB": 0,
                "unknown_prayer": false
            }}"#,
        );

        assert!(!prefs.prayers.get(Prayer::Fajr));
        assert!(!prefs.prayers.get(Prayer::Dhuhr));
        assert!(prefs.prayers.get(Prayer::Asr));
        assert!(prefs.prayers.get(Prayer::Maghrib));
        assert!(prefs.prayers.get(Prayer::Isha));
    }

    #[test]
    fn prayer_toggles_can_be_read_and_written_by_name() {
        let mut toggles = PrayerToggles::default();
        for prayer in Prayer::ALL {
            assert!(toggles.get(prayer));
        }

        toggles.set(Prayer::Isha, false);
        assert!(!toggles.isha);
        assert!(toggles.get(Prayer::Fajr));
    }

    #[test]
    fn timezone_location_is_the_default_and_always_valid() {
        let prefs = parse(r#"{"timezone": {"mode": "location"}}"#);
        assert_eq!(prefs.timezone, TimezonePreference::Location);
        assert!(prefs.timezone_is_valid());
        assert_eq!(prefs.effective_timezone("Europe/Oslo"), "Europe/Oslo");
    }

    #[test]
    fn fixed_timezone_validates_and_is_used_when_valid() {
        let prefs = parse(r#"{"timezone": {"mode": "fixed", "zone": "Asia/Jakarta"}}"#);
        assert_eq!(
            prefs.timezone,
            TimezonePreference::Fixed {
                zone: "Asia/Jakarta".to_string()
            }
        );
        assert!(prefs.timezone_is_valid());
        assert_eq!(prefs.effective_timezone("Europe/Oslo"), "Asia/Jakarta");
    }

    #[test]
    fn fixed_timezone_mode_is_case_insensitive_and_zone_is_trimmed() {
        let prefs = parse(r#"{"timezone": {"mode": "FIXED", "zone": "  Asia/Jakarta  "}}"#);
        assert_eq!(
            prefs.timezone,
            TimezonePreference::Fixed {
                zone: "Asia/Jakarta".to_string()
            }
        );
        assert!(prefs.timezone_is_valid());
    }

    #[test]
    fn bare_string_timezone_is_treated_as_fixed_for_legacy_tolerance() {
        let prefs = parse(r#"{"timezone": "Asia/Jakarta"}"#);
        assert_eq!(
            prefs.timezone,
            TimezonePreference::Fixed {
                zone: "Asia/Jakarta".to_string()
            }
        );
        assert!(prefs.timezone_is_valid());
    }

    #[test]
    fn invalid_fixed_timezone_reports_invalid_and_falls_back() {
        let prefs = parse(r#"{"timezone": {"mode": "fixed", "zone": "Mars/Olympus"}}"#);
        assert!(!prefs.timezone_is_valid());
        assert_eq!(prefs.effective_timezone("Europe/Oslo"), "Europe/Oslo");
    }

    #[test]
    fn empty_fixed_timezone_reports_invalid_and_falls_back() {
        let prefs = parse(r#"{"timezone": {"mode": "fixed", "zone": "   "}}"#);
        assert_eq!(
            prefs.timezone,
            TimezonePreference::Fixed {
                zone: String::new()
            }
        );
        assert!(!prefs.timezone_is_valid());
        assert_eq!(prefs.effective_timezone("Europe/Oslo"), "Europe/Oslo");
    }

    #[test]
    fn unknown_timezone_shape_falls_back_to_location() {
        for raw in [
            r#"{"timezone": {"mode": "fixed"}}"#,
            r#"{"timezone": {"mode": "elsewhere", "zone": "Asia/Jakarta"}}"#,
            r#"{"timezone": {}}"#,
            r#"{"timezone": 42}"#,
        ] {
            assert_eq!(parse(raw).timezone, TimezonePreference::Location, "{raw}");
        }
    }

    #[test]
    fn high_latitude_rule_parses_all_variants_and_unknown_falls_back() {
        let cases = [
            ("middle_of_the_night", HighLatitudeRule::MiddleOfTheNight),
            ("seventh_of_the_night", HighLatitudeRule::SeventhOfTheNight),
            ("twilight_angle", HighLatitudeRule::TwilightAngle),
            ("MiddleOfTheNight", HighLatitudeRule::MiddleOfTheNight),
            ("unknown", HighLatitudeRule::MiddleOfTheNight),
        ];

        for (raw, expected) in cases {
            let prefs = parse(&format!(r#"{{"high_latitude_rule": "{raw}"}}"#));
            assert_eq!(prefs.high_latitude_rule, expected, "raw rule: {raw}");
        }
    }

    #[test]
    fn round_trip_retains_every_field() {
        let prefs = PrayerPreferences {
            version: 1,
            prayers: PrayerToggles {
                fajr: false,
                dhuhr: true,
                asr: false,
                maghrib: true,
                isha: false,
            },
            volume: 37,
            timezone: TimezonePreference::Fixed {
                zone: "Asia/Jakarta".to_string(),
            },
            high_latitude_rule: HighLatitudeRule::TwilightAngle,
        };

        assert_eq!(PrayerPreferences::from_json(Some(&prefs.to_json())), prefs);
    }

    #[test]
    fn future_version_and_unknown_fields_survive_but_save_version_1() {
        let prefs = parse(
            r#"{
                "version": 99,
                "prayers": {"Fajr": false},
                "volume": 42,
                "timezone": {"mode": "fixed", "zone": "Asia/Jakarta"},
                "high_latitude_rule": "seventh_of_the_night",
                "future_field": {"nested": true}
            }"#,
        );

        assert_eq!(prefs.version, 1);
        assert!(!prefs.prayers.fajr);
        assert_eq!(prefs.volume, 42);
        assert_eq!(
            prefs.high_latitude_rule,
            HighLatitudeRule::SeventhOfTheNight
        );

        let saved = as_value(&prefs);
        assert_eq!(saved["version"], 1);
        assert!(saved.get("future_field").is_none());
    }

    #[test]
    fn serialization_matches_the_version_1_contract() {
        let value = as_value(&PrayerPreferences::default());

        assert_eq!(value["version"], 1);
        assert_eq!(value["prayers"]["fajr"], true);
        assert_eq!(value["prayers"]["dhuhr"], true);
        assert_eq!(value["prayers"]["asr"], true);
        assert_eq!(value["prayers"]["maghrib"], true);
        assert_eq!(value["prayers"]["isha"], true);
        assert_eq!(value["volume"], 100);
        assert_eq!(value["timezone"], serde_json::json!({"mode": "location"}));
        assert_eq!(value["high_latitude_rule"], "middle_of_the_night");
    }

    #[test]
    fn to_json_clamps_volume_and_forces_version_1() {
        let prefs = PrayerPreferences {
            version: 7,
            volume: 200,
            ..Default::default()
        };

        let value = as_value(&prefs);
        assert_eq!(value["version"], 1);
        assert_eq!(value["volume"], 100);
    }
}
