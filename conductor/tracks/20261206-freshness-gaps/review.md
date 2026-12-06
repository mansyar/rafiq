# Review: Close Residual Location-Cache, Log-Range, and Tray-Label Freshness Gaps

- **Track:** `20261206-freshness-gaps`
- **Type:** `bug`
- **Branch:** `fix/20261206-freshness-gaps`
- **Range:** `014fc0d50e8053cfe9baa5e8e432f9fe67d61b56..fe2b600a743d0668131b9de217ff8b7ce9b7ca68`
- **Date:** 2026-12-06
- **Verdict:** `PASS WITH FINDINGS`
- **Volume strategy:** Large (`18 files changed, 613 insertions(+), 119 deletions(-)` excluding `conductor/`; reviewed per-phase checkpoints `4631557`, `d99d7df`, `8b1a63b` and cross-phase integration diff)

## Summary

Backend lock-free tray/scheduler sync (`mutate_then_sync`, `set_location`, `set_prayer_preferences`, `set_setting`, `refresh_once<R: Runtime>`) and frontend `resolved-location` freshness/gating are sound with zero Critical or High defects. Round 1 identified three Medium findings (`F1`–`F3`) and two Low findings (`F4`–`F5`). Under `review.strict: true`, all five findings are scheduled in `Phase R1: Review Fixes`.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static & unit | `pnpm verify` | pass | `verification/integrated.md` (versions `1.6.0`, Biome 214 files, `tsc`, 557 Vitest, 142 scripts, fmt/Clippy `-D warnings`, 446 Rust tests, 51 commands, schema v4) |
| audit | `pnpm audit:ci` | pass | `verification/integrated.md` (0 Cargo / 0 npm advisories) |
| build | `pnpm build` | pass | `verification/integrated.md` |
| e2e | `pnpm e2e` | pass | `verification/integrated.md` (62/62) |
| accessibility | `pnpm test:a11y` | pass | `verification/integrated.md` (13/13 `en` + `id`, 0 violations) |
| coverage | `pnpm coverage:diff --base 014fc0d50e8053cfe9baa5e8e432f9fe67d61b56` | pass | `verification/integrated.md` (TS 8/8 = 100.0%, Rust 75/75 = 100.0%; `tray/runtime.rs` excluded by policy) |
| native smoke | `pnpm native:smoke` | pass | `.conductor/evidence/native-smoke-2026-12-06T01-35-19-011Z` |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 | `location.rs`, `prayer.rs`, `settings.rs` sync-hook tests | covered |
| FR-2 | P1.T1, P1.T2 | Failed write / unrelated key / poisoned lock tests in `location.rs`, `prayer.rs`, `settings.rs` | covered |
| FR-3 | P2.T1 | `src/lib/prayer.test.ts` + all 5 consumers | covered |
| FR-4 | P2.T2, P2.T3 | `src/pages/log.test.tsx`, `src/components/command/command-palette.test.tsx` | covered |
| FR-5 | P2.T2, P2.T3 | Device-date fallback tests in `log.test.tsx` and `command-palette.test.tsx` | covered |
| FR-6 | P1.T3 | `src-tauri/src/tray/mod.rs` | covered |
| NFR-1 | P1.T1, P1.T2 | 51-command contract test, `schema_version_is_four`, `preferences_roundtrip_over_mock_ipc` | covered |
| NFR-2 | P1–P3 | Zero dependency / lockfile / i18n / network changes | covered |
| NFR-3 | P1–P3 | `pnpm coverage:diff` (100% TS / 100% Rust) | covered |
| NFR-4 | P3.T1 | `verification/integrated.md` | covered |
| AC-1 | P1.T1, P1.T2 | Rust sync-hook tests | covered |
| AC-2 | P2.T1 | `src/lib/prayer.test.ts` (consumer mocks strengthened in `F3`) | partial |
| AC-3 | P2.T2, P2.T3 | `src/pages/log.test.tsx` | covered |
| AC-4 | P2.T2, P2.T3 | `src/components/command/command-palette.test.tsx` | covered |
| AC-5 | P1.T3, P3.T1 | `src-tauri/src/tray/mod.rs`, `CHANGELOG.md` | covered |
| AC-6 | P1–P3 | `verification/integrated.md` | covered |

## Findings

### Critical

- None.

### High

- None.

### Medium

- **F1 — Premature device-date UI flash while `locationQuery` is pending on `/log`.**
  - **File:** `src/pages/log.tsx:243-254`
  - **What:** With `logQuery` gated by `enabled: !locationQuery.isPending`, TanStack Query v5 reports `logQuery.isLoading === false` while `locationQuery` is pending (`isPending: true`, `fetchStatus: 'idle'`), so lines 243 and 254 hide the loading state and mount the Today prayer list, 7-day grid, and empty banner prematurely.
  - **Why:** Causes a device-date UI flash and DOM unmount/remount churn while `resolved-location` is still resolving.
  - **Fix:** Compute `const isLogLoading = locationQuery.isPending || logQuery.isLoading;` and use `isLogLoading` / `!isLogLoading` at lines 243 and 254.
  - **Requirement:** FR-4
  - **Test gap:** Assert in `src/pages/log.test.tsx` that the loading status renders and no prayer "Log" buttons or empty-state message appear while `getResolvedLocation` is pending.

- **F2 — `src/components/layout.test.tsx` `@/lib/prayer` mock omits `resolvedLocationQueryOptions`.**
  - **File:** `src/components/layout.test.tsx:21-25`
  - **What:** `Layout` mounts `CommandPalette`, which calls `resolvedLocationQueryOptions()`, but `layout.test.tsx`'s `vi.mock('@/lib/prayer', ...)` does not override `resolvedLocationQueryOptions`.
  - **Why:** Every `Layout` test falls through to the real unmocked `getResolvedLocation` (`invoke('get_resolved_location')`), bypassing the mock configured at lines 61–70.
  - **Fix:** Override `resolvedLocationQueryOptions` in `layout.test.tsx` via `importOriginal` so its `queryFn` delegates to the mocked `getResolvedLocation`.
  - **Requirement:** FR-3
  - **Test gap:** Assert `expect(getResolvedLocation).toHaveBeenCalled()` in `src/components/layout.test.tsx`.

- **F3 — Consumer test mocks duplicate literal options and do not assert `resolvedLocationQueryOptions()` usage.**
  - **File:** `src/pages/today.test.tsx:17-31` (and `src/pages/log.test.tsx:17-33`, `src/pages/settings.test.tsx:18-37`, `src/components/command/command-palette.test.tsx:20-33`, `src/components/location-picker.test.tsx:8-22`)
  - **What:** All five consumer test mocks hardcode `{ queryKey, queryFn, staleTime: 0, refetchOnWindowFocus: true }` instead of wrapping `original.resolvedLocationQueryOptions()` with `vi.fn(...)`, and never assert that each consumer calls `resolvedLocationQueryOptions()`.
  - **Why:** Reverting a consumer back to an inline 5-minute `staleTime` query would still pass all five suites, leaving the consumer-test half of AC-2 unguarded.
  - **Fix:** Wrap `original.resolvedLocationQueryOptions()` in `vi.fn(...)` (preserving real key, `staleTime`, and `refetchOnWindowFocus`, substituting `queryFn: getResolvedLocation`) in all five test files and assert `expect(resolvedLocationQueryOptions).toHaveBeenCalled()` in each suite.
  - **Requirement:** AC-2
  - **Test gap:** Invocation assertions for `resolvedLocationQueryOptions` in all five consumer suites.

### Low

- **F4 — Raw `['resolved-location']` literal in `src/pages/log.test.tsx:304-313`.**
  - **File:** `src/pages/log.test.tsx:304-313`
  - **What:** `client.setQueryData(['resolved-location'], ...)` uses a raw array literal instead of `RESOLVED_LOCATION_QUERY_KEY`.
  - **Why:** Minor duplication in a test already importing `@/lib/prayer`.
  - **Fix:** Import and pass `RESOLVED_LOCATION_QUERY_KEY`.
  - **Requirement:** FR-3
  - **Test gap:** None.

- **F5 — Stale doc comment on `tray::runtime::refresh_once`.**
  - **File:** `src-tauri/src/tray/runtime.rs:142-144`
  - **What:** Doc comment says `Runs on init and on the ~30 s refresh tick` without mentioning post-mutation sync.
  - **Why:** Minor doc staleness on a touched signature.
  - **Fix:** Update the doc comment to note that `refresh_once` also runs after location, prayer-preference, and schedule-affecting setting mutations.
  - **Requirement:** None.
  - **Test gap:** None.

## Overrides

- None.

## Plan compliance

Phases 1–3 are `verified` with checkpoints (`4631557`, `d99d7df`, `8b1a63b`) and evidence files (`phase-1.md`, `phase-2.md`, `phase-3.md`, `integrated.md`). All deviations (`src-tauri/src/tray/runtime.rs` generic `R: Runtime`, three test-file mock updates) were reported and accepted.

## Out of scope

- Backup/snapshot restore sync (`restore_backup`, `restore_snapshot`) is tracked separately as `RM-19`.

## Debt

- None (strict mode: `F1`–`F5` scheduled in `Phase R1`).

## Doc sync

`pending`

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | PASS WITH FINDINGS | 0 | 0 | 3 | 2 | 0 |
