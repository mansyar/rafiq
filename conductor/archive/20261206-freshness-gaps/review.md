# Review: Close Residual Location-Cache, Log-Range, and Tray-Label Freshness Gaps

- **Track:** `20261206-freshness-gaps`
- **Type:** `bug`
- **Branch:** `fix/20261206-freshness-gaps`
- **Range:** `014fc0d50e8053cfe9baa5e8e432f9fe67d61b56..a982ca075e36b262013d3e2dfcc857c46b467678` (code head `dc50cf6`)
- **Date:** 2026-12-06
- **Verdict:** `PASS`
- **Volume strategy:** Large (`18 files changed, 613 insertions(+), 119 deletions(-)` excluding `conductor/` at Round 1; reviewed per-phase checkpoints `4631557`, `d99d7df`, `8b1a63b`, cross-phase diff, and Round 2 delta `4ee8006..a982ca0`)

## Summary

Backend lock-free tray/scheduler sync (`mutate_then_sync`, `set_location`, `set_prayer_preferences`, `set_setting`, `refresh_once<R: Runtime>`) and frontend `resolved-location` freshness/gating are sound with zero Critical or High defects. Round 1 identified three Medium findings (`F1`–`F3`) and two Low findings (`F4`–`F5`). All five findings were resolved in `Phase R1: Review Fixes` (`dc50cf6`, evidence `verification/phase-R1.md`), and the Round 2 delta re-review returned `PASS` with zero remaining findings and all `FR`/`NFR`/`AC` requirements covered.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static & unit | `pnpm verify` | pass | `verification/phase-R1.md` (versions `1.6.0`, Biome 214 files, `tsc`, 52 Vitest files / 557 tests, 142 scripts, fmt/Clippy `-D warnings`, 446 Rust tests, 51 commands, schema v4) |
| audit | `pnpm audit:ci` | pass | `verification/integrated.md` (0 Cargo / 0 npm advisories) |
| build | `pnpm build` | pass | `verification/integrated.md` |
| e2e | `pnpm e2e` | pass | `verification/integrated.md` (62/62) |
| accessibility | `pnpm test:a11y` | pass | `verification/integrated.md` (13/13 `en` + `id`, 0 violations) |
| coverage | `pnpm coverage:diff --base 014fc0d50e8053cfe9baa5e8e432f9fe67d61b56` | pass | `verification/integrated.md` (TS 9/9 = 100.0%, Rust 75/75 = 100.0%; `tray/runtime.rs` excluded by policy) |
| native smoke | `pnpm native:smoke` | pass | `.conductor/evidence/native-smoke-2026-12-06T01-35-19-011Z` (Phase 3 at `8b1a63b`; only a doc comment in `tray/runtime.rs` touched in Phase R1) |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 | `location.rs`, `prayer.rs`, `settings.rs` sync-hook tests | covered |
| FR-2 | P1.T1, P1.T2 | Failed write / unrelated key / poisoned lock tests in `location.rs`, `prayer.rs`, `settings.rs` | covered |
| FR-3 | P2.T1, R1.T2–R1.T4 | `src/lib/prayer.test.ts` + all 5 consumers + `layout.test.tsx` | covered |
| FR-4 | P2.T2, P2.T3, R1.T1 | `src/pages/log.test.tsx`, `src/components/command/command-palette.test.tsx` | covered |
| FR-5 | P2.T2, P2.T3 | Device-date fallback tests in `log.test.tsx` and `command-palette.test.tsx` | covered |
| FR-6 | P1.T3 | `src-tauri/src/tray/mod.rs` | covered |
| NFR-1 | P1.T1, P1.T2 | 51-command contract test, `schema_version_is_four`, `preferences_roundtrip_over_mock_ipc` | covered |
| NFR-2 | P1–P3, R1 | Zero dependency / lockfile / i18n / network changes | covered |
| NFR-3 | P1–P3, R1 | `pnpm coverage:diff` (TS 9/9 = 100% / Rust 75/75 = 100%) | covered |
| NFR-4 | P3.T1, R1 | `verification/integrated.md` | covered |
| AC-1 | P1.T1, P1.T2 | Rust sync-hook tests | covered |
| AC-2 | P2.T1, R1.T3 | `src/lib/prayer.test.ts` + invocation assertions in all 5 consumer suites | covered |
| AC-3 | P2.T2, P2.T3, R1.T1 | `src/pages/log.test.tsx` | covered |
| AC-4 | P2.T2, P2.T3 | `src/components/command/command-palette.test.tsx` | covered |
| AC-5 | P1.T3, P3.T1 | `src-tauri/src/tray/mod.rs`, `CHANGELOG.md` | covered |
| AC-6 | P1–P3, R1 | `verification/integrated.md` | covered |

## Findings

All Round 1 findings (`F1`–`F5`) were resolved in `Phase R1` (`dc50cf6`) and verified closed in Round 2. Zero findings remain open.

### Critical

- None.

### High

- None.

### Medium

- **F1 (Closed) — Premature device-date UI flash while `locationQuery` is pending on `/log`.**
  - **File:** `src/pages/log.tsx:139-142,247,258`
  - **Resolution (`dc50cf6`):** Derived `isLogLoading = locationQuery.isPending || logQuery.isLoading` and guarded both the loading status paragraph and Today/weekly/history/analytics blocks; `src/pages/log.test.tsx:401-412` verifies loading status renders and neither prayer `Log` buttons nor the empty banner render while `getResolvedLocation` is pending (proven failing pre-fix and passing post-fix).

- **F2 (Closed) — `src/components/layout.test.tsx` `@/lib/prayer` mock omits `resolvedLocationQueryOptions`.**
  - **File:** `src/components/layout.test.tsx:21-34,134`
  - **Resolution (`dc50cf6`):** Overrode `resolvedLocationQueryOptions` via `importOriginal` so `queryFn` uses the mocked `getResolvedLocation`, and asserted `getResolvedLocation` is called when `Ctrl+K` opens the palette.

- **F3 (Closed) — Consumer test mocks duplicate literal options and do not assert `resolvedLocationQueryOptions()` usage.**
  - **File:** `src/pages/today.test.tsx:17-31,179` (plus `src/pages/log.test.tsx`, `src/pages/settings.test.tsx`, `src/components/command/command-palette.test.tsx`, `src/components/location-picker.test.tsx`)
  - **Resolution (`dc50cf6`):** Wrapped `original.resolvedLocationQueryOptions()` in `vi.fn(...)` in all five consumer test suites (preserving real key, `staleTime`, and `refetchOnWindowFocus`, surviving `vi.clearAllMocks()`), and added `expect(resolvedLocationQueryOptions).toHaveBeenCalled()` in every suite.

### Low

- **F4 (Closed) — Raw `['resolved-location']` literal in `src/pages/log.test.tsx:306`.**
  - **File:** `src/pages/log.test.tsx:48,306`
  - **Resolution (`dc50cf6`):** Imported and passed `RESOLVED_LOCATION_QUERY_KEY` to `client.setQueryData`.

- **F5 (Closed) — Stale doc comment on `tray::runtime::refresh_once`.**
  - **File:** `src-tauri/src/tray/runtime.rs:142-145`
  - **Resolution (`dc50cf6`):** Updated doc comment to include location, prayer-preference, and schedule-affecting setting writes.

## Overrides

- None.

## Plan compliance

Phases 1–3 and Phase R1 are `verified` with checkpoints (`4631557`, `d99d7df`, `8b1a63b`, `dc50cf6`) and evidence files (`phase-1.md`, `phase-2.md`, `phase-3.md`, `phase-R1.md`, `integrated.md`). All deviations (`src-tauri/src/tray/runtime.rs` generic `R: Runtime`, three test-file mock updates) were reported and accepted; Phase R1 stayed strictly within `Touches`.

## Out of scope

- Backup/snapshot restore sync (`restore_backup`, `restore_snapshot`) is tracked separately as `RM-19`.

## Debt

- None (strict mode: all `F1`–`F5` resolved).

## Doc sync

`none` — Phase R1 touched only the `/log` pending-location loading guard, test mocks/assertions, and a `tray/runtime.rs` doc comment; no spec contract, stack note, or product guideline changed.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | PASS WITH FINDINGS | 0 | 0 | 3 | 2 | 0 |
| 2 | PASS | 0 | 0 | 0 | 0 | 5 |
