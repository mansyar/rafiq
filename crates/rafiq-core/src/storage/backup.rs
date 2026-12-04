//! Versioned backup envelope and export of the seven SQLite tables.
//!
//! A backup is one self-describing JSON document: `format`/`format_version`
//! identify it, `schema_version` gates restore compatibility, `counts` lets a
//! reader check the payload's shape without opening SQLite, and
//! `payload_sha256` covers the exact bytes of the serialized `data` value
//! (FR-2, NFR-4). Export itself only reads: no file I/O happens here so the
//! same code serves the Settings UI, pre-migration snapshots, and tests.

use std::error::Error;
use std::fmt::Write as _;

use chrono::{SecondsFormat, Utc};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};

use crate::storage::db;

/// Envelope identifier written to every backup document (FR-2).
pub const FORMAT: &str = "rafiq.backup";

/// Envelope format version understood by this build (FR-2).
pub const FORMAT_VERSION: i64 = 1;

type Result<T> = std::result::Result<T, Box<dyn Error>>;

/// The single row of the `meta` table.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MetaRow {
    pub id: i64,
    pub schema_version: i64,
}

/// One `settings` key/value pair.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SettingRow {
    pub key: String,
    pub value: String,
}

/// One logged prayer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PrayerLogRow {
    pub id: i64,
    pub log_date: String,
    pub prayer: String,
    pub logged_at: String,
    pub status: String,
}

/// One cached-recitation audio-index row.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RecitationRow {
    pub global_ayah: i64,
    pub file_path: String,
    pub size_bytes: i64,
    pub fetched_at: String,
}

/// One bookmarked ayah with its optional note.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct QuranBookmarkRow {
    pub surah_id: i64,
    pub ayah_number: i64,
    pub note: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

/// One study note attached to a surah.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct QuranSurahNoteRow {
    pub surah_id: i64,
    pub note: String,
    pub updated_at: String,
}

/// Last-read position for one surah.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct QuranProgressRow {
    pub surah_id: i64,
    pub last_ayah: i64,
    pub updated_at: String,
}

/// Every table's rows, faithful to their SQLite values.
///
/// Fields are declared alphabetically so the JSON object matches
/// `serde_json`'s canonical (sorted) map ordering. Phase 3 parses the envelope
/// back into this type.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BackupData {
    pub meta: Vec<MetaRow>,
    pub prayer_log: Vec<PrayerLogRow>,
    pub quran_bookmarks: Vec<QuranBookmarkRow>,
    pub quran_progress: Vec<QuranProgressRow>,
    pub quran_surah_notes: Vec<QuranSurahNoteRow>,
    pub recitation: Vec<RecitationRow>,
    pub settings: Vec<SettingRow>,
}

/// Row count of each table, mirrored from [`BackupData`].
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Counts {
    pub meta: u64,
    pub prayer_log: u64,
    pub quran_bookmarks: u64,
    pub quran_progress: u64,
    pub quran_surah_notes: u64,
    pub recitation: u64,
    pub settings: u64,
}

impl Counts {
    /// Counts derived from the rows actually present in `data`.
    pub fn of(data: &BackupData) -> Self {
        Self {
            meta: data.meta.len() as u64,
            prayer_log: data.prayer_log.len() as u64,
            quran_bookmarks: data.quran_bookmarks.len() as u64,
            quran_progress: data.quran_progress.len() as u64,
            quran_surah_notes: data.quran_surah_notes.len() as u64,
            recitation: data.recitation.len() as u64,
            settings: data.settings.len() as u64,
        }
    }

    /// The first table whose count differs from `actual`, with `self` treated
    /// as the declared counts and `actual` as the observed ones.
    pub fn first_mismatch(&self, actual: &Self) -> Option<(&'static str, u64, u64)> {
        let tables = [
            ("meta", self.meta, actual.meta),
            ("prayer_log", self.prayer_log, actual.prayer_log),
            (
                "quran_bookmarks",
                self.quran_bookmarks,
                actual.quran_bookmarks,
            ),
            ("quran_progress", self.quran_progress, actual.quran_progress),
            (
                "quran_surah_notes",
                self.quran_surah_notes,
                actual.quran_surah_notes,
            ),
            ("recitation", self.recitation, actual.recitation),
            ("settings", self.settings, actual.settings),
        ];
        tables
            .into_iter()
            .find(|(_table, declared, observed)| declared != observed)
    }
}

/// A format-v1 backup document (FR-2).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Envelope {
    pub format: String,
    pub format_version: i64,
    pub app_version: String,
    pub schema_version: i64,
    pub exported_at: String,
    pub counts: Counts,
    pub payload_sha256: String,
    pub data: Value,
}

impl Envelope {
    /// True when `payload_sha256` matches the canonical encoding of `data`.
    pub fn has_valid_checksum(&self) -> bool {
        payload_checksum(&self.data).is_ok_and(|actual| actual == self.payload_sha256)
    }

    /// Deserializes `data` into the typed table view used by restore.
    pub fn tables(&self) -> serde_json::Result<BackupData> {
        serde_json::from_value(self.data.clone())
    }
}

/// Reads every table and builds an envelope stamped with the current time.
pub fn export_envelope(conn: &Connection) -> Result<Envelope> {
    let exported_at = Utc::now().to_rfc3339_opts(SecondsFormat::Secs, true);
    export_envelope_at(conn, &exported_at)
}

/// Same as [`export_envelope`], but with a caller-supplied `exported_at`.
///
/// Splitting the timestamp out keeps the document reproducible: with the same
/// database and timestamp, two exports serialize to identical bytes.
pub fn export_envelope_at(conn: &Connection, exported_at: &str) -> Result<Envelope> {
    // One read transaction keeps every table and the schema version on the
    // same snapshot, so `counts` can never disagree with the rows.
    let tx = conn.unchecked_transaction()?;
    let data = BackupData {
        meta: read_meta(&tx)?,
        prayer_log: read_prayer_log(&tx)?,
        quran_bookmarks: read_quran_bookmarks(&tx)?,
        quran_progress: read_quran_progress(&tx)?,
        quran_surah_notes: read_quran_surah_notes(&tx)?,
        recitation: read_recitation(&tx)?,
        settings: read_settings(&tx)?,
    };
    let schema_version = db::schema_version(&tx)?;
    tx.commit()?;

    let counts = Counts {
        meta: data.meta.len() as u64,
        prayer_log: data.prayer_log.len() as u64,
        quran_bookmarks: data.quran_bookmarks.len() as u64,
        quran_progress: data.quran_progress.len() as u64,
        quran_surah_notes: data.quran_surah_notes.len() as u64,
        recitation: data.recitation.len() as u64,
        settings: data.settings.len() as u64,
    };

    // Convert to the canonical value once, then hash exactly what is embedded.
    let data = serde_json::to_value(&data)?;
    let payload_sha256 = payload_checksum(&data)?;

    Ok(Envelope {
        format: FORMAT.to_string(),
        format_version: FORMAT_VERSION,
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        schema_version,
        exported_at: exported_at.to_string(),
        counts,
        payload_sha256,
        data,
    })
}

/// Lowercase-hex SHA-256 over the canonical JSON encoding of `data`.
pub fn payload_checksum(data: &Value) -> serde_json::Result<String> {
    let bytes = serde_json::to_vec(data)?;
    let mut hex = String::with_capacity(64);
    for byte in Sha256::digest(&bytes) {
        write!(&mut hex, "{byte:02x}").expect("writing to a String cannot fail");
    }
    Ok(hex)
}

// ── table readers ──────────────────────────────────────────────────────────

fn read_meta(conn: &Connection) -> rusqlite::Result<Vec<MetaRow>> {
    let mut stmt = conn.prepare("SELECT id, schema_version FROM meta ORDER BY id")?;
    let rows = stmt.query_map([], |row| {
        Ok(MetaRow {
            id: row.get(0)?,
            schema_version: row.get(1)?,
        })
    })?;
    rows.collect()
}

fn read_settings(conn: &Connection) -> rusqlite::Result<Vec<SettingRow>> {
    let mut stmt = conn.prepare("SELECT key, value FROM settings ORDER BY key")?;
    let rows = stmt.query_map([], |row| {
        Ok(SettingRow {
            key: row.get(0)?,
            value: row.get(1)?,
        })
    })?;
    rows.collect()
}

fn read_prayer_log(conn: &Connection) -> rusqlite::Result<Vec<PrayerLogRow>> {
    let mut stmt = conn.prepare(
        "SELECT id, log_date, prayer, logged_at, status
         FROM prayer_log ORDER BY id",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok(PrayerLogRow {
            id: row.get(0)?,
            log_date: row.get(1)?,
            prayer: row.get(2)?,
            logged_at: row.get(3)?,
            status: row.get(4)?,
        })
    })?;
    rows.collect()
}

fn read_recitation(conn: &Connection) -> rusqlite::Result<Vec<RecitationRow>> {
    let mut stmt = conn.prepare(
        "SELECT global_ayah, file_path, size_bytes, fetched_at
         FROM recitation ORDER BY global_ayah",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok(RecitationRow {
            global_ayah: row.get(0)?,
            file_path: row.get(1)?,
            size_bytes: row.get(2)?,
            fetched_at: row.get(3)?,
        })
    })?;
    rows.collect()
}

fn read_quran_bookmarks(conn: &Connection) -> rusqlite::Result<Vec<QuranBookmarkRow>> {
    let mut stmt = conn.prepare(
        "SELECT surah_id, ayah_number, note, created_at, updated_at
         FROM quran_bookmarks ORDER BY surah_id, ayah_number",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok(QuranBookmarkRow {
            surah_id: row.get(0)?,
            ayah_number: row.get(1)?,
            note: row.get(2)?,
            created_at: row.get(3)?,
            updated_at: row.get(4)?,
        })
    })?;
    rows.collect()
}

fn read_quran_surah_notes(conn: &Connection) -> rusqlite::Result<Vec<QuranSurahNoteRow>> {
    let mut stmt =
        conn.prepare("SELECT surah_id, note, updated_at FROM quran_surah_notes ORDER BY surah_id")?;
    let rows = stmt.query_map([], |row| {
        Ok(QuranSurahNoteRow {
            surah_id: row.get(0)?,
            note: row.get(1)?,
            updated_at: row.get(2)?,
        })
    })?;
    rows.collect()
}

fn read_quran_progress(conn: &Connection) -> rusqlite::Result<Vec<QuranProgressRow>> {
    let mut stmt = conn
        .prepare("SELECT surah_id, last_ayah, updated_at FROM quran_progress ORDER BY surah_id")?;
    let rows = stmt.query_map([], |row| {
        Ok(QuranProgressRow {
            surah_id: row.get(0)?,
            last_ayah: row.get(1)?,
            updated_at: row.get(2)?,
        })
    })?;
    rows.collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A migrated in-memory database with at least one row in every table.
    fn seeded_conn() -> Connection {
        let conn = crate::storage::test_memory_db();
        conn.execute(
            "INSERT INTO settings (key, value) VALUES ('theme', 'night')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO prayer_log (log_date, prayer, logged_at, status)
             VALUES ('2026-12-01', 'fajr', '2026-12-01T04:30:00Z', 'on_time')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO recitation (global_ayah, file_path, size_bytes, fetched_at)
             VALUES (1, 'recitation/1.mp3', 146830, '2026-12-01T12:00:00Z')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO quran_bookmarks (surah_id, ayah_number, note, created_at, updated_at)
             VALUES (1, 1, 'Bismillah', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO quran_surah_notes (surah_id, note, updated_at)
             VALUES (1, 'Al-Fatiha', '2026-12-01T00:00:00Z')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO quran_progress (surah_id, last_ayah, updated_at)
             VALUES (1, 3, '2026-12-01T00:00:00Z')",
            [],
        )
        .unwrap();
        conn
    }

    #[test]
    fn envelope_counts_match_select_count_star_for_every_table() {
        let conn = seeded_conn();
        let envelope = export_envelope(&conn).unwrap();

        assert_eq!(envelope.format, FORMAT);
        assert_eq!(envelope.format_version, FORMAT_VERSION);
        assert_eq!(envelope.app_version, env!("CARGO_PKG_VERSION"));
        assert_eq!(envelope.schema_version, db::SCHEMA_VERSION);
        assert!(envelope.has_valid_checksum());

        let tables: BackupData = envelope.tables().unwrap();
        let counts = [
            ("meta", envelope.counts.meta, tables.meta.len()),
            ("settings", envelope.counts.settings, tables.settings.len()),
            (
                "prayer_log",
                envelope.counts.prayer_log,
                tables.prayer_log.len(),
            ),
            (
                "recitation",
                envelope.counts.recitation,
                tables.recitation.len(),
            ),
            (
                "quran_bookmarks",
                envelope.counts.quran_bookmarks,
                tables.quran_bookmarks.len(),
            ),
            (
                "quran_surah_notes",
                envelope.counts.quran_surah_notes,
                tables.quran_surah_notes.len(),
            ),
            (
                "quran_progress",
                envelope.counts.quran_progress,
                tables.quran_progress.len(),
            ),
        ];

        for (table, count, parsed_rows) in counts {
            let live: i64 = conn
                .query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |row| {
                    row.get(0)
                })
                .unwrap();
            assert_eq!(live as u64, count, "{table} count must match the live db");
            assert_eq!(
                parsed_rows as u64, count,
                "{table} data must contain every counted row"
            );
        }

        // Seeded rows make the comparison meaningful (meta always has one row).
        assert_eq!(envelope.counts.settings, 1);
        assert_eq!(envelope.counts.prayer_log, 1);
    }

    #[test]
    fn empty_database_exports_a_valid_zero_row_backup() {
        let conn = crate::storage::test_memory_db();
        let envelope = export_envelope(&conn).unwrap();

        // Migrations seed the single schema-version row in `meta`; every user
        // table is empty.
        let expected_counts = Counts {
            meta: 1,
            ..Counts::default()
        };
        assert_eq!(envelope.counts, expected_counts);
        assert!(envelope.has_valid_checksum());

        let document = serde_json::to_string(&envelope).unwrap();
        let reparsed: Envelope = serde_json::from_str(&document).unwrap();
        assert_eq!(reparsed, envelope);
        assert!(reparsed.has_valid_checksum());
        let expected = BackupData {
            meta: vec![MetaRow {
                id: 1,
                schema_version: db::SCHEMA_VERSION,
            }],
            prayer_log: vec![],
            quran_bookmarks: vec![],
            quran_progress: vec![],
            quran_surah_notes: vec![],
            recitation: vec![],
            settings: vec![],
        };
        assert_eq!(reparsed.tables().unwrap(), expected);
    }

    #[test]
    fn two_exports_of_the_same_database_are_byte_identical() {
        let conn = seeded_conn();

        // A fixed timestamp isolates determinism of the payload: real exports
        // differ only in `exported_at`.
        let first = export_envelope_at(&conn, "2026-12-04T10:00:00Z").unwrap();
        let second = export_envelope_at(&conn, "2026-12-04T10:00:00Z").unwrap();

        assert_eq!(
            serde_json::to_string(&first).unwrap(),
            serde_json::to_string(&second).unwrap()
        );
    }

    #[test]
    fn exporting_ten_thousand_prayer_log_rows_stays_under_one_second() {
        use std::time::{Duration, Instant};

        let conn = crate::storage::test_memory_db();
        // `prayer_log` is unique per (log_date, prayer), so spread 10,000 rows
        // over 2,000 days and the five prayers.
        let prayers = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
        let first_day = chrono::NaiveDate::from_ymd_opt(2000, 1, 1).unwrap();
        let tx = conn.unchecked_transaction().unwrap();
        for index in 0..10_000 {
            let day = first_day + chrono::Duration::days((index / 5) as i64);
            tx.execute(
                "INSERT INTO prayer_log (log_date, prayer, logged_at, status)
                 VALUES (?1, ?2, '2026-12-04T04:30:00Z', 'on_time')",
                rusqlite::params![day.format("%Y-%m-%d").to_string(), prayers[index % 5]],
            )
            .unwrap();
        }
        tx.commit().unwrap();

        let started = Instant::now();
        let envelope = export_envelope(&conn).unwrap();
        let elapsed = started.elapsed();

        // NFR-3 sets the budget at one second; print the measurement so a slow
        // CI machine can be compared against it without guessing.
        eprintln!(
            "exported {} prayer_log rows in {elapsed:?}",
            envelope.counts.prayer_log
        );
        assert_eq!(envelope.counts.prayer_log, 10_000);
        assert!(
            elapsed < Duration::from_secs(1),
            "exporting 10,000 prayer_log rows took {elapsed:?}, over the one-second budget"
        );
    }

    #[test]
    fn one_flipped_byte_in_data_fails_the_checksum() {
        let conn = seeded_conn();
        let envelope = export_envelope(&conn).unwrap();
        let document = serde_json::to_string(&envelope).unwrap();
        assert!(envelope.has_valid_checksum());

        // Flip one character inside a `data` string value; the edit keeps the
        // document valid JSON, so only the checksum can catch it.
        let tampered = document.replacen("\"night\"", "\"nighu\"", 1);
        assert_ne!(tampered, document, "seeded value must be in the document");

        let parsed: Envelope = serde_json::from_str(&tampered).unwrap();
        assert!(!parsed.has_valid_checksum());
    }
}
