//! Backup export, inspection, and restore commands (FR-1, FR-3, FR-7, FR-9).
//!
//! Export and the two restore entry points are serialized by one process-wide
//! mutex: a restore swaps the database file underneath every other command, so
//! running them concurrently would race. Readers (`inspect_backup`,
//! `list_snapshots`) stay lock-free.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, TryLockError};
use std::time::{Duration, Instant};

use rafiq_core::storage::{
    export_envelope, init_db, read_backup_file, restore_envelope,
    restore_snapshot as restore_from_snapshot, validate, BackupError, Counts, Envelope,
    RestoreSummary, Snapshot, SnapshotStore,
};
use rusqlite::Connection;
use serde::Serialize;
use tauri::{Emitter, State};

use crate::commands::AppState;

/// The database file `init_db` opens inside the app data directory.
const DB_FILE: &str = "rafiq.db";

/// How long a backup command waits for another one before giving up with
/// `E_BUSY`. `try_lock` polls every 25 ms up to a 2 s deadline: long enough for
/// a normal snapshot or export, short enough that the UI never appears hung.
const LOCK_WAIT: Duration = Duration::from_secs(2);
const LOCK_POLL: Duration = Duration::from_millis(25);

/// Serializes export, restore, and snapshot mutations (NFR-5).
static BACKUP_LOCK: Mutex<()> = Mutex::new(());

/// Serializable IPC failure: `code` is the stable key the UI localizes.
#[derive(Debug, Serialize)]
pub struct CommandError {
    pub code: String,
    pub message: String,
}

impl CommandError {
    fn new(code: &str, message: impl Into<String>) -> Self {
        Self {
            code: code.to_string(),
            message: message.into(),
        }
    }
}

impl From<BackupError> for CommandError {
    fn from(error: BackupError) -> Self {
        Self::new(error.code(), error.to_string())
    }
}

/// The confirm-dialog summary of a chosen backup (FR-3).
#[derive(Debug, Serialize)]
pub struct BackupPreview {
    pub exported_at: String,
    pub app_version: String,
    pub schema_version: i64,
    pub counts: Counts,
}

/// One pre-restore snapshot on disk (FR-7).
#[derive(Debug, Serialize)]
pub struct SnapshotEntry {
    pub path: String,
    pub timestamp: String,
    pub reason: String,
}

/// What a completed restore replaced (FR-9).
#[derive(Debug, Serialize)]
pub struct RestoredBackup {
    pub source_schema_version: i64,
    pub counts: Counts,
    pub pre_restore_snapshot: Option<String>,
}

impl From<RestoreSummary> for RestoredBackup {
    fn from(summary: RestoreSummary) -> Self {
        Self {
            source_schema_version: summary.source_schema_version,
            counts: summary.counts,
            pre_restore_snapshot: summary
                .pre_restore_snapshot
                .map(|path| path.to_string_lossy().into_owned()),
        }
    }
}

/// Waits for the backup lock for at most [`LOCK_WAIT`], then reports `E_BUSY`.
///
/// A poisoned guard is recovered: the mutex protects no data, so a panic in a
/// previous command must not disable backups for the rest of the session.
fn lock_backup() -> Result<MutexGuard<'static, ()>, CommandError> {
    let deadline = Instant::now() + LOCK_WAIT;
    loop {
        match BACKUP_LOCK.try_lock() {
            Ok(guard) => return Ok(guard),
            Err(TryLockError::Poisoned(poisoned)) => return Ok(poisoned.into_inner()),
            Err(TryLockError::WouldBlock) if Instant::now() >= deadline => {
                return Err(CommandError::new(
                    "E_BUSY",
                    "another backup or restore is still running",
                ));
            }
            Err(TryLockError::WouldBlock) => std::thread::sleep(LOCK_POLL),
        }
    }
}

fn db_path(state: &AppState) -> PathBuf {
    state.data_dir.join(DB_FILE)
}

fn snapshot_store(state: &AppState) -> SnapshotStore {
    SnapshotStore::under_app_data(&state.data_dir)
}

fn preview(path: &Path) -> Result<BackupPreview, CommandError> {
    let envelope = read_backup_file(path)?;
    // The confirm dialog should surface a bad file before the user agrees.
    validate(&envelope)?;
    Ok(BackupPreview {
        exported_at: envelope.exported_at,
        app_version: envelope.app_version,
        schema_version: envelope.schema_version,
        counts: envelope.counts,
    })
}

/// Sibling temp file, so a crash mid-write leaves the destination untouched.
fn temp_path(path: &Path) -> PathBuf {
    let name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("backup");
    path.with_file_name(format!(".{name}.tmp"))
}

fn write_envelope(path: &Path, envelope: &Envelope) -> Result<(), CommandError> {
    let bytes = serde_json::to_vec_pretty(envelope).map_err(|error| {
        CommandError::new("E_IO", format!("cannot serialize the backup: {error}"))
    })?;
    let temp = temp_path(path);
    if let Err(error) = fs::write(&temp, bytes) {
        let _ = fs::remove_file(&temp);
        return Err(CommandError::new(
            "E_IO",
            format!("cannot write {}: {error}", temp.display()),
        ));
    }
    if let Err(error) = fs::rename(&temp, path) {
        let _ = fs::remove_file(&temp);
        return Err(CommandError::new(
            "E_IO",
            format!("cannot finish {}: {error}", path.display()),
        ));
    }
    Ok(())
}

fn snapshot_rows(store: &SnapshotStore) -> Result<Vec<SnapshotEntry>, CommandError> {
    let snapshots: Vec<Snapshot> = store
        .list()
        .map_err(|error| CommandError::new("E_IO", format!("cannot list snapshots: {error}")))?;
    Ok(snapshots
        .into_iter()
        .map(|snapshot| SnapshotEntry {
            path: snapshot.path.to_string_lossy().into_owned(),
            timestamp: snapshot.timestamp,
            reason: snapshot.reason,
        })
        .collect())
}

/// Reopens the database and installs it, so a restore never leaves the app
/// running against the placeholder connection.
fn reopen_database(state: &AppState) -> Result<(), CommandError> {
    let mut conn = state
        .conn
        .lock()
        .map_err(|_| CommandError::new("E_BUSY", "app state lock poisoned"))?;
    let reopened = init_db(&state.data_dir).map_err(|error| {
        CommandError::new(
            "E_INTEGRITY",
            format!("the database could not be reopened after the restore: {error}"),
        )
    })?;
    *conn = reopened;
    Ok(())
}

/// Takes the connection out of `AppState`, runs a path-based restore with no
/// connection held, then always reopens and installs a fresh connection.
///
/// The connection is replaced by an in-memory placeholder and dropped so the
/// live file's handle closes before the swap (required on Windows). The `conn`
/// mutex is only held while taking and while installing, never across `restore`.
fn swap_database<F>(state: &AppState, restore: F) -> Result<RestoreSummary, CommandError>
where
    F: FnOnce(&Path, &SnapshotStore) -> Result<RestoreSummary, BackupError>,
{
    let placeholder = Connection::open_in_memory().map_err(|error| {
        CommandError::new(
            "E_INTEGRITY",
            format!("cannot prepare the restore: {error}"),
        )
    })?;
    let previous = {
        let mut conn = state
            .conn
            .lock()
            .map_err(|_| CommandError::new("E_BUSY", "app state lock poisoned"))?;
        std::mem::replace(&mut *conn, placeholder)
    };
    drop(previous);

    let outcome = restore(&db_path(state), &snapshot_store(state));
    let reopened = reopen_database(state);

    match (outcome, reopened) {
        (Ok(summary), Ok(())) => Ok(summary),
        // A failed reopen is the more serious failure: the app has no database.
        (_, Err(error)) => Err(error),
        (Err(error), Ok(())) => Err(error.into()),
    }
}

/// Writes a validated envelope to `path` by renaming a sibling temp file over
/// the destination, so an existing backup is never truncated.
#[tauri::command]
pub fn export_backup(state: State<'_, AppState>, path: String) -> Result<(), CommandError> {
    let _guard = lock_backup()?;
    let envelope = {
        let conn = state
            .conn
            .lock()
            .map_err(|_| CommandError::new("E_BUSY", "app state lock poisoned"))?;
        export_envelope(&conn).map_err(|error| {
            CommandError::new("E_IO", format!("cannot read the database: {error}"))
        })?
    };
    write_envelope(Path::new(&path), &envelope)
}

/// Returns the summary shown before a restore, without writing anything (FR-3).
#[tauri::command]
pub fn inspect_backup(path: String) -> Result<BackupPreview, CommandError> {
    preview(Path::new(&path))
}

/// Replaces every table with the backup at `path` (FR-4) and tells the UI to
/// reload (FR-9).
#[tauri::command]
pub fn restore_backup(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    path: String,
) -> Result<RestoredBackup, CommandError> {
    let _guard = lock_backup()?;
    let envelope = read_backup_file(Path::new(&path))?;
    validate(&envelope)?;
    let summary = swap_database(&state, |db_path, store| {
        restore_envelope(db_path, store, &envelope)
    })?;
    let restored = RestoredBackup::from(summary);
    let _ = app.emit("backup:restored", &restored);
    Ok(restored)
}

/// Lists the newest pre-restore snapshots first (FR-7).
#[tauri::command]
pub fn list_snapshots(state: State<'_, AppState>) -> Result<Vec<SnapshotEntry>, CommandError> {
    snapshot_rows(&snapshot_store(&state))
}

/// Restores one of the snapshots listed by [`list_snapshots`] (FR-7).
#[tauri::command]
pub fn restore_snapshot(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    path: String,
) -> Result<RestoredBackup, CommandError> {
    let _guard = lock_backup()?;
    let snapshot = PathBuf::from(&path);
    let summary = swap_database(&state, |db_path, store| {
        restore_from_snapshot(db_path, store, &snapshot)
    })?;
    let restored = RestoredBackup::from(summary);
    let _ = app.emit("backup:restored", &restored);
    Ok(restored)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::test_support::{conn, test_dir};

    fn state(name: &str) -> AppState {
        let dir = test_dir(name);
        fs::create_dir_all(&dir).unwrap();
        AppState {
            conn: Mutex::new(init_db(&dir).expect("init db")),
            data_dir: dir,
        }
    }

    fn envelope_on_disk(name: &str) -> (PathBuf, Envelope) {
        let dir = test_dir(name);
        fs::create_dir_all(&dir).unwrap();
        let envelope = export_envelope(&conn(name)).expect("export envelope");
        let path = dir.join("backup.json");
        fs::write(&path, serde_json::to_vec_pretty(&envelope).unwrap()).unwrap();
        (path, envelope)
    }

    #[test]
    fn preview_reports_the_envelope_without_touching_the_file() {
        let (path, envelope) = envelope_on_disk("backup-preview");
        let before = fs::read(&path).unwrap();

        let summary = preview(&path).expect("preview");

        assert_eq!(summary.exported_at, envelope.exported_at);
        assert_eq!(summary.app_version, envelope.app_version);
        assert_eq!(summary.schema_version, envelope.schema_version);
        assert_eq!(summary.counts, envelope.counts);
        assert_eq!(fs::read(&path).unwrap(), before);
    }

    #[test]
    fn preview_rejects_a_file_that_is_not_a_backup() {
        let dir = test_dir("backup-preview-bad");
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("notes.json");
        fs::write(&path, b"{}").unwrap();

        let error = preview(&path).unwrap_err();

        assert_eq!(error.code, "E_PARSE");
        assert!(
            error.message.starts_with("E_PARSE:"),
            "unexpected message: {}",
            error.message
        );
    }

    #[test]
    fn write_envelope_replaces_the_destination_and_cleans_the_temp() {
        let (path, _) = envelope_on_disk("backup-write");
        fs::write(&path, b"stale").unwrap();

        let envelope = export_envelope(&conn("backup-write-source")).unwrap();
        write_envelope(&path, &envelope).unwrap();

        assert_eq!(read_backup_file(&path).unwrap(), envelope);
        assert!(!temp_path(&path).exists(), "temp file was not cleaned up");
    }

    #[test]
    fn snapshots_map_to_serializable_rows() {
        let dir = test_dir("backup-snapshots");
        let store = SnapshotStore::new(&dir);
        store
            .create(&conn("backup-snapshots-source"), "manual")
            .expect("create snapshot");

        let rows = snapshot_rows(&store).expect("list snapshots");

        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].reason, "manual");
        let json = serde_json::to_value(&rows[0]).unwrap();
        assert!(json.get("path").is_some());
        assert!(json.get("timestamp").is_some());
    }

    #[test]
    fn swap_database_installs_a_fresh_connection_on_success() {
        let state = state("backup-swap-ok");
        let summary = RestoreSummary {
            source_schema_version: 4,
            counts: Counts::default(),
            pre_restore_snapshot: None,
        };

        let restored = swap_database(&state, |_, _| Ok(summary)).expect("swap");

        assert_eq!(restored.source_schema_version, 4);
        let conn = state.conn.lock().unwrap();
        let meta: i64 = conn
            .query_row("select count(*) from meta", [], |row| row.get(0))
            .expect("reopened connection");
        assert_eq!(meta, 1);
    }

    #[test]
    fn a_failed_restore_still_reopens_a_working_connection() {
        let state = state("backup-swap-error");
        state
            .conn
            .lock()
            .unwrap()
            .execute(
                "insert into settings (key, value) values ('swap_sentinel', 'kept')",
                [],
            )
            .expect("seed setting");

        let error = swap_database(&state, |_, _| Err(BackupError::Checksum)).unwrap_err();

        assert_eq!(error.code, "E_CHECKSUM");
        let conn = state.conn.lock().unwrap();
        let value: String = conn
            .query_row(
                "select value from settings where key = 'swap_sentinel'",
                [],
                |row| row.get(0),
            )
            .expect("data survives the reopen");
        assert_eq!(value, "kept");
    }

    #[test]
    fn backup_errors_keep_their_stable_code() {
        let error = CommandError::from(BackupError::Checksum);
        assert_eq!(error.code, "E_CHECKSUM");
        assert!(error.message.starts_with("E_CHECKSUM:"));
    }
}
