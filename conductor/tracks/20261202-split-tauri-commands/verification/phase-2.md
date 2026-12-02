# Phase 2 — Extract Read and Content Families

- **Track:** 20261202-split-tauri-commands — Split Tauri Commands by Domain
- **Phase:** 2 — Extract Read and Content Families
- **Date:** 2026-12-02
- **Branch:** `refactor/20261202-split-tauri-commands`
- **Base commit:** `50d152f31a5d02dde21cc42f1e89825543574359`
- **Head commit (code):** `2038c41` (`refactor(commands): extract read and content command families`; pre-rebase twin `d128ca2` had an identical tree except this evidence file)
- **Evidence commit:** the `docs(conductor)` commit containing this report, on top of the code head
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static | `pnpm check:versions` | 0 | Package/Tauri/app/core/lock all `1.3.0`; `ok: true` |
| static | `pnpm check:ui` (Biome + `tsc --noEmit`) | 0 | 154 files checked; only the pre-existing `e2e/recitation.spec.ts:285` warning; tsc clean |
| unit | `pnpm test` (Vitest) | 0 | 36 files, 293 tests passed |
| static | `pnpm check:rust` (workspace rustfmt + Clippy `-D warnings`) | 0 | Clean; app crate compiled in dev and test profiles |
| unit | `cargo test --workspace` | 0 | 302 tests passed: 173 `rafiq-core` + 123 app unit + 6 integration; 0 failed/ignored |
| gate | `pnpm verify` | 0 | All layers above passed in one run |

`pnpm verify` was run twice. The first run failed Clippy `-D warnings` with
`function get_daily_content_for_date_impl is never used` (the helper is only
called from the colocated Quran tests, and its module is private); after the
root re-export described under deviations, the second run exited 0.

## Module ownership

| Module | Commands | Owned impls / types / constants | Tests | Production lines |
| --- | --- | --- | --- | --- |
| `commands/settings.rs` | `get_setting`, `set_setting`, `db_status` | `DbStatus`, `MAX_KEY_LEN`, `validate_key`, `get_setting_impl`, `set_setting_impl`, `db_status_impl` | 6 | 92 |
| `commands/location.rs` | `get_location`, `set_location`, `search_cities`, `get_city_by_id`, `get_resolved_location` | `Location`, `LOCATION_SETTING_KEY`, `validate_location`, `get_location_impl`, `set_location_impl`, `search_cities_impl`, `resolve_stored_location`, `resolve_stored_location_with_zone` | 13 | 178 |
| `commands/prayer.rs` | `get_prayer_times`, `get_next_prayer`, `reschedule_prayer_notifications`, `trigger_test_prayer` | `NextPrayer`, `PRAYER_METHOD_SETTING_KEY`, `get_prayer_times_impl`, `resolve_prayer_method` | 6 | 146 |
| `commands/quran.rs` | `list_surahs`, `get_surah`, `search_surahs`, `get_quran_translation`, `set_quran_translation`, `get_daily_content` | `QURAN_TRANSLATION_SETTING_KEY`, `list_surahs_impl`, `get_surah_impl`, `search_surahs_impl`, `get_quran_translation_impl`, `set_quran_translation_impl`, `get_daily_content_impl`, `get_daily_content_for_date_impl` | 12 | 127 |
| `commands/hijri.rs` | `hijri_from_gregorian`, `hijri_to_gregorian`, `hijri_month_grid`, `today_hijri`, `get_upcoming_hijri_events` | `hijri_*_impl`, `today_hijri_impl`, `get_upcoming_hijri_events_impl`, `get_upcoming_hijri_events_on` | 5 | 99 |
| `commands.rs` (root, Phase 3 pending) | log ×5, recitation ×5, tray ×1 | `AppState`, `register()`, `date_in_zone`, `current_location_today`, log impls, recitation types/impls, `test_support` | 15 log + 10 recitation + 2 contract | 515 |

Line counts are lines before the first `#[cfg(test)]` module (production code
only, excluding the blank separator), per the approved 400-line rule. All five
new modules are below 400; the root is still above the budget because log,
recitation, and tray are Phase 3 scope.

Root re-exports preserving the previous `crate::commands::*` import paths:

- `settings::{get_setting_impl, set_setting_impl}`
- `location::{resolve_stored_location, resolve_stored_location_with_zone, set_location_impl, Location, LOCATION_SETTING_KEY}`
- `prayer::{resolve_prayer_method, PRAYER_METHOD_SETTING_KEY}`
- `quran::get_daily_content_for_date_impl`

`scheduler::mod` (`get_setting_impl`, `resolve_stored_location`,
`resolve_prayer_method`, `AppState`) and `tray::runtime` (`get_setting_impl`,
`set_setting_impl`, `resolve_stored_location`, `AppState`) compile with no
edits; `git status` shows both files untouched.

## Test movement

Old root test module (`commands::tests`) → new module. Count: 67 non-contract
tests moved/kept, 2 contract tests stay root.

| New owner | Tests |
| --- | --- |
| `commands::settings::tests` | `get_setting_returns_none_for_unknown_key`, `set_then_get_setting_roundtrip`, `get_setting_rejects_empty_key`, `set_setting_rejects_empty_key`, `set_setting_rejects_overlong_key`, `db_status_reports_path_and_version` |
| `commands::location::tests` | `get_location_returns_none_initially`, `set_then_get_location_city_roundtrip`, `set_then_get_location_manual_roundtrip`, `set_location_rejects_invalid_city`, `set_location_rejects_invalid_manual_coordinates`, `set_location_rejects_empty_location`, `search_cities_returns_ranked_results`, `search_cities_limit_capped`, `resolve_stored_location_after_set`, `manual_location_uses_injected_device_zone`, `manual_location_follows_device_zone_change`, `resolve_stored_manual_location_reports_timezone_source`, `location_serializes_as_expected_shape` |
| `commands::prayer::tests` | `get_prayer_times_uses_mwl_when_method_setting_is_unset`, `get_prayer_times_uses_persisted_method_when_override_is_absent`, `get_prayer_times_method_override_takes_precedence_over_setting`, `get_prayer_times_rejects_invalid_coordinates`, `get_prayer_times_rejects_invalid_date`, `get_prayer_times_rejects_invalid_persisted_method` (helper `prayer_coordinates` moved with them) |
| `commands::quran::tests` | `get_quran_translation_returns_default_sahih_initially`, `set_then_get_quran_translation_roundtrip`, `get_quran_translation_rejects_invalid_persisted_value`, `list_surahs_returns_114`, `get_surah_returns_valid_and_invalid`, `search_surahs_returns_ranked_and_respects_limit`, `quran_translation_serializes_as_snake_case`, `get_daily_content_response_shape_and_resolves_arabic`, `get_daily_content_uses_local_date_and_is_deterministic`, `get_daily_content_translation_follows_setting_and_fallback`, `get_daily_content_deterministic_same_date_same_content`, `daily_content_command_includes_event_override_on_observance` |
| `commands::hijri::tests` | `upcoming_hijri_events_on_leads_with_today_event`, `upcoming_hijri_events_impl_honors_limit`, `hijri_month_grid_flags_observance_days`, `hijri_month_grid_ordinary_month_has_no_events`, `hijri_month_grid_marks_qadr_estimated` |
| stays root (`commands::tests`) | log: `log_prayer_rejects_without_location`, `log_prayer_rejects_unknown_prayer`, `log_prayer_rejects_outside_seven_day_lookback`, `log_prayer_window_anchor_uses_location_date_of_logged_at`, `log_prayer_classifies_at_logged_instant_and_persists`, `log_prayer_logs_qada_when_outside_window`, `delete_log_entry_removes_and_counts_rows`, `get_prayer_log_returns_ordered_range`, `get_log_month_returns_selected_history_and_summary`, `get_log_month_rejects_invalid_or_future_month`, `get_log_month_excludes_current_month_future_entries`, `get_log_analytics_reports_streaks_and_month`, `get_log_analytics_covers_full_history_for_streaks`, `log_reads_survive_unresolvable_stored_location`, `date_in_zone_is_host_independent`; recitation: `get_recitation_state_unknown_surah_errors`, `get_recitation_state_empty_cache_no_position`, `get_recitation_state_maps_surah_range_and_cached_files`, `get_recitation_state_ignores_invalid_last_played`, `report_played_position_rejects_invalid_ayah`, `get_recitation_cache_summary_empty_on_fresh_db`, `delete_recitation_cache_none_clears_every_row_and_reports_freed_bytes`, `delete_recitation_cache_some_only_clears_that_surah`, `delete_recitation_cache_rejects_unknown_surah`, `report_played_position_roundtrip` |
| stays root (`commands::contract_tests`) | `registration_list_matches_the_command_contract`, `registration_list_has_no_duplicate_commands` |

Shared support: `test_dir` and `conn` now live in
`#[cfg(test)] pub(crate) mod test_support` in `commands.rs`; both are used, so
Clippy has no dead code. Family-only helpers moved with their family
(`prayer_coordinates`); log helpers (`set_jakarta`, `local_today`,
`jakarta_today`, `windows_for`) and the recitation helper (`mark_audio`) stay
root for Phase 3. No test was deleted, skipped, or weakened.

## Baseline vs current

| Suite | Baseline after Phase 1 | Current | Delta |
| --- | --- | --- | --- |
| `cargo test --workspace` | 302 (173 core + 123 app + 6 integration) | 302 (173 core + 123 app + 6 integration) | 0 |
| app unit tests under `commands::*` | 69 (67 + 2 contract) | 69 (67 + 2 contract) | 0 |
| Vitest | 293 | 293 | 0 |

## Registration parity

`commands::register()` still owns the only `generate_handler!` list and still
contains exactly 34 entries in the frozen order; only the path prefix changed
for the five extracted families:

1–3 `settings::…`; 4 `prayer::…`; 5–9 `location::…`; 10–12 `prayer::…`;
13–18 `quran::…`; 19–23 unqualified root log handlers; 24–28 `hijri::…`;
29–33 unqualified root recitation handlers; 34 unqualified `set_tray_labels`.

Name, order, argument shapes, and return types are unchanged; the two contract
tests pass under `cargo test --workspace`. The contract parser already strips
the last path segment, so it validates the same 34 names.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-2 (Phase 2 scope) | Each extracted family has a dedicated module; `lib.rs` still calls `commands::register()` with no inline list | `commands/{settings,location,prayer,quran,hijri}.rs`; `lib.rs:57` unchanged | Met |
| AC-4 (Phase 2 scope) | All 302 baseline Rust tests still pass; no baseline test skipped or deleted | `cargo test --workspace` 302 passed / 0 failed, includes both contract tests | Met |
| AC-5 | `pnpm verify` passes Biome, tsc, 293 Vitest, rustfmt, workspace Clippy, `cargo test --workspace` | `pnpm verify` exit 0 | Met |

Requirement mapping: FR-2 (five family modules own wrappers, impls, types,
constants, tests), FR-4 (34 names/order/signatures unchanged), FR-5 (every
command test moved and still runs), FR-9 (plugin/setup/scheduler/tray wiring
untouched; scheduler and tray imports still resolve).

## Evidence paths

- `src-tauri/src/commands.rs` — root, `register()`, re-exports, `test_support`, contract tests
- `src-tauri/src/commands/settings.rs`
- `src-tauri/src/commands/location.rs`
- `src-tauri/src/commands/prayer.rs`
- `src-tauri/src/commands/quran.rs`
- `src-tauri/src/commands/hijri.rs`
- `conductor/tracks/20261202-split-tauri-commands/verification/phase-2.md` — this report

## Deviations

1. **Root re-exports beyond the four required helpers.** `Location`,
   `set_location_impl`, `PRAYER_METHOD_SETTING_KEY`, and
   `get_daily_content_for_date_impl` are also re-exported at `crate::commands::*`.
   The first three keep the root log tests and the previous public paths intact
   (`Location`/`set_location_impl` are used by the root Jakarta fixture). The
   fourth was required to build: `get_daily_content_for_date_impl` is a
   test-only entry point inside a private module, so without the re-export
   Clippy failed the app lib with `dead-code` under `-D warnings`. All four are
   re-exports of the single owner; no duplicate definitions exist.
2. **One commit for P2.T1–P2.T7.** The root module declarations, the moved
   modules, and the registration paths are mutually dependent (the crate does
   not compile with any subset), so the extraction is committed atomically.

No files outside the phase `Touches` were modified. `git status` after the
code commit shows only `src-tauri/src/commands.rs` and the five new module
files.

## Notes

- The root is intentionally still 515 production lines and holds log,
  recitation, tray, and `AppState`; Phase 3 moves the remaining families and
  enforces the 400-line budget (AC-3).
- Narrowing lifted no behavior: error strings, SQL, scheduler request hooks
  (`set_setting`/`set_location`), injected device-zone resolution, async lock
  discipline in `fetch_ayah_audio`, and notification/adhan payloads are
  byte-for-byte the same code, only relocated.
- `commands::register()` remains specialized to `tauri::Wry` (Phase 1
  deviation, unchanged).
- The Biome warning at `e2e/recitation.spec.ts:285` is pre-existing and
  non-blocking; the gate exits 0.
- No dependency, schema, frontend, version, or plugin-setup changes are in the
  diff.

## Primary verification

Verified independently by the Conductor primary on 2026-12-02 at code head
`2038c41` (pre-rebase twin `d128ca2`):

- `git status --porcelain --branch` was clean; the phase range `50d152f..HEAD`
  changed only `commands.rs`, the five new family modules, and this evidence
  file. `scheduler/mod.rs` and `tray/runtime.rs` were untouched.
- `git diff --check 50d152f..HEAD` exited 0.
- `commands::register()` still owns the only `generate_handler!` list and keeps
  the exact 34-command order. Contract tests pass.
- `commands.rs` now declares `settings`, `location`, `prayer`, `quran`, and
  `hijri`; root re-exports preserve the `crate::commands::*` paths used by the
  scheduler and tray.
- Production-line counts before `#[cfg(test)]`: settings 92, location 178,
  prayer 146, quran 127, hijri 99. The root is intentionally still 515 until
  Phase 3 moves log, recitation, and tray.
- Exact gate `pnpm verify` exited 0:
  - `check:versions`: all six values `1.3.0`, `ok: true`.
  - `check:ui`: Biome checked 154 files with only the pre-existing
    `e2e/recitation.spec.ts:285` warning; tsc clean.
  - `pnpm test`: 36 files, 293 tests.
  - `check:rust`: rustfmt and Clippy `-D warnings` clean.
  - `cargo test --workspace`: 302 passed, 0 failed (173 core + 123 app unit +
    6 integration). No test was lost.
