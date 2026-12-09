# Plan: Coverage expansion: worst-covered modules and threshold ratchet

## Phase 1: Map, test, ratchet, verify

- **Goal:** every in-scope module ≥ 80% lines, global thresholds above the
  82.7% baseline enforced, coverage lane reliable, all gates green.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, AC-1, AC-2, AC-3, AC-4
- **Touches:**
  - `src/lib/*.test.ts` (`prayer`, `player-store`, `quran`, `daily`,
    `hijri`, `tauri` tests — new or extended)
  - `src/components/**/*.test.tsx` (`recitation-player`, `date-converter`,
    `onboarding/*` — new or extended)
  - `src/pages/*.test.tsx` (`onboarding`, `calendar`, `settings` — new or
    extended)
  - `src/components/onboarding-guard.test.tsx` (new)
  - `src/test/setup.ts` (harness/mocks only if a gap requires it)
  - `vite.config.ts` (coverage thresholds; entry-shell exclude only per FR-1)
- **Tasks:**
  - [ ] P1.T1: Baseline gap map from a fresh `pnpm test:coverage` run:
    per-file lines/branches/functions, existing-test inventory, testability
    notes (tauri bridge mocks, entry-shell exclusion decision). covers:
    FR-1, AC-1
  - [ ] P1.T2: Library/domain tests: `prayer.ts`, `date-converter.tsx`
    logic, `player-store.ts`, `quran.ts`, `daily.ts`, `hijri.ts`,
    `tauri.ts` to ≥ 80% lines each. covers: FR-1, AC-1, AC-3
  - [ ] P1.T3: Component/page tests: deepen `recitation-player`, onboarding
    cluster (page, guard, steps), `calendar`, top up `settings` — all
    in-scope files ≥ 80% lines. covers: FR-1, AC-1, AC-3
  - [ ] P1.T4: Threshold ratchet in `vite.config.ts` above baseline;
    coverage-lane reliability (repeat local runs, fix if reproducible);
    full verification incl. timed `pnpm test`. covers: FR-2, FR-3, FR-4,
    AC-2, AC-3, AC-4
- **Verification:** `pnpm test:coverage` (per-file table vs baseline);
  `pnpm test:diff-coverage`; `pnpm test` (timed, ≤ 60s); `pnpm verify`;
  track PR CI 12/12 green.
- **Status:** pending
