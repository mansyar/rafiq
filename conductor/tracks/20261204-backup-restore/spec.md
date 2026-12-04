# Backup & Restore — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Add local, offline backup and restore for Rafiq's entire data set. A backup is a
single versioned JSON file containing a consistent snapshot of all seven SQLite
tables; a restore rebuilds a fresh database from that file, verifies it, and
swaps it in atomically — after snapshotting the state it replaces. The same
snapshot mechanism runs automatically before every schema migration, closing the
"in-place migration with no way back" gap.

## Problem / Motivation

Rafiq's promise is that worship data never leaves the device. Today that promise
has a failure mode: the only copy of prayer history, streaks, Quran bookmarks,
surah notes, and progress is `app_data_dir/rafiq.db`. A dead disk, a reinstall,
or a botched upgrade destroys years of records with no recovery path. The app has
already shipped four in-memory-verified migrations (schema v1→v4) with no
pre-migration safety net, and the 1.4.0 migration rework made migrations richer
while leaving rollback unaddressed. Users have no way to move their data to a
new machine.

## Goals & Success Metrics

- **Goal:** A user can export all data and fully restore it on the same or a new
  device, with zero loss.
- **Metric:** Round-trip export → wipe → restore reproduces every table
  value-for-value; verified by an automated test that compares all rows.
- **Goal:** No destructive operation is unrecoverable.
- **Metric:** Every restore and every schema migration leaves a restorable
  snapshot; a test asserts a snapshot exists after each.

## Scope

### In Scope

- Export all seven tables (`meta`, `settings`, `prayer_log`, `recitation`,
  `quran_bookmarks`, `quran_surah_notes`, `quran_progress`) into one JSON file.
- Versioned envelope with integrity manifest (see FR-2).
- Restore with staging database, migration to current schema, verification, and
  atomic swap.
- Automatic snapshots before restore and before migration; retention of the
  newest 5.
- Settings UI: Export, Restore (with file summary + confirm), snapshot list with
  restore.
- Localized strings in `en` and `id` with parity preserved.

### Out of Scope

- Encryption or passphrase protection of backups (decided: plaintext,
  documented).
- Cloud sync, scheduled/automatic backups, and cross-device transfer services.
- Merging a backup into existing data (restore is replace-all).
- Exporting cached recitation audio files (only the index rows are included).
- Preview-diff of what a restore changes.
- Changes to the SQLite schema itself.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | User can export all app data to a JSON file at a location chosen in a native save dialog, default name `rafiq-backup-YYYYMMDD-HHmm.json`. | must |
| FR-2 | The file is an envelope: `format: "rafiq.backup"`, `format_version: 1`, `app_version`, `schema_version`, `exported_at`, per-table `counts`, `payload_sha256`, and `data`. | must |
| FR-3 | Before mutating anything, the app inspects a chosen file and returns a summary (exported_at, app version, schema version, row counts) for display. | must |
| FR-4 | Restore replaces all local data with the file contents, atomically: on any failure, local data is unchanged. | must |
| FR-5 | A backup whose `schema_version` or `format_version` exceeds the app's is refused with an actionable message; equal or older is accepted and migrated forward. | must |
| FR-6 | The app snapshots the live database before every restore and before every migration that changes `schema_version`; only the newest 5 snapshots are retained. | must |
| FR-7 | Settings lists available snapshots with timestamp and reason (`pre-restore`, `pre-migration v3→v4`) and can restore one. | must |
| FR-8 | Export, restore, and snapshot controls live in a "Data & Backup" section of Settings, fully localized in `en` and `id`. | must |
| FR-9 | After a successful restore, the UI reloads application state so no stale cached data is displayed. | must |
| FR-10 | Every failure returns a stable error code mapped to a localized message; no partial file and no partial database mutation is left behind. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Fully offline: no network calls, no telemetry, no new remote dependency. |
| NFR-2 | Durability: export writes to a temp file then renames; restore builds a staging DB, runs integrity and count checks, then swaps. |
| NFR-3 | Performance: export of 10,000 log rows completes in under 1s; restore in under 2s, excluding user think-time. |
| NFR-4 | Integrity: SHA-256 of `data` is verified before any mutation; snapshots pass `PRAGMA integrity_check` before being offered for restore. |
| NFR-5 | Safety: reject files over 64 MiB; never follow symlinks; restrict file permissions on Unix; backups contain no OS secrets. |
| NFR-6 | Accessibility and i18n: labelled controls, keyboard-operable dialogs, focus management; `en`/`id` key parity preserved. |
| NFR-7 | Footprint: add at most one small Rust dependency (`sha2`) plus the official dialog plugin; reuse `serde`, `serde_json`, and `rusqlite`. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Exporting then parsing the file yields all seven tables with row counts equal to the live database. | FR-1, FR-2 |
| AC-2 | Export → wipe → restore reproduces every row value in every table. | FR-4 |
| AC-3 | A truncated file, a file with one edited byte, and a non-JSON file each fail with distinct codes and leave the DB unchanged. | FR-10, NFR-4 |
| AC-4 | A backup with `schema_version: 5` is refused; a v2 backup is migrated and restored with all rows preserved. | FR-5 |
| AC-5 | A failed restore (injected mid-insert error) leaves the live DB and snapshot set exactly as before. | FR-4, NFR-2 |
| AC-6 | After six snapshots, exactly five remain and the oldest is gone. | FR-6 |
| AC-7 | Simulating a migration from a seeded v2 database creates a `pre-migration` snapshot that restores successfully. | FR-6, FR-7 |
| AC-8 | The summary shown for a restore matches the file's `exported_at` and counts, and cancelling the confirm performs no change. | FR-3 |
| AC-9 | `en` and `id` locale files remain key-identical after the change. | FR-8, NFR-6 |
| AC-10 | Restoring from the Settings snapshot list returns the app to the snapshotted state. | FR-7 |

## Edge Cases

- Fresh install with empty tables: export produces a valid zero-row backup;
  restoring it clears data.
- Disk full during export: temp file removed, no partial file at the destination,
  error surfaced.
- Restore while a recitation download is writing the index: the operation
  serializes behind the DB lock and reports `E_BUSY` on timeout rather than
  corrupting.
- Snapshot pruning racing a restore: pruning happens under the same lock and
  never deletes the snapshot currently being restored.
- Backup from a newer app opened on an older build: refused by schema check,
  never partially imported.
- Foreign-key or uniqueness violation inside the payload: staging DB discarded,
  `E_INTEGRITY`.
- Windows file-replacement semantics: the live connection pool is closed before
  the rename swap and reopened after.
- Snapshot directory missing or unwritable: recreated; a restore that cannot
  first snapshot is refused rather than proceeding unprotected.

## Dependencies

- **Tracks:** `20261203-prayer-preferences` (RM-7) — complete and archived;
  satisfied. This track blocks RM-13 (1.6.0 release).
- **External:** none.

## Open Questions & Assumptions

- **Assumption:** `tauri-plugin-dialog` is absent today and will be added for
  native save/open dialogs.
- **Assumption:** Post-restore state refresh is a full frontend reload, not
  incremental cache invalidation — simpler and proves no stale state.
- **Assumption:** Backups are personal and portable; the plaintext choice is
  documented in the settings copy.
- **Question:** none outstanding.

## References

- `conductor/roadmap.md` RM-9
- `crates/rafiq-core/src/storage/db.rs` (`SCHEMA_VERSION = 4`,
  `run_migrations`)
- `conductor/archive/20261203-release-150/spec.md` (N1 lesson: verify the
  artifact, not the intention)
