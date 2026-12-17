//! Typed Tauri command handlers and their testable logic.
//!
//! Rust 2018 module layout: this file is the command root and the family
//! modules under `commands/` extend it (no `commands/mod.rs`).

mod backup;
mod hijri;
mod location;
mod log;
mod packs;
mod prayer;
mod quran;
mod quran_notes;
mod recitation;
mod settings;
mod tray;

use rafiq_core::packs::PackManager;
use rusqlite::Connection;
use std::sync::Mutex;

// Cross-module helpers stay reachable at `crate::commands::*`, the path the
// scheduler and tray runtime already import. `Location` is only constructed by
// tests now; re-exporting the type keeps its constructors reachable so
// `dead_code` does not fail the lib build.
pub use location::{resolve_stored_location, Location};
pub(crate) use log::date_in_zone;
pub use prayer::resolve_prayer_method;
pub use settings::{get_setting_impl, set_setting_impl};

/// The single Tauri handler registration point (FR-3). Every registered
/// command appears here exactly once, in the order fixed by the IPC contract.
/// Each family module is slotted in here.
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
        prayer::get_prayer_preferences,
        prayer::set_prayer_preferences,
        location::get_location,
        location::set_location,
        location::search_cities,
        location::get_city_by_id,
        location::get_resolved_location,
        prayer::get_next_prayer,
        prayer::reschedule_prayer_notifications,
        prayer::request_notification_permission,
        prayer::trigger_test_prayer,
        quran::list_surahs,
        quran::get_surah,
        quran::search_surahs,
        quran::search_ayahs,
        quran::get_quran_translation,
        quran::set_quran_translation,
        quran::get_daily_content,
        quran_notes::list_quran_bookmarks,
        quran_notes::get_quran_bookmarks_for_surah,
        quran_notes::add_quran_bookmark,
        quran_notes::remove_quran_bookmark,
        quran_notes::set_quran_bookmark_note,
        quran_notes::get_quran_surah_note,
        quran_notes::set_quran_surah_note,
        quran_notes::report_quran_progress,
        quran_notes::get_quran_progress,
        quran_notes::get_quran_reading_summary,
        log::log_prayer,
        log::delete_log_entry,
        log::get_prayer_log,
        log::get_log_month,
        log::get_log_analytics,
        hijri::hijri_from_gregorian,
        hijri::hijri_to_gregorian,
        hijri::hijri_month_grid,
        hijri::today_hijri,
        hijri::get_upcoming_hijri_events,
        recitation::fetch_ayah_audio,
        recitation::get_recitation_state,
        recitation::report_played_position,
        recitation::get_recitation_cache_summary,
        recitation::delete_recitation_cache,
        tray::set_tray_labels,
        backup::export_backup,
        backup::inspect_backup,
        backup::restore_backup,
        backup::list_snapshots,
        backup::restore_snapshot,
        packs::list_content_packs,
        packs::inspect_content_pack,
        packs::install_content_pack,
        packs::rollback_content_pack,
        packs::reset_content_pack
    ])
}

/// Shared application state managed by Tauri.
pub struct AppState {
    pub conn: Mutex<Connection>,
    pub data_dir: std::path::PathBuf,
}

/// Managed content-pack runtime: its mutex serializes every pack command so
/// list/inspect cannot observe an install mid-commit (NFR-5).
pub struct PackState(pub Mutex<PackManager>);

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

    /// Stores a bundled city location by name and timezone.
    pub(crate) fn store_city(conn: &Connection, name: &str, timezone: &str) -> String {
        let city = rafiq_core::city::all_cities()
            .iter()
            .find(|city| city.name == name && city.timezone == timezone)
            .unwrap_or_else(|| panic!("missing test city {name} ({timezone})"))
            .id
            .clone();
        super::location::set_location_impl(conn, super::Location::from_city(city.clone()))
            .expect("store city location");
        city
    }

    /// Stores manual coordinates as the prayer location.
    pub(crate) fn store_manual_location(conn: &Connection, latitude: f64, longitude: f64) {
        super::location::set_location_impl(conn, super::Location::from_manual(latitude, longitude))
            .expect("store manual location");
    }

    /// Persists prayer preferences directly (bypasses the command wrapper).
    pub(crate) fn store_preferences(
        conn: &Connection,
        preferences: &rafiq_core::prayer::PrayerPreferences,
    ) {
        rafiq_core::storage::save_prayer_preferences(conn, preferences)
            .expect("store prayer preferences");
    }
}

/// Command contract: the handler list is the IPC surface, so its exact names
/// and order are frozen here. Any add, remove, rename, reorder, or duplicate
/// fails these tests (FR-4, FR-6, AC-1).
#[cfg(test)]
mod contract_tests {
    const EXPECTED_COMMANDS: [&str; 58] = [
        "get_setting",
        "set_setting",
        "db_status",
        "get_prayer_times",
        "get_prayer_preferences",
        "set_prayer_preferences",
        "get_location",
        "set_location",
        "search_cities",
        "get_city_by_id",
        "get_resolved_location",
        "get_next_prayer",
        "reschedule_prayer_notifications",
        "request_notification_permission",
        "trigger_test_prayer",
        "list_surahs",
        "get_surah",
        "search_surahs",
        "search_ayahs",
        "get_quran_translation",
        "set_quran_translation",
        "get_daily_content",
        "list_quran_bookmarks",
        "get_quran_bookmarks_for_surah",
        "add_quran_bookmark",
        "remove_quran_bookmark",
        "set_quran_bookmark_note",
        "get_quran_surah_note",
        "set_quran_surah_note",
        "report_quran_progress",
        "get_quran_progress",
        "get_quran_reading_summary",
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
        "export_backup",
        "inspect_backup",
        "restore_backup",
        "list_snapshots",
        "restore_snapshot",
        "list_content_packs",
        "inspect_content_pack",
        "install_content_pack",
        "rollback_content_pack",
        "reset_content_pack",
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

/// Production-line budget: the command root and every family module stay at or
/// below 400 lines before their first `#[cfg(test)]` marker (FR-7, AC-3).
#[cfg(test)]
mod size_tests {
    const MAX_PRODUCTION_LINES: usize = 400;

    const SOURCES: [(&str, &str); 12] = [
        ("commands.rs", include_str!("commands.rs")),
        ("commands/backup.rs", include_str!("commands/backup.rs")),
        ("commands/settings.rs", include_str!("commands/settings.rs")),
        ("commands/location.rs", include_str!("commands/location.rs")),
        ("commands/prayer.rs", include_str!("commands/prayer.rs")),
        ("commands/quran.rs", include_str!("commands/quran.rs")),
        (
            "commands/quran_notes.rs",
            include_str!("commands/quran_notes.rs"),
        ),
        ("commands/hijri.rs", include_str!("commands/hijri.rs")),
        ("commands/log.rs", include_str!("commands/log.rs")),
        ("commands/packs.rs", include_str!("commands/packs.rs")),
        (
            "commands/recitation.rs",
            include_str!("commands/recitation.rs"),
        ),
        ("commands/tray.rs", include_str!("commands/tray.rs")),
    ];

    /// Returns the production lines before the first `#[cfg(test)]` attribute
    /// that introduces a module. A test-only item earlier in the file must not
    /// truncate the count.
    fn production_lines(source: &str) -> Vec<&str> {
        let lines: Vec<&str> = source.lines().collect();
        for (index, line) in lines.iter().enumerate() {
            if line.trim() != "#[cfg(test)]" {
                continue;
            }
            let next = lines[index + 1..]
                .iter()
                .find(|candidate| !candidate.trim().is_empty());
            if next.is_some_and(|candidate| {
                candidate.trim_start().starts_with("mod ")
                    || candidate.trim_start().starts_with("pub mod ")
            }) {
                return lines[..index].to_vec();
            }
        }
        lines
    }

    /// Counts production lines, excluding the blank separator before tests.
    fn production_line_count(source: &str) -> usize {
        let production = production_lines(source);
        production
            .iter()
            .rposition(|line| !line.trim().is_empty())
            .map_or(0, |last| last + 1)
    }

    #[test]
    fn command_modules_stay_within_the_production_line_budget() {
        use std::collections::BTreeSet;

        let root = include_str!("commands.rs");
        let declared: BTreeSet<&str> = production_lines(root)
            .iter()
            .filter_map(|line| line.trim().strip_prefix("mod "))
            .filter_map(|line| line.strip_suffix(';'))
            .collect();
        let budgeted: BTreeSet<&str> = SOURCES
            .iter()
            .filter_map(|(path, _)| path.strip_prefix("commands/"))
            .filter_map(|path| path.strip_suffix(".rs"))
            .collect();
        assert_eq!(
            declared, budgeted,
            "every declared command module must have one budget source, and vice versa"
        );
        assert_eq!(
            SOURCES
                .iter()
                .filter(|(path, _)| *path == "commands.rs")
                .count(),
            1,
            "the command root must appear exactly once in the budget sources"
        );

        let counts: Vec<(&str, usize)> = SOURCES
            .iter()
            .map(|(path, source)| (*path, production_line_count(source)))
            .collect();
        let report: Vec<String> = counts
            .iter()
            .map(|(path, count)| format!("{path}: {count} production lines"))
            .collect();
        assert!(
            counts
                .iter()
                .all(|(_, count)| *count <= MAX_PRODUCTION_LINES),
            "command modules exceed the {MAX_PRODUCTION_LINES}-line budget:\n{}",
            report.join("\n")
        );
    }
}
