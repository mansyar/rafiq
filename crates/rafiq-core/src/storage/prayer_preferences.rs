//! Persistence for [`PrayerPreferences`] under one settings key.

use rusqlite::Connection;

use super::SettingsRepo;
use crate::prayer::PrayerPreferences;

/// Settings key holding the single versioned prayer-preferences JSON value.
pub const PRAYER_PREFERENCES_KEY: &str = "prayer_preferences";

/// Loads stored preferences. A missing or unreadable value yields defaults
/// rather than an error so a corrupt row never blocks startup.
pub fn load_prayer_preferences(conn: &Connection) -> Result<PrayerPreferences, String> {
    let raw = SettingsRepo::new(conn)
        .get(PRAYER_PREFERENCES_KEY)
        .map_err(|error| error.to_string())?;
    Ok(PrayerPreferences::from_json(raw.as_deref()))
}

/// Sanitizes, serializes, and upserts preferences under one settings key.
pub fn save_prayer_preferences(conn: &Connection, prefs: &PrayerPreferences) -> Result<(), String> {
    SettingsRepo::new(conn)
        .set(PRAYER_PREFERENCES_KEY, &prefs.to_json())
        .map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::prayer::{HighLatitudeRule, PrayerToggles, TimezonePreference};
    use crate::storage::{schema_version, test_memory_db, SCHEMA_VERSION};

    fn non_default_preferences() -> PrayerPreferences {
        PrayerPreferences {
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
        }
    }

    #[test]
    fn missing_row_loads_defaults() {
        let conn = test_memory_db();

        assert_eq!(
            load_prayer_preferences(&conn).unwrap(),
            PrayerPreferences::default()
        );
    }

    #[test]
    fn save_then_load_round_trips() {
        let conn = test_memory_db();
        let prefs = non_default_preferences();

        save_prayer_preferences(&conn, &prefs).unwrap();

        assert_eq!(load_prayer_preferences(&conn).unwrap(), prefs);
    }

    #[test]
    fn save_clamps_volume_and_forces_version_1() {
        let conn = test_memory_db();
        let prefs = PrayerPreferences {
            version: 9,
            volume: 250,
            ..Default::default()
        };

        save_prayer_preferences(&conn, &prefs).unwrap();

        let loaded = load_prayer_preferences(&conn).unwrap();
        assert_eq!(loaded.version, 1);
        assert_eq!(loaded.volume, 100);
    }

    #[test]
    fn corrupt_stored_json_loads_defaults() {
        let conn = test_memory_db();
        SettingsRepo::new(&conn)
            .set(PRAYER_PREFERENCES_KEY, "{not valid json")
            .unwrap();

        assert_eq!(
            load_prayer_preferences(&conn).unwrap(),
            PrayerPreferences::default()
        );
    }

    #[test]
    fn v4_database_accepts_the_row_without_migration() {
        let conn = test_memory_db();
        assert_eq!(SCHEMA_VERSION, 4);
        assert_eq!(schema_version(&conn).unwrap(), 4);

        let prefs = non_default_preferences();
        save_prayer_preferences(&conn, &prefs).unwrap();

        assert_eq!(load_prayer_preferences(&conn).unwrap(), prefs);
        assert_eq!(schema_version(&conn).unwrap(), 4);
    }
}
