# Phase 1 — Command Contract and Registration Skeleton

- **Track:** 20261202-split-tauri-commands — Split Tauri Commands by Domain
- **Phase:** 1 — Command Contract and Registration Skeleton
- **Date:** 2026-12-02
- **Branch:** `refactor/20261202-split-tauri-commands`
- **Base commit:** `2d01971c412b840072a79b00393d4a8c5405fcaf`
- **Head commit (code):** `601a623` (`refactor(commands): centralize tauri handler registration`; pre-rebase twin `1024055` had an identical tree except this evidence file)
- **Evidence commit:** the `docs(conductor)` commit containing this report, on top of the code head
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static | `pnpm check:versions` | 0 | Package/Tauri/app/core/lock versions all `1.3.0`; `ok: true` |
| static | `pnpm check:ui` (Biome + `tsc --noEmit`) | 0 | 154 files checked; one pre-existing unsuppressed warning at `e2e/recitation.spec.ts:285`; no fixes applied |
| unit | `pnpm test` (Vitest) | 0 | 36 files, 293 tests passed |
| static | `pnpm check:rust` (workspace rustfmt + Clippy `-D warnings`) | 0 | Clean; app crate compiled in both dev and test profiles |
| unit | `cargo test --workspace` | 0 | 302 tests passed: 173 `rafiq-core` + 123 app unit + 6 integration; 0 failed/ignored |
| gate | `pnpm verify` | 0 | All layers above passed in one run |

Baseline recorded before extraction: **300 Rust tests** (173 `rafiq-core` + 121 app unit
+ 6 integration) and **293 Vitest tests**. After this phase: **302 Rust tests**
(2 additive contract tests), 293 Vitest tests; no baseline test removed, skipped, or
weakened.

## Command inventory (34, frozen order)

`state` = `tauri::State<'_, AppState>`; `app` = `tauri::AppHandle`.

| # | Command | Family | Arguments | Return type |
| --- | --- | --- | --- | --- |
| 1 | `get_setting` | settings | `state`, `key: String` | `Result<Option<String>, String>` |
| 2 | `set_setting` | settings | `state`, `key: String`, `value: String` | `Result<(), String>` |
| 3 | `db_status` | settings | `state` | `Result<DbStatus, String>` |
| 4 | `get_prayer_times` | prayer | `state`, `date: String`, `coordinates: Coordinates`, `method: Option<CalculationMethod>` | `Result<PrayerTimes, String>` |
| 5 | `get_location` | location | `state` | `Result<Option<Location>, String>` |
| 6 | `set_location` | location | `state`, `location: Location` | `Result<(), String>` |
| 7 | `search_cities` | location | `query: String`, `limit: Option<usize>` | `Result<Vec<City>, String>` |
| 8 | `get_city_by_id` | location | `city_id: String` | `Result<Option<City>, String>` |
| 9 | `get_resolved_location` | location | `state` | `Result<Option<ResolvedLocation>, String>` |
| 10 | `get_next_prayer` | prayer | `state` | `Result<Option<NextPrayer>, String>` |
| 11 | `reschedule_prayer_notifications` | prayer | — | `Result<(), String>` |
| 12 | `trigger_test_prayer` | prayer | `app`, `prayer: Option<String>` | `Result<NextPrayer, String>` |
| 13 | `list_surahs` | quran | — | `Result<Vec<Surah>, String>` |
| 14 | `get_surah` | quran | `id: u8` | `Result<Surah, String>` |
| 15 | `search_surahs` | quran | `query: String`, `limit: Option<usize>` | `Result<Vec<Surah>, String>` |
| 16 | `get_quran_translation` | quran | `state` | `Result<QuranTranslation, String>` |
| 17 | `set_quran_translation` | quran | `state`, `translation: QuranTranslation` | `Result<(), String>` |
| 18 | `get_daily_content` | quran | `state` | `Result<DailyContent, String>` |
| 19 | `log_prayer` | log | `state`, `prayer: String`, `log_date: String`, `logged_at: String` | `Result<LogEntry, String>` |
| 20 | `delete_log_entry` | log | `state`, `log_date: String`, `prayer: String` | `Result<usize, String>` |
| 21 | `get_prayer_log` | log | `state`, `from: String`, `to: String` | `Result<Vec<LogEntry>, String>` |
| 22 | `get_log_month` | log | `state`, `year: i32`, `month: u32` | `Result<PrayerLogMonth, String>` |
| 23 | `get_log_analytics` | log | `state` | `Result<LogAnalytics, String>` |
| 24 | `hijri_from_gregorian` | hijri | `year: i32`, `month: u8`, `day: u8` | `Result<HijriDate, String>` |
| 25 | `hijri_to_gregorian` | hijri | `year: i32`, `month: u8`, `day: u8` | `Result<GregorianDate, String>` |
| 26 | `hijri_month_grid` | hijri | `year: i32`, `month: u8` | `Result<MonthGrid, String>` |
| 27 | `today_hijri` | hijri | — | `Result<HijriDate, String>` |
| 28 | `get_upcoming_hijri_events` | hijri | `limit: Option<usize>` | `Result<Vec<UpcomingEvent>, String>` |
| 29 | `fetch_ayah_audio` | recitation | `state`, `global_ayah: u32` | `Result<CachedAudio, String>` (async) |
| 30 | `get_recitation_state` | recitation | `state`, `surah_id: u8` | `Result<RecitationState, String>` |
| 31 | `report_played_position` | recitation | `state`, `surah_id: u8`, `ayah: u16` | `Result<(), String>` |
| 32 | `get_recitation_cache_summary` | recitation | `state` | `Result<RecitationCacheSummary, String>` |
| 33 | `delete_recitation_cache` | recitation | `state`, `surah_id: Option<u8>` | `Result<u64, String>` |
| 34 | `set_tray_labels` | tray | `app`, `labels: TrayLabels` | `Result<(), String>` |

Each wrapper and its paired `_impl` (28 `_impl` functions) belongs to the same family
listed above. Pure helpers used by only one wrapper stay with that family's `_impl`.

## Shared helper and type owners

| Item | Owner | Consumers / notes |
| --- | --- | --- |
| `AppState` | commands root | Every family; external: `lib.rs` setup, `scheduler::mod`, `tray::runtime` |
| `DbStatus` | settings | Returned by `db_status` (P2.T2.1) |
| `MAX_KEY_LEN`, `validate_key` | settings | Private to the settings `_impl`s |
| `get_setting_impl`, `set_setting_impl` | settings | Imported by `scheduler::mod` and `tray::runtime`; must stay reachable at `crate::commands::…` after extraction |
| `PRAYER_METHOD_SETTING_KEY`, `resolve_prayer_method` | prayer | Also called by `log_prayer_impl` and `scheduler::mod` |
| `LOCATION_SETTING_KEY`, `Location`, `validate_location` | location | `Location` is the IPC payload for `get_location`/`set_location` (P2.T3.1) |
| `resolve_stored_location`, `resolve_stored_location_with_zone` | location | Used by `log_prayer_impl`, `current_location_today`, `tray::runtime`, `scheduler::mod` |
| `QURAN_TRANSLATION_SETTING_KEY`, `get_daily_content_for_date_impl` | quran | Test helper for explicit-date daily content |
| `date_in_zone` | log | Used by `log_prayer_impl` and `current_location_today` (P3.T1.1 "date-zone helpers") |
| `current_location_today` | log | Used by `get_log_month` wrapper and `get_log_analytics_impl` |
| `NextPrayer` | prayer | Returned by `get_next_prayer` and `trigger_test_prayer` |
| `get_upcoming_hijri_events_on` | hijri | Test helper for explicit-date observances |
| `ReciterInfo`, `CachedFile`, `RecitationState` | recitation | Returned by `get_recitation_state` |
| `crate::scheduler::request_reschedule` | scheduler module | Not owned by `commands`; called by `set_setting` and `set_location` |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Contract test lists exactly the 34 current names in order and fails on add/remove/rename/reorder/duplicate | `commands::contract_tests::registration_list_matches_the_command_contract` (count + exact vector equality) and `registration_list_has_no_duplicate_commands`; both pass under `cargo test --workspace` | Met |
| AC-2 | No inline command list in `lib.rs`; it calls `commands::register()` | `src-tauri/src/lib.rs:57` calls `commands::register(builder)` after the unchanged plugin/setup/tray chain; `commands::register()` owns the only `generate_handler!` in the workspace | Met for Phase 1 scope (registration half); the eight family modules are Phase 2–3 |

Requirement mapping for this phase: FR-1 (inventory above, 34 entries, no
omission/duplication), FR-3 (`lib.rs` has no command list), FR-4 (wrapper names,
arguments, and return types unchanged; contract test freezes order), FR-6 (contract
test), FR-9 (plugin order, setup, scheduler spawn, tray init, `on_window_event`, and
`AppState` management unchanged).

## Evidence paths

- `src-tauri/src/commands.rs` — `commands::register()`, `mod contract_tests`
- `src-tauri/src/lib.rs` — builder bound once and passed to `commands::register()`
- `conductor/tracks/20261202-split-tauri-commands/verification/phase-1.md` — this report

## Deviations

1. **`commands::register()` is specialized to `Wry` instead of generic over
   `R: tauri::Runtime`.** The first gate run failed with `E0277` because the existing
   wrappers `trigger_test_prayer` and `set_tray_labels` take the concrete desktop
   `tauri::AppHandle` (`AppHandle<Wry>`), which does not implement
   `tauri::ipc::CommandArg<'_, R>` for an arbitrary `R`. Keeping the generic
   signature would require making those wrappers generic and changing
   `tray::runtime::apply_labels` (outside this phase's `Touches`). The signature is
   therefore `pub fn register(builder: tauri::Builder<tauri::Wry>) ->
   tauri::Builder<tauri::Wry>` — the app's only runtime — with the reason documented
   on the function. The command contract, registration order, and behavior are
   unaffected.

## Notes

- The contract test parses `include_str!("commands.rs")`, strips the `#[cfg(test)]`
  half so the expected list cannot self-match, then extracts the names from the
  production `generate_handler![…]` body (last path segment, so Phase 2 module paths
  keep working). It fails on add, remove, rename, reorder, duplicate, or any count
  other than 34.
- Only the handler source moved. Plugin order, `.setup(...)`, `scheduler::spawn_scheduler`,
  `tray::runtime::init`, `.on_window_event(...)`, and `app.manage(AppState { .. })`
  are byte-for-byte unchanged; the chain is now bound to `builder` so
  `commands::register(builder)` can consume and return it.
- `pnpm verify` was run twice: the first attempt exposed the generic-runtime
  compile error (recorded under deviations); the second, after specializing to
  `Wry`, exited 0.
- The Biome warning at `e2e/recitation.spec.ts:285` is pre-existing and
  non-blocking; the gate exited 0.
- No frontend, dependency, schema, version, or plugin-setup changes are in the diff.

## Primary verification

Verified independently by the Conductor primary on 2026-12-02 at branch code head `601a623` (pre-rebase twin `1024055`):

- `git status --porcelain --branch` was clean; the phase range `2d01971..HEAD`
  changed only `src-tauri/src/commands.rs`, `src-tauri/src/lib.rs`, and this
  evidence file.
- `git diff --check 2d01971..HEAD` exited 0.
- `lib.rs` now binds the unchanged plugin/setup/scheduler/tray/on-window-event
  chain to `builder` and calls `commands::register(builder)`. There is no inline
  command list in `lib.rs`.
- `commands::register()` owns the only `generate_handler!` list and preserves the
  exact 34-command order recorded above.
- The `Wry`-specialized signature is accepted as the documented deviation: the
  desktop app has no other runtime, and the existing `trigger_test_prayer` and
  `set_tray_labels` signatures require it. Command names, arguments, order, and
  behavior are unchanged.
- Exact gate `pnpm verify` exited 0:
  - `check:versions`: all six values `1.3.0`, `ok: true`.
  - `check:ui`: Biome checked 154 files with only the pre-existing
    `e2e/recitation.spec.ts:285` warning; tsc clean.
  - `pnpm test`: 36 files, 293 tests.
  - `check:rust`: rustfmt and Clippy `-D warnings` clean.
  - `cargo test --workspace`: 302 passed, 0 failed (173 core + 123 app unit +
    6 integration), including both new contract tests.
