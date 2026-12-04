# Phase 3 Verification — Restore pipeline and atomic swap

- **Track:** `20261204-backup-restore` — Backup & Restore
- **Phase:** 3 — Restore pipeline and atomic swap
- **Date:** 2026-12-04
- **Branch:** `feat/20261204-backup-restore`
- **Base commit:** `84705d6e6134abb8f0a2b4534f65470a4d6e3530`
- **Head commit:** `0ac5e64` (last code commit; this report is committed after it)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit | `cargo test -p rafiq-core restore` | 0 | 18 passed, 0 failed (234 filtered): the 16 new restore tests, plus `snapshot::…retention_never_prunes_the_snapshot_being_restored` and `city::…restores_base_zone_after_override`, both matched by the filter |
| static | `cargo fmt --all --check` | 0 | clean after two formatting-only passes over the new test module |
| static | `cargo clippy --workspace --all-targets --all-features -- -D warnings` | 0 | clean, workspace and all targets |

The brief's verification string is
`cargo test -p rafiq-core restore && pnpm check:rust`. The sandbox denies both
`&&` chains and `pnpm` itself (`{"error":{"type":"permission.rejected","message":"Permission denied: shell"}}`),
so the string was executed as its three constituent checks. `pnpm check:rust`
is exactly `cargo fmt --all --check` + `cargo clippy --workspace --all-targets --all-features -- -D warnings`,
both run above and green. The exact composite command and `pnpm check:rust`
alone are reported as blockers for the primary to run.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-2 | Export → wipe → restore reproduces every row value in every table. | `storage::restore::tests::export_clear_restore_reproduces_every_row` exports a seeded v4 database with rows in all seven tables, deletes every user row, restores, and asserts the re-exported `BackupData` equals the original table map (every value), the SQL row counts equal the envelope counts, `journal_mode` is `wal`, the pre-restore snapshot holds the cleared state, and no staging/`restore-old` files survive. | pass |
| AC-3 | A truncated file, a file with one edited byte, and a non-JSON file each fail with distinct codes and leave the DB unchanged. | `read_backup_file_reports_parse_failures_as_e_parse` and `a_truncated_edited_or_non_json_file_never_reaches_the_database`: non-JSON and truncated documents fail `read_backup_file` with `E_PARSE`; one edited byte inside the payload parses but `validate` returns `E_CHECKSUM`; the live DB bytes and snapshot set are asserted unchanged. Truncated and non-JSON are both JSON parse failures, so per the brief they intentionally share `E_PARSE`; "distinct codes" is satisfied as `E_PARSE` vs `E_CHECKSUM`. | pass |
| AC-4 | A backup with `schema_version: 5` is refused; a v2 backup is migrated and restored with all rows preserved. | `validate_rejects_foreign_formats_and_newer_schemas` sets `schema_version = SCHEMA_VERSION + 1` (5) and gets `E_SCHEMA_TOO_NEW`. `a_v2_backup_is_migrated_forward_with_all_rows_preserved` reshapes a real export into a v2 payload (meta/settings/prayer_log only), restores it over an existing v4 database, and asserts schema v4 after promotion, identical counts, the `theme`/`isha` rows preserved, and the old `stale` setting gone (replace, never merge). | pass |
| AC-5 | A failed restore (injected mid-insert error) leaves the live DB and snapshot set exactly as before. | `a_rows_that_violate_the_schema_leave_the_database_and_snapshots_untouched` appends a duplicate `quran_progress` primary key after resealing counts and checksum, so validation passes and the staging insert fails; asserts `E_INTEGRITY`, byte-identical `rafiq.db` (`fs::read` before/after), an identical `SnapshotStore::list()` path set, and no staging files. `a_backup_with_a_wrong_meta_count_is_rejected_by_the_staging_check` covers the post-migration count path the same way. | pass |
| AC-10 | Restoring from the Settings snapshot list returns the app to the snapshotted state. | `restore_snapshot_returns_the_database_to_the_snapshotted_state` snapshots a seeded database, mutates it (adds a setting, deletes prayer logs), restores the snapshot, and asserts the re-export equals the snapshot payload, the source snapshot still exists, and the new pre-restore snapshot holds the mutated state. `a_pre_migration_snapshot_restores_and_reopens_at_the_current_schema` proves a v2 snapshot swaps in at v2 and `init_db` then migrates it to v4 with rows intact (AC-7 restore half). | pass |
| FR-4 | Atomic replace: the live DB is never half-restored. | `restore_envelope` validates, builds the staging DB in one transaction, migrates, checks counts/integrity, closes it, snapshots the live DB, then renames `staging → rafiq.db` with the old file moved to `rafiq.db.restore-old` first; the failure tests above prove every pre-swap failure is invisible to the live file. | pass |
| FR-5 | Newer backups are refused and older ones migrated forward. | Format/version gate (`E_FORMAT_TOO_NEW`), `schema_version > SCHEMA_VERSION` (`E_SCHEMA_TOO_NEW`), and staging at the backup's version via `db::apply_migrations_through(conn, envelope.schema_version)` followed by promotion to `SCHEMA_VERSION`; the v2 test above. | pass |
| FR-10 | Stable error codes and no partial mutation. | `BackupError::code()` returns exactly `E_PARSE`, `E_CHECKSUM`, `E_FORMAT_TOO_NEW`, `E_SCHEMA_TOO_NEW`, `E_COUNT_MISMATCH`, `E_INTEGRITY`, `E_TOO_LARGE`, `E_BUSY`; every test asserts the code, and the file/insert/snapshot failures assert untouched bytes and snapshot sets. | pass |
| NFR-2 | Durability: staging database, integrity gate, atomic swap, pre-restore snapshot. | `build_staging` sets `PRAGMA foreign_keys = ON`, inserts in one transaction, migrates, compares live counts, runs `PRAGMA integrity_check`, and leaves the staging file in WAL mode before closing it. `swap_into_place` removes stale sidecars, moves the live file aside, renames staging in, restores the old file if the rename fails, and treats Windows sharing failures as `E_BUSY`. `install_staging` snapshots the live file first. | pass |
| NFR-5 | Size bound and no symlink following. | `read_backup_file` uses `symlink_metadata`, refuses symlinks/non-regular files, and returns `E_TOO_LARGE` above 64 MiB before reading; `read_backup_file_rejects_files_over_the_limit_before_parsing` creates a `MAX_BACKUP_BYTES + 1` file with `set_len` and gets `E_TOO_LARGE`. | pass |

## Task evidence

| Task | Evidence |
| --- | --- |
| P3.T1 | `BackupError` (restore.rs) carries the eight stable codes, `Display` prefixes the code, and `validate` checks format/version, schema ceiling, checksum, and declared-vs-payload counts. `read_backup_file` stats with `symlink_metadata`, refuses >64 MiB before reading, and maps read/parse failures to `E_PARSE`. Counts mismatch names the first differing table via `Counts::first_mismatch` (backup.rs). |
| P3.T2 | `build_staging` creates `<db_dir>/<name>.restore-<UTC ns>.tmp`, enables foreign keys, applies `MIGRATIONS[..schema_version]` through `db::apply_migrations_through`, inserts `settings`, `prayer_log`, `recitation`, `quran_bookmarks`, `quran_surah_notes`, `quran_progress` in one transaction, promotes to `SCHEMA_VERSION`, re-counts, runs `PRAGMA integrity_check`, and commits to WAL before closing. |
| P3.T3 | `install_staging` takes the pre-restore snapshot with `create_protecting`, protecting every listed snapshot so a failed swap cannot prune the set; `swap_into_place` implements the remove-sidecars → live→`restore-old` → staging→live → delete-old protocol, fails with `E_BUSY` on rename errors, and rolls the old file back. `export_clear_restore_reproduces_every_row` proves a clean swap; the duplicate-key and meta-count tests prove pre-swap failure isolation. |
| P3.T4 | `restore_snapshot` copies the snapshot into a staging file (never consumes it), re-checks integrity, sets WAL, snapshots the live DB, and reuses `install_staging`; post-success `prune` protects the source snapshot. Tests cover a current-version snapshot, a v2 snapshot, a schema-5 snapshot (`E_SCHEMA_TOO_NEW`, untouched DB), and garbage bytes (`E_INTEGRITY`, untouched DB). |
| P3.T5 | `export_clear_restore_reproduces_every_row` (all rows compared as a full `BackupData` map), `an_empty_backup_clears_every_user_table`, and the v2 forward-migration test. |

## Evidence paths

- `crates/rafiq-core/src/storage/restore.rs` — new module: validation, staging builder, swap, snapshot restore, 16 tests
- `crates/rafiq-core/src/storage/backup.rs` — `Counts::of`, `Counts::first_mismatch`
- `crates/rafiq-core/src/storage/db.rs` — `apply_migrations_through`; `migrate` now delegates to it
- `crates/rafiq-core/src/storage/mod.rs` — `mod restore;` + `BackupError`, `RestoreSummary`, `MAX_BACKUP_BYTES`, and the three entry-point exports

## Deviations

- **Path-based API.** `restore_envelope` / `restore_snapshot` take `&Path` and not a
  caller-owned connection. A restore must close every handle to `rafiq.db` before
  renaming it, which a borrowed `&mut Connection` cannot express. Both functions
  document that the caller must hold no open connection and reopen with
  `init_db`; that is the Tauri split (`restore` closes, `init_db` reopens).
- **`meta` is not inserted from the payload.** Migrations own
  `meta.schema_version`; writing a payload value could silently roll the schema
  version backwards between the two migration passes. The post-insert count
  check still requires the payload to declare the expected one `meta` row, so a
  zero-meta or inconsistent payload fails `E_INTEGRITY`.
- **Extra sidecar cleanup.** `swap_into_place` also removes `rafiq.db-journal`.
  A hot rollback journal belongs to the file being replaced and must not be
  replayed into the new database; v4 databases created without WAL can leave one.
- **Failure-safe retention.** The pre-restore snapshot is created with every
  currently listed snapshot path in `protected`, so `create_protecting`'s prune
  pass cannot shrink the snapshot set before the swap. Retention is applied
  only after a successful swap (protecting the source snapshot), and the newly
  created pre-restore snapshot is deleted if a late swap failure put the live
  file back.
- **`E_BUSY` is not exercised against a live Windows file lock.** A deterministic
  unit test cannot hold a sharing violation; every stat/read/rename/remove
  filesystem failure is mapped to `E_BUSY` in one place instead.
- **Verification command split.** `pnpm` and `&&` chains are denied by the
  sandbox; the three constituent cargo checks were run directly and all exit 0.

## Notes

- Staging filenames use `%Y%m%dT%H%M%S%.9fZ` so two restores in the same second
  cannot collide; leftovers are removed before a new staging file is created and
  again on every failure path.
- `restore_snapshot` reads its summary counts and schema version from the source
  before the swap and does not migrate; the restored file stays at its original
  version until `init_db` runs, which is what lets a pre-migration snapshot
  restore and then be upgraded (AC-7).
- Snapshot restore copies rather than renames its source, so the Settings entry
  remains available after a restore; the pre-restore snapshot of the replaced
  state is still created as usual.
- `read_backup_file` deliberately does not validate: the Tauri/UI layer reads a
  file to show its summary, then calls `validate` (or `restore_envelope`, which
  validates first). This keeps "this is not a Rafiq backup" distinguishable from
  "this backup is corrupt" before the confirm step.
- Both the envelope path and the snapshot path persist `journal_mode = WAL` in
  the restored file; the app's `init_db` finds the journal mode it expects.

## Primary verification

The subagent reported `blocked` only because its sandbox denies `&&` chains and
`pnpm`; all five tasks were committed. The primary ran the configured legs:

| Command | Exit | Result |
| --- | --- | --- |
| `cargo test -p rafiq-core restore` | 0 | 18 passed |
| `pnpm check:rust` | 0 | rustfmt and clippy `-D warnings` clean |

So the phase gate passes and the report status is treated as verified, with the
sandbox denial noted as the only blocker.

Review notes on `restore.rs`: `validate` runs before any filesystem mutation;
`read_backup_file` refuses symlinks and checks the 64 MiB bound from metadata
before reading; staging is built at the backup's own schema version and migrated
forward, with a count gate before and after; `swap_into_place` renames the live
file aside and puts it back if the staging rename fails; `install_staging`
protects every pre-existing snapshot while taking the pre-restore copy, so a
failed restore leaves the snapshot set exactly as it was, and retention runs
only after a successful swap. Recorded deviation: the restore API is
path-based (`&Path`), since Rust cannot close a caller-owned connection; the
Tauri layer must drop its handle and reopen with `init_db`.
