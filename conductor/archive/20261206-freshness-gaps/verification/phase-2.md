# Phase 2 Verification — Frontend Location-Cache and Log-Range Freshness

- Track: `20261206-freshness-gaps`
- Phase: 2 — Frontend Location-Cache and Log-Range Freshness
- Date: 2026-12-06
- Branch: `fix/20261206-freshness-gaps`
- Base commit: `442764462626a72d11e813ef215ef314780d3dd4`
- Head commit (verified task changes): `3ee01daaca2060cbb14177998f9e7cef6bb78928`
- Result: **verified**

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| UI (combined) | `pnpm check:ui && pnpm test` | 1 | First run: shared helper in place but three `importOriginal()` prayer mocks still used the real helper's `queryFn` (real `invoke` failed), causing 16 test failures across `log.test.tsx`, `today.test.tsx`, `command-palette.test.tsx`. |
| UI (combined) | `pnpm check:ui && pnpm test` | 1 | After overriding the helper in all prayer mocks: 4 failures in `log.test.tsx`; gating adds an async render cycle, so immediate assertions ran before the queries fired. |
| UI (combined) | `pnpm check:ui && pnpm test` | 1 | After converting those assertions to `waitFor`/`findBy*`: 1 failure — a table node captured before the gated query finished was detached by React's re-render. |
| UI (combined) | `pnpm check:ui && pnpm test` | 0 | Final run: Biome checked 214 files with no fixes; `tsc --noEmit` passed; Vitest 4.1.12 passed 52 files / 557 tests. |

`pnpm check:ui` is `pnpm check && pnpm exec tsc --noEmit` (Biome 2.x + TypeScript strict); `pnpm test` is `vitest run`.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-2 (FR-3) | One fresh `resolved-location` query helper (`staleTime: 0`, `refetchOnWindowFocus: true`) shared by all five consumers, including invalidation call sites. | `src/lib/prayer.ts` exports `RESOLVED_LOCATION_QUERY_KEY` and `resolvedLocationQueryOptions()` via `queryOptions()`; unit test in `src/lib/prayer.test.ts` asserts key, `queryFn`, `staleTime` and `refetchOnWindowFocus`; adopted by `src/pages/today.tsx`, `src/pages/log.tsx`, `src/pages/settings.tsx`, `src/components/command/command-palette.tsx`, `src/components/location-picker.tsx`, with `RESOLVED_LOCATION_QUERY_KEY` used for both `invalidateQueries` sites. | Pass |
| AC-3 (FR-4) | `LogPage` waits for resolved location before date-keyed log/month/analytics fetches, and still uses the device date when location resolution fails. | `src/pages/log.tsx` sets `enabled: !locationQuery.isPending` on `logQuery`, `monthQuery` and `analyticsQuery`; `src/pages/log.test.tsx` adds pending-gating and rejected-location tests asserting no early fetches, Jakarta-local dates on success (`2026-08-20`…`2026-08-26`) and device-date range (`2026-08-19`…`2026-08-25`) on error. | Pass |
| AC-4 (FR-5) | Command palette waits for resolved location before the log query and keeps the device-date fallback. | `src/components/command/command-palette.tsx` uses `enabled: open && !locationQuery.isPending`; `src/components/command/command-palette.test.tsx` adds tests for pending gating on open and device-date fallback after rejection. | Pass |
| NFR-2 | No new dependencies or i18n keys. | Only existing `@tanstack/react-query` API (`queryOptions`) used; no `package.json`, lockfile or locale-file changes in the diff. | Pass |
| NFR-3 | Changed executable lines covered by tests. | Helper assertion in `src/lib/prayer.test.ts`; gating branches exercised by the six new frontend regression tests. Full suite: 557 passed. | Pass |

## Evidence paths

- `src/lib/prayer.ts`, `src/lib/prayer.test.ts`
- `src/pages/today.tsx`, `src/pages/log.tsx`, `src/pages/log.test.tsx`, `src/pages/settings.tsx`
- `src/components/location-picker.tsx`, `src/components/command/command-palette.tsx`, `src/components/command/command-palette.test.tsx`
- Mock-compatibility updates: `src/pages/today.test.tsx`, `src/pages/settings.test.tsx`, `src/components/location-picker.test.tsx`
- Final verification: `pnpm check:ui && pnpm test` — 52 files / 557 tests passed, exit 0.

## Deviations

- `src/pages/today.test.tsx` — outside `Touches`. The `importOriginal()` prayer mock had to override `resolvedLocationQueryOptions` with the mocked `getResolvedLocation`; the real helper's `queryFn` closes over the real Tauri `invoke`, which throws in tests. Without the override the location query errors and no gating is observable.
- `src/pages/settings.test.tsx` — outside `Touches`. Manual factory mock lacked the two new exports now imported by `settings.tsx`; added the key and helper to the factory, preserving the same mocked `getResolvedLocation` instance.
- `src/components/location-picker.test.tsx` — outside `Touches`. Same manual-factory update for the new key/helper imports in `location-picker.tsx`.

## Notes

- `src/pages/log.test.tsx` and `src/components/command/command-palette.test.tsx` (both in `Touches`) also override the helper in their `importOriginal()` prayer mocks for the same reason as `today.test.tsx`.
- The intermediate verification runs each led to a distinct fix (mock wiring, async assertions, stable DOM node); no single fix was retried more than twice. The final run was clean.
- Existing log tests that asserted immediately after a query-triggering click were converted to `waitFor`/`findBy*` because the new `enabled` gate inserts an extra render cycle; assertions and expected data were otherwise unchanged.
- The stale comment above `timezone` in `src/pages/log.tsx` was updated to describe the new gating behavior (comment-only change in a touched file).
- No product or design decisions were required; no blocked commands were encountered.

## Primary verification

- **Date:** 2026-12-06
- **Checkpoint:** `d99d7df` (squashed from `3ee01da`)
- **Command:** `pnpm check:ui && pnpm test && pnpm verify`
- **Exit code:** `0`
- **Result:** `verified` — Biome (214 files), `tsc --noEmit`, Vitest (52 files / 557 tests), Rust workspace checks + 446 Rust tests, and all script harness tests passed. Accepted the three minimal mock-factory deviations in `src/pages/today.test.tsx`, `src/pages/settings.test.tsx`, and `src/components/location-picker.test.tsx`.
