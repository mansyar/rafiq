# Phase 3 — Extract Stateful Families and Finalize

- **Track:** 20261202-split-tauri-commands — Split Tauri Commands by Domain
- **Phase:** 3 — Extract Stateful Families and Finalize
- **Date:** 2026-12-02
- **Branch:** `refactor/20261202-split-tauri-commands`
- **Base commit:** `e5987c0d3d30729e20933ad7f99283ba5acf132a`
- **Head commit (code):** `75c4241` (`refactor(commands): extract log, recitation, and tray families`)
- **Head commit (docs):** `6371985` (`docs(product): record the completed command split`)
- **Evidence commit:** the `docs(conductor)` commit containing this report, on top of `6371985`
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static | `pnpm check:versions` | 0 | Package/Tauri/app/core/lock all `1.3.0`; `ok: true` |
| static | `pnpm check:ui` (Biome + `tsc --noEmit`) | 0 | 154 files checked; only the pre-existing `e2e/recitation.spec.ts:285` warning; tsc clean |
| unit | `pnpm test` (Vitest) | 0 | 36 files, 293 tests passed |
| static | `pnpm check:rust` (workspace rustfmt + Clippy `-D warnings`) | 0 | Clean after the fixes noted under deviations |
| unit | `cargo test --workspace` | 0 | 303 passed, 0 failed/ignored: 173 `rafiq-core` + 124 app unit + 6 integration |
| gate | `pnpm verify` | 0 | All layers above passed in one run |
| build | `pnpm build` | 0 | 2042 modules transformed; production bundle emitted |
| e2e | `pnpm e2e` | 0 | 46 Playwright tests passed |
| package | `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | Unsigned MSI and NSIS bundles produced; no updater artifacts |
| final gate | `pnpm verify && pnpm build && pnpm e2e && pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | Exact phase command passed end to end |

The exact gate was run three times. Run 1 failed `cargo fmt --all --check`
on the new size-test formatting; run 2 failed Clippy `dead-code` on
`Location::from_city`/`from_manual` after the root `Location` re-export was
removed; run 3 exited 0. No other failures occurred.

## Module ownership

| Module | Commands | Owned code | Tests | Production lines |
| --- | --- | --- | --- | --- |
| `commands.rs` (root) | none (registration only) | `AppState`, nine `mod` declarations, cross-module re-exports, `register()` with the single `generate_handler!` list, `test_support` | 2 contract + 1 size | 81 |
| `commands/settings.rs` | `get_setting`, `set_setting`, `db_status` | `DbStatus`, `MAX_KEY_LEN`, `validate_key`, `get_setting_impl`, `set_setting_impl`, `db_status_impl` | 6 | 92 |
| `commands/location.rs` | `get_location`, `set_location`, `search_cities`, `get_city_by_id`, `get_resolved_location` | `Location`, `LOCATION_SETTING_KEY`, `validate_location`, `get_location_impl`, `set_location_impl`, `search_cities_impl`, `resolve_stored_location`, `resolve_stored_location_with_zone` | 13 | 178 |
| `commands/prayer.rs` | `get_prayer_times`, `get_next_prayer`, `reschedule_prayer_notifications`, `trigger_test_prayer` | `NextPrayer`, `PRAYER_METHOD_SETTING_KEY`, `get_prayer_times_impl`, `resolve_prayer_method` | 6 | 146 |
| `commands/quran.rs` | `list_surahs`, `get_surah`, `search_surahs`, `get_quran_translation`, `set_quran_translation`, `get_daily_content` | `QURAN_TRANSLATION_SETTING_KEY`, `list_surahs_impl`, `get_surah_impl`, `search_surahs_impl`, `get_quran_translation_impl`, `set_quran_translation_impl`, `get_daily_content_impl`, `get_daily_content_for_date_impl` | 12 | 127 |
| `commands/hijri.rs` | `hijri_from_gregorian`, `hijri_to_gregorian`, `hijri_month_grid`, `today_hijri`, `get_upcoming_hijri_events` | `hijri_*_impl`, `today_hijri_impl`, `get_upcoming_hijri_events_impl`, `get_upcoming_hijri_events_on` | 5 | 99 |
| `commands/log.rs` | `log_prayer`, `delete_log_entry`, `get_prayer_log`, `get_log_month`, `get_log_analytics` | `date_in_zone`, `current_location_today`, `log_prayer_impl`, `delete_log_entry_impl`, `get_prayer_log_impl`, `get_log_month_impl`, `get_log_analytics_impl` | 15 | 239 |
| `commands/recitation.rs` | `fetch_ayah_audio`, `get_recitation_state`, `report_played_position`, `get_recitation_cache_summary`, `delete_recitation_cache` | `ReciterInfo`, `CachedFile`, `RecitationState`, `get_recitation_state_impl`, `report_played_position_impl`, `fetch_ayah_audio`, cache summary/delete impls | 10 | 202 |
| `commands/tray.rs` | `set_tray_labels` | `set_tray_labels` wrapper only; tray runtime initialization stays in `lib.rs` / `tray::runtime` | 0 | 10 |
| **Total** | **34** | | **67 family + 2 contract + 1 size = 70 command tests** | **1,174** |

Counts are production lines before the first `#[cfg(test)]` marker, excluding
the blank separator, as enforced by the new `commands::size_tests` check.
The largest module is `log.rs` at 239 lines; every file is below the 400-line
cap.

## Test movement

Fifteen log tests, ten recitation tests, and their helpers moved out of the
root `commands::tests` module. The two contract tests stay in the root and the
permanent size test is new.

| From | To | Tests / helpers |
| --- | --- | --- |
| `commands::tests` | `commands::log::tests` | `log_prayer_rejects_without_location`, `log_prayer_rejects_unknown_prayer`, `log_prayer_rejects_outside_seven_day_lookback`, `log_prayer_window_anchor_uses_location_date_of_logged_at`, `log_prayer_classifies_at_logged_instant_and_persists`, `log_prayer_logs_qada_when_outside_window`, `delete_log_entry_removes_and_counts_rows`, `get_prayer_log_returns_ordered_range`, `get_log_month_returns_selected_history_and_summary`, `get_log_month_rejects_invalid_or_future_month`, `get_log_month_excludes_current_month_future_entries`, `get_log_analytics_reports_streaks_and_month`, `get_log_analytics_covers_full_history_for_streaks`, `log_reads_survive_unresolvable_stored_location`, `date_in_zone_is_host_independent`; helpers `set_jakarta`, `local_today`, `jakarta_today`, `windows_for` |
| `commands::tests` | `commands::recitation::tests` | `get_recitation_state_unknown_surah_errors`, `get_recitation_state_empty_cache_no_position`, `get_recitation_state_maps_surah_range_and_cached_files`, `get_recitation_state_ignores_invalid_last_played`, `report_played_position_rejects_invalid_ayah`, `get_recitation_cache_summary_empty_on_fresh_db`, `delete_recitation_cache_none_clears_every_row_and_reports_freed_bytes`, `delete_recitation_cache_some_only_clears_that_surah`, `delete_recitation_cache_rejects_unknown_surah`, `report_played_position_roundtrip`; helper `mark_audio` |
| `commands::tests` | `commands::tray::tests` | none — no `set_tray_labels` test existed in the root |
| stays root | `commands::contract_tests` | `registration_list_matches_the_command_contract`, `registration_list_has_no_duplicate_commands` |
| new | `commands::size_tests` | `command_modules_stay_within_the_production_line_budget` (counts all nine files, fails above 400, lists every name/count on failure) |

No baseline test was deleted, skipped, or weakened. The moved tests keep their
assertions and call `super::*` implementations, now reading sibling helpers
directly from `commands::location` and `commands::settings`.

## Baseline vs current

| Suite | Baseline after Phase 2 | Current | Delta |
| --- | --- | --- | --- |
| `cargo test --workspace` | 302 (173 core + 123 app + 6 integration) | 303 (173 core + 124 app + 6 integration) | +1 permanent size test |
| Rust app unit tests | 123 | 124 | +1 |
| Vitest | 293 | 293 | 0 |
| Playwright | 46 | 46 | 0 |
| Root production lines | 515 | 81 | −434 |
| Total production lines (root + modules) | 1,157 | 1,174 | +17 (module headers/imports); all ≤400 |

## Registration parity

`commands::register()` remains the only `generate_handler!` list, and it still
contains exactly 34 entries in the frozen order. Only the path prefix changed
for the three extracted families:

- 1–3 `settings::…`; 4 `prayer::…`; 5–9 `location::…`; 10–12 `prayer::…`;
  13–18 `quran::…`; 19–23 `log::…`; 24–28 `hijri::…`; 29–33 `recitation::…`;
  34 `tray::set_tray_labels`.

Command names, order, argument shapes, return types, and behavior are
unchanged. `commands::contract_tests::registration_list_matches_the_command_contract`
parses the production `generate_handler!` list, strips the last path segment,
and asserts the exact 34-name order; the duplicate test passes as well.

## Product documentation

`conductor/product.md` §1.4.0 item 4 was corrected:

- Before: “`commands.rs` is 2,279 lines and ~80 commands … Split by family with
  one `register()` per module”.
- After: “The 34 commands now live in an 81-line `commands.rs` root plus eight
  family modules (`settings`, `location`, `prayer`, `quran`, `hijri`, `log`,
  `recitation`, `tray`), 1,174 production lines in total, with one
  `commands::register()` list. No command module exceeds 400 production lines.”

The item's intent and done-when sentence are unchanged; no other roadmap item
was touched.

## Packaged artifacts

Built with `scripts/tauri-unsigned.json` (`createUpdaterArtifacts: false`):

| Artifact | Bytes | Size |
| --- | --- | --- |
| `src-tauri/target/release/bundle/msi/Rafiq_1.3.0_x64_en-US.msi` | 10,018,816 | 9.55 MiB |
| `src-tauri/target/release/bundle/nsis/Rafiq_1.3.0_x64-setup.exe` | 7,538,904 | 7.19 MiB |

The bundle tree contains only the `msi` and `nsis` outputs; there are no
`.sig` files and no updater artifacts. Stale `1.2.0` bundles from an earlier
build are also present under the gitignored `target/` tree and are not part of
the diff.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Contract test lists exactly the 34 current names in order and fails on add/remove/rename/reorder/duplicate | Two contract tests pass in `cargo test --workspace` | Met |
| AC-2 | Every family has a module; `lib.rs` has no inline list and calls `commands::register()` | Nine modules declared; `lib.rs` unchanged | Met |
| AC-3 | Root and all eight family modules ≤400 production lines | 81 root; modules 92/178/146/127/99/239/202/10; `size_tests` passes | Met |
| AC-4 | All 300 baseline Rust tests still pass plus contract tests; no baseline test skipped/deleted | 302 baseline tests pass; 303 total with the new size test | Met |
| AC-5 | `pnpm verify` passes Biome, tsc, 293 Vitest, rustfmt, Clippy, `cargo test --workspace` | `pnpm verify` exit 0 | Met |
| AC-6 | `pnpm e2e` passes 46 Playwright tests | 46 passed | Met |
| AC-7 | Unsigned packaged Windows build launches and core IPC flows succeed | Unsigned MSI/NSIS built; primary launch + WebView2 IPC smoke passed (see Primary verification) | Met |
| AC-8 | `conductor/product.md` records 34 commands, verified total lines, and eight-module layout | §1.4.0 item 4 updated to 34 / 1,174 / eight modules | Met |
| AC-9 | No frontend, dependency, schema, version, or plugin-setup changes in the diff | `git diff --check` exit 0; phase diff touches only the allowed files | Met |

## Evidence paths

- `src-tauri/src/commands.rs` — root, `register()`, re-exports, `test_support`, contract and size tests
- `src-tauri/src/commands/log.rs`
- `src-tauri/src/commands/recitation.rs`
- `src-tauri/src/commands/tray.rs`
- `src-tauri/src/commands/{settings,location,prayer,quran,hijri}.rs` — unchanged by this phase
- `conductor/product.md` — corrected §1.4.0 item 4
- `src-tauri/target/release/bundle/msi/Rafiq_1.3.0_x64_en-US.msi`
- `src-tauri/target/release/bundle/nsis/Rafiq_1.3.0_x64-setup.exe`
- `conductor/tracks/20261202-split-tauri-commands/verification/phase-3.md` — this report

## Deviations

1. **Root `Location` re-export retained.** Phase 2 also exposed
   `set_location_impl`, `LOCATION_SETTING_KEY`, and `PRAYER_METHOD_SETTING_KEY`
   beyond the four required helpers; those were removed because the moved tests
   now import the owners directly. `location::Location` had to stay re-exported:
   its `from_city`/`from_manual` constructors are only called from tests, and
   without the public re-export Clippy fails the app lib with `dead-code` under
   `-D warnings` (observed in gate run 2). `get_daily_content_for_date_impl`
   remains re-exported for the same documented reason from Phase 2.
2. **Rust test total is 303, not the brief's 302.** The unchanged baseline is
   302; the required permanent module-size test adds one app unit test, giving
   173 core + 124 app + 6 integration. All 302 baseline tests still pass.
3. **Two gate retries were needed.** Run 1 failed rustfmt on the new size-test
   formatting; run 2 failed Clippy dead-code after the first re-export cleanup;
   run 3 passed. No test or behavior change accompanied these fixes.
4. **Stale `1.2.0` installers remain in `target/release/bundle`.** They predate
   this phase, live under a gitignored build directory, and do not affect the
   produced `1.3.0` artifacts or the diff.

No files outside the phase `Touches` were modified. `git diff --check` exits 0.

## Primary verification

The primary reran the exact final gate independently at `6371985` on
2026-12-02, logging to `.conductor/evidence/phase-3-primary-gate.log`:

```text
SUMMARY verify=0 build=0 e2e=0 tauri=0
```

- `pnpm verify` — exit 0: versions all `1.3.0`; Biome 154 files with only the
  pre-existing `e2e/recitation.spec.ts:285` warning; tsc clean; Vitest 36 files /
  293 tests; workspace rustfmt and Clippy `-D warnings` clean; `cargo test
  --workspace` 303 passed / 0 failed (173 `rafiq-core` + 124 app + 6 integration).
- `pnpm build` — exit 0, production bundle emitted.
- `pnpm e2e` — exit 0, 46 Playwright tests passed.
- `pnpm tauri build --config scripts/tauri-unsigned.json` — exit 0, MSI
  `10,018,816` bytes and NSIS `7,538,904` bytes, no signatures/updater artifacts.
- Module production lines rechecked by the primary: root 81, settings 92,
  location 178, prayer 146, quran 127, hijri 99, log 239, recitation 202, tray 10
  (1,174 total, all ≤ 400).
- `git status --porcelain` showed only this untracked evidence file;
  `git diff --check` exited 0.

Packaged WebView2 smoke (primary, `.conductor/evidence/phase-3-primary-smoke.log`
and `.conductor/evidence/phase-3-primary-packaged.png`):

```json
{
  "url": "http://tauri.localhost/quran/1",
  "title": "Rafiq — Muslim Companion",
  "sidebar": "Rafiq Muslim Companion Today Quran Log Calendar Settings Rafiq v1.3.0",
  "versionOk": true,
  "prayerRows": ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"],
  "creditsOk": true,
  "firstAyahHasMarker": true,
  "consoleMessages": [],
  "pageErrors": []
}
```

The unsigned release executable launched, served the app at
`http://tauri.localhost/`, showed the five prayer rows, opened Settings with the
licensing credits, navigated to Quran 1:1, and recorded zero console or page
errors. The started process tree was terminated; `SMOKE=0`.

## Notes

- Log behavior is unchanged: entries are still stored with UTC instants, the
  seven-day lookback is anchored to the location-local date of `logged_at`,
  month selection and analytics use the same core helpers, and reads stay
  lenient while writes stay strict.
- Recitation behavior is unchanged: `fetch_ayah_audio` keeps the three-stage
  lock discipline (lock/check, network and download without the lock, re-lock
  and install), and the `rafiq_core::recitation::download` call still owns the
  `TAURI_E2E=1` fixture path; no command-level fixture code existed to move.
- Tray behavior is unchanged: `set_tray_labels` still delegates to
  `tray::runtime::apply_labels`; runtime initialization remains in `lib.rs`.
- `commands::register()` remains specialized to `tauri::Wry` (Phase 1
  deviation, unchanged).
- The Biome warning at `e2e/recitation.spec.ts:285` is pre-existing and
  non-blocking; the gate exits 0.
- No dependency, schema, frontend, version, or plugin-setup changes are in the
  diff.
