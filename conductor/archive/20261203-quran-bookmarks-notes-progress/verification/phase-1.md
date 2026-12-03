# Phase 1 Evidence — Schema v4 and Quran Notes Storage

- **Status:** verified
- **Track:** `20261203-quran-bookmarks-notes-progress`
- **Branch:** `feat/20261203-quran-bookmarks-notes-progress`
- **Base commit:** `f625eb7`
- **Head commit (implementation):** `481e5b8` — `feat(core): add Quran bookmark, note, and progress storage`
- **Phase gate:** `pnpm verify` → exit code 0

## Tasks

| Task | Status | Commit |
| --- | --- | --- |
| P1.T1: Add migration 4 and the three Quran tables | done | `481e5b8` |
| P1.T1.1: Table constraints, composite/primary keys, timestamp columns | done | `481e5b8` |
| P1.T1.2: Fresh migration + transactional v3 → v4 upgrade with rows preserved | done | `481e5b8` |
| P1.T2: Core validation and note normalization | done | `481e5b8` |
| P1.T2.1: Validate surah 1..=114 and ayah against bundled surah bounds | done | `481e5b8` |
| P1.T2.2: Trim notes, whitespace-only cleared, 500/2,000 limits | done | `481e5b8` |
| P1.T3: Repository operations | done | `481e5b8` |
| P1.T3.1: Bookmark list/upsert/remove/note operations, idempotent writes | done | `481e5b8` |
| P1.T3.2: Surah-note get/set/clear operations | done | `481e5b8` |
| P1.T3.3: Progress upsert/get/summary with deterministic ordering | done | `481e5b8` |
| P1.T3.4: Persistence, duplicate writes, boundary values, missing rows | done | `481e5b8` |
| P1.T4: Phase gate and evidence | done | `481e5b8` |

## Files changed

- `crates/rafiq-core/src/storage/db.rs` — `SCHEMA_VERSION = 4`; appended `MIGRATION_004`; migration tests.
- `crates/rafiq-core/src/storage/mod.rs` — new module and re-exports.
- `crates/rafiq-core/src/storage/quran_notes.rs` (new) — types, validation, repository, tests.

Migrations 1–3 are untouched. No Tauri command, frontend, or other Conductor files were modified.

## Schema DDL summary (migration 4)

```sql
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
```

Rows store positions only; Arabic and translation text remain in the bundled Quran asset (FR-11).

## v3 → v4 migration proof

`storage::db::tests::migration_4_upgrades_a_v3_database_and_preserves_existing_rows`
builds a real v3 database (migrations 1–3 + `meta.schema_version = 3`), seeds
`settings`, `prayer_log`, and `recitation` rows, then runs `run_migrations`.
It asserts the version advances 3 → 4, the seeded setting value is unchanged,
prayer/recitation row counts are still 1, and all three new tables exist.
`migrations_are_idempotent_on_an_existing_database` re-runs migrations on v4.

## Test coverage for required groups

1. Fresh schema 4 + three tables — `migrations_bring_a_fresh_database_to_the_latest_schema`, `migration_4_creates_quran_bookmark_note_and_progress_tables`.
2. v3 → v4 preserves rows — `migration_4_upgrades_a_v3_database_and_preserves_existing_rows`.
3. Bookmark insert/re-add/note update/note clear/delete/list order — `add_upsert_list_and_remove_bookmarks`, `set_bookmark_note_updates_and_clears_without_moving_created_at`.
4. Bookmark note 500/501 + trimming — `bookmark_notes_are_trimmed_and_limited_to_500_characters`.
5. Surah note set/update/clear-delete + 2,000/2,001 — `surah_notes_set_update_and_clear_by_deleting_the_row`, `surah_notes_are_limited_to_2000_characters`.
6. Progress upsert/update + summary ordering with tied timestamps — `progress_is_upserted_and_read_back`, `reading_summary_orders_by_updated_at_then_surah`.
7. Invalid surah, invalid ayah, missing-bookmark note update — `invalid_surahs_and_ayahs_are_rejected_before_writing`, `set_bookmark_note_requires_an_existing_bookmark`.
8. Rejected before SQLite writes; valid boundaries accepted — assertions in `invalid_surahs_and_ayahs_are_rejected_before_writing`, plus `boundary_ayahs_are_accepted`.

11 new tests (9 repository + 2 migration); `rafiq-core` lib suite 174 → 185.

## Commands and results

| Command | Result |
| --- | --- |
| `cargo fmt --all` | applied before the gate; `cargo fmt --all --check` passed inside it |
| `cargo test -p rafiq-core` (iteration) | 185 passed, 0 failed |
| `cargo clippy -p rafiq-core --all-targets --all-features -- -D warnings` (iteration) | clean |
| `pnpm verify` (exact phase gate) | exit code 0 |

Exact gate components:

- `check:versions` — pass; `biome check` — pass; `tsc --noEmit` — pass.
- `vitest run` — 36 files, 293 tests passed.
- `test:audit` — 25 passed.
- `test:diff-coverage` — 21 passed.
- `test:native-smoke` — 18 passed.
- `test:schema-compat` — 10 passed.
- `check:rust` (`fmt --check`, clippy `-D warnings`) — pass.
- `cargo test --workspace` — 315 passed, 0 failed (rafiq_lib 124, rafiq bin 0, storage integration 6, rafiq_core 185, doc-tests 0).

## Deviations

- `add_bookmark` keeps an existing note when re-added with `note = None`
  (`COALESCE(excluded.note, existing.note)`); note replacement/clearing is
  owned by `set_bookmark_note`. Re-add still preserves `created_at` and
  refreshes `updated_at`.
- `set_surah_note` returns `Option<QuranSurahNote>` so the command layer can
  distinguish a save from a clear; whitespace-only input deletes the row.
- Note limits count Unicode characters (`chars().count()`), matching SQLite
  `length()` on text, so the Rust pre-check and DB `CHECK` agree.
- No `quran/mod.rs` change: validation uses the existing `get_surah`.

## Primary verification

Verified independently by the primary at implementation head `481e5b8`.

- Working tree contained only this untracked evidence file.
- Diff `f625eb7..481e5b8` touched exactly the three reported Rust files.
- `git diff --check f625eb7..481e5b8` exited 0.
- The exact phase gate `pnpm verify` exited 0:
  - versions `1.4.1` on all six sources;
  - Biome checked 162 files; tsc clean;
  - Vitest 36 files / 293 tests;
  - audit 25, diff-coverage 21, native-smoke 18, schema-compat 10;
  - rustfmt and Clippy `-D warnings` clean;
  - workspace Rust tests 315 passed: 124 app + 6 integration + 185 core.
- Migration 4 is additive; migrations 1-3 are byte-unchanged in the diff.
- Tests cover fresh v4, real v3 → v4 preservation, bookmark/note/progress CRUD,
  500/501 and 2,000/2,001 limits, tied summary ordering, and invalid positions.

## Blockers

None.
