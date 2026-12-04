//! Restore pipeline: validate a backup, build and verify a staging database,
//! then swap it in atomically (FR-4, FR-5, FR-10).
//!
//! The entry points take database *paths*, not a caller-owned [`Connection`]:
//! a restore has to close every handle to `rafiq.db` before replacing it, and
//! Rust cannot close a connection borrowed through `&mut Connection`. Callers
//! must therefore hold no open connection to `db_path` for the duration of a
//! restore; after a successful call they reopen with [`crate::storage::init_db`],
//! which also migrates a restored pre-migration snapshot forward.
//!
//! Everything that can fail happens before the swap: the file is validated
//! (format, size, checksum, counts, schema version), the rows are inserted into
//! a staging database beside the target, and that database is migrated to the
//! current schema and integrity-checked. Only then is the live database
//! snapshotted and the staging file renamed into place, so a failure before the
//! rename leaves the live database byte-identical.

use std::error::Error;
use std::fmt;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use chrono::Utc;
use rusqlite::{params, Connection, OpenFlags, OptionalExtension, Transaction};

use crate::storage::backup::{
    self, BackupData, Counts, Envelope, PrayerLogRow, QuranBookmarkRow, QuranProgressRow,
    QuranSurahNoteRow, RecitationRow, SettingRow,
};
use crate::storage::db;
use crate::storage::snapshot::SnapshotStore;

/// Largest backup document the app will read (NFR-5).
pub const MAX_BACKUP_BYTES: u64 = 64 * 1024 * 1024;

/// Stable, localized-message keys for every restore failure (FR-10).
#[derive(Debug)]
pub enum BackupError {
    /// The document is not readable JSON, or its shape is not a backup.
    Parse(String),
    /// `payload_sha256` does not cover `data`.
    Checksum,
    /// The document is not format v1.
    FormatTooNew { format: String, format_version: i64 },
    /// The backup needs a newer schema than this build understands.
    SchemaTooNew { found: i64, supported: i64 },
    /// `counts` disagrees with the rows carried by `data`.
    CountMismatch {
        table: &'static str,
        declared: u64,
        actual: u64,
    },
    /// A staging database failed integrity or count checks, or its rows could
    /// not be inserted (constraint or foreign-key violation).
    Integrity(String),
    /// The file exceeds [`MAX_BACKUP_BYTES`].
    TooLarge { size: u64, limit: u64 },
    /// The database or filesystem is in use; nothing was changed.
    Busy(String),
}

impl BackupError {
    /// The stable code the UI maps to a localized message (FR-10).
    pub fn code(&self) -> &'static str {
        match self {
            Self::Parse(_) => "E_PARSE",
            Self::Checksum => "E_CHECKSUM",
            Self::FormatTooNew { .. } => "E_FORMAT_TOO_NEW",
            Self::SchemaTooNew { .. } => "E_SCHEMA_TOO_NEW",
            Self::CountMismatch { .. } => "E_COUNT_MISMATCH",
            Self::Integrity(_) => "E_INTEGRITY",
            Self::TooLarge { .. } => "E_TOO_LARGE",
            Self::Busy(_) => "E_BUSY",
        }
    }

    fn parse(message: impl Into<String>) -> Self {
        Self::Parse(message.into())
    }

    fn integrity(message: impl Into<String>) -> Self {
        Self::Integrity(message.into())
    }

    fn busy(message: impl Into<String>) -> Self {
        Self::Busy(message.into())
    }
}

impl fmt::Display for BackupError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}: ", self.code())?;
        match self {
            Self::Parse(message) | Self::Integrity(message) | Self::Busy(message) => {
                f.write_str(message)
            }
            Self::Checksum => f.write_str("the backup checksum does not match its data"),
            Self::FormatTooNew {
                format,
                format_version,
            } => write!(
                f,
                "unsupported backup format {format:?} v{format_version}; this build reads \
                 {:?} v{}",
                backup::FORMAT,
                backup::FORMAT_VERSION
            ),
            Self::SchemaTooNew { found, supported } => write!(
                f,
                "the backup uses schema v{found}; this build supports up to v{supported}"
            ),
            Self::CountMismatch {
                table,
                declared,
                actual,
            } => write!(
                f,
                "the backup declares {declared} {table} rows but carries {actual}"
            ),
            Self::TooLarge { size, limit } => {
                write!(f, "the backup is {size} bytes; the limit is {limit}")
            }
        }
    }
}

impl Error for BackupError {}

/// What a successful restore replaced and how much it wrote.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RestoreSummary {
    /// Schema version of the data as the source recorded it, before any
    /// forward migration.
    pub source_schema_version: i64,
    /// Rows written per table.
    pub counts: Counts,
    /// Snapshot of the live database taken immediately before the swap. `None`
    /// for a first-ever restore with no live database.
    pub pre_restore_snapshot: Option<PathBuf>,
}

/// Reads and parses a backup document, rejecting oversized files before they
/// are loaded into memory (FR-5, NFR-5).
pub fn read_backup_file(path: &Path) -> Result<Envelope, BackupError> {
    // `symlink_metadata` does not follow links, so a symlink is refused rather
    // than read through (NFR-5).
    let metadata = fs::symlink_metadata(path)
        .map_err(|error| BackupError::parse(format!("cannot read {}: {error}", path.display())))?;
    if metadata.file_type().is_symlink() || !metadata.is_file() {
        return Err(BackupError::parse(format!(
            "{} is not a regular file",
            path.display()
        )));
    }
    if metadata.len() > MAX_BACKUP_BYTES {
        return Err(BackupError::TooLarge {
            size: metadata.len(),
            limit: MAX_BACKUP_BYTES,
        });
    }
    let bytes = fs::read(path)
        .map_err(|error| BackupError::parse(format!("cannot read {}: {error}", path.display())))?;
    serde_json::from_slice(&bytes)
        .map_err(|error| BackupError::parse(format!("cannot parse {}: {error}", path.display())))
}

/// Checks format, schema version, checksum, and counts without mutating
/// anything (FR-5, FR-10). Restore calls this before touching the filesystem.
pub fn validate(envelope: &Envelope) -> Result<(), BackupError> {
    if envelope.format != backup::FORMAT || envelope.format_version != backup::FORMAT_VERSION {
        return Err(BackupError::FormatTooNew {
            format: envelope.format.clone(),
            format_version: envelope.format_version,
        });
    }
    if envelope.schema_version > db::SCHEMA_VERSION {
        return Err(BackupError::SchemaTooNew {
            found: envelope.schema_version,
            supported: db::SCHEMA_VERSION,
        });
    }
    if envelope.schema_version < 1 {
        return Err(BackupError::parse(format!(
            "schema_version {} is not a valid version",
            envelope.schema_version
        )));
    }
    if !envelope.has_valid_checksum() {
        return Err(BackupError::Checksum);
    }
    let tables = envelope
        .tables()
        .map_err(|error| BackupError::parse(format!("backup data is not a table map: {error}")))?;
    let actual = Counts::of(&tables);
    if let Some((table, declared, observed)) = envelope.counts.first_mismatch(&actual) {
        return Err(BackupError::CountMismatch {
            table,
            declared,
            actual: observed,
        });
    }
    Ok(())
}

/// Restores `envelope` over `db_path`, building and verifying a staging
/// database first and swapping it in only when it is complete (FR-4, NFR-2).
///
/// The caller must hold no open connection to `db_path`. On success the live
/// database is a fresh file at the current schema version; reopen it with
/// [`crate::storage::init_db`]. On failure `db_path` is untouched.
pub fn restore_envelope(
    db_path: &Path,
    store: &SnapshotStore,
    envelope: &Envelope,
) -> Result<RestoreSummary, BackupError> {
    validate(envelope)?;
    let tables = envelope
        .tables()
        .map_err(|error| BackupError::parse(format!("backup data is not a table map: {error}")))?;

    let staging = staging_path(db_path);
    cleanup_staging(&staging);
    if let Err(error) = build_staging(&staging, envelope, &tables) {
        cleanup_staging(&staging);
        return Err(error);
    }

    let pre_restore_snapshot = install_staging(db_path, &staging, store, &[])?;
    Ok(RestoreSummary {
        source_schema_version: envelope.schema_version,
        counts: envelope.counts.clone(),
        pre_restore_snapshot,
    })
}

/// Restores an existing snapshot over `db_path` through the same staging and
/// swap path (FR-7). The snapshot itself is copied, never consumed.
///
/// A snapshot is already at a schema version this build understands, so no
/// migration runs here; reopening with [`crate::storage::init_db`] migrates a
/// pre-migration snapshot forward. The caller must hold no open connection to
/// `db_path`.
pub fn restore_snapshot(
    db_path: &Path,
    store: &SnapshotStore,
    snapshot: &Path,
) -> Result<RestoreSummary, BackupError> {
    let metadata = fs::symlink_metadata(snapshot).map_err(|error| {
        BackupError::parse(format!(
            "cannot read snapshot {}: {error}",
            snapshot.display()
        ))
    })?;
    if metadata.file_type().is_symlink() || !metadata.is_file() {
        return Err(BackupError::parse(format!(
            "{} is not a regular file",
            snapshot.display()
        )));
    }

    let source_schema_version = {
        let conn = Connection::open_with_flags(snapshot, OpenFlags::SQLITE_OPEN_READ_ONLY)
            .map_err(|error| {
                BackupError::integrity(format!(
                    "cannot open snapshot {}: {error}",
                    snapshot.display()
                ))
            })?;
        verify_integrity(&conn).map_err(|error| {
            BackupError::integrity(format!("snapshot {} failed: {error}", snapshot.display()))
        })?;
        let version = db::schema_version(&conn).map_err(|error| {
            BackupError::integrity(format!(
                "cannot read the schema version of {}: {error}",
                snapshot.display()
            ))
        })?;
        if version > db::SCHEMA_VERSION {
            return Err(BackupError::SchemaTooNew {
                found: version,
                supported: db::SCHEMA_VERSION,
            });
        }
        if version < 1 {
            return Err(BackupError::integrity(format!(
                "snapshot {} has no schema version",
                snapshot.display()
            )));
        }
        version
    };

    let counts = {
        let conn = Connection::open_with_flags(snapshot, OpenFlags::SQLITE_OPEN_READ_ONLY)
            .map_err(|error| {
                BackupError::integrity(format!(
                    "cannot open snapshot {}: {error}",
                    snapshot.display()
                ))
            })?;
        table_counts(&conn)?
    };

    let staging = staging_path(db_path);
    cleanup_staging(&staging);
    if let Err(error) = stage_snapshot(snapshot, &staging) {
        cleanup_staging(&staging);
        return Err(error);
    }

    let protected = [snapshot.to_path_buf()];
    let pre_restore_snapshot = install_staging(db_path, &staging, store, &protected)?;
    Ok(RestoreSummary {
        source_schema_version,
        counts,
        pre_restore_snapshot,
    })
}

/// Builds a staging database at the backup's schema version, inserts its rows,
/// migrates forward, then verifies counts and integrity before the swap.
fn build_staging(
    staging: &Path,
    envelope: &Envelope,
    tables: &BackupData,
) -> Result<(), BackupError> {
    let mut conn = Connection::open(staging).map_err(|error| {
        BackupError::busy(format!(
            "cannot create staging database {}: {error}",
            staging.display()
        ))
    })?;

    // Foreign keys are declared by future migrations even though v4 has none;
    // switch them on so a later schema cannot silently accept orphans.
    conn.pragma_update(None, "foreign_keys", "ON")
        .map_err(|error| BackupError::integrity(format!("cannot enable foreign keys: {error}")))?;

    db::apply_migrations_through(&mut conn, envelope.schema_version).map_err(|error| {
        BackupError::integrity(format!(
            "cannot prepare the staging database at v{}: {error}",
            envelope.schema_version
        ))
    })?;

    {
        let tx = conn.transaction().map_err(|error| {
            BackupError::integrity(format!("cannot start staging insert: {error}"))
        })?;
        insert_tables(&tx, tables)?;
        tx.commit().map_err(|error| {
            BackupError::integrity(format!("cannot commit the backup rows: {error}"))
        })?;
    }

    db::apply_migrations_through(&mut conn, db::SCHEMA_VERSION).map_err(|error| {
        BackupError::integrity(format!(
            "cannot migrate the restored rows to v{}: {error}",
            db::SCHEMA_VERSION
        ))
    })?;

    let actual = table_counts(&conn)?;
    if let Some((table, declared, observed)) = envelope.counts.first_mismatch(&actual) {
        // The manifest matched the payload, so the staging database itself is
        // wrong (e.g. migrations own a row the payload did not declare).
        return Err(BackupError::integrity(format!(
            "the staging database holds {observed} {table} rows but the backup declares {declared}"
        )));
    }

    verify_integrity(&conn)?;
    set_wal_mode(&conn)?;
    conn.close().map_err(|(_conn, error)| {
        BackupError::integrity(format!("cannot close the staging database: {error}"))
    })?;
    Ok(())
}

/// Copies a snapshot into `staging`, re-checks the copy, and leaves it in WAL
/// mode so `init_db` finds the journal mode it expects.
fn stage_snapshot(snapshot: &Path, staging: &Path) -> Result<(), BackupError> {
    fs::copy(snapshot, staging).map_err(|error| {
        BackupError::busy(format!(
            "cannot stage snapshot {}: {error}",
            snapshot.display()
        ))
    })?;
    let conn = Connection::open(staging).map_err(|error| {
        BackupError::busy(format!(
            "cannot open the staged snapshot {}: {error}",
            staging.display()
        ))
    })?;
    verify_integrity(&conn)?;
    set_wal_mode(&conn)?;
    conn.close().map_err(|(_conn, error)| {
        BackupError::integrity(format!("cannot close the staged snapshot: {error}"))
    })?;
    Ok(())
}

/// Snapshots the live database, then renames `staging` over `db_path`.
///
/// The pre-restore snapshot is created with every existing snapshot protected
/// from pruning, so a failure after this point leaves the snapshot directory
/// unchanged. Retention runs only after a successful swap.
fn install_staging(
    db_path: &Path,
    staging: &Path,
    store: &SnapshotStore,
    protected: &[PathBuf],
) -> Result<Option<PathBuf>, BackupError> {
    let existing = store.list().map_err(|error| {
        BackupError::busy(format!("cannot list snapshots before restoring: {error}"))
    })?;
    let mut keep_pruning_away_from = protected.to_vec();
    keep_pruning_away_from.extend(existing.into_iter().map(|snapshot| snapshot.path));

    let snapshot = snapshot_live(db_path, store, &keep_pruning_away_from)?;

    match swap_into_place(db_path, staging) {
        Ok(()) => {
            // Retention is applied only now: the restore succeeded, and the
            // source snapshot of a snapshot restore stays protected (FR-6).
            let _ = store.prune(protected);
            Ok(snapshot)
        }
        Err(error) => {
            cleanup_staging(staging);
            // If the live database was put back, the pre-restore copy is
            // redundant; drop it so the snapshot set is exactly as before. If
            // the rollback could not run, keep the only remaining copy.
            if let Some(path) = &snapshot {
                if db_path.exists() {
                    let _ = fs::remove_file(path);
                }
            }
            Err(error)
        }
    }
}

/// Copies the live database into the snapshot store before it is replaced.
fn snapshot_live(
    db_path: &Path,
    store: &SnapshotStore,
    protected: &[PathBuf],
) -> Result<Option<PathBuf>, BackupError> {
    if !db_path.exists() {
        // First-ever restore: no live database to protect.
        return Ok(None);
    }
    let conn = Connection::open(db_path).map_err(|error| {
        BackupError::busy(format!(
            "cannot open {} for the pre-restore snapshot: {error}",
            db_path.display()
        ))
    })?;
    let path = store
        .create_protecting(&conn, "pre-restore", protected)
        .map_err(|error| {
            BackupError::busy(format!(
                "cannot snapshot the live database before restoring: {error}"
            ))
        })?;
    conn.close().map_err(|(_conn, error)| {
        BackupError::busy(format!(
            "cannot close the live database after snapshotting: {error}"
        ))
    })?;
    Ok(Some(path))
}

/// The swap protocol: drop the old journal files, move the live file aside,
/// rename staging into place, then delete the old file.
fn swap_into_place(db_path: &Path, staging: &Path) -> Result<(), BackupError> {
    remove_if_exists(&sidecar(db_path, "-wal"))?;
    remove_if_exists(&sidecar(db_path, "-shm"))?;
    // A hot rollback journal belongs to the database being replaced and must
    // not be replayed into the new one.
    remove_if_exists(&sidecar(db_path, "-journal"))?;

    let old = sidecar(db_path, ".restore-old");
    remove_if_exists(&old)?;

    let had_live = db_path.exists();
    if had_live {
        fs::rename(db_path, &old).map_err(|error| {
            BackupError::busy(format!(
                "cannot move the live database aside ({}): {error}",
                db_path.display()
            ))
        })?;
    }

    if let Err(error) = fs::rename(staging, db_path) {
        if had_live {
            // Put the original back before reporting; if even that fails the
            // caller keeps the pre-restore snapshot.
            let _ = fs::rename(&old, db_path);
        }
        return Err(BackupError::busy(format!(
            "cannot move the restored database into place ({}): {error}",
            db_path.display()
        )));
    }

    if had_live {
        // Leaving a stray backup file behind is harmless; failing the restore
        // now would misreport a successful swap.
        let _ = fs::remove_file(&old);
    }
    Ok(())
}

/// Inserts every table's rows in one transaction, parents first.
///
/// `meta` is intentionally not written: the migrations own that row and keep
/// `schema_version` in step with the staging file. The post-insert count check
/// still verifies that the backup declared the expected `meta` row.
fn insert_tables(tx: &Transaction<'_>, tables: &BackupData) -> Result<(), BackupError> {
    insert_settings(tx, &tables.settings)?;
    insert_prayer_log(tx, &tables.prayer_log)?;
    insert_recitation(tx, &tables.recitation)?;
    insert_quran_bookmarks(tx, &tables.quran_bookmarks)?;
    insert_quran_surah_notes(tx, &tables.quran_surah_notes)?;
    insert_quran_progress(tx, &tables.quran_progress)?;
    Ok(())
}

fn insert_settings(tx: &Transaction<'_>, rows: &[SettingRow]) -> Result<(), BackupError> {
    if rows.is_empty() {
        return Ok(());
    }
    let mut statement = tx
        .prepare("INSERT INTO settings (key, value) VALUES (?1, ?2)")
        .map_err(insert_error)?;
    for row in rows {
        statement
            .execute(params![row.key, row.value])
            .map_err(insert_error)?;
    }
    Ok(())
}

fn insert_prayer_log(tx: &Transaction<'_>, rows: &[PrayerLogRow]) -> Result<(), BackupError> {
    if rows.is_empty() {
        return Ok(());
    }
    let mut statement = tx
        .prepare(
            "INSERT INTO prayer_log (id, log_date, prayer, logged_at, status)
             VALUES (?1, ?2, ?3, ?4, ?5)",
        )
        .map_err(insert_error)?;
    for row in rows {
        statement
            .execute(params![
                row.id,
                row.log_date,
                row.prayer,
                row.logged_at,
                row.status
            ])
            .map_err(insert_error)?;
    }
    Ok(())
}

fn insert_recitation(tx: &Transaction<'_>, rows: &[RecitationRow]) -> Result<(), BackupError> {
    if rows.is_empty() {
        return Ok(());
    }
    let mut statement = tx
        .prepare(
            "INSERT INTO recitation (global_ayah, file_path, size_bytes, fetched_at)
             VALUES (?1, ?2, ?3, ?4)",
        )
        .map_err(insert_error)?;
    for row in rows {
        statement
            .execute(params![
                row.global_ayah,
                row.file_path,
                row.size_bytes,
                row.fetched_at
            ])
            .map_err(insert_error)?;
    }
    Ok(())
}

fn insert_quran_bookmarks(
    tx: &Transaction<'_>,
    rows: &[QuranBookmarkRow],
) -> Result<(), BackupError> {
    if rows.is_empty() {
        return Ok(());
    }
    let mut statement = tx
        .prepare(
            "INSERT INTO quran_bookmarks
                 (surah_id, ayah_number, note, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
        )
        .map_err(insert_error)?;
    for row in rows {
        statement
            .execute(params![
                row.surah_id,
                row.ayah_number,
                row.note,
                row.created_at,
                row.updated_at
            ])
            .map_err(insert_error)?;
    }
    Ok(())
}

fn insert_quran_surah_notes(
    tx: &Transaction<'_>,
    rows: &[QuranSurahNoteRow],
) -> Result<(), BackupError> {
    if rows.is_empty() {
        return Ok(());
    }
    let mut statement = tx
        .prepare(
            "INSERT INTO quran_surah_notes (surah_id, note, updated_at)
             VALUES (?1, ?2, ?3)",
        )
        .map_err(insert_error)?;
    for row in rows {
        statement
            .execute(params![row.surah_id, row.note, row.updated_at])
            .map_err(insert_error)?;
    }
    Ok(())
}

fn insert_quran_progress(
    tx: &Transaction<'_>,
    rows: &[QuranProgressRow],
) -> Result<(), BackupError> {
    if rows.is_empty() {
        return Ok(());
    }
    let mut statement = tx
        .prepare(
            "INSERT INTO quran_progress (surah_id, last_ayah, updated_at)
             VALUES (?1, ?2, ?3)",
        )
        .map_err(insert_error)?;
    for row in rows {
        statement
            .execute(params![row.surah_id, row.last_ayah, row.updated_at])
            .map_err(insert_error)?;
    }
    Ok(())
}

fn insert_error(error: rusqlite::Error) -> BackupError {
    BackupError::integrity(format!("the backup rows violate the schema: {error}"))
}

/// Row counts read from an open database; a table that predates the snapshot's
/// schema counts as zero.
fn table_counts(conn: &Connection) -> Result<Counts, BackupError> {
    Ok(Counts {
        meta: table_count(conn, "meta")?,
        prayer_log: table_count(conn, "prayer_log")?,
        quran_bookmarks: table_count(conn, "quran_bookmarks")?,
        quran_progress: table_count(conn, "quran_progress")?,
        quran_surah_notes: table_count(conn, "quran_surah_notes")?,
        recitation: table_count(conn, "recitation")?,
        settings: table_count(conn, "settings")?,
    })
}

fn table_count(conn: &Connection, table: &str) -> Result<u64, BackupError> {
    let exists = conn
        .query_row(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1",
            [table],
            |row| row.get::<_, i64>(0),
        )
        .optional()
        .map_err(staging_error)?;
    if exists.is_none() {
        return Ok(0);
    }
    let count: i64 = conn
        .query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |row| {
            row.get(0)
        })
        .map_err(staging_error)?;
    Ok(count as u64)
}

fn verify_integrity(conn: &Connection) -> Result<(), BackupError> {
    let verdict: String = conn
        .query_row("PRAGMA integrity_check", [], |row| row.get(0))
        .map_err(staging_error)?;
    if verdict == "ok" {
        Ok(())
    } else {
        Err(BackupError::integrity(format!(
            "PRAGMA integrity_check answered {verdict:?}"
        )))
    }
}

fn set_wal_mode(conn: &Connection) -> Result<(), BackupError> {
    let mode: String = conn
        .query_row("PRAGMA journal_mode = WAL", [], |row| row.get(0))
        .map_err(staging_error)?;
    if mode.eq_ignore_ascii_case("wal") {
        Ok(())
    } else {
        Err(BackupError::integrity(format!(
            "could not put the restored database in WAL mode (got {mode:?})"
        )))
    }
}

fn staging_error(error: rusqlite::Error) -> BackupError {
    BackupError::integrity(format!("staging database error: {error}"))
}

/// `<db_dir>/<db name>.restore-<UTC timestamp>.tmp`, beside the target so the
/// final rename stays on one volume.
fn staging_path(db_path: &Path) -> PathBuf {
    let stamp = Utc::now().format("%Y%m%dT%H%M%S%.9fZ");
    let name = db_path
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| "rafiq.db".to_string());
    let dir = db_path.parent().unwrap_or_else(|| Path::new("."));
    dir.join(format!("{name}.restore-{stamp}.tmp"))
}

/// Appends `suffix` to the full file name (`rafiq.db` → `rafiq.db-wal`), which
/// is where SQLite puts its sidecars.
fn sidecar(path: &Path, suffix: &str) -> PathBuf {
    let mut name = path.as_os_str().to_os_string();
    name.push(suffix);
    PathBuf::from(name)
}

fn remove_if_exists(path: &Path) -> Result<(), BackupError> {
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(BackupError::busy(format!(
            "cannot remove {}: {error}",
            path.display()
        ))),
    }
}

fn cleanup_staging(staging: &Path) {
    for path in [
        staging.to_path_buf(),
        sidecar(staging, "-wal"),
        sidecar(staging, "-shm"),
        sidecar(staging, "-journal"),
    ] {
        let _ = fs::remove_file(path);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::storage::backup::{payload_checksum, MetaRow};
    use serde_json::json;

    fn temp_root(tag: &str) -> PathBuf {
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        std::env::temp_dir().join(format!("rafiq-restore-{tag}-{unique}"))
    }

    fn db_path(root: &Path) -> PathBuf {
        root.join("rafiq.db")
    }

    /// A v4 file database with at least one row in every user table.
    fn seeded(root: &Path) -> Connection {
        let conn = db::init_db(root).unwrap();
        conn.execute_batch(
            "INSERT INTO settings (key, value) VALUES ('theme', 'night'), ('locale', 'id');
             INSERT INTO prayer_log (log_date, prayer, logged_at, status) VALUES
                 ('2026-12-01', 'fajr', '2026-12-01T04:30:00Z', 'on_time'),
                 ('2026-12-01', 'isha', '2026-12-01T18:30:00Z', 'qada');
             INSERT INTO recitation (global_ayah, file_path, size_bytes, fetched_at) VALUES
                 (1, 'recitation/1.mp3', 146830, '2026-12-01T12:00:00Z');
             INSERT INTO quran_bookmarks
                 (surah_id, ayah_number, note, created_at, updated_at) VALUES
                 (1, 1, 'Bismillah', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z'),
                 (2, 255, NULL, '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z');
             INSERT INTO quran_surah_notes (surah_id, note, updated_at) VALUES
                 (1, 'Al-Fatiha', '2026-12-01T00:00:00Z');
             INSERT INTO quran_progress (surah_id, last_ayah, updated_at) VALUES
                 (1, 3, '2026-12-01T00:00:00Z'),
                 (2, 5, '2026-12-01T00:00:00Z');",
        )
        .unwrap();
        conn
    }

    fn snapshot_set(store: &SnapshotStore) -> Vec<PathBuf> {
        store
            .list()
            .unwrap()
            .into_iter()
            .map(|snapshot| snapshot.path)
            .collect()
    }

    /// No staging file, its sidecars, or the swap's old copy may survive.
    fn assert_no_staging_files(root: &Path) {
        for entry in fs::read_dir(root).unwrap() {
            let name = entry.unwrap().file_name().to_string_lossy().into_owned();
            assert!(!name.contains(".restore-"), "leftover restore file: {name}");
            assert!(
                !name.ends_with(".restore-old"),
                "leftover restore file: {name}"
            );
        }
    }

    /// Recomputes the manifest after the test edits the rows.
    fn reseal(envelope: &mut Envelope, tables: &BackupData) {
        envelope.counts = Counts::of(tables);
        envelope.data = serde_json::to_value(tables).unwrap();
        envelope.payload_sha256 = payload_checksum(&envelope.data).unwrap();
    }

    #[test]
    fn read_backup_file_round_trips_a_valid_document() {
        let root = temp_root("read-valid");
        let envelope = backup::export_envelope(&crate::storage::test_memory_db()).unwrap();
        fs::create_dir_all(&root).unwrap();
        let path = root.join("backup.json");
        fs::write(&path, serde_json::to_vec(&envelope).unwrap()).unwrap();

        let parsed = read_backup_file(&path).unwrap();

        assert_eq!(parsed, envelope);
        validate(&parsed).unwrap();
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn read_backup_file_rejects_files_over_the_limit_before_parsing() {
        let root = temp_root("read-huge");
        fs::create_dir_all(&root).unwrap();
        let path = root.join("huge.json");
        let file = fs::File::create(&path).unwrap();
        file.set_len(MAX_BACKUP_BYTES + 1).unwrap();
        drop(file);

        let error = read_backup_file(&path).unwrap_err();

        assert_eq!(error.code(), "E_TOO_LARGE");
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn read_backup_file_reports_parse_failures_as_e_parse() {
        let root = temp_root("read-parse");
        fs::create_dir_all(&root).unwrap();
        let envelope = backup::export_envelope(&crate::storage::test_memory_db()).unwrap();
        let document = serde_json::to_vec(&envelope).unwrap();

        let non_json = root.join("notes.txt");
        fs::write(&non_json, b"this is not a backup").unwrap();
        assert_eq!(read_backup_file(&non_json).unwrap_err().code(), "E_PARSE");

        let truncated = root.join("truncated.json");
        fs::write(&truncated, &document[..document.len() / 2]).unwrap();
        assert_eq!(read_backup_file(&truncated).unwrap_err().code(), "E_PARSE");

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_truncated_edited_or_non_json_file_never_reaches_the_database() {
        let root = temp_root("bad-files");
        let store = SnapshotStore::new(root.join("snapshots"));
        let conn = seeded(&root);
        let envelope = backup::export_envelope(&conn).unwrap();
        let document = serde_json::to_vec(&envelope).unwrap();
        drop(conn);
        let before_bytes = fs::read(db_path(&root)).unwrap();
        let before_snapshots = snapshot_set(&store);

        let non_json = root.join("notes.txt");
        fs::write(&non_json, b"not a backup").unwrap();
        assert_eq!(read_backup_file(&non_json).unwrap_err().code(), "E_PARSE");

        let truncated = root.join("truncated.json");
        fs::write(&truncated, &document[..document.len() / 2]).unwrap();
        assert_eq!(read_backup_file(&truncated).unwrap_err().code(), "E_PARSE");

        // One edited byte inside the payload parses as JSON but fails the
        // checksum; validate is the gate a restore cannot pass.
        let mut edited = serde_json::to_value(&envelope).unwrap();
        edited["data"]["settings"][0]["value"] = json!("nighu");
        let edited_path = root.join("edited.json");
        fs::write(&edited_path, serde_json::to_vec(&edited).unwrap()).unwrap();
        let parsed = read_backup_file(&edited_path).unwrap();
        assert_eq!(validate(&parsed).unwrap_err().code(), "E_CHECKSUM");

        assert_eq!(fs::read(db_path(&root)).unwrap(), before_bytes);
        assert_eq!(snapshot_set(&store), before_snapshots);
        assert_no_staging_files(&root);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn validate_rejects_foreign_formats_and_newer_schemas() {
        let mut envelope = backup::export_envelope(&crate::storage::test_memory_db()).unwrap();

        envelope.format = "someone.else".to_string();
        assert_eq!(validate(&envelope).unwrap_err().code(), "E_FORMAT_TOO_NEW");

        envelope.format = backup::FORMAT.to_string();
        envelope.format_version = backup::FORMAT_VERSION + 1;
        assert_eq!(validate(&envelope).unwrap_err().code(), "E_FORMAT_TOO_NEW");

        envelope.format_version = backup::FORMAT_VERSION;
        envelope.schema_version = db::SCHEMA_VERSION + 1;
        assert_eq!(validate(&envelope).unwrap_err().code(), "E_SCHEMA_TOO_NEW");
    }

    #[test]
    fn validate_rejects_an_edited_payload_with_e_checksum() {
        let conn = crate::storage::test_memory_db();
        conn.execute(
            "INSERT INTO settings (key, value) VALUES ('theme', 'night')",
            [],
        )
        .unwrap();
        let mut envelope = backup::export_envelope(&conn).unwrap();
        envelope.data["settings"][0]["value"] = json!("nighu");

        assert_eq!(validate(&envelope).unwrap_err().code(), "E_CHECKSUM");
    }

    #[test]
    fn validate_rejects_counts_that_disagree_with_the_rows() {
        let mut envelope = backup::export_envelope(&crate::storage::test_memory_db()).unwrap();
        envelope.counts.settings += 1;

        assert_eq!(validate(&envelope).unwrap_err().code(), "E_COUNT_MISMATCH");
    }

    #[test]
    fn export_clear_restore_reproduces_every_row() {
        let root = temp_root("roundtrip");
        let store = SnapshotStore::new(root.join("snapshots"));

        let conn = seeded(&root);
        let envelope = backup::export_envelope(&conn).unwrap();
        let expected = envelope.tables().unwrap();
        conn.execute_batch(
            "DELETE FROM settings;
             DELETE FROM prayer_log;
             DELETE FROM recitation;
             DELETE FROM quran_bookmarks;
             DELETE FROM quran_surah_notes;
             DELETE FROM quran_progress;",
        )
        .unwrap();
        drop(conn);

        let summary = restore_envelope(&db_path(&root), &store, &envelope).unwrap();

        assert_eq!(summary.source_schema_version, db::SCHEMA_VERSION);
        assert_eq!(summary.counts, envelope.counts);
        let pre_restore = summary.pre_restore_snapshot.expect("a snapshot was taken");
        assert!(pre_restore.exists());

        let restored = Connection::open(db_path(&root)).unwrap();
        let reparsed = backup::export_envelope_at(&restored, "2026-12-04T00:00:00Z")
            .unwrap()
            .tables()
            .unwrap();
        assert_eq!(reparsed, expected, "every row of every table must match");

        // Counts read back over SQL, independent of the envelope path.
        assert_eq!(table_counts(&restored).unwrap(), envelope.counts);

        let mode: String = restored
            .query_row("PRAGMA journal_mode", [], |row| row.get(0))
            .unwrap();
        assert_eq!(mode, "wal", "the reopened app expects WAL mode");

        let snapshot = Connection::open(&pre_restore).unwrap();
        assert_eq!(
            table_counts(&snapshot).unwrap().prayer_log,
            0,
            "the pre-restore snapshot holds the cleared state"
        );

        drop(snapshot);
        drop(restored);
        assert_no_staging_files(&root);
        assert_eq!(snapshot_set(&store).len(), 1);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn an_empty_backup_clears_every_user_table() {
        let root = temp_root("empty");
        let store = SnapshotStore::new(root.join("snapshots"));
        let conn = seeded(&root);
        let empty = backup::export_envelope(&crate::storage::test_memory_db()).unwrap();
        drop(conn);

        restore_envelope(&db_path(&root), &store, &empty).unwrap();

        let restored = Connection::open(db_path(&root)).unwrap();
        let counts = table_counts(&restored).unwrap();
        assert_eq!(counts.settings, 0);
        assert_eq!(counts.prayer_log, 0);
        assert_eq!(counts.recitation, 0);
        assert_eq!(counts.quran_bookmarks, 0);
        assert_eq!(counts.quran_surah_notes, 0);
        assert_eq!(counts.quran_progress, 0);
        assert_eq!(counts.meta, 1, "migrations own the meta row");
        drop(restored);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_v2_backup_is_migrated_forward_with_all_rows_preserved() {
        let source_root = temp_root("v2-source");
        let conn = seeded(&source_root);
        let mut envelope = backup::export_envelope(&conn).unwrap();
        drop(conn);

        // Reshape the payload as a 1.4-era (v2) backup: only meta, settings,
        // and prayer_log existed, so the other tables carry no rows.
        let mut tables = envelope.tables().unwrap();
        tables.meta = vec![MetaRow {
            id: 1,
            schema_version: 2,
        }];
        tables.recitation.clear();
        tables.quran_bookmarks.clear();
        tables.quran_progress.clear();
        tables.quran_surah_notes.clear();
        envelope.schema_version = 2;
        reseal(&mut envelope, &tables);

        let target = temp_root("v2-target");
        let target_conn = db::init_db(&target).unwrap();
        target_conn
            .execute(
                "INSERT INTO settings (key, value) VALUES ('stale', 'value')",
                [],
            )
            .unwrap();
        drop(target_conn);
        let store = SnapshotStore::new(target.join("snapshots"));

        let summary = restore_envelope(&db_path(&target), &store, &envelope).unwrap();

        assert_eq!(summary.source_schema_version, 2);
        let restored = Connection::open(db_path(&target)).unwrap();
        assert_eq!(
            db::schema_version(&restored).unwrap(),
            db::SCHEMA_VERSION,
            "the restored v2 rows must be migrated forward"
        );
        assert_eq!(table_counts(&restored).unwrap(), envelope.counts);
        assert_eq!(
            restored
                .query_row(
                    "SELECT value FROM settings WHERE key = 'theme'",
                    [],
                    |row| row.get::<_, String>(0),
                )
                .unwrap(),
            "night"
        );
        assert_eq!(
            restored
                .query_row(
                    "SELECT COUNT(*) FROM settings WHERE key = 'stale'",
                    [],
                    |row| row.get::<_, i64>(0),
                )
                .unwrap(),
            0,
            "restore replaces, never merges"
        );
        assert_eq!(
            restored
                .query_row(
                    "SELECT status FROM prayer_log WHERE prayer = 'isha'",
                    [],
                    |row| row.get::<_, String>(0),
                )
                .unwrap(),
            "qada"
        );
        drop(restored);
        let _ = fs::remove_dir_all(&source_root);
        let _ = fs::remove_dir_all(&target);
    }

    #[test]
    fn a_rows_that_violate_the_schema_leave_the_database_and_snapshots_untouched() {
        let root = temp_root("bad-insert");
        let store = SnapshotStore::new(root.join("snapshots"));
        let conn = seeded(&root);
        let mut envelope = backup::export_envelope(&conn).unwrap();
        drop(conn);

        // A duplicate primary key passes validation (counts and checksum are
        // consistent) but fails inside the staging insert transaction.
        let mut tables = envelope.tables().unwrap();
        let duplicate = tables.quran_progress[0].clone();
        tables.quran_progress.push(duplicate);
        reseal(&mut envelope, &tables);

        let before_bytes = fs::read(db_path(&root)).unwrap();
        let before_snapshots = snapshot_set(&store);

        let error = restore_envelope(&db_path(&root), &store, &envelope).unwrap_err();

        assert_eq!(error.code(), "E_INTEGRITY");
        assert_eq!(
            fs::read(db_path(&root)).unwrap(),
            before_bytes,
            "the live database must be byte-identical"
        );
        assert_eq!(snapshot_set(&store), before_snapshots);
        assert_no_staging_files(&root);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_backup_with_a_wrong_meta_count_is_rejected_by_the_staging_check() {
        let root = temp_root("meta-count");
        let store = SnapshotStore::new(root.join("snapshots"));
        let conn = seeded(&root);
        let mut envelope = backup::export_envelope(&conn).unwrap();
        drop(conn);

        let mut tables = envelope.tables().unwrap();
        tables.meta.clear();
        reseal(&mut envelope, &tables);

        let before_bytes = fs::read(db_path(&root)).unwrap();
        let before_snapshots = snapshot_set(&store);

        let error = restore_envelope(&db_path(&root), &store, &envelope).unwrap_err();

        assert_eq!(error.code(), "E_INTEGRITY");
        assert_eq!(fs::read(db_path(&root)).unwrap(), before_bytes);
        assert_eq!(snapshot_set(&store), before_snapshots);
        assert_no_staging_files(&root);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn restore_snapshot_returns_the_database_to_the_snapshotted_state() {
        let root = temp_root("snapshot-restore");
        let store = SnapshotStore::new(root.join("snapshots"));
        let conn = seeded(&root);
        let snapshot = store.create(&conn, "pre-migration v3-to-v4").unwrap();
        let snapshotted = backup::export_envelope(&conn).unwrap();
        conn.execute(
            "INSERT INTO settings (key, value) VALUES ('added', 'later')",
            [],
        )
        .unwrap();
        conn.execute("DELETE FROM prayer_log", []).unwrap();
        let mutated = backup::export_envelope(&conn).unwrap();
        drop(conn);
        assert_ne!(snapshotted.counts, mutated.counts);

        let summary = restore_snapshot(&db_path(&root), &store, &snapshot).unwrap();

        assert_eq!(summary.source_schema_version, db::SCHEMA_VERSION);
        assert_eq!(summary.counts, snapshotted.counts);
        assert!(
            snapshot.exists(),
            "the restored snapshot is copied, never consumed"
        );

        let pre_restore = summary.pre_restore_snapshot.expect("a snapshot was taken");
        let pre_restore_conn = Connection::open(&pre_restore).unwrap();
        assert_eq!(
            table_counts(&pre_restore_conn).unwrap(),
            mutated.counts,
            "the pre-restore snapshot holds the state being replaced"
        );
        drop(pre_restore_conn);

        let restored = Connection::open(db_path(&root)).unwrap();
        assert_eq!(
            backup::export_envelope_at(&restored, "2026-12-04T00:00:00Z")
                .unwrap()
                .tables()
                .unwrap(),
            snapshotted.tables().unwrap()
        );
        assert_eq!(snapshot_set(&store).len(), 2);
        drop(restored);
        assert_no_staging_files(&root);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_pre_migration_snapshot_restores_and_reopens_at_the_current_schema() {
        let root = temp_root("old-snapshot");
        let store = SnapshotStore::new(root.join("snapshots"));
        fs::create_dir_all(&root).unwrap();

        let snapshot = {
            let mut conn = Connection::open(db_path(&root)).unwrap();
            db::apply_migrations_through(&mut conn, 2).unwrap();
            conn.execute_batch(
                "INSERT INTO settings (key, value) VALUES ('theme', 'night'), ('locale', 'id');
                 INSERT INTO prayer_log (log_date, prayer, logged_at, status) VALUES
                     ('2026-12-01', 'fajr', '2026-12-01T04:30:00Z', 'on_time');",
            )
            .unwrap();
            store.create(&conn, "pre-migration v2-to-v4").unwrap()
        };

        // Mutate the live v2 database after the snapshot, then restore.
        {
            let conn = Connection::open(db_path(&root)).unwrap();
            conn.execute(
                "INSERT INTO settings (key, value) VALUES ('stale', 'value')",
                [],
            )
            .unwrap();
        }

        let summary = restore_snapshot(&db_path(&root), &store, &snapshot).unwrap();

        assert_eq!(summary.source_schema_version, 2);
        assert_eq!(summary.counts.settings, 2);
        {
            let swapped = Connection::open(db_path(&root)).unwrap();
            assert_eq!(
                db::schema_version(&swapped).unwrap(),
                2,
                "restore_snapshot copies the old version; it does not migrate"
            );
        }

        // The Tauri layer reopens with init_db, which migrates forward.
        let reopened = db::init_db(&root).unwrap();
        assert_eq!(db::schema_version(&reopened).unwrap(), db::SCHEMA_VERSION);
        assert_eq!(
            reopened
                .query_row(
                    "SELECT value FROM settings WHERE key = 'theme'",
                    [],
                    |row| row.get::<_, String>(0),
                )
                .unwrap(),
            "night"
        );
        assert_eq!(
            reopened
                .query_row(
                    "SELECT COUNT(*) FROM settings WHERE key = 'stale'",
                    [],
                    |row| row.get::<_, i64>(0),
                )
                .unwrap(),
            0
        );
        drop(reopened);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn restore_snapshot_refuses_a_newer_schema_and_changes_nothing() {
        let root = temp_root("snapshot-newer");
        let store = SnapshotStore::new(root.join("snapshots"));
        let conn = seeded(&root);
        drop(conn);
        fs::create_dir_all(store.dir()).unwrap();
        let snapshot = store.dir().join("rafiq-20261204T120000Z-pre-restore.db");
        let snapshot_conn = Connection::open(&snapshot).unwrap();
        snapshot_conn
            .execute_batch(
                "CREATE TABLE meta (
                     id INTEGER PRIMARY KEY CHECK (id = 1),
                     schema_version INTEGER NOT NULL
                 );
                 INSERT INTO meta (id, schema_version) VALUES (1, 5);",
            )
            .unwrap();
        drop(snapshot_conn);

        let before_bytes = fs::read(db_path(&root)).unwrap();
        let before_snapshots = snapshot_set(&store);

        let error = restore_snapshot(&db_path(&root), &store, &snapshot).unwrap_err();

        assert_eq!(error.code(), "E_SCHEMA_TOO_NEW");
        assert_eq!(fs::read(db_path(&root)).unwrap(), before_bytes);
        assert_eq!(snapshot_set(&store), before_snapshots);
        assert_no_staging_files(&root);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn restore_snapshot_rejects_a_corrupt_file_with_e_integrity() {
        let root = temp_root("snapshot-corrupt");
        let store = SnapshotStore::new(root.join("snapshots"));
        let conn = seeded(&root);
        drop(conn);
        fs::create_dir_all(store.dir()).unwrap();
        let snapshot = store.dir().join("rafiq-20261204T120000Z-pre-restore.db");
        fs::write(&snapshot, b"this is not a sqlite database").unwrap();

        let before_bytes = fs::read(db_path(&root)).unwrap();
        let before_snapshots = snapshot_set(&store);

        let error = restore_snapshot(&db_path(&root), &store, &snapshot).unwrap_err();

        assert_eq!(error.code(), "E_INTEGRITY");
        assert_eq!(fs::read(db_path(&root)).unwrap(), before_bytes);
        assert_eq!(snapshot_set(&store), before_snapshots);
        assert_no_staging_files(&root);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn every_error_reports_a_stable_code_and_a_readable_message() {
        let cases = [
            (
                BackupError::parse("broken"),
                "E_PARSE",
                "broken".to_string(),
            ),
            (
                BackupError::Checksum,
                "E_CHECKSUM",
                "does not match its data".to_string(),
            ),
            (
                BackupError::FormatTooNew {
                    format: "someone.else".to_string(),
                    format_version: 9,
                },
                "E_FORMAT_TOO_NEW",
                "someone.else".to_string(),
            ),
            (
                BackupError::SchemaTooNew {
                    found: 9,
                    supported: 4,
                },
                "E_SCHEMA_TOO_NEW",
                "v9".to_string(),
            ),
            (
                BackupError::CountMismatch {
                    table: "settings",
                    declared: 2,
                    actual: 1,
                },
                "E_COUNT_MISMATCH",
                "declares 2 settings rows but carries 1".to_string(),
            ),
            (
                BackupError::integrity("torn"),
                "E_INTEGRITY",
                "torn".to_string(),
            ),
            (
                BackupError::TooLarge {
                    size: 70_000_000,
                    limit: MAX_BACKUP_BYTES,
                },
                "E_TOO_LARGE",
                "the limit is".to_string(),
            ),
            (BackupError::busy("locked"), "E_BUSY", "locked".to_string()),
        ];

        for (error, code, expected) in cases {
            assert_eq!(error.code(), code);
            let message = error.to_string();
            assert!(
                message.starts_with(&format!("{code}: ")),
                "message must start with its code: {message}"
            );
            assert!(
                message.contains(&expected),
                "{code} message must mention {expected:?}: {message}"
            );
        }
    }

    #[test]
    fn read_backup_file_reports_unreadable_paths_as_e_parse() {
        let root = temp_root("read-missing");
        fs::create_dir_all(&root).unwrap();

        let missing = read_backup_file(&root.join("absent.json")).unwrap_err();
        assert_eq!(missing.code(), "E_PARSE");
        assert!(missing.to_string().contains("cannot read"));

        // A directory is not a backup, and must not be opened as one.
        let directory = read_backup_file(&root).unwrap_err();
        assert_eq!(directory.code(), "E_PARSE");
        assert!(directory.to_string().contains("not a regular file"));

        let _ = fs::remove_dir_all(&root);
    }

    #[cfg(unix)]
    #[test]
    fn read_backup_file_refuses_to_follow_a_symlink() {
        let root = temp_root("read-symlink");
        fs::create_dir_all(&root).unwrap();
        let envelope = backup::export_envelope(&crate::storage::test_memory_db()).unwrap();
        let real = root.join("real.json");
        fs::write(&real, serde_json::to_vec(&envelope).unwrap()).unwrap();
        let link = root.join("link.json");
        std::os::unix::fs::symlink(&real, &link).unwrap();

        let error = read_backup_file(&link).unwrap_err();

        assert_eq!(error.code(), "E_PARSE");
        assert!(error.to_string().contains("not a regular file"));
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn restore_snapshot_rejects_a_path_that_is_not_a_snapshot() {
        let root = temp_root("snapshot-paths");
        let store = SnapshotStore::new(root.join("snapshots"));
        drop(seeded(&root));
        let before_bytes = fs::read(db_path(&root)).unwrap();

        let missing = restore_snapshot(&db_path(&root), &store, &root.join("nope.db")).unwrap_err();
        assert_eq!(missing.code(), "E_PARSE");
        assert!(missing.to_string().contains("cannot read snapshot"));

        let directory = restore_snapshot(&db_path(&root), &store, &root).unwrap_err();
        assert_eq!(directory.code(), "E_PARSE");
        assert!(directory.to_string().contains("not a regular file"));

        assert_eq!(fs::read(db_path(&root)).unwrap(), before_bytes);
        assert_no_staging_files(&root);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn restore_snapshot_rejects_a_file_without_a_schema_version() {
        let root = temp_root("snapshot-versionless");
        let store = SnapshotStore::new(root.join("snapshots"));
        drop(seeded(&root));
        fs::create_dir_all(store.dir()).unwrap();
        let snapshot = store.dir().join("rafiq-20261204T120000Z-pre-restore.db");
        Connection::open(&snapshot)
            .unwrap()
            .execute_batch(
                "CREATE TABLE meta (
                     id INTEGER PRIMARY KEY CHECK (id = 1),
                     schema_version INTEGER NOT NULL
                 );
                 INSERT INTO meta (id, schema_version) VALUES (1, 0);",
            )
            .unwrap();
        let before_bytes = fs::read(db_path(&root)).unwrap();

        let error = restore_snapshot(&db_path(&root), &store, &snapshot).unwrap_err();

        assert_eq!(error.code(), "E_INTEGRITY");
        assert!(error.to_string().contains("has no schema version"));
        assert_eq!(fs::read(db_path(&root)).unwrap(), before_bytes);
        assert_no_staging_files(&root);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_swap_that_cannot_clear_its_old_copy_leaves_the_database_untouched() {
        let root = temp_root("swap-blocked");
        let store = SnapshotStore::new(root.join("snapshots"));
        let conn = seeded(&root);
        let envelope = backup::export_envelope(&conn).unwrap();
        drop(conn);
        // A directory where the swap wants to move the live file aside makes
        // the sidecar cleanup fail before anything is renamed.
        fs::create_dir_all(sidecar(&db_path(&root), ".restore-old")).unwrap();
        let before_bytes = fs::read(db_path(&root)).unwrap();
        let before_snapshots = snapshot_set(&store);

        let error = restore_envelope(&db_path(&root), &store, &envelope).unwrap_err();

        assert_eq!(error.code(), "E_BUSY");
        assert!(error.to_string().contains("cannot remove"));
        assert_eq!(fs::read(db_path(&root)).unwrap(), before_bytes);
        assert_eq!(snapshot_set(&store), before_snapshots);
        fs::remove_dir_all(sidecar(&db_path(&root), ".restore-old")).unwrap();
        assert_no_staging_files(&root);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn staging_documents_sit_beside_the_database_they_replace() {
        let root = temp_root("staging-name");
        let db = db_path(&root);

        let staged = staging_path(&db);

        assert_eq!(staged.parent(), Some(root.as_path()));
        let name = staged.file_name().unwrap().to_string_lossy().into_owned();
        assert!(name.starts_with("rafiq.db.restore-"), "{name}");
        assert!(name.ends_with(".tmp"), "{name}");
        // A path with no file name still gets a usable name beside its parent.
        let fallback = staging_path(Path::new("/"));
        assert!(
            fallback
                .file_name()
                .unwrap()
                .to_string_lossy()
                .starts_with("rafiq.db.restore-"),
            "{fallback:?}"
        );
    }
}
