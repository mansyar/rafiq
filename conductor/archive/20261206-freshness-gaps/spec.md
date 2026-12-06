# Close Residual Location-Cache, Log-Range, and Tray-Label Freshness Gaps — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Close the residual state-freshness gaps tracked in `RM-15` (originating from
`20261201-prayer-time-correctness` residual-risk notes):

1. Refresh the system tray immediately alongside scheduler rescheduling after
   successful `set_location`, `set_prayer_preferences`, and prayer/location-affecting
   `set_setting` commands — releasing the `AppState::conn` mutex guard first to
   prevent self-deadlock — and fix the stale `countdown_row` doc comment in
   `src-tauri/src/tray/mod.rs`.
2. Eliminate the 5-minute frontend `resolved-location` cache lag by sharing one
   `resolvedLocationQueryOptions()` helper (`staleTime: 0`,
   `refetchOnWindowFocus: true`) across `Today`, `LogPage`, `Settings`,
   `CommandPalette`, and `LocationPicker`.
3. Gate `LogPage`'s `logQuery` / `analyticsQuery` (matching `monthQuery`) and
   `CommandPalette`'s `logQuery` on `!locationQuery.isPending` so no speculative
   device-date fetch runs ahead of the resolved location, while preserving
   device-date fallback if location resolution fails.

## Problem / Motivation

- **Tray countdown lag after edits:** `set_location`, `set_prayer_preferences`,
  and prayer/location-affecting `set_setting` calls wake the reminder scheduler
  via `scheduler::request_reschedule()`, but never call
  `tray::runtime::refresh_once(&app)`. Changing city, calculation method,
  timezone override, or high-latitude rule leaves the tray info row and tooltip
  stale for up to 30 seconds (the background tick interval).
- **Speculative device-date log fetches:** On `/log` initial mount, `monthQuery`
  waits for `resolved-location`, while `logQuery` and `analyticsQuery` fire
  immediately using the device date and then re-key once `resolved-location`
  arrives. `CommandPalette`'s `logQuery` has the same race when opened while
  `resolved-location` is still pending.
- **5-minute location cache lag:** Four frontend surfaces duplicate
  `staleTime: 5 * 60 * 1000` on `['resolved-location']`. Because
  `get_resolved_location` is a fast local IPC call, caching it for 5 minutes
  delays mid-session device-timezone updates for manual-coordinate users.
- **Stale tray documentation:** `countdown_row` in `src-tauri/src/tray/mod.rs`
  still claims `"rendered in the user's local offset"` even though tray display
  uses the resolved location's effective offset.

## Goals & Success Metrics

- **Goal:** Location, preference, and prayer-setting mutations refresh the tray
  immediately without deadlock; frontend views always resolve fresh location
  state on mount/focus and never issue speculative device-date log fetches while
  location resolution is pending.
- **Metric:** New Rust and Vitest regression tests fail before the fix and pass
  after; `pnpm verify`, `pnpm audit:ci`, `pnpm build`, `pnpm e2e`,
  `pnpm test:a11y`, `pnpm coverage:diff` (`>= 80%`), and `pnpm native:smoke` all
  exit 0 with SQLite schema v4 and 51 Tauri commands unchanged.

## Scope

### In Scope

- Call `crate::tray::runtime::refresh_once(&app)` alongside
  `crate::scheduler::request_reschedule()` after successful `set_location`,
  `set_prayer_preferences`, and prayer/location-affecting `set_setting`
  commands, releasing `AppState::conn` before the sync hook executes.
- Expose a testable post-mutation sync seam in Rust commands so unit tests
  prove lock-free invocation on success and non-invocation on failure or
  unrelated settings.
- Fix the `countdown_row` doc comment in `src-tauri/src/tray/mod.rs`.
- Export `RESOLVED_LOCATION_QUERY_KEY` and `resolvedLocationQueryOptions()`
  (`staleTime: 0`, `refetchOnWindowFocus: true`) from `src/lib/prayer.ts` and
  adopt it in `Today`, `LogPage`, `Settings`, `CommandPalette`, and
  `LocationPicker`.
- Gate `logQuery` and `analyticsQuery` in `src/pages/log.tsx` on
  `enabled: !locationQuery.isPending`, and gate `logQuery` in
  `src/components/command/command-palette.tsx` on
  `enabled: open && !locationQuery.isPending`, falling back to device date once
  `locationQuery` settles with an error.
- Record the fixes under `## [Unreleased]` in `CHANGELOG.md`.

### Out of Scope

- Backup/snapshot restore scheduler and tray sync (`restore_backup`,
  `restore_snapshot`) — tracked separately as follow-up roadmap item `RM-19`.
- Post-1.6.0 documentation hygiene (`README.md`, `conductor/workflow.md` CI
  table, `.github/workflows/release.yml` example tag) and E2E snapshot-restore
  mock updates.
- SQLite schema migrations (stays v4), Tauri command contract changes (stays 51
  commands), new dependencies, new i18n keys, or version bumps.
- Automated OS-level tray UI clicking (`src-tauri/src/tray/runtime.rs` keeps its
  documented manual-tray coverage exclusion).

## Bug Details

- **Reproduction steps:**
  1. Change city, calculation method, timezone override, or high-latitude rule
     in Settings and inspect the system tray countdown/tooltip immediately
     before the 30-second tick elapses.
  2. Open `/log` (or open `Cmd/Ctrl+K`) while `getResolvedLocation` is still
     pending on a host whose device date differs from the selected location's
     date; observe `getPrayerLog` / `getLogAnalytics` firing before
     `getResolvedLocation` resolves.
  3. With manual coordinates configured, change the device timezone mid-session
     and revisit Today, Log, or Settings within 5 minutes; observe the stale
     cached `resolved-location`.
- **Expected behavior:** Prayer/location/preference mutations refresh the tray
  immediately after unlocking SQLite; `/log` and `CommandPalette` wait for
  `resolved-location` to settle before issuing date-keyed queries (and fall back
  to device date if location lookup fails); `resolved-location` refetches
  freshly on mount and window focus.
- **Actual behavior:** Tray lags up to 30 s; `logQuery`/`analyticsQuery` (and
  palette `logQuery`) issue speculative device-date requests while
  `locationQuery` is pending; four views cache `resolved-location` for 5 minutes.
- **Root-cause hypothesis:** `location.rs`, `prayer.rs`, and `settings.rs` only
  call `scheduler::request_reschedule()` (and `location.rs`/`settings.rs` keep
  `state.conn` locked across it); `log.tsx` and `command-palette.tsx` omit
  `!locationQuery.isPending` on non-month queries; four callers duplicate
  `staleTime: 5 * 60 * 1000`.
- **Regression test:** Rust unit tests verifying the post-mutation sync hook
  runs unlocked on success and is skipped on error / unrelated keys; Vitest
  tests verifying zero calls to `getPrayerLog` / `getLogMonth` /
  `getLogAnalytics` while `getResolvedLocation` is pending on `/log` and
  `CommandPalette`, plus shared `resolvedLocationQueryOptions()` freshness
  assertions.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Successful `set_location`, `set_prayer_preferences`, and prayer/location-affecting `set_setting` commands trigger `tray::runtime::refresh_once(&app)` alongside `scheduler::request_reschedule()` after dropping the `AppState::conn` lock. | must |
| FR-2 | Failed writes and non-prayer/location `set_setting` keys must not invoke scheduler rescheduling or tray refresh, and no command may hold `AppState::conn` while the sync hook runs. | must |
| FR-3 | `src/lib/prayer.ts` exports `RESOLVED_LOCATION_QUERY_KEY` and `resolvedLocationQueryOptions()` with `staleTime: 0` and `refetchOnWindowFocus: true`, consumed by `Today`, `LogPage`, `Settings`, `CommandPalette`, and `LocationPicker`. | must |
| FR-4 | `LogPage` gates `logQuery` and `analyticsQuery` on `enabled: !locationQuery.isPending` (matching `monthQuery`), and `CommandPalette` gates `logQuery` on `enabled: open && !locationQuery.isPending`. | must |
| FR-5 | When `locationQuery` settles with an error, `LogPage` and `CommandPalette` continue using the device-date fallback rather than hanging indefinitely. | must |
| FR-6 | `src-tauri/src/tray/mod.rs`'s `countdown_row` doc comment accurately states the supplied display offset rather than `"user's local offset"`. | should |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | SQLite remains `SCHEMA_VERSION = 4` and the Tauri command contract remains exactly 51 commands with unchanged JS-facing IPC signatures. |
| NFR-2 | Zero new runtime or dev dependencies, zero new network calls, and zero new i18n keys (EN/ID parity unchanged). |
| NFR-3 | Changed-line coverage is `>= 80%` for both TypeScript and Rust (`src-tauri/src/tray/runtime.rs` retains its documented manual-tray exclusion). |
| NFR-4 | Full configured quality gates (`verify`, `audit:ci`, `build`, `e2e`, `test:a11y`, `native:smoke`) pass with zero warnings or regressions. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Rust tests prove `set_location`, `set_prayer_preferences`, and prayer/location-affecting `set_setting` execute the post-mutation sync hook with `AppState::conn` unlocked on success, and skip it on error or unrelated setting keys. | FR-1, FR-2 |
| AC-2 | `Today`, `LogPage`, `Settings`, `CommandPalette`, and `LocationPicker` all use `resolvedLocationQueryOptions()` (`staleTime: 0`, `refetchOnWindowFocus: true`), verified by unit tests in `src/lib/prayer.test.ts` and consumer tests. | FR-3 |
| AC-3 | Vitest tests prove that while `getResolvedLocation` is pending on `/log`, none of `getPrayerLog`, `getLogMonth`, or `getLogAnalytics` is invoked; once it resolves, all three run with the location-local date; and if it rejects, they proceed with the device-date fallback. | FR-4, FR-5 |
| AC-4 | Vitest tests prove `CommandPalette` does not invoke `getPrayerLog` while `getResolvedLocation` is pending when opened, fetches today's log once `getResolvedLocation` resolves, and still works with device-date fallback on rejection. | FR-4, FR-5 |
| AC-5 | `src-tauri/src/tray/mod.rs` `countdown_row` doc comment describes the supplied display offset, and `CHANGELOG.md` records the fixes under `## [Unreleased]`. | FR-6 |
| AC-6 | `pnpm verify`, `pnpm audit:ci`, `pnpm build`, `pnpm e2e`, `pnpm test:a11y`, `pnpm coverage:diff --base 014fc0d50e8053cfe9baa5e8e432f9fe67d61b56` (`>= 80%`), and `pnpm native:smoke` all exit 0 with schema v4 and 51 commands intact. | NFR-1, NFR-2, NFR-3, NFR-4 |

## Edge Cases

- Calling `tray::runtime::refresh_once(&app)` when `TrayHandles` is not managed (e.g., headless tests) safely no-ops via `app.try_state::<TrayHandles>()`.
- Holding `state.conn.lock()` across `refresh_once(&app)` would self-deadlock on the same thread; every mutation command must drop its `MutexGuard` before running the sync hook.
- `getResolvedLocation` rejecting on `/log` or `CommandPalette`: `isPending` transitions to `false`, allowing device-date fallback queries to run cleanly.
- `set_setting` called with unrelated keys (e.g., `recitation_speed`) must not invoke scheduler rescheduling or tray refresh.
- Invalidation call sites (`location-picker.tsx`, `settings.tsx`) must reuse `RESOLVED_LOCATION_QUERY_KEY` so key names cannot drift.

## Dependencies

- **Tracks:** `20261203-prayer-preferences` (complete and merged into `main`).
- **External:** none.

## Open Questions & Assumptions

- **Assumption:** `staleTime: 0` on `resolved-location` has negligible runtime overhead because `get_resolved_location` is a local SQLite + `jiff` IPC read with no network I/O, and TanStack Query deduplicates in-flight calls sharing `RESOLVED_LOCATION_QUERY_KEY`.
- **Assumption:** Injecting `app: tauri::AppHandle` into `set_location`, `set_prayer_preferences`, and `set_setting` is transparent to the frontend IPC contract because Tauri supplies `AppHandle` automatically from runtime state.

## References

- `conductor/roadmap.md` — `RM-15`.
- `conductor/archive/20261201-prayer-time-correctness/review.md` — residual-risk findings.
- `src-tauri/src/commands/{location,prayer,settings}.rs`, `src-tauri/src/tray/{mod,runtime}.rs`.
- `src/lib/prayer.ts`, `src/pages/{log,today,settings}.tsx`, `src/components/{location-picker,command/command-palette}.tsx`.
