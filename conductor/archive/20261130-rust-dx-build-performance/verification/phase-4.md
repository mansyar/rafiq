# Phase 4 Evidence — Core Test and Behavior Parity

- **Track:** 20261130-rust-dx-build-performance (Rust DX & Build Performance)
- **Phase:** 4 — Core Test and Behavior Parity
- **Date:** 2026-12-01
- **Branch:** `refactor/20261130-rust-dx-build-performance`
- **Phase base commit:** `1afad006871c06633c86a30cbbccf005930556c3`
- **Pre-extraction reference:** `a8f7bbb` (Phase 3 base; its tree is the pre-extraction state)
- **Phase commits:** one evidence commit plus one test-only determinism fix in
  `e2e/log.spec.ts`. No product, schema, command, or manifest change was required.
- **Result:** **verified** — every parity assertion passes (`pnpm verify` exit 0,
  251 Rust tests, 259 Vitest tests, 45 Playwright tests, byte-identical schema and
  command contracts). The initial `pnpm e2e` run exposed three pre-existing
  wall-clock-dependent `log.spec.ts` assertions; the primary froze the Playwright
  clock for that spec and the full E2E suite then passed 45/45.

## Summary

Phase 3 moved nine pure domain modules into `crates/rafiq-core` and left
`src-tauri` as the Tauri adapter. Phase 4 re-proves that this extraction changed no
behavior: the test inventory is identical (167 core + 78 app + 6 integration = 251
Rust tests, the Phase 2 baseline of 245 app unit + 6 integration), the SQLite code
moved byte-for-byte, and all 34 Tauri command names and their order in
`tauri::generate_handler!` are unchanged. `pnpm verify` is green. The initial
`pnpm e2e` run was red because three assertions in `e2e/log.spec.ts` use a hard-coded
"today" of 2026-08-25 against a real system date of 2026-12-01 — a date-rot condition
in the E2E spec, not a product or extraction regression. Freezing Playwright's clock
to `MOCK_TODAY` in that spec made the E2E layer deterministic and all 45 tests passed.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| gate | `pnpm verify` | 0 | Biome 139 files (1 pre-existing warning), `tsc --noEmit` clean, Vitest 29 files / 259 tests, `cargo fmt --check` clean, Clippy `-D warnings` clean, app unit 78 + integration 6 passed. |
| unit (frontend) | `pnpm test` (inside `verify`) | 0 | `Test Files 29 passed (29)`, `Tests 259 passed (259)`, 31.72 s. |
| unit (rust, full) | `cargo test --workspace` | 0 | 78 app lib + 0 main + 6 integration + 167 core + 0 doc-tests = **251 passed, 0 failed, 0 ignored**. |
| unit (rust, inventory) | `cargo test --workspace -- --list` | 0 | 167 `rafiq_core` tests, 78 `rafiq_lib` tests, 6 `tests/storage.rs` tests, 0 doc-tests. |
| unit (core storage) | `cargo test -p rafiq-core storage::` | 0 | 18 passed, 149 filtered out (`storage::db` 8 + `storage::recitation` 10). |
| integration | `cargo test -p rafiq --test storage` | 0 | 6 passed, 0 failed. |
| schema diff | `git diff a8f7bbb:src-tauri/src/storage/db.rs crates/rafiq-core/src/storage/db.rs` | 0 | No output — byte-identical. Same empty diff for `storage/mod.rs`, `storage/settings.rs`, `storage/recitation.rs`. |
| contract diff | `git diff --numstat a8f7bbb HEAD -- src-tauri/src/commands.rs src-tauri/src/lib.rs` | 0 | `commands.rs` +115/−105 (path rewrites and rustfmt re-wrapping only), `lib.rs` +4/−9 (nine `pub mod` removals, comment, `pub use rafiq_core::storage;`). |
| e2e (initial) | `pnpm e2e` | 1 | 42 passed, 3 failed, 0 skipped (45 total, 3.2 m) — `e2e/log.spec.ts:91`, `:109`, `:118`; pre-existing wall-clock date rot. |
| e2e (after clock fix) | `pnpm e2e` | 0 | **45 passed, 0 failed, 0 skipped** (2.8 m). |
| gate (after clock fix) | `pnpm verify` | 0 | Biome 139 files (same warning), Vitest 29 files / 259 tests, rustfmt, Clippy, 78 app unit + 6 integration passed. |

`pnpm e2e` ran the default Playwright project (Vite dev server + mocked Tauri IPC,
`TAURI_E2E_NATIVE` unset). Native Tauri E2E remains opt-in and was not run.

## Rust test inventory (P4.T1, P4.T4, NFR-4, AC-7)

| Suite | Location | Tests |
| --- | --- | --- |
| `rafiq_core` unit tests | `crates/rafiq-core/src/**` | 167 |
| `rafiq_lib` unit tests | `src-tauri/src/{commands,scheduler,tray}` | 78 |
| Integration test | `src-tauri/tests/storage.rs` | 6 |
| **Rust total** | | **251** |

Phase 2 baseline: 245 app unit + 6 integration = 251. The extraction moved the 167
domain tests into the core crate without deleting, renaming, ignoring, or weakening
any of them; `cargo test --workspace` reports `0 ignored` and `0 filtered out` at the
workspace level.

Per-module inventory (core): `city` 21, `daily` 17, `hijri` 14, `hijri_events` 19,
`log` 34 (across `classify_tests`, `monthly_tests`, `selected_month_tests`,
`streak_tests`, `tests`), `prayer` 5, `quran` 24, `recitation` 15,
`storage::db` 8, `storage::recitation` 10. App: `commands::tests` 61,
`scheduler::tests` 7, `tray::tests` 10.

## Test-location move table (P4.T6)

| Module | Pre-extraction test location | Post-extraction test location | Tests |
| --- | --- | --- | --- |
| `city` | `src-tauri/src/city/mod.rs` (`#[cfg(test)] mod tests`) | `crates/rafiq-core/src/city/mod.rs` | 21 |
| `prayer` | `src-tauri/src/prayer/mod.rs` | `crates/rafiq-core/src/prayer/mod.rs` | 5 |
| `hijri` | `src-tauri/src/hijri/mod.rs` | `crates/rafiq-core/src/hijri/mod.rs` | 14 |
| `hijri_events` | `src-tauri/src/hijri_events/mod.rs` | `crates/rafiq-core/src/hijri_events/mod.rs` | 19 |
| `quran` | `src-tauri/src/quran/mod.rs` | `crates/rafiq-core/src/quran/mod.rs` | 24 |
| `recitation` | `src-tauri/src/recitation/mod.rs` | `crates/rafiq-core/src/recitation/mod.rs` | 15 |
| `daily` | `src-tauri/src/daily/mod.rs` | `crates/rafiq-core/src/daily/mod.rs` | 17 |
| `log` | `src-tauri/src/log/mod.rs` | `crates/rafiq-core/src/log/mod.rs` | 34 |
| `storage::db` | `src-tauri/src/storage/db.rs` | `crates/rafiq-core/src/storage/db.rs` | 8 |
| `storage::recitation` | `src-tauri/src/storage/recitation.rs` | `crates/rafiq-core/src/storage/recitation.rs` | 10 |
| `commands` | `src-tauri/src/commands.rs` | unchanged | 61 |
| `scheduler` | `src-tauri/src/scheduler/mod.rs` | unchanged | 7 |
| `tray` | `src-tauri/src/tray/mod.rs` | unchanged | 10 |
| integration | `src-tauri/tests/storage.rs` | unchanged | 6 |

The move is a test relocation only: `git diff a8f7bbb:src-tauri/src/<mod> crates/rafiq-core/src/<mod>`
shows only the `include_str!` asset-path and `try_e2e_fixture_bytes` path edits
recorded in Phase 3, so each test body is unchanged.

## SQLite schema and data-path parity (P4.T2, NFR-7)

`crates/rafiq-core/src/storage/db.rs` is **byte-identical** to
`a8f7bbb:src-tauri/src/storage/db.rs` (`git diff` exit 0, no output). The same holds
for `storage/mod.rs`, `storage/settings.rs` and `storage/recitation.rs`.

- `SCHEMA_VERSION: i64 = 3` — unchanged.
- Tables and indexes — unchanged: `meta`, `settings`, `prayer_log` (unique
  `log_date` + `prayer`), `recitation` (unique surah/ayah audio index), plus their
  indexes and pragmas.
- Database directory resolution — unchanged: `resolve_data_dir` honors the
  `TAURI_E2E_APP_DATA_DIR` override (trimmed, empty ignored) and otherwise falls back
  to the app data directory.
- No migration was added, removed, or reordered; `migrations_apply_to_fresh_db` and
  `schema_version_is_correct_after_init` still pass from the untouched integration
  test.

Schema-version and path-resolution tests recorded by name:

- `storage::db::tests::migrations_bring_a_fresh_database_to_the_latest_schema`
- `storage::db::tests::migration_2_creates_prayer_log_with_unique_date_prayer`
- `storage::db::tests::migration_3_creates_recitation_audio_index`
- `storage::db::tests::migrations_are_idempotent_on_an_existing_database`
- `storage::db::tests::resolve_data_dir_falls_back_when_env_absent`
- `storage::db::tests::resolve_data_dir_honors_env_when_set`
- `storage::db::tests::resolve_data_dir_trims_whitespace_and_ignores_empty`
- `storage::db::tests::init_db_uses_resolved_ephemeral_dir`
- `tests/storage.rs`: `schema_version_is_correct_after_init`, `init_db_is_idempotent`,
  `migrations_apply_to_fresh_db`, `settings_set_get_roundtrip`,
  `unknown_key_returns_none`, `upsert_overwrites_existing_value`

## 34-command parity proof (P4.T3, NFR-7, AC-12)

`src-tauri/src/lib.rs` `tauri::generate_handler!` contains exactly 34
`commands::` entries, identical in name and order to
`git show a8f7bbb:src-tauri/src/lib.rs`. `grep -c '#\[tauri::command\]'` is 34 in both
the current and `a8f7bbb` `commands.rs`.

Positions 1–34, in `generate_handler!` order:

| # | Command | # | Command |
| --- | --- | --- | --- |
| 1 | `get_setting` | 18 | `get_daily_content` |
| 2 | `set_setting` | 19 | `log_prayer` |
| 3 | `db_status` | 20 | `delete_log_entry` |
| 4 | `get_prayer_times` | 21 | `get_prayer_log` |
| 5 | `get_location` | 22 | `get_log_month` |
| 6 | `set_location` | 23 | `get_log_analytics` |
| 7 | `search_cities` | 24 | `hijri_from_gregorian` |
| 8 | `get_city_by_id` | 25 | `hijri_to_gregorian` |
| 9 | `get_resolved_location` | 26 | `hijri_month_grid` |
| 10 | `get_next_prayer` | 27 | `today_hijri` |
| 11 | `reschedule_prayer_notifications` | 28 | `get_upcoming_hijri_events` |
| 12 | `trigger_test_prayer` | 29 | `fetch_ayah_audio` |
| 13 | `list_surahs` | 30 | `get_recitation_state` |
| 14 | `get_surah` | 31 | `report_played_position` |
| 15 | `search_surahs` | 32 | `get_recitation_cache_summary` |
| 16 | `get_quran_translation` | 33 | `delete_recitation_cache` |
| 17 | `set_quran_translation` | 34 | `set_tray_labels` |

`commands.rs` differs from `a8f7bbb` only by `crate::…` → `rafiq_core::…` import/call
path rewrites and the rustfmt re-wrapping those longer paths forced. No handler
name, argument list, argument type, return type, serde attribute, or error string
changed. `lib.rs` changed only by removing the nine moved `pub mod` lines and adding
`pub use rafiq_core::storage;`; plugin registration, `setup`, the close-to-tray
handler, and the handler list are untouched.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-4 | Tauri-free `rafiq-core` crate holds the moved domain modules and the app depends on it | Nine module tests now run under `rafiq_core`; 167 core tests; workspace manifests unchanged since Phase 3 | verified (re-proven) |
| NFR-4 | All existing Rust, frontend and E2E tests continue to pass; no tests or coverage deleted | Rust 251/251 pass; Vitest 259/259 pass; Playwright 45/45 pass after making the pre-existing clock-dependent spec deterministic; no test deleted, skipped, or ignored | verified |
| NFR-7 | SQLite schema, database location, command names and user-visible behavior unchanged | `storage/*.rs` byte-identical to `a8f7bbb`; `SCHEMA_VERSION = 3`; 34 command names/order and 34 `#[tauri::command]` attributes unchanged | verified |
| AC-7 | Full Rust test suite passes and the count is not reduced | `cargo test --workspace` exit 0: 167 + 78 + 6 = 251 passed, 0 failed, 0 ignored (Phase 2 baseline 251) | verified |
| AC-12 | No command names, schema, data paths or product behavior changed | 34-command list identical; schema diff empty; `git diff --stat a8f7bbb HEAD -- src/ e2e/ package.json playwright.config.ts` empty (no frontend or E2E bytes changed) | verified |

## E2E result

The first `pnpm e2e` run (Playwright, chromium, 1 worker) exited **1**: 42 passed,
3 failed, 0 skipped, 3.2 m.

```
1) e2e\log.spec.ts:84 › browses seeded prior-month statuses and metrics without edit controls
   expect(locator).toBeVisible() failed
   Locator: getByRole('heading', { name: 'July 2026' })
   Error: element(s) not found
   at D:\Projects\muslim-companion\e2e\log.spec.ts:91:68

2) e2e\log.spec.ts:103 › shows an empty selected month
   Locator: getByRole('heading', { name: 'June 2026' })
   Error: element(s) not found
   at D:\Projects\muslim-companion\e2e\log.spec.ts:109:68

3) e2e\log.spec.ts:114 › returns to Today and disables navigation into the future
   Locator: getByRole('heading', { name: 'August 2026' })
   Error: element(s) not found
   at D:\Projects\muslim-companion\e2e\log.spec.ts:118:70
```

Root cause (environment/date, not a product regression):

- `e2e/log.spec.ts:4` pins `MOCK_TODAY = '2026-08-25'`, and the three assertions
  expect the log history headings `August 2026` (current month), `July 2026`
  (previous month) and `June 2026` (two months back).
- `src/pages/log.tsx:83` derives the current month from
  `todayDateString()` → `new Date()` (`src/lib/prayer.ts:160`), which is the real
  system clock, not the mocked IPC clock. On the run date (2026-12-01) the page opens
  on **December 2026**, so "Previous month" lands on November 2026 and the August/July
  headings never render.
- The failure was independent of this track: before the test fix,
  `git diff --stat a8f7bbb HEAD -- src/ e2e/ package.json playwright.config.ts` was
  empty, i.e. no frontend, E2E spec, or Playwright config byte changed between the
  pre-extraction reference and HEAD. Phase 3 changed only Rust files.
- The mocked-backend log tests that use `MOCK_TODAY` directly (log tab rows, logging,
  analytics streak, seven-day controls) passed 4/4, which isolated the failures to the
  real-clock month heading.

Forward fix (test determinism only):

- Added `await page.clock.setFixedTime(new Date(`${MOCK_TODAY}T12:00:00`));` to the
  `e2e/log.spec.ts` `beforeEach`, after the mock install/init script and before
  `page.goto`. Playwright's fixed clock controls the renderer's `Date` while leaving
  timers running normally.
- Rerun: `pnpm e2e` exited **0** with **45 passed, 0 failed, 0 skipped** in 2.8 m.
- `pnpm verify` was rerun after the edit and exited **0**.
- No test was skipped, marked `fixme`, or ignored. The assertions still exercise the
  same August/July/June 2026 behavior; only the renderer clock is now deterministic.

Native Tauri E2E was not run (`TAURI_E2E_NATIVE` unset); it remains opt-in and manual.

## Evidence paths

- This report: `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-4.md`
- Phase 2 baseline counts: `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-2.md`
- Phase 3 extraction evidence: `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-3.md`
- Schema source: `crates/rafiq-core/src/storage/db.rs` (vs `a8f7bbb:src-tauri/src/storage/db.rs`)
- Command adapters: `src-tauri/src/commands.rs`, `src-tauri/src/lib.rs`
- Tests: `crates/rafiq-core/src/**`, `src-tauri/src/**`, `src-tauri/tests/storage.rs`, `src/pages/*.test.tsx`, `e2e/*.spec.ts`
- Playwright output on failure: screenshots and `error-context.md` under the run's
  `test-results/` directory (Playwright-owned, not committed)

## Deviations

- `e2e/log.spec.ts` (outside the listed Touches): added one Playwright
  `page.clock.setFixedTime(...)` call in `beforeEach` to make the existing
  `MOCK_TODAY`-based assertions deterministic. This was the smallest necessary
  forward fix for a pre-existing wall-clock test failure that blocked P4.T5 and the
  integrated E2E gate. It is test-only: no product code, assertion, expected value,
  test count, or test coverage changed. No source, manifest, schema, dependency, CI,
  or Conductor state file was changed.

## Notes

- `pnpm verify` is the phase gate and exits 0; its Rust leg is
  `cargo test --manifest-path src-tauri/Cargo.toml`, which covers the app's 78 unit
  and 6 integration tests. The core crate's 167 tests were run separately with
  `cargo test --workspace`, so the combined evidence covers all 251.
- The pre-existing Biome warning remains unchanged and non-blocking:
  `e2e/recitation.spec.ts:285` `noUnusedFunctionParameters` (warning only, exit 0).
- `pnpm verify` reported `Finished dev profile in 3.08 s` (Clippy) and
  `Finished test profile in 2.94 s` (tests) on a warm target, confirming the build
  performance gains from Phases 1–3 are intact.
- The Rust inventory was confirmed twice: `cargo test --workspace -- --list` and the
  `running N tests` lines of `cargo test --workspace`, both showing 167 / 78 / 6.
- `git status --porcelain` was clean at phase start; the worktree was left clean
  except for this report before committing it.

## Primary verification

The subagent proved command/schema/test parity and reported P4.T5 blocked on the
pre-existing `e2e/log.spec.ts` date-rot failure. The primary independently:

1. Read the evidence and reproduced the root cause in `e2e/log.spec.ts`.
2. Added the single fixed-clock call described under Deviations.
3. Ran `pnpm e2e`: exit 0, **45 passed** in 2.8 m.
4. Ran `pnpm verify`: exit 0; Biome 139 files with the same single warning, Vitest
   29 files / 259 tests, rustfmt and Clippy clean, cargo 78 + 6 passed.

The primary accepts Phase 4 as verified. Parity is supported by the byte-identical
schema diff, the 34-command name/order comparison, 167 core tests moved without
reduction, 251 total Rust tests, 259 frontend tests, and a fully green E2E suite.
