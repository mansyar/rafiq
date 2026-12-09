# Coverage expansion: worst-covered modules and threshold ratchet

## Overview

Frontend coverage today (measured 2026-12-09, `pnpm test:coverage`, v8,
`all: true`): **Statements 80.2% · Branches 75.7% · Functions 73.7% · Lines
82.7%** — with no global thresholds, only the CI 80% changed-line diff gate.
The aggregate hides concentrated blind spots in core and onboarding code:

| Module | Lines | Existing test |
|---|---|---|
| `components/recitation-player.tsx` | 20.0% (17/85) | shallow `recitation-player.test.tsx` |
| `components/onboarding/*` + `pages/onboarding.tsx` + `onboarding-guard.tsx` | 0% (75 lines total) | none for UI steps/page/guard |
| `components/date-converter.tsx` | 30.3% (10/33) | none |
| `lib/prayer.ts` | 56.9% (33/58) | `prayer.test.ts` (partial) |
| `lib/quran.ts` | 50.0% (6/12) | none listed |
| `lib/daily.ts` / `lib/hijri.ts` | 37.5% / 0% (small) | none listed |
| `lib/tauri.ts` | 9.1% (1/11) | none |
| `pages/calendar.tsx` | 72.7% (24/33) | none listed |
| `pages/settings.tsx` | 74.6% (100/134) | `settings.test.tsx` (partial) |
| `lib/player-store.ts` | 78.3% (90/115) | `player-store.test.ts` (partial) |
| `App.tsx` / `main.tsx` | 0% (8 / 3 lines) | entry shells |

Prayer-time calculation and recitation playback are the app's core; the
entire first-run onboarding flow is untested at unit level. The fast inner
loop (24s `pnpm test`) now makes closing these gaps cheap to iterate on.
One reliability note: a local `pnpm test:coverage` run once failed with
threads-worker timeouts under v8 instrumentation on Windows (passed on
re-run) — the coverage lane itself needs a reliability check.

## Requirements

### Functional Requirements

- **FR-1 (close the gaps):** Raise every module below 80% lines to **≥ 80%
  lines** (per-file, from the coverage report), prioritizing:
  `recitation-player.tsx`, the onboarding UI cluster
  (`pages/onboarding.tsx`, `onboarding-guard.tsx`, `components/onboarding/*`),
  `date-converter.tsx`, `prayer.ts`, `quran.ts`, `daily.ts`, `hijri.ts`,
  `tauri.ts`, `calendar.tsx`, and top up `settings.tsx` / `player-store.ts`.
  Entry shells `App.tsx`/`main.tsx` may instead be excluded in coverage
  config **only** with a recorded rationale (they are exercised by e2e
  smoke); no other exclusions may be added to flatter numbers.
- **FR-2 (threshold ratchet):** Add global Vitest coverage thresholds in
  `vite.config.ts` enforced by `pnpm test:coverage` (locally and in CI),
  set **above** the current baseline (82.7% lines / 80.2% statements /
  75.7% branches / 73.7% functions) with a small safety margin under the
  achieved post-track coverage, so regressions fail loudly.
- **FR-3 (no weakening):** No test deleted, skipped, or `.todo`'d; no
  coverage `exclude` additions beyond FR-1's entry-shell allowance; the CI
  80% changed-line diff gate still passes. Test count increases.
- **FR-4 (coverage-lane reliability):** `pnpm test:coverage` passes
  consistently locally on Windows — investigate the observed transient
  threads-worker timeout under v8 coverage (repeat runs in evidence); fix
  pool/coverage settings if a reproducible cause is found.

### Non-Functional Requirements

- **NFR-1:** Test-only changes plus `vite.config.ts` coverage config. No
  product behavior changes; if a new test exposes a real product bug, fix
  it minimally, keep the regression test, and flag it in evidence.
- **NFR-2:** New tests follow existing patterns (`src/test/setup.ts`
  harness, RTL/jest-dom conventions in sibling test files) and keep the
  full `pnpm test` wall time ≤ 60s.
- **NFR-3:** `pnpm test:coverage`, `pnpm test:diff-coverage`, `pnpm verify`,
  and track PR CI (12 checks) all pass.

### Acceptance Criteria

- **AC-1 (FR-1):** Post-track coverage report shows every in-scope file
  ≥ 80% lines (or recorded entry-shell exclusion); before/after per-file
  table in evidence.
- **AC-2 (FR-2):** Global thresholds exist in `vite.config.ts`, exceed the
  82.7/80.2/75.7/73.7 baseline, and `pnpm test:coverage` passes against
  them locally and in CI.
- **AC-3 (FR-3):** Zero deleted/skipped tests (diff-checked), test count >
  614, changed-line coverage gate green in CI.
- **AC-4 (FR-4, NFR-1..3):** Repeat local coverage runs recorded green;
  `pnpm verify` + PR CI 12/12 green; `pnpm test` wall time ≤ 60s.

## Out of Scope

- Rust coverage (separate llvm-cov track if desired).
- E2E spec expansion (unit-level gaps are the debt here).
- Refactoring product code for testability beyond minimal, evidence-flagged
  bug fixes.
- Releasing a new version.

## Dependencies

- None. Base `main` @ `25b77fb`.
- Baseline measurement: tower-side `pnpm test:coverage` 2026-12-09
  (totals above; per-file table in Overview).
