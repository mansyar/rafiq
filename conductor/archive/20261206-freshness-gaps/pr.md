## Summary

Closes the residual state-freshness gaps tracked in `RM-15` (`20261201-prayer-time-correctness` follow-ups):

- **Immediate tray & scheduler sync:** `set_location`, `set_prayer_preferences`, and prayer/location-affecting `set_setting` writes now trigger `tray::runtime::refresh_once(&app)` alongside `scheduler::request_reschedule()` after releasing `AppState::conn` (via `mutate_then_sync`), preventing up to 30 seconds of stale tray countdown/tooltip lag without deadlock risk.
- **Fresh `resolved-location` & pending-location gating:** All five frontend consumers (`Today`, `LogPage`, `Settings`, `CommandPalette`, `LocationPicker`) now share `RESOLVED_LOCATION_QUERY_KEY` and `resolvedLocationQueryOptions()` (`staleTime: 0`, `refetchOnWindowFocus: true`). `LogPage` gates `logQuery`, `monthQuery`, `analyticsQuery`, and loading/content rendering on `!locationQuery.isPending`, and `CommandPalette` gates `logQuery` on `open && !locationQuery.isPending`, while preserving device-date fallback on error.

## Track

- **ID:** `20261206-freshness-gaps`
- **Type:** `bug`
- **Spec:** [`conductor/archive/20261206-freshness-gaps/spec.md`](conductor/archive/20261206-freshness-gaps/spec.md)
- **Plan:** [`conductor/archive/20261206-freshness-gaps/plan.md`](conductor/archive/20261206-freshness-gaps/plan.md)
- **Review:** [`conductor/archive/20261206-freshness-gaps/review.md`](conductor/archive/20261206-freshness-gaps/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Backend Tray and Scheduler Freshness | Immediate lock-free tray/scheduler sync + `countdown_row` doc fix | verified | `4631557` | `tray::runtime::refresh_once<R: Runtime>` generic signature deviation |
| 2: Frontend Location-Cache and Log-Range Freshness | Shared `resolvedLocationQueryOptions()` + pending-location query gates | verified | `d99d7df` | 3 test-mock updates for new exports |
| 3: Changelog and Integrated Gate | `CHANGELOG.md` `## [Unreleased]` notes + full verification gates | verified | `8b1a63b` | Windows `native:smoke` + 100% changed-line coverage |
| R1: Review Fixes | Resolve Round 1 findings `F1`–`F5` (`log.tsx` loading guard, `layout.test.tsx` + consumer mock delegation, `RESOLVED_LOCATION_QUERY_KEY`, `refresh_once` docs) | verified | `dc50cf6` | Zero deviations |

## Requirements

- [x] `FR-1` — Immediate `tray::runtime::refresh_once` alongside `scheduler::request_reschedule` after dropping `AppState::conn` (tests: `src-tauri/src/commands/{location,prayer,settings}.rs`)
- [x] `FR-2` — Failed writes and unrelated settings skip sync hook; `conn` unlocked (tests: `src-tauri/src/commands/{location,prayer,settings}.rs`)
- [x] `FR-3` — Shared `RESOLVED_LOCATION_QUERY_KEY` + `resolvedLocationQueryOptions()` (`staleTime: 0`, `refetchOnWindowFocus: true`) across all 5 consumers (tests: `src/lib/prayer.test.ts` + consumer suites)
- [x] `FR-4` — Pending-location gating on `LogPage` (`isLogLoading`, `logQuery`, `monthQuery`, `analyticsQuery`) and `CommandPalette` (`logQuery`) (tests: `src/pages/log.test.tsx`, `src/components/command/command-palette.test.tsx`)
- [x] `FR-5` — Device-date fallback when `getResolvedLocation` rejects (tests: `src/pages/log.test.tsx`, `src/components/command/command-palette.test.tsx`)
- [x] `FR-6` — `countdown_row` doc comment updated in `src-tauri/src/tray/mod.rs`
- [x] `NFR-1`–`NFR-4` — SQLite schema v4 and 51 Tauri commands unchanged; zero new deps/i18n/network; `100.0%` TS (`9/9`) and `100.0%` Rust (`75/75`) changed-line coverage; full gates green
- [x] `AC-1`–`AC-6` — All acceptance criteria covered and verified

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| verify | `pnpm verify` | pass | `conductor/archive/20261206-freshness-gaps/verification/integrated.md` (Biome 214 files, `tsc`, 557 Vitest, 142 scripts, rustfmt/Clippy `-D warnings`, 446 Rust tests, 51 commands, schema v4) |
| audit | `pnpm audit:ci` | pass | 0 Cargo / 0 npm advisories |
| build | `pnpm build` | pass | Clean production frontend build |
| e2e & a11y | `pnpm e2e && pnpm test:a11y` | pass | 62/62 Playwright + 13/13 `en`/`id` axe checks (zero violations) |
| coverage | `pnpm coverage:diff --base 014fc0d50e8053cfe9baa5e8e432f9fe67d61b56` | pass | TS `9/9` (100.0%), Rust `75/75` (100.0%); `tray/runtime.rs` excluded by policy |
| native smoke | `pnpm native:smoke` | pass | Verified in Phase 3 (`8b1a63b`): v2→v4 migration, CDP UI/IPC, restart, export/wipe/restore |

## Review

- **Verdict:** `PASS`
- **Rounds:** 2
- **Fixed:** 5 findings (`F1`–`F5` in Phase R1 `dc50cf6`)
- **Accepted/deferred:** 0 (none)

## Deviations and risks

- `src-tauri/src/tray/runtime.rs`: made `refresh_once<R: Runtime>` generic over `tauri::Runtime` so `set_location`, `set_prayer_preferences`, and `set_setting` compile with both `Wry` and `MockRuntime` tests (body unchanged; retains documented manual-tray coverage exclusion).
- `src/pages/today.test.tsx`, `src/pages/settings.test.tsx`, `src/components/location-picker.test.tsx`: updated `@/lib/prayer` mocks for `RESOLVED_LOCATION_QUERY_KEY` and `resolvedLocationQueryOptions` (delegating to the real helper).

## Follow-ups

- `RM-19`: Reschedule reminders and refresh tray immediately after backup or snapshot restore (`restore_backup`, `restore_snapshot`).

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No SQLite schema migration or IPC signature change is introduced; reverting cleanly restores prior behavior.
