//! SQLite storage: schema migrations + key/value settings.

mod backup;
mod db;
mod prayer_preferences;
mod quran_notes;
mod recitation;
mod restore;
mod settings;
mod snapshot;

pub use backup::{
    export_envelope, export_envelope_at, payload_checksum, BackupData, Counts, Envelope, MetaRow,
    PrayerLogRow, QuranBookmarkRow, QuranProgressRow, QuranSurahNoteRow, RecitationRow, SettingRow,
    FORMAT, FORMAT_VERSION,
};
pub use db::{init_db, resolve_data_dir, schema_version, SCHEMA_VERSION};
pub use prayer_preferences::{
    load_prayer_preferences, save_prayer_preferences, PRAYER_PREFERENCES_KEY,
};
pub use quran_notes::{
    QuranBookmark, QuranNotesError, QuranNotesRepo, QuranProgress, QuranReadingSummaryEntry,
    QuranSurahNote, BOOKMARK_NOTE_MAX_CHARS, SURAH_NOTE_MAX_CHARS,
};
pub use recitation::{cache_summary, CachedAudio, RecitationCacheSummary, RecitationRepo};
pub use restore::{
    read_backup_file, restore_envelope, restore_snapshot, validate, BackupError, RestoreSummary,
    MAX_BACKUP_BYTES,
};
pub use settings::SettingsRepo;
pub use snapshot::{Snapshot, SnapshotStore, SNAPSHOT_RETENTION};

/// Opens an in-memory database with all migrations applied. Test-only helper
/// so feature modules can test against the real schema without a temp file.
#[cfg(test)]
pub(crate) fn test_memory_db() -> rusqlite::Connection {
    let mut conn = rusqlite::Connection::open_in_memory().unwrap();
    db::run_migrations(&mut conn).unwrap();
    conn
}
