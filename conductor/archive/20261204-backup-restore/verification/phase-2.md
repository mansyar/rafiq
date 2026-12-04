# Phase 2 Verification — Snapshots and the migration hook

- **Track:** `20261204-backup-restore` — Backup & Restore
- **Phase:** 2 — Snapshots and the migration hook
- **Date:** 2026-12-04
- **Branch:** `feat/20261204-backup-restore`
- **Base commit:** `03905fd701b6797c3a80d3386390888b2bc463ff`
- **Head commit:** `60b36a9` (last code commit; this report is committed after it)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit | `cargo test -p rafiq-core snapshot` | 0 | 10 passed, 0 failed (226 filtered); the 6 store tests plus 3 hook tests and one name collision with `prayer::tests::…snapshot` |
| unit | `cargo test -p rafiq-core db` | 0 | 13 passed, 0 failed (223 filtered); existing migration tests unchanged and green |
| static | `cargo fmt --all --check` | 0 | clean; three reflow-only fixes before the code commit and one formatting-only follow-up commit afterwards |
| static | `cargo clippy --workspace --all-targets --all-features -- -D warnings` | 0 | clean; two findings fixed (test-only `run_migrations` dead code, `cloned_ref_to_slice_refs`) |

The brief's verification string is `cargo test -p rafiq-core snapshot && cargo test -p rafiq-core db && pnpm check:rust`.
The sandbox denies `pnpm` and command chains, so the string was executed as
its four constituent commands. `pnpm check:rust` alone returned
`{"error":{"type":"permission.rejected","message":"Permission denied: shell"}}`;
its content is exactly `cargo fmt --all --check` +
`cargo clippy --workspace --all-targets --all-features -- -D warnings`, both run
above and green.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-6 | After six snapshots, exactly five remain and the oldest is gone. | `storage::snapshot::tests::retention_keeps_the_five_newest_snapshots` creates six dated snapshots through `create_at`; asserts `SNAPSHOT_RETENTION == 5` files, the first path is deleted, the other five remain, and `list()` is newest-first. `retention_never_prunes_the_snapshot_being_restored` proves the exclusion set is honored. | pass |
| AC-7 | Simulating a migration from a seeded v2 database creates a `pre-migration` snapshot that restores successfully. | `storage::db::tests::migration_takes_a_snapshot_that_opens_at_the_previous_version`: seeds a v2 database, runs `run_migrations_with_store`, asserts one snapshot with reason `pre-migration-v2-to-v4`, opens it, and reads `schema_version == 2`, the preserved `prayer_log` row, and the absence of the v3 `recitation` table. Successful *restore* of the file is Phase 3 (plan P3.T4). | pass (snapshot half) |
| FR-6 | Snapshot before every migration that changes `schema_version`; keep the newest 5. | `migrate` in `db.rs` snapshots when `0 < current < SCHEMA_VERSION` before the first migration statement, reason `pre-migration v{from}-to-v{to}`; `snapshot.rs` enforces retention 5. Pre-restore snapshot belongs to Phase 3. | pass (migration half) |
| NFR-2 | Durability: consistent copy while the live DB has an open WAL. | `snapshot_of_a_wal_database_contains_every_committed_row` opens a file database, switches it to WAL, commits two rows, snapshots with `VACUUM INTO`, and reads both rows from the copy without a checkpoint. Restore-side atomicity is Phase 3. | pass (copy half) |
| NFR-4 | Snapshots pass `PRAGMA integrity_check` before being offered. | `list()` runs `PRAGMA integrity_check` on a read-only connection and drops anything that does not answer `ok`; `list_skips_corrupt_and_unrelated_files` proves a garbage `.db`, a non-pattern `rafiq-notes.db`, and a `notes.txt` are all excluded while the valid snapshot is listed. | pass (snapshot half) |

## Task evidence

| Task | Evidence |
| --- | --- |
| P2.T1.1 | `SnapshotStore::new(dir)` / `under_app_data(app_data_dir)` resolve `<app_data_dir>/snapshots`; `file_name` emits `rafiq-YYYYMMDDTHHMMSSZ-<slug>.db`, `slugify` lowercases and collapses runs (`pre-migration v3-to-v4` → `pre-migration-v3-to-v4`). `filename_encodes_the_utc_timestamp_and_reason_slug` asserts the exact name. |
| P2.T1.2 | `create_at` runs `VACUUM INTO ?1` (bound path, no string interpolation) after `create_dir_all`; the WAL test above proves consistency. An existing target is never overwritten — the encoder advances one second. |
| P2.T2.1 | `prune(protected)` sorts by filename, deletes oldest-first until `SNAPSHOT_RETENTION` remain, and skips every path in `protected`; `create` / `create_protecting` call it. |
| P2.T3.1 | `db::migrate` takes `Option<&SnapshotStore>`; `init_db` passes `SnapshotStore::under_app_data`, `run_migrations` passes `None` (unchanged test surface). Snapshot failure propagates before any migration statement. |
| P2.T3.2 | `migration_takes_a_snapshot_that_opens_at_the_previous_version`; `fresh_database_needs_no_snapshot` proves `current == 0` writes nothing and still migrates; `migration_fails_closed_when_the_snapshot_cannot_be_written` puts a file where the snapshot directory belongs, asserts the error, `schema_version` still 2, and no migration-3 table. |
| P2.T4.1 | `integrity_ok` opens read-only (`OpenFlags::SQLITE_OPEN_READ_ONLY`) and requires `PRAGMA integrity_check == "ok"`; `list()` filters, so an unreadable file is skipped rather than failing the list. |

## Evidence paths

- `crates/rafiq-core/src/storage/snapshot.rs` — store, retention, integrity gate, 6 tests
- `crates/rafiq-core/src/storage/db.rs` — `init_db` wiring, `run_migrations_with_store`, 3 tests
- `crates/rafiq-core/src/storage/mod.rs` — `mod snapshot;` + `Snapshot`/`SnapshotStore`/`SNAPSHOT_RETENTION` exports

## Deviations

- `run_migrations(&mut Connection)` is now `#[cfg(test)]`: `init_db` is its only
  former production caller and always supplies a store, so keeping an unguarded
  snapshot-less production entry point would be dead code under
  `-D warnings`. Existing unit tests (`storage::test_memory_db`, all `db::tests`)
  still call it unchanged.
- The verification string was run as its constituent commands; `pnpm` and `&&`
  chains are denied by the sandbox (`permission.rejected`), so `pnpm check:rust`
  itself could not execute. The two checks it wraps were run directly.
- No `Cargo.toml` change: `tempfile` is absent, so the new tests use
  `std::env::temp_dir()` with a nanosecond suffix and remove their directory.
- No `Cargo.lock` change; no new dependency.

## Notes

- Snapshot `reason` values are the slug decoded from the filename
  (`pre-restore`, `pre-migration-v3-to-v4`). Phase 4 can present them directly or
  map `-v{n}-to-v{m}` back to `v{n}→v{m}`; the timestamp is the fixed-width UTC
  string, so sorting is plain string order.
- `create_protecting(conn, reason, protected)` exists for Phase 3's
  snapshot-restore path: the pre-restore copy prunes a *different* file, never
  the snapshot being read. `prune` is public for the same reason.
- Retention only counts files matching `rafiq-<16-char UTC timestamp>-<slug>.db`;
  symlinks are skipped (`FileType::is_file` is false for them), and a missing
  directory lists as empty rather than erroring.
- Prune errors propagate (for example a locked old file on Windows), which fails
  the migration closed rather than silently exceeding the retention bound.
- `init_db` on a fresh install (`schema_version == 0`) creates no snapshot
  directory and does not fail; on v2/v3 it writes the snapshot before migration 1
  runs.

## Primary verification

Re-run by the primary agent on the squashed checkpoint `a9914b1`:

| Command | Exit | Result |
| --- | --- | --- |
| `cargo test -p rafiq-core snapshot` | 0 | 10 passed |
| `cargo test -p rafiq-core storage::db` | 0 | 13 passed |
| `pnpm check:rust` | 0 | rustfmt and clippy `-D warnings` clean workspace-wide |

The subagent's sandbox denies `pnpm`, so its run substituted the two cargo
commands `check:rust` wraps; the primary ran the configured leg itself.

Review of `snapshot.rs` and the `db.rs` diff: `VACUUM INTO` writes the copy from
the live connection so an open WAL is included; pruning sorts ascending and
skips protected paths without decrementing the remaining count; the integrity
gate opens read-only and treats any non-`ok` verdict as unlistable; symlinks and
non-pattern names never enter retention. `migrate()` snapshots before the first
statement and propagates the write error so no migration runs unsnapshotted.

Accepted deviation: `run_migrations(&mut Connection)` is now `#[cfg(test)]`,
because `init_db` always supplies a store and an unguarded snapshot-less
production path became dead code under `-D warnings`. All pre-existing unit
tests still call it unchanged.
