# Close Residual Location-Cache, Log-Range, and Tray-Label Freshness Gaps — Implementation Plan

> **Branch:** `fix/20261206-freshness-gaps`
> **Base:** `main` @ `014fc0d50e8053cfe9baa5e8e432f9fe67d61b56`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Backend Tray and Scheduler Freshness

- **Goal:** `set_location`, `set_prayer_preferences`, and prayer/location-affecting `set_setting` refresh the tray immediately alongside scheduler rescheduling after dropping `AppState::conn`, proven by unit tests via a testable post-mutation hook seam, and `countdown_row` carries an accurate doc comment.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-6, NFR-1, NFR-3, AC-1, AC-5
- **Touches:** `src-tauri/src/commands/location.rs`, `src-tauri/src/commands/prayer.rs`, `src-tauri/src/commands/settings.rs`, `src-tauri/src/tray/mod.rs`
- **Verification:** `pnpm check:rust && cargo test --workspace`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `4631557`
- **Evidence:** `conductor/tracks/20261206-freshness-gaps/verification/phase-1.md`

- [x] **P1.T1: Add lock-free post-mutation scheduler and tray sync** — covers: FR-1, FR-2
  - [x] **P1.T1.1:** Extract a testable post-mutation helper/callback seam so `set_location`, `set_prayer_preferences`, and prayer/location-affecting `set_setting` scope and drop the `AppState::conn` mutex guard before running the sync hook.
  - [x] **P1.T1.2:** Inject `app: tauri::AppHandle` into `set_location`, `set_prayer_preferences`, and `set_setting` (preserving all 51 IPC command names and JS-facing arguments) and wire the production hook to call `crate::scheduler::request_reschedule()` and `crate::tray::runtime::refresh_once(&app)`.
- [x] **P1.T2: Add Rust regression tests for mutation sync and contract stability** — covers: FR-1, FR-2, NFR-1, AC-1
  - [x] **P1.T2.1:** Add unit tests asserting the sync hook executes with `state.conn.try_lock().is_ok()` on successful `set_location`, `set_prayer_preferences`, and prayer/location-affecting `set_setting` writes.
  - [x] **P1.T2.2:** Add unit tests asserting failed writes and unrelated `set_setting` keys do not invoke the sync hook, and confirm the 51-command contract and `SCHEMA_VERSION = 4` remain intact.
- [x] **P1.T3: Fix `countdown_row` doc comment** — covers: FR-6, AC-5
  - [x] **P1.T3.1:** Update `src-tauri/src/tray/mod.rs` so `countdown_row`'s doc comment describes the supplied display offset rather than `"user's local offset"`.

## Phase 2: Frontend Location-Cache and Log-Range Freshness

- **Goal:** All five frontend consumers share one fresh `resolved-location` query helper (`staleTime: 0`, `refetchOnWindowFocus: true`), and `LogPage` and `CommandPalette` wait for `resolved-location` to settle before issuing date-keyed log/analytics fetches while preserving device-date fallback on error.
- **Depends on:** none
- **Covers:** FR-3, FR-4, FR-5, NFR-2, NFR-3, AC-2, AC-3, AC-4
- **Touches:** `src/lib/prayer.ts`, `src/lib/prayer.test.ts`, `src/pages/log.tsx`, `src/pages/log.test.tsx`, `src/pages/today.tsx`, `src/pages/settings.tsx`, `src/components/location-picker.tsx`, `src/components/command/command-palette.tsx`, `src/components/command/command-palette.test.tsx`
- **Verification:** `pnpm check:ui && pnpm test`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `d99d7df`
- **Evidence:** `conductor/tracks/20261206-freshness-gaps/verification/phase-2.md`

- [x] **P2.T1: Centralize the fresh `resolved-location` query configuration** — covers: FR-3, AC-2
  - [x] **P2.T1.1:** Export `RESOLVED_LOCATION_QUERY_KEY` and `resolvedLocationQueryOptions()` (`staleTime: 0`, `refetchOnWindowFocus: true`) from `src/lib/prayer.ts` and cover the helper with unit tests in `src/lib/prayer.test.ts`.
  - [x] **P2.T1.2:** Adopt `resolvedLocationQueryOptions()` and `RESOLVED_LOCATION_QUERY_KEY` (including invalidation call sites) across `src/pages/today.tsx`, `src/pages/log.tsx`, `src/pages/settings.tsx`, `src/components/command/command-palette.tsx`, and `src/components/location-picker.tsx`.
- [x] **P2.T2: Gate `LogPage` and `CommandPalette` date-keyed queries on resolved location** — covers: FR-4, FR-5
  - [x] **P2.T2.1:** Add `enabled: !locationQuery.isPending` to `logQuery` and `analyticsQuery` in `src/pages/log.tsx` (matching `monthQuery`).
  - [x] **P2.T2.2:** Update `logQuery` in `src/components/command/command-palette.tsx` to `enabled: open && !locationQuery.isPending`.
- [x] **P2.T3: Add frontend regression tests for pending gating and error fallback** — covers: FR-3, FR-4, FR-5, AC-2, AC-3, AC-4
  - [x] **P2.T3.1:** Add tests in `src/pages/log.test.tsx` proving `getPrayerLog`, `getLogMonth`, and `getLogAnalytics` are not called while `getResolvedLocation` is pending, run with the location-local date once it resolves, and fall back to the device date when `getResolvedLocation` rejects.
  - [x] **P2.T3.2:** Add tests in `src/components/command/command-palette.test.tsx` proving `getPrayerLog` waits for `getResolvedLocation` when the palette opens and still operates with the device-date fallback on location error.

## Phase 3: Changelog and Integrated Gate

- **Goal:** `CHANGELOG.md` records the fixes under `## [Unreleased]`, and the full configured quality, coverage, E2E, accessibility, and native smoke gates pass.
- **Depends on:** Phase 1, Phase 2
- **Covers:** NFR-1, NFR-2, NFR-3, NFR-4, AC-5, AC-6
- **Touches:** `CHANGELOG.md`
- **Verification:** `pnpm verify && pnpm audit:ci && pnpm build && pnpm e2e && pnpm test:a11y && pnpm native:smoke`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `8b1a63b`
- **Evidence:** `conductor/tracks/20261206-freshness-gaps/verification/phase-3.md`

- [x] **P3.T1: Record the freshness fixes in `CHANGELOG.md`** — covers: AC-5
  - [x] **P3.T1.1:** Add a concise `## [Unreleased]` → `### Fixed` section to `CHANGELOG.md` summarizing immediate tray refresh on location/preference/setting edits, fresh `resolved-location` refetching, and pending-location gating on `/log` and the command palette.

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1, F2, F3, F4, F5.
- **Depends on:** Phase 3
- **Covers:** F1, F2, F3, F4, F5
- **Touches:** `src/pages/log.tsx`, `src/pages/log.test.tsx`, `src/components/layout.test.tsx`, `src/pages/today.test.tsx`, `src/pages/settings.test.tsx`, `src/components/command/command-palette.test.tsx`, `src/components/location-picker.test.tsx`, `src-tauri/src/tray/runtime.rs`
- **Verification:** `pnpm check:ui && pnpm test && pnpm check:rust`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `dc50cf6`
- **Evidence:** `conductor/tracks/20261206-freshness-gaps/verification/phase-R1.md`

- [x] **R1.T1: Resolve F1 — show the log loading state while the location is pending** — covers: F1
  - [x] **R1.T1.1:** In `src/pages/log.tsx`, derive `isLogLoading = locationQuery.isPending || logQuery.isLoading` and use it for the loading status and the Today/grid block guards.
  - [x] **R1.T1.2:** In `src/pages/log.test.tsx`, assert the loading status renders and no prayer "Log" button or empty-state message appears while `getResolvedLocation` is pending.
- [x] **R1.T2: Resolve F2 — route `layout.test.tsx` through the mocked location helper** — covers: F2
  - [x] **R1.T2.1:** Override `resolvedLocationQueryOptions` in the `@/lib/prayer` mock in `src/components/layout.test.tsx` so its `queryFn` is the mocked `getResolvedLocation`, and assert the mock is called.
- [x] **R1.T3: Resolve F3 — make consumer mocks delegate to the real helper and assert usage** — covers: F3
  - [x] **R1.T3.1:** In `today.test.tsx`, `log.test.tsx`, `settings.test.tsx`, `command-palette.test.tsx`, and `location-picker.test.tsx`, wrap `original.resolvedLocationQueryOptions()` in `vi.fn(...)` (real key, `staleTime`, `refetchOnWindowFocus`; `queryFn` swapped for the mocked `getResolvedLocation`) and assert `resolvedLocationQueryOptions` is called in each suite.
- [x] **R1.T4: Resolve F4 — use `RESOLVED_LOCATION_QUERY_KEY` in `log.test.tsx`** — covers: F4
  - [x] **R1.T4.1:** Replace the raw `['resolved-location']` literal in `client.setQueryData(...)` with `RESOLVED_LOCATION_QUERY_KEY`.
- [x] **R1.T5: Resolve F5 — update the `refresh_once` doc comment** — covers: F5
  - [x] **R1.T5.1:** Note in `src-tauri/src/tray/runtime.rs` that `refresh_once` also runs after location, prayer-preference, and schedule-affecting setting writes.
