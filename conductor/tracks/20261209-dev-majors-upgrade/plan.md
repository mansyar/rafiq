# Implementation Plan: Dev Dependency Majors — Vitest 5 and jest-dom 8 Upgrade

## Phase 1: Majors upgraded with provable test/coverage parity

- **Goal:** vitest 5.x + coverage-v8 5.x + jest-dom 8.x landed with the same
  test count, coverage thresholds (90/84/91/93), and exclusions as baseline,
  and zero product-code changes.
- **Depends on:** none (tower idle; builds on merged fast-test-loop +
  coverage-expansion tracks)
- **Covers:** FR-1, FR-2, FR-3, FR-4, NFR-1, NFR-2, AC-1, AC-2, AC-3, AC-4, AC-5
- **Touches:**
  - `package.json`
  - `pnpm-lock.yaml`
  - `vite.config.ts` (test block only)
  - `src/test/setup.ts` (import compat only)
  - `conductor/tracks/20261209-dev-majors-upgrade/verification/**` (evidence only)
- **Verification:** `pnpm test`, `pnpm test:coverage`, `pnpm test:fast`,
  `pnpm check:ui`, and local `pnpm e2e` pass with baseline-equal counts; PR CI
  frontend + e2e jobs green; integrated verification runs the workflow
  `verify_phase` command.
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 4b321e7
- **Evidence:** conductor/tracks/20261209-dev-majors-upgrade/verification/phase-1.md

### Tasks

- [x] **P1.T1: Baseline, bump, and compat migrate** — covers: FR-1, FR-2, FR-4
  - [x] **P1.T1.1: Record baseline on current majors** — test count/pass,
    coverage summary vs thresholds 90/84/91/93, suite wall time
  - [x] **P1.T1.2: Bump vitest + @vitest/coverage-v8 → latest 5.x and
    @testing-library/jest-dom → latest 8.x**; resolve peer conflicts
    explicitly (jsdom only if vitest 5 requires), record exact versions
  - [x] **P1.T1.3: Migrate compat only** — vite.config.ts test-block option
    renames and/or jest-dom import path in src/test/setup.ts as the majors
    require; thresholds and exclusions untouched
- [x] **P1.T2: Prove parity locally and on PR CI** — covers: FR-3, AC-1..AC-5
  - [x] **P1.T2.1: Full validation** — `pnpm test` (baseline-equal count),
    `pnpm test:coverage` (unchanged thresholds pass), `pnpm test:fast`,
    `pnpm check:ui`, local `pnpm e2e`
  - [x] **P1.T2.2: Evidence file** — baseline vs after (counts, coverage %,
    wall time, exact versions, any snapshot churn review), PR CI frontend +
    e2e green
