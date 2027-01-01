# Phase 3 Verification — Content Loader, SQLite Storage, Atomic Backup/Restore

- Track: `20270101-blood-experimental-rewrite`
- Phase: 3
- Date: 2027-01-01
- Branch: `refactor/20270101-blood-experimental-rewrite`
- Base commit: `547a0d658020bc64af4d46888f53cbcd86ae0f72`
- Head commit (code): `0725bd21e0117f7457b57d89c9c2726252adefd6`
- Result: **verified**

## Commits

| Task | Commit |
| --- | --- |
| P3.T1 content loader + validation | `c056a795890c554629a9c48a2a8849b4666009bc` |
| P3.T2 storage bootstrap + P3.T3 repositories | `85832689b2d02dc32d17181c4675d4e9403464b6` |
| P3.T4 backup/restore + tests | `7ebc11415c407754d923821976726d5473e3abf3` |
| P3.T4 README storage/privacy docs (deviation) | `0725bd21e0117f7457b57d89c9c2726252adefd6` |

## Verification commands

Run in `D:\Projects\muslim-companion\blood` (synchronous foreground):

| Command | Exit code | Output |
| --- | --- | --- |
| `blood check` | 0 | `ok: check` |
| `blood lint` | 0 | advice only (pre-existing domain baseline + new-file advice; no warnings) |
| `blood test` | 0 | `ok listed=0 picked=85 executed=21 passed=85 failed=0 skipped=0 refused=0 cached=64` |

Brief command: `cd blood && blood check && blood lint && blood test` — run as the
three commands above in `blood/` (shell chain operators are not used in this
environment).

## Acceptance criteria

| ID | Criterion | Evidence |
| --- | --- | --- |
| AC-3 (content part) | Bundled Quran: 114 surahs / 6236 ayahs / 3 translations; cities, daily ayah/hadith, Hijri events decode into domain types; integrity self-check reports counts | `content/content_tests.blood`: real-asset decode tests (114/6236/365/40/8), `check_bundled_content` ok + corrupted-catalog problem count, daily content resolves against bundled Quran; graceful typed failures `content_error_message` for missing/malformed/invalid assets |
| AC-4 (schema) | Fresh Blood schema created on temp DB; idempotent bootstrap; version guard | `store/store_tests.blood`: schema bootstrap test (8 tables: meta, settings, prayer_log, quran_bookmarks, quran_surah_notes, quran_progress, recitation_state, recitation_cache) |
| AC-4 (CRUD) | Settings/location, prayer log + analytics boundaries, bookmarks/notes/progress, recitation state/cache round-trip on temp DBs; Arabic/special characters; duplicate rejection; transactional writes | store tests: settings/location round-trip (volume clamp, reminder-lead cap), prayer-log CRUD + duplicate DB rejection + between/monthly counts + streaks, bookmarks with Arabic note + created_at preservation + note-length/position errors, progress ordering, recitation ownership/range validation, cache byte sums |
| AC-4 (backup) | SHA-256 payload checksum; tamper rejection; preview; atomic restore leaves live DB unchanged on failure; snapshot-before-restore, newest-five retention | store tests: export/preview/tamper (checksum problem), newer-schema (99) incompatibility problem, restore restores settings, snapshot file is a valid envelope, failed restore leaves volume/log rows unchanged, six snapshots prune to five `.json` |
| FR-2 / FR-12 | All tables + settings in one plaintext JSON backup; preview summary; atomic apply or untouched DB; snapshot written before restore | `store/backup_store.blood`: `collect_backup_data`, `export_backup`, `preview_backup`, `write_snapshot`, `apply_backup` (single `sql.tx_write`), `restore_backup` |
| FR-3 / NFR-2 / NFR-5 | Graceful typed content errors (no panic); isolated Blood data dir, never Tauri path, env override; no lint warnings; Unsafe only in platform FFI (none added) | `content/content.blood` `ContentError`; `platform/paths.blood` (`RAFIQ_BLOOD_DATA_DIR`, `RafiqBlood`, `rafiq-blood.db`, Tauri-path rejection) + path-isolation test; lint exit 0 |

Covers FR-2, FR-3, FR-12, NFR-2, NFR-5, AC-3, AC-4.

## Design notes

- Fresh Blood schema version **1** (`SCHEMA_VERSION = 1`), tables `meta`,
  `settings`, `prayer_log` (with `UNIQUE (log_date, prayer)`), `quran_bookmarks`,
  `quran_surah_notes`, `quran_progress`, `recitation_state`, `recitation_cache`.
  No Tauri `rafiq.db` reading/migration; no `.rafiqpack` support.
- `recitation_state` (last-played global ayah per surah) rides in backups as
  `recitation_state.<surah>` settings rows (`<global>|<updated_at>`), because the
  fixed domain `BackupData` format has no recitation-state table.
- `bsqlite` has no `VACUUM INTO`/`ATTACH`, and a Windows writer locks the file,
  so snapshots are logical backup-JSON envelopes (`snapshots/*.json`, newest
  five kept) written before restore.
- All store/content tests run against temporary directories/databases
  (`TempDir` + `sql.sqlite.Open` on `rafiq-blood.db`), never the real data dir.

## Deviations

| File | Reason |
| --- | --- |
| `blood/README.md` | Outside `Touches`; brief-required storage-directory/privacy documentation (P3.T4). Minimal append-only "Storage, backups, and privacy (Phase 3)" section. |

`blood-lint.json` was not changed (no unavoidable lint change arose); all lint
warnings in new files were fixed in code.

## Evidence paths

- `D:\Projects\muslim-companion\blood\content\content.blood`
- `D:\Projects\muslim-companion\blood\content\content_tests.blood`
- `D:\Projects\muslim-companion\blood\platform\paths.blood`
- `D:\Projects\muslim-companion\blood\store\store.blood`
- `D:\Projects\muslim-companion\blood\store\backup_store.blood`
- `D:\Projects\muslim-companion\blood\store\store_tests.blood`
- This file: `conductor/tracks/20270101-blood-experimental-rewrite/verification/phase-3.md`

## Notes

- Fix rounds during verification: detached doc comments and removed `let mut`
  syntax (Blood 0.0.26), `?`-propagation and moved-value fixes, missing
  `UNIQUE(log_date, prayer)` constraint found by the duplicate-insert test,
  and lint-warning sweeps (literal clones, `clone_in_loop` in the content
  self-check, redundant `CivilDate` copies, last-use clones in tests).
- Final state: `blood check` ok, `blood lint` exit 0 (advice only, matching
  the pre-existing domain baseline), `blood test` 85 passed / 0 failed.

## Primary verification

- **Primary verified:** 2027-01-01
- **Command:** `cd blood && blood check && blood lint && blood test`
- **Exit code:** 0
- **Result:** `ok: check`; lint exit 0 (advice-only, pre-existing domain baseline + new-file advice); `ok listed=0 picked=85 executed=21 passed=85 failed=0 skipped=0 refused=0 cached=64`
- **Working tree:** clean apart from this evidence file
- **Diff vs base:** 8 files: `blood/content/**`, `blood/store/**`, `blood/platform/paths.blood`, plus accepted deviation `blood/README.md` (storage/privacy section). No state or secret violations.
- **Squash:** allowed (`can_squash: true`), 5 reported commits squashed into the phase checkpoint.
- **Acceptance:** P3.T1-P3.T4 accepted; content counts, schema, CRUD, backup/tamper/atomic restore tests passing.
