//! Pre-migration and pre-restore database snapshots.
//!
//! A snapshot is a full SQLite copy written with `VACUUM INTO`, which produces
//! a consistent database even while the live connection has an open WAL
//! (FR-6, NFR-2). Files are named `rafiq-<UTC timestamp>-<reason slug>.db` so a
//! plain string sort is a chronological sort; only the newest
//! [`SNAPSHOT_RETENTION`] are kept, and a snapshot is listed only after
//! `PRAGMA integrity_check` returns `ok` (NFR-4).

use std::error::Error;
use std::io;
use std::path::{Path, PathBuf};

use chrono::{DateTime, TimeDelta, Utc};
use rusqlite::{Connection, OpenFlags};

/// Number of snapshot files retention keeps (FR-6).
pub const SNAPSHOT_RETENTION: usize = 5;

const FILE_PREFIX: &str = "rafiq-";
const FILE_SUFFIX: &str = ".db";
const TIMESTAMP_FORMAT: &str = "%Y%m%dT%H%M%SZ";
const TIMESTAMP_LEN: usize = 16;

type Result<T> = std::result::Result<T, Box<dyn Error>>;

/// One snapshot file on disk.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Snapshot {
    /// Path to the `.db` copy.
    pub path: PathBuf,
    /// UTC timestamp decoded from the filename, `YYYYMMDDTHHMMSSZ`.
    pub timestamp: String,
    /// Slugified reason decoded from the filename, e.g. `pre-restore`.
    pub reason: String,
}

impl Snapshot {
    fn from_path(path: PathBuf) -> Option<Self> {
        let name = path.file_name()?.to_str()?;
        let (timestamp, reason) = parse_filename(name)?;
        Some(Self {
            path,
            timestamp,
            reason,
        })
    }
}

/// Directory of database snapshots plus the retention policy.
#[derive(Debug, Clone)]
pub struct SnapshotStore {
    dir: PathBuf,
}

impl SnapshotStore {
    /// A store rooted at `dir`; the directory is created on first write.
    pub fn new(dir: impl Into<PathBuf>) -> Self {
        Self { dir: dir.into() }
    }

    /// The layout `init_db` uses: `<app_data_dir>/snapshots`.
    pub fn under_app_data(app_data_dir: &Path) -> Self {
        Self::new(app_data_dir.join("snapshots"))
    }

    /// Directory holding the snapshots.
    pub fn dir(&self) -> &Path {
        &self.dir
    }

    /// Copies `conn` into a new snapshot and applies retention.
    pub fn create(&self, conn: &Connection, reason: &str) -> Result<PathBuf> {
        self.create_protecting(conn, reason, &[])
    }

    /// [`Self::create`] that never prunes a path in `protected`, so a restore
    /// can keep the snapshot it is reading (spec edge case).
    pub fn create_protecting(
        &self,
        conn: &Connection,
        reason: &str,
        protected: &[PathBuf],
    ) -> Result<PathBuf> {
        self.create_at(conn, Utc::now(), reason, protected)
    }

    fn create_at(
        &self,
        conn: &Connection,
        mut at: DateTime<Utc>,
        reason: &str,
        protected: &[PathBuf],
    ) -> Result<PathBuf> {
        let slug = slugify(reason);
        if slug.is_empty() {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "snapshot reason needs at least one alphanumeric character",
            )
            .into());
        }
        std::fs::create_dir_all(&self.dir)?;
        #[cfg(unix)]
        restrict_permissions(&self.dir, 0o700)?;

        let path = loop {
            let candidate = self.dir.join(file_name(&at, &slug));
            if !candidate.exists() {
                break candidate;
            }
            // `VACUUM INTO` refuses an existing target; never overwrite a
            // snapshot, move to the next second instead.
            at += TimeDelta::seconds(1);
        };

        let target = path.to_str().ok_or_else(|| {
            io::Error::new(io::ErrorKind::InvalidInput, "snapshot path is not UTF-8")
        })?;
        conn.execute("VACUUM INTO ?1", [target])?;
        // `VACUUM INTO` creates the file itself, so restrict it immediately after
        // it exists; snapshots hold the same private data as the live database.
        #[cfg(unix)]
        restrict_permissions(&path, 0o600)?;

        // Retention is best effort: an undeletable old snapshot must not abort the
        // migration or restore that asked for this one.
        let _ = self.prune(protected);
        Ok(path)
    }

    /// Every readable, integrity-checked snapshot, newest first.
    ///
    /// A corrupt or unreadable file is skipped rather than failing the list
    /// (NFR-4).
    pub fn list(&self) -> Result<Vec<Snapshot>> {
        let mut snapshots = self.snapshot_files()?;
        snapshots.sort_by(|left, right| right.path.cmp(&left.path));
        snapshots.retain(|snapshot| integrity_ok(&snapshot.path));
        Ok(snapshots)
    }

    /// Deletes the oldest snapshots until [`SNAPSHOT_RETENTION`] remain.
    ///
    /// Paths in `protected` are never deleted. Only files matching the snapshot
    /// naming pattern count toward retention. A file that cannot be deleted is
    /// skipped rather than stopping the sweep, so one locked snapshot cannot
    /// silently disable retention for everything newer.
    pub fn prune(&self, protected: &[PathBuf]) -> Result<()> {
        let mut snapshots = self.snapshot_files()?;
        snapshots.sort_by(|left, right| left.path.cmp(&right.path));
        let mut remaining = snapshots.len();
        for snapshot in snapshots {
            if remaining <= SNAPSHOT_RETENTION {
                break;
            }
            if protected.contains(&snapshot.path) {
                continue;
            }
            match std::fs::remove_file(&snapshot.path) {
                Ok(()) => remaining -= 1,
                Err(error) if error.kind() == io::ErrorKind::NotFound => remaining -= 1,
                Err(_) => continue,
            }
        }
        Ok(())
    }

    /// Files in `dir` whose names match the snapshot pattern.
    fn snapshot_files(&self) -> Result<Vec<Snapshot>> {
        let entries = match std::fs::read_dir(&self.dir) {
            Ok(entries) => entries,
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(error) => return Err(error.into()),
        };
        let mut snapshots = Vec::new();
        for entry in entries {
            let entry = entry?;
            // `FileType::is_file` is false for symlinks, so nothing is followed.
            if !entry.file_type()?.is_file() {
                continue;
            }
            if let Some(snapshot) = Snapshot::from_path(entry.path()) {
                snapshots.push(snapshot);
            }
        }
        Ok(snapshots)
    }
}

/// `rafiq-YYYYMMDDTHHMMSSZ-<slug>.db`.
fn file_name(at: &DateTime<Utc>, slug: &str) -> String {
    format!(
        "{FILE_PREFIX}{}-{slug}{FILE_SUFFIX}",
        at.format(TIMESTAMP_FORMAT)
    )
}

/// Lowercase ASCII alphanumerics with runs of anything else collapsed to `-`.
fn slugify(reason: &str) -> String {
    let mut slug = String::new();
    for character in reason.chars() {
        if character.is_ascii_alphanumeric() {
            slug.push(character.to_ascii_lowercase());
        } else if !slug.is_empty() && !slug.ends_with('-') {
            slug.push('-');
        }
    }
    while slug.ends_with('-') {
        slug.pop();
    }
    slug
}

/// Splits `rafiq-<timestamp>-<reason>.db` into its timestamp and reason.
fn parse_filename(name: &str) -> Option<(String, String)> {
    let rest = name.strip_prefix(FILE_PREFIX)?.strip_suffix(FILE_SUFFIX)?;
    if rest.len() <= TIMESTAMP_LEN {
        return None;
    }
    let (timestamp, tail) = rest.split_at(TIMESTAMP_LEN);
    if !is_timestamp(timestamp) {
        return None;
    }
    let reason = tail.strip_prefix('-')?;
    if reason.is_empty() {
        return None;
    }
    Some((timestamp.to_string(), reason.to_string()))
}

/// True for the fixed-width `YYYYMMDDTHHMMSSZ` shape.
fn is_timestamp(value: &str) -> bool {
    let bytes = value.as_bytes();
    bytes.len() == TIMESTAMP_LEN
        && bytes[8] == b'T'
        && bytes[15] == b'Z'
        && bytes[..8].iter().all(u8::is_ascii_digit)
        && bytes[9..15].iter().all(u8::is_ascii_digit)
}

/// `PRAGMA integrity_check` must answer `ok` before a snapshot is offered
/// (NFR-4). Unreadable files answer `false`.
fn integrity_ok(path: &Path) -> bool {
    let Ok(conn) = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY) else {
        return false;
    };
    conn.query_row("PRAGMA integrity_check", [], |row| row.get::<_, String>(0))
        .is_ok_and(|verdict| verdict == "ok")
}

/// Tightens a file or directory to owner-only access.
///
/// The app data is personal (prayer history, notes, bookmarks), so backups and
/// snapshots must not be readable by other local users.
#[cfg(unix)]
fn restrict_permissions(path: &Path, mode: u32) -> io::Result<()> {
    use std::os::unix::fs::PermissionsExt;
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(mode))
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    /// A store outside any app-data directory, plus the root to remove.
    fn temp_store(tag: &str) -> (SnapshotStore, PathBuf) {
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let root = std::env::temp_dir().join(format!("rafiq-snapshot-{tag}-{unique}"));
        (SnapshotStore::new(root.join("snapshots")), root)
    }

    fn seeded_conn() -> Connection {
        let conn = crate::storage::test_memory_db();
        conn.execute(
            "INSERT INTO settings (key, value) VALUES ('theme', 'night')",
            [],
        )
        .unwrap();
        conn
    }

    fn at(second: u32) -> DateTime<Utc> {
        Utc.with_ymd_and_hms(2026, 12, 4, 8, 15, second).unwrap()
    }

    fn files(store: &SnapshotStore) -> usize {
        store.snapshot_files().unwrap().len()
    }

    #[cfg(unix)]
    #[test]
    fn snapshots_and_their_directory_are_owner_only() {
        use std::os::unix::fs::PermissionsExt;

        let (store, root) = temp_store("perms");
        let conn = seeded_conn();

        let path = store.create_protecting(&conn, "pre-restore", &[]).unwrap();

        let file_mode = std::fs::metadata(&path).unwrap().permissions().mode();
        let dir_mode = std::fs::metadata(&store.dir).unwrap().permissions().mode();
        assert_eq!(
            file_mode & 0o077,
            0,
            "snapshot is readable by other users: {file_mode:o}"
        );
        assert_eq!(
            dir_mode & 0o077,
            0,
            "snapshot directory is readable by other users: {dir_mode:o}"
        );

        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn filename_encodes_the_utc_timestamp_and_reason_slug() {
        let (store, root) = temp_store("name");
        let conn = seeded_conn();

        let path = store
            .create_at(&conn, at(0), "pre-migration v2-to-v4", &[])
            .unwrap();

        assert_eq!(
            path.file_name().unwrap().to_str().unwrap(),
            "rafiq-20261204T081500Z-pre-migration-v2-to-v4.db"
        );
        assert!(path.exists());

        let copy = Connection::open(&path).unwrap();
        let theme: String = copy
            .query_row(
                "SELECT value FROM settings WHERE key = 'theme'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(theme, "night");

        drop(copy);
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn snapshot_of_a_wal_database_contains_every_committed_row() {
        let (store, root) = temp_store("wal");
        std::fs::create_dir_all(&root).unwrap();
        let live = Connection::open(root.join("rafiq.db")).unwrap();
        let mode: String = live
            .query_row("PRAGMA journal_mode = WAL", [], |row| row.get(0))
            .unwrap();
        assert_eq!(mode, "wal", "the snapshot claim only holds in WAL mode");
        live.execute_batch("CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT);")
            .unwrap();
        live.execute("INSERT INTO items (name) VALUES ('first'), ('second')", [])
            .unwrap();

        let path = store.create_at(&live, at(0), "pre-restore", &[]).unwrap();

        let copy = Connection::open(&path).unwrap();
        let count: i64 = copy
            .query_row("SELECT COUNT(*) FROM items", [], |row| row.get(0))
            .unwrap();
        assert_eq!(count, 2);

        drop(copy);
        drop(live);
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn retention_keeps_the_five_newest_snapshots() {
        let (store, root) = temp_store("retention");
        let conn = seeded_conn();

        let mut paths = Vec::new();
        for second in 0..6 {
            paths.push(
                store
                    .create_at(&conn, at(second), "pre-restore", &[])
                    .unwrap(),
            );
        }

        assert_eq!(files(&store), SNAPSHOT_RETENTION);
        assert!(!paths[0].exists(), "the oldest snapshot must be pruned");
        for path in &paths[1..] {
            assert!(path.exists(), "{} must remain", path.display());
        }

        let listed = store.list().unwrap();
        assert_eq!(listed.len(), SNAPSHOT_RETENTION);
        assert_eq!(listed[0].timestamp, "20261204T081505Z", "newest first");
        assert_eq!(listed[0].reason, "pre-restore");

        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn retention_never_prunes_the_snapshot_being_restored() {
        let (store, root) = temp_store("protected");
        let conn = seeded_conn();

        let mut paths = Vec::new();
        for second in 0..5 {
            paths.push(
                store
                    .create_at(&conn, at(second), "pre-restore", &[])
                    .unwrap(),
            );
        }

        // A restore is reading the oldest snapshot; the pre-restore copy must
        // prune a different file.
        let protected = paths[0].clone();
        let added = store
            .create_at(
                &conn,
                at(5),
                "pre-restore",
                std::slice::from_ref(&protected),
            )
            .unwrap();

        assert_eq!(files(&store), SNAPSHOT_RETENTION);
        assert!(protected.exists(), "the protected snapshot must survive");
        assert!(!paths[1].exists(), "the next-oldest snapshot is pruned");
        assert!(added.exists());

        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn list_skips_corrupt_and_unrelated_files() {
        let (store, root) = temp_store("integrity");
        let conn = seeded_conn();
        let good = store.create_at(&conn, at(0), "pre-restore", &[]).unwrap();

        let corrupt = store.dir().join("rafiq-20261204T090000Z-pre-restore.db");
        std::fs::write(&corrupt, b"this is not a sqlite database").unwrap();
        std::fs::create_dir_all(store.dir().join("rafiq-20261204T100000Z-pre-restore.db")).unwrap();
        std::fs::write(store.dir().join("rafiq-notes.db"), b"ignored").unwrap();
        std::fs::write(store.dir().join("notes.txt"), b"ignored").unwrap();

        let listed = store.list().unwrap();

        assert_eq!(listed.len(), 1, "only the readable snapshot is offered");
        assert_eq!(listed[0].path, good);

        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn a_reason_with_no_letters_is_refused_without_writing_anything() {
        let (store, root) = temp_store("bad-reason");
        let conn = seeded_conn();
        std::fs::create_dir_all(store.dir()).unwrap();

        let error = store.create_at(&conn, at(0), " -- !! ", &[]).unwrap_err();

        assert!(
            error
                .to_string()
                .contains("needs at least one alphanumeric"),
            "unexpected error: {error}"
        );
        assert_eq!(files(&store), 0, "a rejected reason writes no snapshot");
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn listing_a_missing_directory_is_empty_not_an_error() {
        let (store, root) = temp_store("missing");

        assert!(store.list().unwrap().is_empty());

        let _ = std::fs::remove_dir_all(&root);
    }
}
