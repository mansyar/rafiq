//! Backup export, inspection, and restore commands (FR-1, FR-3, FR-7, FR-9).
//!
//! Export and the two restore entry points are serialized by one process-wide
//! mutex: a restore swaps the database file underneath every other command, so
//! running them concurrently would race. Readers (`inspect_backup`,
//! `list_snapshots`) stay lock-free.

use std::fs;
use std::io::Write;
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
use tauri::{Emitter, Runtime, State};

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
///
/// The name is deterministic per attempt, but `write_private` opens with
/// `create_new`, so a pre-planted file or symlink is never written through.
fn temp_path(path: &Path, attempt: u32) -> PathBuf {
    let name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("backup");
    let suffix = if attempt == 0 {
        String::new()
    } else {
        format!("-{attempt}")
    };
    path.with_file_name(format!(".{name}.tmp{suffix}"))
}

/// Creates a new file only its owner can read, then writes `bytes` to it.
///
/// `create_new` keeps a symlink at the same path from redirecting the write,
/// and the Unix mode keeps a backup of the user's data out of other accounts'
/// reach.
fn write_private(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut options = fs::OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut file = options.open(path)?;
    file.write_all(bytes)?;
    file.sync_all()?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(path, fs::Permissions::from_mode(0o600))?;
    }
    Ok(())
}

fn write_envelope(path: &Path, envelope: &Envelope) -> Result<(), CommandError> {
    let bytes = serde_json::to_vec_pretty(envelope).map_err(|error| {
        CommandError::new("E_IO", format!("cannot serialize the backup: {error}"))
    })?;
    let mut written = None;
    for attempt in 0..8 {
        let temp = temp_path(path, attempt);
        match write_private(&temp, &bytes) {
            Ok(()) => {
                written = Some(Ok(temp));
                break;
            }
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(error) => {
                written = Some(Err((temp, error)));
                break;
            }
        }
    }
    let temp = match written {
        Some(Ok(temp)) => temp,
        Some(Err((temp, error))) => {
            let _ = fs::remove_file(&temp);
            return Err(CommandError::new(
                "E_IO",
                format!("cannot write {}: {error}", temp.display()),
            ));
        }
        None => {
            return Err(CommandError::new(
                "E_IO",
                format!("cannot find a free temporary name for {}", path.display()),
            ));
        }
    };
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

/// Runs a path-based restore while the `conn` mutex is held, so every other
/// database user waits for the finished database instead of observing the
/// placeholder (NFR-5).
///
/// The live connection is replaced by an in-memory placeholder and dropped, so
/// the file handle closes before the swap (required on Windows). The guard is
/// then held across the restore and the reopen: the reopened connection is
/// installed on success and on failure, and no command can query the empty
/// placeholder in between.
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
    let mut conn = state
        .conn
        .lock()
        .map_err(|_| CommandError::new("E_BUSY", "app state lock poisoned"))?;
    let previous = std::mem::replace(&mut *conn, placeholder);
    drop(previous);

    let outcome = restore(&db_path(state), &snapshot_store(state));
    // A failed reopen is the more serious failure: the app has no database.
    let reopened = init_db(&state.data_dir).map_err(|error| {
        CommandError::new(
            "E_INTEGRITY",
            format!("the database could not be reopened after the restore: {error}"),
        )
    })?;
    *conn = reopened;

    outcome.map_err(Into::into)
}

/// Writes a validated envelope to `path` by renaming a sibling temp file over
/// the destination, so an existing backup is never truncated.
fn export_to(state: &AppState, path: &Path) -> Result<(), CommandError> {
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
    write_envelope(path, &envelope)
}

/// Replaces every table with the backup at `path` (FR-4).
fn apply_backup_file(state: &AppState, path: &Path) -> Result<RestoredBackup, CommandError> {
    let _guard = lock_backup()?;
    let envelope = read_backup_file(path)?;
    validate(&envelope)?;
    let summary = swap_database(state, |db_path, store| {
        restore_envelope(db_path, store, &envelope)
    })?;
    Ok(RestoredBackup::from(summary))
}

/// Replaces every table with one of the listed snapshots (FR-7).
fn apply_snapshot(state: &AppState, snapshot: &Path) -> Result<RestoredBackup, CommandError> {
    let _guard = lock_backup()?;
    let summary = swap_database(state, |db_path, store| {
        restore_from_snapshot(db_path, store, snapshot)
    })?;
    Ok(RestoredBackup::from(summary))
}

/// Testable seam for [`restore_backup`]. `on_sync` runs once on success, after
/// both `AppState::conn` and `BACKUP_LOCK` are released (FR-1 / FR-2).
pub(crate) fn restore_backup_with_sync(
    state: &AppState,
    path: &Path,
    on_sync: impl FnOnce(),
) -> Result<RestoredBackup, CommandError> {
    let restored = apply_backup_file(state, path)?;
    on_sync();
    Ok(restored)
}

/// Testable seam for [`restore_snapshot`] with the same lock-free guarantee.
pub(crate) fn restore_snapshot_with_sync(
    state: &AppState,
    path: &Path,
    on_sync: impl FnOnce(),
) -> Result<RestoredBackup, CommandError> {
    let restored = apply_snapshot(state, path)?;
    on_sync();
    Ok(restored)
}

#[tauri::command]
pub fn export_backup(state: State<'_, AppState>, path: String) -> Result<(), CommandError> {
    export_to(state.inner(), Path::new(&path))
}

/// Returns the summary shown before a restore, without writing anything (FR-3).
#[tauri::command]
pub fn inspect_backup(path: String) -> Result<BackupPreview, CommandError> {
    preview(Path::new(&path))
}

/// Replaces every table with the backup at `path` (FR-4), reschedules the
/// reminders, refreshes the tray, then tells the UI to reload (FR-9).
#[tauri::command]
pub fn restore_backup<R: Runtime>(
    app: tauri::AppHandle<R>,
    state: State<'_, AppState>,
    path: String,
) -> Result<RestoredBackup, CommandError> {
    let restored = restore_backup_with_sync(state.inner(), Path::new(&path), || {
        crate::scheduler::request_reschedule();
        crate::tray::runtime::refresh_once(&app);
    })?;
    let _ = app.emit("backup:restored", &restored);
    Ok(restored)
}

/// Lists the newest pre-restore snapshots first (FR-7).
#[tauri::command]
pub fn list_snapshots(state: State<'_, AppState>) -> Result<Vec<SnapshotEntry>, CommandError> {
    snapshot_rows(&snapshot_store(state.inner()))
}

/// Restores one of the snapshots listed by [`list_snapshots`] (FR-7), then
/// reschedules the reminders and refreshes the tray.
#[tauri::command]
pub fn restore_snapshot<R: Runtime>(
    app: tauri::AppHandle<R>,
    state: State<'_, AppState>,
    path: String,
) -> Result<RestoredBackup, CommandError> {
    let restored = restore_snapshot_with_sync(state.inner(), Path::new(&path), || {
        crate::scheduler::request_reschedule();
        crate::tray::runtime::refresh_once(&app);
    })?;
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
        assert!(
            !temp_path(&path, 0).exists(),
            "temp file was not cleaned up"
        );
    }

    #[cfg(unix)]
    #[test]
    fn write_envelope_creates_an_owner_only_file() {
        use std::os::unix::fs::PermissionsExt;

        let (path, _) = envelope_on_disk("backup-perms");
        let envelope = export_envelope(&conn("backup-perms-source")).unwrap();

        write_envelope(&path, &envelope).unwrap();

        let mode = fs::metadata(&path).unwrap().permissions().mode();
        assert_eq!(
            mode & 0o077,
            0,
            "backup is readable by other users: {mode:o}"
        );
    }

    #[cfg(unix)]
    #[test]
    fn write_envelope_never_writes_through_a_planted_symlink() {
        let (path, envelope) = envelope_on_disk("backup-symlink");
        let victim = path.with_file_name("victim.txt");
        fs::write(&victim, b"do not touch").unwrap();
        std::os::unix::fs::symlink(&victim, temp_path(&path, 0)).unwrap();

        write_envelope(&path, &envelope).unwrap();

        assert_eq!(fs::read(&victim).unwrap(), b"do not touch");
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
    fn swap_database_holds_the_connection_lock_while_restoring() {
        let state = state("backup-swap-locked");
        let probe = &state;

        swap_database(&state, |_, _| {
            // Another command must wait for the finished database instead of
            // querying the empty in-memory placeholder.
            assert!(
                probe.conn.try_lock().is_err(),
                "the connection lock was released during the restore"
            );
            Ok(RestoreSummary {
                source_schema_version: 4,
                counts: Counts::default(),
                pre_restore_snapshot: None,
            })
        })
        .expect("swap");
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

    fn summary() -> RestoreSummary {
        RestoreSummary {
            source_schema_version: 4,
            counts: Counts::default(),
            pre_restore_snapshot: None,
        }
    }

    #[test]
    fn export_to_writes_a_backup_the_preview_can_read() {
        let state = state("backup-export-to");
        let target = test_dir("backup-export-to-file").join("chosen.json");
        fs::create_dir_all(target.parent().unwrap()).unwrap();

        export_to(&state, &target).expect("export");

        let written = read_backup_file(&target).expect("readable backup");
        assert_eq!(written.schema_version, 4);
        assert_eq!(preview(&target).unwrap().counts, written.counts);
        assert!(!temp_path(&target, 0).exists(), "temp file left behind");
    }

    #[test]
    fn export_to_reports_an_unwritable_destination_as_e_io() {
        let state = state("backup-export-denied");
        let missing_dir = test_dir("backup-export-denied-target").join("absent/chosen.json");

        let error = export_to(&state, &missing_dir).unwrap_err();

        assert_eq!(error.code, "E_IO");
        assert!(
            error.message.contains("cannot write"),
            "unexpected message: {}",
            error.message
        );
    }

    #[test]
    fn apply_backup_file_replaces_every_row_and_reports_the_counts() {
        let state = state("backup-apply-file");
        let envelope = {
            let conn = state.conn.lock().unwrap();
            conn.execute(
                "insert into settings (key, value) values ('theme', 'night')",
                [],
            )
            .unwrap();
            export_envelope(&conn).unwrap()
        };
        let path = test_dir("backup-apply-file-source").join("backup.json");
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, serde_json::to_vec(&envelope).unwrap()).unwrap();
        state
            .conn
            .lock()
            .unwrap()
            .execute(
                "insert into settings (key, value) values ('added_later', 'gone')",
                [],
            )
            .unwrap();

        let restored = apply_backup_file(&state, &path).expect("restore");

        assert_eq!(restored.counts, envelope.counts);
        assert!(restored.pre_restore_snapshot.is_some());
        let conn = state.conn.lock().unwrap();
        let keys: Vec<String> = conn
            .prepare("select key from settings order by key")
            .unwrap()
            .query_map([], |row| row.get(0))
            .unwrap()
            .map(Result::unwrap)
            .collect();
        assert_eq!(keys, vec!["theme".to_string()]);
    }

    #[test]
    fn apply_backup_file_refuses_a_bad_backup_without_changing_anything() {
        let state = state("backup-apply-bad");
        let path = test_dir("backup-apply-bad-file").join("edited.json");
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        let mut document = serde_json::to_value({
            let conn = state.conn.lock().unwrap();
            export_envelope(&conn).unwrap()
        })
        .unwrap();
        document["payload_sha256"] = serde_json::json!("0".repeat(64));
        fs::write(&path, serde_json::to_vec(&document).unwrap()).unwrap();

        let error = apply_backup_file(&state, &path).unwrap_err();

        assert_eq!(error.code, "E_CHECKSUM");
        let conn = state.conn.lock().unwrap();
        let meta: i64 = conn
            .query_row("select count(*) from meta", [], |row| row.get(0))
            .unwrap();
        assert_eq!(meta, 1, "the live database is still usable");
    }

    #[test]
    fn apply_snapshot_restores_the_rows_the_snapshot_holds() {
        let state = state("backup-apply-snapshot");
        {
            let conn = state.conn.lock().unwrap();
            conn.execute(
                "insert into settings (key, value) values ('snapshotted', 'yes')",
                [],
            )
            .unwrap();
        }
        let store = snapshot_store(&state);
        let snapshot = store
            .create(&state.conn.lock().unwrap(), "manual")
            .expect("snapshot");
        state
            .conn
            .lock()
            .unwrap()
            .execute("delete from settings", [])
            .unwrap();

        let restored = apply_snapshot(&state, &snapshot).expect("restore snapshot");

        assert_eq!(restored.counts.settings, 1);
        let conn = state.conn.lock().unwrap();
        let value: String = conn
            .query_row(
                "select value from settings where key = 'snapshotted'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(value, "yes");
    }

    #[test]
    fn swap_database_reports_a_poisoned_connection_lock() {
        let state = state("backup-swap-poisoned");
        let outcome = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            let _guard = state.conn.lock().unwrap();
            panic!("poison the connection mutex");
        }));
        assert!(outcome.is_err());

        let error = swap_database(&state, |_, _| Ok(summary())).unwrap_err();

        assert_eq!(error.code, "E_BUSY");
        assert!(error.message.contains("poisoned"));
    }

    #[test]
    fn swap_database_reports_a_reopen_failure_after_restoring() {
        let dir = test_dir("backup-swap-reopen");
        fs::create_dir_all(&dir).unwrap();
        let blocker = dir.join("not-a-directory");
        fs::write(&blocker, b"a file where the data directory should be").unwrap();
        let state = AppState {
            conn: Mutex::new(Connection::open_in_memory().unwrap()),
            data_dir: blocker,
        };

        let error = swap_database(&state, |_, _| Ok(summary())).unwrap_err();

        assert_eq!(error.code, "E_INTEGRITY");
        assert!(
            error.message.contains("could not be reopened"),
            "unexpected message: {}",
            error.message
        );
    }

    fn poisoned_state(name: &str) -> AppState {
        let state = state(name);
        let poison = &state;
        let outcome = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            let _guard = poison.conn.lock().unwrap();
            panic!("poison the connection mutex");
        }));
        assert!(outcome.is_err());
        assert!(state.conn.is_poisoned());
        state
    }

    #[test]
    fn restore_backup_with_sync_runs_hook_after_locks_are_released() {
        let state = state("backup-restore-sync-ok");
        let (path, _) = envelope_on_disk("backup-restore-sync-ok-file");
        let probe = &state;
        let mut calls = 0;

        let restored = restore_backup_with_sync(&state, &path, || {
            assert!(
                probe.conn.try_lock().is_ok(),
                "sync hook must run after the conn guard is dropped"
            );
            assert!(
                lock_backup().is_ok(),
                "sync hook must run after BACKUP_LOCK is dropped"
            );
            calls += 1;
        })
        .expect("restore");

        assert_eq!(calls, 1, "on_sync must run exactly once on success");
        assert_eq!(restored.source_schema_version, 4);
    }

    #[test]
    fn restore_snapshot_with_sync_runs_hook_after_locks_are_released() {
        let state = state("backup-snapshot-sync-ok");
        let snapshot = snapshot_store(&state)
            .create(&state.conn.lock().unwrap(), "manual")
            .expect("snapshot");
        let probe = &state;
        let mut calls = 0;

        let restored = restore_snapshot_with_sync(&state, &snapshot, || {
            assert!(
                probe.conn.try_lock().is_ok(),
                "sync hook must run after the conn guard is dropped"
            );
            assert!(
                lock_backup().is_ok(),
                "sync hook must run after BACKUP_LOCK is dropped"
            );
            calls += 1;
        })
        .expect("restore snapshot");

        assert_eq!(calls, 1, "on_sync must run exactly once on success");
        assert_eq!(restored.source_schema_version, 4);
    }

    #[test]
    fn restore_backup_with_sync_skips_hook_on_bad_checksum() {
        let state = state("backup-restore-sync-bad");
        let (path, _) = envelope_on_disk("backup-restore-sync-bad-file");
        let mut document = serde_json::to_value(read_backup_file(&path).unwrap()).unwrap();
        document["payload_sha256"] = serde_json::json!("0".repeat(64));
        fs::write(&path, serde_json::to_vec(&document).unwrap()).unwrap();
        let mut called = false;

        let error = restore_backup_with_sync(&state, &path, || called = true).unwrap_err();

        assert_eq!(error.code, "E_CHECKSUM");
        assert!(!called, "failed restores must not trigger the sync hook");
    }

    #[test]
    fn restore_snapshot_with_sync_skips_hook_on_missing_snapshot() {
        let state = state("backup-snapshot-sync-missing");
        let missing = test_dir("backup-snapshot-sync-missing-file").join("absent.db");
        let mut called = false;

        let error = restore_snapshot_with_sync(&state, &missing, || called = true).unwrap_err();

        assert_eq!(error.code, "E_PARSE");
        assert!(!called, "failed restores must not trigger the sync hook");
    }

    #[test]
    fn poisoned_conn_skips_both_restore_sync_hooks() {
        let (path, _) = envelope_on_disk("backup-restore-sync-poisoned-file");
        let backup_state = poisoned_state("backup-restore-sync-poisoned");
        let mut backup_called = false;
        let backup_error =
            restore_backup_with_sync(&backup_state, &path, || backup_called = true).unwrap_err();
        assert_eq!(backup_error.code, "E_BUSY");
        assert!(!backup_called, "a poisoned conn must not trigger the hook");

        let snapshot_state = poisoned_state("backup-snapshot-sync-poisoned");
        let mut snapshot_called = false;
        let snapshot_error =
            restore_snapshot_with_sync(&snapshot_state, Path::new("absent.db"), || {
                snapshot_called = true
            })
            .unwrap_err();
        assert_eq!(snapshot_error.code, "E_BUSY");
        assert!(
            !snapshot_called,
            "a poisoned conn must not trigger the hook"
        );
    }

    #[test]
    fn restore_commands_roundtrip_over_mock_ipc() {
        use std::sync::mpsc;
        use tauri::test::{get_ipc_response, mock_builder, mock_context, noop_assets};
        use tauri::webview::InvokeRequest;
        use tauri::{ipc::CallbackFn, ipc::InvokeBody, Listener, WebviewWindow};

        let dir = test_dir("backup-restore-ipc");
        fs::create_dir_all(&dir).unwrap();
        let state = AppState {
            conn: Mutex::new(init_db(&dir).expect("init db")),
            data_dir: dir.clone(),
        };
        let envelope = export_envelope(&state.conn.lock().unwrap()).expect("export envelope");
        let backup = dir.join("restore.json");
        fs::write(&backup, serde_json::to_vec(&envelope).unwrap()).unwrap();
        let mut bad_document = serde_json::to_value(&envelope).unwrap();
        bad_document["payload_sha256"] = serde_json::json!("0".repeat(64));
        let bad_backup = dir.join("bad-restore.json");
        fs::write(&bad_backup, serde_json::to_vec(&bad_document).unwrap()).unwrap();
        let snapshot = snapshot_store(&state)
            .create(&state.conn.lock().unwrap(), "manual")
            .expect("snapshot");

        let (tx, rx) = mpsc::channel();
        let app = mock_builder()
            .manage(state)
            .invoke_handler(tauri::generate_handler![restore_backup, restore_snapshot])
            .build(mock_context(noop_assets()))
            .expect("build mock app");
        let _listener = app.listen("backup:restored", move |_| {
            let _ = tx.send(());
        });
        let webview = WebviewWindow::builder(&app, "main", Default::default())
            .build()
            .expect("build mock webview");

        let invoke = |cmd: &str, path: &Path| -> Result<serde_json::Value, serde_json::Value> {
            let request = InvokeRequest {
                cmd: cmd.into(),
                callback: CallbackFn(0),
                error: CallbackFn(1),
                url: if cfg!(any(windows, target_os = "android")) {
                    "http://tauri.localhost"
                } else {
                    "tauri://localhost"
                }
                .parse()
                .unwrap(),
                body: InvokeBody::Json(serde_json::json!({
                    "path": path.to_str().expect("utf8 path")
                })),
                headers: Default::default(),
                invoke_key: tauri::test::INVOKE_KEY.to_string(),
            };
            match get_ipc_response(&webview, request) {
                Ok(body) => body
                    .deserialize::<serde_json::Value>()
                    .map_err(|error| serde_json::json!(error.to_string())),
                Err(error) => Err(error),
            }
        };

        // Both production wrappers keep their `{ path }` signature and run the
        // scheduler/tray hooks safely with no tray handles or scheduler thread.
        let restored = invoke("restore_backup", &backup).expect("restore_backup over IPC");
        assert_eq!(restored["source_schema_version"], 4);
        assert!(restored.get("counts").is_some());
        assert!(
            rx.recv_timeout(std::time::Duration::from_secs(1)).is_ok(),
            "restore_backup must emit backup:restored"
        );

        let restored = invoke("restore_snapshot", &snapshot).expect("restore_snapshot over IPC");
        assert_eq!(restored["source_schema_version"], 4);
        assert!(
            rx.recv_timeout(std::time::Duration::from_secs(1)).is_ok(),
            "restore_snapshot must emit backup:restored"
        );

        assert!(invoke("restore_backup", &bad_backup).is_err());
        assert!(
            rx.try_recv().is_err(),
            "a failed restore must not emit backup:restored"
        );
        assert!(invoke("restore_snapshot", &dir.join("absent.db")).is_err());
        assert!(
            rx.try_recv().is_err(),
            "a failed restore must not emit backup:restored"
        );
    }
}
