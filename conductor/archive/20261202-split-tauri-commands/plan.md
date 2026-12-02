# Split Tauri Commands - Implementation Plan

> **Branch:** `refactor/20261202-split-tauri-commands`
> **Base:** `main` @ `2a8eb945e199bf6fd20794aa30b6e44a55b52743`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Command Contract and Registration Skeleton

- **Goal:** Lock the 34-command contract and move handler registration into a
  single `commands::register()` before extracting family modules.
- **Depends on:** none
- **Covers:** FR-1, FR-3, FR-4, FR-6, FR-9, AC-1, AC-2
- **Touches:** `src-tauri/src/commands.rs`, `src-tauri/src/lib.rs`,
  `conductor/tracks/20261202-split-tauri-commands/verification/phase-1.md`
- **Verification:** `pnpm verify`
- **Status:** verified
- **Checkpoint:** `601a623`

- [x] **P1.T1: Inventory all 34 commands and assign each to one of the eight families** - covers: FR-1
  - [x] **P1.T1.1: Record the current `generate_handler!` order, wrapper names, argument shapes, and return types**
  - [x] **P1.T1.2: Assign each wrapper and `_impl` to settings, location, prayer, quran, log, hijri, recitation, or tray**
  - [x] **P1.T1.3: Record the owner of each shared helper/type (`AppState`, `Location`, `DbStatus`, `resolve_stored_location`, `resolve_prayer_method`, `date_in_zone`, `current_location_today`)**
- [x] **P1.T2: Add the permanent command-contract test** - covers: FR-4, FR-6, AC-1
  - [x] **P1.T2.1: Parse the registration list from `commands.rs` and assert exactly 34 command names in current order**
  - [x] **P1.T2.2: Assert no duplicate names and fail on add/remove/rename/reorder**
- [x] **P1.T3: Introduce central handler registration** - covers: FR-3, FR-9, AC-2
  - [x] **P1.T3.1: Add `commands::register(builder)` containing the single `generate_handler!` list**
  - [x] **P1.T3.2: Replace the inline list in `lib.rs` with `commands::register(...)` and keep plugin/setup/tray ordering unchanged**
- [x] **P1.T4: Record the baseline test count and prove no behavior drift** - covers: FR-5, NFR-5
  - [x] **P1.T4.1: Record 300 Rust tests and 293 Vitest tests before extraction**
  - [x] **P1.T4.2: Run `pnpm verify` and record the contract-test result**

## Phase 2: Extract Read and Content Families

- **Goal:** Move settings, location, prayer, Quran/daily, and Hijri command
  families into their own modules with colocated tests and unchanged IPC paths.
- **Depends on:** Phase 1
- **Covers:** FR-2, FR-4, FR-5, FR-9, AC-2, AC-4, AC-5
- **Touches:** `src-tauri/src/commands.rs`, `src-tauri/src/commands/settings.rs`,
  `src-tauri/src/commands/location.rs`, `src-tauri/src/commands/prayer.rs`,
  `src-tauri/src/commands/quran.rs`, `src-tauri/src/commands/hijri.rs`,
  `conductor/tracks/20261202-split-tauri-commands/verification/phase-2.md`
- **Verification:** `pnpm verify`
- **Status:** verified
- **Checkpoint:** `2038c41`

- [x] **P2.T1: Establish the command root’s shared surface** — covers: FR-2, FR-9
  - [x] **P2.T1.1: Keep `AppState` in the root and add explicit `pub(super)` visibility for shared helpers**
  - [x] **P2.T1.2: Ensure each shared helper has one owner and no family-local duplicate**
- [x] **P2.T2: Extract the settings family** — covers: FR-2
  - [x] **P2.T2.1: Move `get_setting`, `set_setting`, `db_status`, `DbStatus`, key validation, and their tests**
  - [x] **P2.T2.2: Preserve the scheduler reschedule hook in `set_setting`**
- [x] **P2.T3: Extract the location family** — covers: FR-2
  - [x] **P2.T3.1: Move `Location`, location validation, `get_location`, `set_location`, `search_cities`, `get_city_by_id`, `get_resolved_location`, and their tests**
  - [x] **P2.T3.2: Preserve the scheduler reschedule hook in `set_location` and the injected device-zone resolution path**
- [x] **P2.T4: Extract the prayer family** — covers: FR-2
  - [x] **P2.T4.1: Move `get_prayer_times`, `get_next_prayer`, `reschedule_prayer_notifications`, `trigger_test_prayer`, `NextPrayer`, method resolution, and their tests**
  - [x] **P2.T4.2: Preserve scheduler calls and notification/adhan event payloads**
- [x] **P2.T5: Extract the Quran/daily family** — covers: FR-2
  - [x] **P2.T5.1: Move surah listing/search, translation get/set, daily content, translation key, and their tests**
- [x] **P2.T6: Extract the Hijri family** — covers: FR-2
  - [x] **P2.T6.1: Move all five Hijri commands, explicit-date helpers, and their tests**
- [x] **P2.T7: Update registration paths and prove parity** — covers: FR-4, FR-5, AC-4
  - [x] **P2.T7.1: Point `commands::register()` at the new module paths without changing names or order**
  - [x] **P2.T7.2: Run the contract test and full workspace suite; confirm no baseline test was lost**

## Phase 3: Extract Stateful Families and Finalize

- **Goal:** Move the remaining log, recitation, and tray families, shrink the
  command root below the budget, correct the product metrics, and prove the
  packaged app still works.
- **Depends on:** Phase 2
- **Covers:** FR-2, FR-5, FR-7, FR-8, NFR-1, NFR-3, NFR-4, NFR-5, NFR-6, NFR-7, NFR-8, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9
- **Touches:** `src-tauri/src/commands.rs`, `src-tauri/src/commands/log.rs`,
  `src-tauri/src/commands/recitation.rs`, `src-tauri/src/commands/tray.rs`,
  `conductor/product.md`,
  `conductor/tracks/20261202-split-tauri-commands/verification/phase-3.md`
- **Verification:** `pnpm verify && pnpm build && pnpm e2e && pnpm tauri build --config scripts/tauri-unsigned.json`
- **Status:** verified

- [x] **P3.T1: Extract the log family** — covers: FR-2
  - [x] **P3.T1.1: Move `log_prayer`, `delete_log_entry`, `get_prayer_log`, `get_log_month`, `get_log_analytics`, date-zone helpers, and their tests**
  - [x] **P3.T1.2: Preserve UTC storage, location-local lookback, and month/analytics behavior**
- [x] **P3.T2: Extract the recitation family** - covers: FR-2, NFR-1
  - [x] **P3.T2.1: Move all five recitation commands, `ReciterInfo`, `CachedFile`, `RecitationState`, cache helpers, and their tests**
  - [x] **P3.T2.2: Preserve async lock discipline in `fetch_ayah_audio` and the E2E fixture path**
- [x] **P3.T3: Extract the tray family** - covers: FR-2
  - [x] **P3.T3.1: Move `set_tray_labels` and its test; leave tray runtime initialization in `lib.rs`**
- [x] **P3.T4: Shrink and enforce the command-root budget** - covers: FR-7, NFR-7, AC-3
  - [x] **P3.T4.1: Remove all residual family code from the root; root retains only shared state, module declarations, `register()`, and root-level contract/size tests**
  - [x] **P3.T4.2: Add a permanent module-size test that counts production lines before `#[cfg(test)]` and fails above 400**
- [x] **P3.T5: Correct product documentation** - covers: FR-8, NFR-8, AC-8
  - [x] **P3.T5.1: Update `conductor/product.md` to 34 commands, the verified total line count, and the eight-module layout**
  - [x] **P3.T5.2: Remove the stale 2,279-line/~80-command claim**
- [x] **P3.T6: Run final verification and packaged proof** - covers: FR-5, NFR-3, NFR-4, NFR-5, NFR-6, AC-4, AC-5, AC-6, AC-7, AC-9
  - [x] **P3.T6.1: Run `pnpm verify` and confirm all baseline Rust/Vitest tests plus parity tests pass**
  - [x] **P3.T6.2: Run `pnpm build` and `pnpm e2e`; confirm 46 Playwright tests pass**
  - [x] **P3.T6.3: Build the unsigned package with `scripts/tauri-unsigned.json` and record MSI/NSIS output**
  - [x] **P3.T6.4: Confirm no frontend, dependency, schema, version, or plugin-setup changes in the diff**

## Phase R1: Review Fixes

- **Goal:** Close the round-1 review findings: reconcile plan state, correct
  documentation and evidence, remove the test-only public re-export, and make
  the module budget test cover every declared family.
- **Depends on:** Phase 3
- **Covers:** FR-2, FR-7, AC-3, AC-4, NFR-8
- **Touches:** `src-tauri/src/commands.rs`, `src-tauri/src/commands/quran.rs`,
  `conductor/workflow.md`, `conductor/tracks/20261202-split-tauri-commands/plan.md`,
  `conductor/tracks/20261202-split-tauri-commands/metadata.json`,
  `conductor/tracks/20261202-split-tauri-commands/verification/phase-1.md`,
  `conductor/tracks/20261202-split-tauri-commands/verification/phase-2.md`,
  `conductor/tracks/20261202-split-tauri-commands/verification/integrated.md`,
  `conductor/tracks/20261202-split-tauri-commands/verification/phase-R1.md`
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **R1.T1: Reconcile Phase 3 parent task checkboxes with the verified phase** - covers: AC-4
- [x] **R1.T2: Correct the Rust test counts in `conductor/workflow.md` and the integrated evidence baseline** - covers: AC-4, NFR-8
- [x] **R1.T3: Replace pre-rebase SHAs in Phase 1 and Phase 2 evidence with branch heads** - covers: AC-4
- [x] **R1.T4: Make `get_daily_content_for_date_impl` test-only and remove its root re-export** - covers: FR-2
- [x] **R1.T5: Derive and cross-check the module budget sources from `mod` declarations and anchor the test boundary** - covers: FR-7, AC-3
- [x] **R1.T6: Run `pnpm verify`, record Phase R1 evidence, and prepare re-review** - covers: AC-3, AC-4
