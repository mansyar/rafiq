//! Database initialization and schema versioning.

use rusqlite::{Connection, OptionalExtension};
use std::error::Error;
use std::path::{Path, PathBuf};

use super::snapshot::SnapshotStore;

/// Latest schema version understood by this build.
pub const SCHEMA_VERSION: i64 = 4;

pub(crate) type Result<T> = std::result::Result<T, Box<dyn Error>>;

/// Migration 1: initial schema — `meta` (schema version row) + `settings`.
const MIGRATION_001: &str = r#"
CREATE TABLE meta (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    schema_version INTEGER NOT NULL
);

CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
"#;

/// Migration 2: `prayer_log` — one row per (local date, prayer) for the five
/// obligatory prayers; the on-time/qada classification is captured once, at
/// log time, and never re-graded.
const MIGRATION_002: &str = r#"
CREATE TABLE prayer_log (
    id INTEGER PRIMARY KEY,
    log_date TEXT NOT NULL,
    prayer TEXT NOT NULL,
    logged_at TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('on_time', 'qada')),
    UNIQUE (log_date, prayer)
);
"#;

/// Migration 3: `recitation` — audio-index of downloaded per-ayah MP3s, one
/// row per globally numbered ayah (1..=6236) once cached locally.
const MIGRATION_003: &str = r#"
CREATE TABLE recitation (
    global_ayah INTEGER PRIMARY KEY CHECK (global_ayah BETWEEN 1 AND 6236),
    file_path TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    fetched_at TEXT NOT NULL
);
"#;

/// Migration 4: Quran bookmarks, per-surah study notes, and reading progress.
/// Rows store positions only (`surah_id`, `ayah_number`), never scripture or
/// translation text — those stay in the bundled Quran asset.
const MIGRATION_004: &str = r#"
CREATE TABLE quran_bookmarks (
    surah_id INTEGER NOT NULL CHECK (surah_id BETWEEN 1 AND 114),
    ayah_number INTEGER NOT NULL CHECK (ayah_number BETWEEN 1 AND 286),
    note TEXT CHECK (note IS NULL OR length(note) <= 500),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (surah_id, ayah_number)
);

CREATE TABLE quran_surah_notes (
    surah_id INTEGER PRIMARY KEY CHECK (surah_id BETWEEN 1 AND 114),
    note TEXT NOT NULL CHECK (length(note) BETWEEN 1 AND 2000),
    updated_at TEXT NOT NULL
);

CREATE TABLE quran_progress (
    surah_id INTEGER PRIMARY KEY CHECK (surah_id BETWEEN 1 AND 114),
    last_ayah INTEGER NOT NULL CHECK (last_ayah BETWEEN 1 AND 286),
    updated_at TEXT NOT NULL
);
"#;

const MIGRATIONS: &[&str] = &[MIGRATION_001, MIGRATION_002, MIGRATION_003, MIGRATION_004];

/// Resolve the on-disk app-data directory for this run.
///
/// Honors `TAURI_E2E_APP_DATA_DIR` when set to a non-empty value (used by the
/// E2E harness to give every test an ephemeral `tmpdir/rafiq-e2e-*` DB). Empty
/// or whitespace-only values fall back to the supplied `base`.
pub fn resolve_data_dir(base: &Path) -> PathBuf {
    if let Ok(val) = std::env::var("TAURI_E2E_APP_DATA_DIR") {
        let trimmed = val.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    base.to_path_buf()
}

#[cfg(test)]
fn env_guard() -> Option<String> {
    std::env::var("TAURI_E2E_APP_DATA_DIR").ok()
}

/// Serializes every test that mutates `TAURI_E2E_APP_DATA_DIR`: cargo runs
/// tests in parallel threads and process env is shared, so unsynchronized
/// set/remove races made these tests flaky on CI (Linux runner).
#[cfg(test)]
static ENV_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

#[cfg(test)]
fn restore_env(original: Option<String>) {
    match original {
        Some(v) => unsafe { std::env::set_var("TAURI_E2E_APP_DATA_DIR", v) },
        None => unsafe { std::env::remove_var("TAURI_E2E_APP_DATA_DIR") },
    }
}

/// Opens (or creates) the SQLite database at `app_data_dir/rafiq.db` and
/// applies any pending migrations, snapshotting first when a schema change is
/// pending. Idempotent on an existing database.
pub fn init_db(app_data_dir: &Path) -> Result<Connection> {
    std::fs::create_dir_all(app_data_dir)?;
    let mut conn = Connection::open(app_data_dir.join("rafiq.db"))?;
    run_migrations_with_store(&mut conn, &SnapshotStore::under_app_data(app_data_dir))?;
    Ok(conn)
}

/// Applies all pending migrations without taking a snapshot. Test-only: unit
/// tests open in-memory databases that have no snapshot directory.
#[cfg(test)]
pub(crate) fn run_migrations(conn: &mut Connection) -> Result<()> {
    migrate(conn, None)
}

/// `run_migrations` with a pre-migration snapshot (FR-6, AC-7).
pub(crate) fn run_migrations_with_store(
    conn: &mut Connection,
    store: &SnapshotStore,
) -> Result<()> {
    migrate(conn, Some(store))
}

/// Applies all pending migrations in order, tracking the current version in
/// `meta.schema_version`. Safe to call repeatedly.
fn migrate(conn: &mut Connection, store: Option<&SnapshotStore>) -> Result<()> {
    let current = schema_version(conn)?;

    // A brand-new database has nothing worth protecting; any other version
    // behind the current one is snapshotted before the first statement runs,
    // and a snapshot that cannot be written aborts the migration.
    if current > 0 && current < SCHEMA_VERSION {
        if let Some(store) = store {
            let reason = format!("pre-migration v{current}-to-v{SCHEMA_VERSION}");
            store.create(conn, &reason)?;
        }
    }

    apply_migrations_through(conn, SCHEMA_VERSION)
}

/// Applies every migration after the current version up to and including
/// `target`, updating `meta.schema_version` as it goes.
///
/// Restore uses this twice: once to build a staging database at the backup's
/// schema version before inserting its rows, and once to migrate those rows
/// forward to [`SCHEMA_VERSION`]. No snapshot is taken; the staging database
/// has no previous state worth protecting.
pub(crate) fn apply_migrations_through(conn: &mut Connection, target: i64) -> Result<()> {
    let current = schema_version(conn)?;
    for (index, migration) in MIGRATIONS.iter().enumerate() {
        let version = (index + 1) as i64;
        if version > current && version <= target {
            let tx = conn.transaction()?;
            tx.execute_batch(migration)?;
            tx.execute(
                "INSERT INTO meta (id, schema_version) VALUES (1, ?1)
                 ON CONFLICT(id) DO UPDATE SET schema_version = excluded.schema_version",
                [version],
            )?;
            tx.commit()?;
        }
    }
    Ok(())
}

/// Reads the current schema version. Returns 0 when the meta table is absent.
pub fn schema_version(conn: &Connection) -> Result<i64> {
    let meta_exists = conn
        .query_row(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'meta'",
            [],
            |row| row.get::<_, i64>(0),
        )
        .optional()?
        .is_some();

    if !meta_exists {
        return Ok(0);
    }

    Ok(
        conn.query_row("SELECT schema_version FROM meta WHERE id = 1", [], |row| {
            row.get::<_, i64>(0)
        })?,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Opens an in-memory database and applies all pending migrations.
    fn migrated_conn() -> Connection {
        let mut conn = Connection::open_in_memory().unwrap();
        run_migrations(&mut conn).unwrap();
        conn
    }

    #[test]
    fn migrations_bring_a_fresh_database_to_the_latest_schema() {
        let mut conn = Connection::open_in_memory().unwrap();

        run_migrations(&mut conn).unwrap();

        assert_eq!(SCHEMA_VERSION, 4);
        assert_eq!(schema_version(&conn).unwrap(), SCHEMA_VERSION);
    }

    #[test]
    fn migration_2_creates_prayer_log_with_unique_date_prayer() {
        let conn = migrated_conn();

        let exists: i64 = conn
            .query_row(
                "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'prayer_log'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(exists, 1);

        conn.execute(
            "INSERT INTO prayer_log (log_date, prayer, logged_at, status)
             VALUES ('2026-08-20', 'fajr', '2026-08-20T04:30:00Z', 'on_time')",
            [],
        )
        .unwrap();

        let duplicate = conn.execute(
            "INSERT INTO prayer_log (log_date, prayer, logged_at, status)
             VALUES ('2026-08-20', 'fajr', '2026-08-20T04:31:00Z', 'on_time')",
            [],
        );
        assert!(
            duplicate.is_err(),
            "duplicate (log_date, prayer) must be rejected"
        );

        conn.execute(
            "INSERT INTO prayer_log (log_date, prayer, logged_at, status)
             VALUES ('2026-08-20', 'dhuhr', '2026-08-20T11:30:00Z', 'on_time')",
            [],
        )
        .unwrap();
    }

    #[test]
    fn migration_3_creates_recitation_audio_index() {
        let conn = migrated_conn();

        let exists: i64 = conn
            .query_row(
                "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'recitation'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(exists, 1);

        conn.execute(
            "INSERT INTO recitation (global_ayah, file_path, size_bytes, fetched_at)
             VALUES (1, 'recitation/1.mp3', 146830, '2026-08-20T12:00:00Z')",
            [],
        )
        .unwrap();

        let below = conn.execute(
            "INSERT INTO recitation (global_ayah, file_path, size_bytes, fetched_at)
             VALUES (0, 'recitation/0.mp3', 1, '2026-08-20T12:00:00Z')",
            [],
        );
        assert!(below.is_err(), "global_ayah 0 must be rejected");

        let above = conn.execute(
            "INSERT INTO recitation (global_ayah, file_path, size_bytes, fetched_at)
             VALUES (6237, 'recitation/6237.mp3', 1, '2026-08-20T12:00:00Z')",
            [],
        );
        assert!(above.is_err(), "global_ayah 6237 must be rejected");
    }

    #[test]
    fn migration_4_creates_quran_bookmark_note_and_progress_tables() {
        let conn = migrated_conn();

        for table in ["quran_bookmarks", "quran_surah_notes", "quran_progress"] {
            let exists: i64 = conn
                .query_row(
                    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1",
                    [table],
                    |row| row.get(0),
                )
                .unwrap();
            assert_eq!(exists, 1, "{table} must exist");
        }
    }

    #[test]
    fn migration_4_upgrades_a_v3_database_and_preserves_existing_rows() {
        let mut conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(MIGRATION_001).unwrap();
        conn.execute_batch(MIGRATION_002).unwrap();
        conn.execute_batch(MIGRATION_003).unwrap();
        conn.execute("INSERT INTO meta (id, schema_version) VALUES (1, 3)", [])
            .unwrap();
        conn.execute(
            "INSERT INTO settings (key, value) VALUES ('locale', 'en')",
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

        assert_eq!(schema_version(&conn).unwrap(), 3);
        run_migrations(&mut conn).unwrap();

        assert_eq!(schema_version(&conn).unwrap(), 4);
        assert_eq!(
            conn.query_row(
                "SELECT value FROM settings WHERE key = 'locale'",
                [],
                |row| { row.get::<_, String>(0) }
            )
            .unwrap(),
            "en"
        );
        assert_eq!(
            conn.query_row("SELECT COUNT(*) FROM prayer_log", [], |row| row
                .get::<_, i64>(0))
                .unwrap(),
            1
        );
        assert_eq!(
            conn.query_row("SELECT COUNT(*) FROM recitation", [], |row| row
                .get::<_, i64>(0))
                .unwrap(),
            1
        );
        for table in ["quran_bookmarks", "quran_surah_notes", "quran_progress"] {
            let exists: i64 = conn
                .query_row(
                    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1",
                    [table],
                    |row| row.get(0),
                )
                .unwrap();
            assert_eq!(exists, 1, "{table} must exist after upgrade");
        }
    }

    #[test]
    fn migrations_are_idempotent_on_an_existing_database() {
        let mut conn = migrated_conn();

        run_migrations(&mut conn).unwrap();

        assert_eq!(schema_version(&conn).unwrap(), SCHEMA_VERSION);
    }

    /// A unique directory outside any app-data path, removed by the test.
    fn temp_dir(tag: &str) -> PathBuf {
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        std::env::temp_dir().join(format!("rafiq-db-{tag}-{unique}"))
    }

    /// Seeds an in-memory database at schema v2, as a 1.4-era install would be.
    fn v2_conn() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(MIGRATION_001).unwrap();
        conn.execute_batch(MIGRATION_002).unwrap();
        conn.execute("INSERT INTO meta (id, schema_version) VALUES (1, 2)", [])
            .unwrap();
        conn.execute(
            "INSERT INTO settings (key, value) VALUES ('locale', 'en')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO prayer_log (log_date, prayer, logged_at, status)
             VALUES ('2026-12-01', 'fajr', '2026-12-01T04:30:00Z', 'on_time')",
            [],
        )
        .unwrap();
        conn
    }

    #[test]
    fn migration_takes_a_snapshot_that_opens_at_the_previous_version() {
        let root = temp_dir("snapshot-migrate");
        let store = SnapshotStore::new(root.join("snapshots"));
        let mut conn = v2_conn();

        run_migrations_with_store(&mut conn, &store).unwrap();

        assert_eq!(schema_version(&conn).unwrap(), SCHEMA_VERSION);
        let snapshots = store.list().unwrap();
        assert_eq!(snapshots.len(), 1, "one pre-migration snapshot");
        assert_eq!(
            snapshots[0].reason,
            format!("pre-migration-v2-to-v{SCHEMA_VERSION}")
        );

        let snapshot = Connection::open(&snapshots[0].path).unwrap();
        assert_eq!(schema_version(&snapshot).unwrap(), 2);
        assert_eq!(
            snapshot
                .query_row("SELECT COUNT(*) FROM prayer_log", [], |row| row
                    .get::<_, i64>(0))
                .unwrap(),
            1,
            "the snapshot keeps the rows the migration will upgrade"
        );
        let recitation: i64 = snapshot
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE name = 'recitation'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(recitation, 0, "the snapshot predates migration 3");

        drop(snapshot);
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn fresh_database_needs_no_snapshot() {
        let root = temp_dir("snapshot-fresh");
        let store = SnapshotStore::new(root.join("snapshots"));
        let mut conn = Connection::open_in_memory().unwrap();

        run_migrations_with_store(&mut conn, &store).unwrap();

        assert_eq!(schema_version(&conn).unwrap(), SCHEMA_VERSION);
        assert!(store.list().unwrap().is_empty(), "nothing to protect yet");
        assert!(!store.dir().exists(), "a fresh database writes no snapshot");
    }

    #[test]
    fn migration_fails_closed_when_the_snapshot_cannot_be_written() {
        let root = temp_dir("snapshot-blocked");
        std::fs::create_dir_all(&root).unwrap();
        // A file where the snapshot directory belongs makes it unwritable.
        let blocker = root.join("snapshots");
        std::fs::write(&blocker, b"not a directory").unwrap();
        let store = SnapshotStore::new(&blocker);
        let mut conn = v2_conn();

        let error = run_migrations_with_store(&mut conn, &store).unwrap_err();

        assert!(!error.to_string().is_empty());
        assert_eq!(
            schema_version(&conn).unwrap(),
            2,
            "no migration may run without a snapshot"
        );
        let recitation: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE name = 'recitation'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(recitation, 0, "migration 3 must not have applied");

        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn resolve_data_dir_falls_back_when_env_absent() {
        let _lock = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let original = env_guard();
        unsafe { std::env::remove_var("TAURI_E2E_APP_DATA_DIR") };
        let base = Path::new("/tmp/base");
        assert_eq!(resolve_data_dir(base), base.to_path_buf());
        restore_env(original);
    }

    #[test]
    fn resolve_data_dir_honors_env_when_set() {
        let _lock = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let original = env_guard();
        unsafe { std::env::set_var("TAURI_E2E_APP_DATA_DIR", "/tmp/e2e-override") };
        let base = Path::new("/tmp/base");
        assert_eq!(resolve_data_dir(base), PathBuf::from("/tmp/e2e-override"));
        restore_env(original);
    }

    #[test]
    fn resolve_data_dir_trims_whitespace_and_ignores_empty() {
        let _lock = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let original = env_guard();
        unsafe { std::env::set_var("TAURI_E2E_APP_DATA_DIR", "  /tmp/trimmed  ") };
        let base = Path::new("/tmp/base");
        assert_eq!(resolve_data_dir(base), PathBuf::from("/tmp/trimmed"));
        unsafe { std::env::set_var("TAURI_E2E_APP_DATA_DIR", "   ") };
        assert_eq!(resolve_data_dir(base), base.to_path_buf());
        unsafe { std::env::set_var("TAURI_E2E_APP_DATA_DIR", "") };
        assert_eq!(resolve_data_dir(base), base.to_path_buf());
        restore_env(original);
    }

    #[test]
    fn init_db_uses_resolved_ephemeral_dir() {
        // This replicates the spec's "when TAURI_E2E_APP_DATA_DIR is set, init_db uses that dir"
        // via the resolve helper + init_db, proving the harness contract.
        let _lock = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let original = env_guard();
        let ephemeral = std::env::temp_dir().join(format!(
            "rafiq-e2e-test-{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        unsafe { std::env::set_var("TAURI_E2E_APP_DATA_DIR", &ephemeral) };
        let base = Path::new("/tmp/ignored-base");
        let resolved = resolve_data_dir(base);
        assert_eq!(resolved, ephemeral);
        let conn = init_db(&resolved).unwrap();
        assert_eq!(schema_version(&conn).unwrap(), SCHEMA_VERSION);
        // Verify DB file was created in ephemeral, not in base
        assert!(ephemeral.join("rafiq.db").exists());
        assert!(!base.join("rafiq.db").exists());
        // Cleanup
        let _ = std::fs::remove_file(ephemeral.join("rafiq.db"));
        let _ = std::fs::remove_dir(&ephemeral);
        restore_env(original);
    }
}
