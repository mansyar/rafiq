# Speed up and stabilize the unit and E2E test suite - Implementation Plan

> **Branch:** `chore/20261216-test-suite-speed-determinism`
> **Base:** `main` @ `68b9ef226231d806519fa6b2c419b48839a0ad75`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Unit suite speed and polling

- **Goal:** pure `src/lib` suites run in the node environment, polling is tightened in the three flagged test files, and the same tests pass with a measured warm-test wall-time speedup.
- **Depends on:** none
- **Covers:** FR-1, FR-5, AC-1, AC-5, FR-7
- **Touches:** `vite.config.ts`, `src/**/*.test.{ts,tsx}`, `conductor/tracks/20261216-test-suite-speed-determinism/verification/phase-1.md`
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **P1.T1: Baseline timing capture and Vitest node/jsdom environment split** - covers: FR-1
- [x] **P1.T2: Tighten waitFor polling in settings, adhan-player, and command-palette unit tests** - covers: FR-5
- [x] **P1.T3: Record before/after timing and repetition evidence; run full pnpm verify** - covers: AC-1, AC-5, FR-7

**Result:** verified
**Checkpoint:** 5bdaab1
**Evidence:** conductor/tracks/20261216-test-suite-speed-determinism/verification/phase-1.md

## Phase 2: E2E determinism and flake fix

- **Goal:** zero fixed `waitForTimeout` sleeps remain in e2e specs/helpers, `waitForPrayerPrompt` fails loudly, and the `quran-notes`/`quran.spec` reload timeout is root-caused and stress-proven at `PW_WORKERS=2`.
- **Depends on:** Phase 1
- **Covers:** FR-2, FR-3, FR-4, AC-2, AC-3, AC-4, FR-7
- **Touches:** `e2e/**/*.spec.ts`, `e2e/helpers/**`, `playwright.config.ts` (only if evidence requires), `conductor/tracks/20261216-test-suite-speed-determinism/verification/phase-2.md`
- **Verification:** `pnpm verify` and `pnpm e2e`
- **Status:** verified

- [x] **P2.T1: Root-cause and fix quran-notes.spec.ts:145 / quran.spec.ts:38 reload timeout under PW_WORKERS=2** - covers: FR-4
- [x] **P2.T2: Replace the seven fixed sleeps with condition waits; make waitForPrayerPrompt fail loudly and test it** - covers: FR-2, FR-3
- [x] **P2.T3: Local e2e green plus targeted repetition evidence and pnpm verify** - covers: AC-4, FR-7

**Result:** verified
**Checkpoint:** 2dca85a
**Evidence:** conductor/tracks/20261216-test-suite-speed-determinism/verification/phase-2.md

## Phase 3: Overlap audit and coverage-gated removal

- **Goal:** a documented unit/e2e overlap audit exists, only strictly duplicated tests are removed, and coverage thresholds stay unchanged and met.
- **Depends on:** Phase 2
- **Covers:** FR-6, AC-6, FR-7
- **Touches:** `src/**/*.test.{ts,tsx}`, `e2e/**/*.spec.ts`, `conductor/tracks/20261216-test-suite-speed-determinism/verification/phase-3.md`, `conductor/tech-stack.md`
- **Verification:** `pnpm verify` and `pnpm test:coverage`
- **Status:** verified

- [x] **P3.T1: Produce unit/e2e overlap audit matrix with keep/remove candidates** - covers: FR-6
- [x] **P3.T2: Remove strictly duplicated tests under the coverage gate; confirm thresholds unchanged** - covers: AC-6
- [x] **P3.T3: Final evidence: full pnpm verify, e2e, audit doc, doc-sync if needed** - covers: AC-6, FR-7

**Result:** verified
**Checkpoint:** 03f0428
**Evidence:** conductor/tracks/20261216-test-suite-speed-determinism/verification/phase-3.md

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1, F2, F3.
- **Depends on:** Phase 3
- **Covers:** F1, F2, F3
- **Touches:** `e2e/adhan.spec.ts`, `e2e/quran.spec.ts`, `e2e/quran-notes.spec.ts`, `conductor/tracks/20261216-test-suite-speed-determinism/verification/phase-R1.md`
- **Verification:** `pnpm verify` and `pnpm e2e`
- **Status:** verified

- [x] **R1.T1: Resolve F1 in adhan silent-prayer E2E test** — covers: F1
- [x] **R1.T2: Resolve F2 in quran search E2E test** — covers: F2
- [x] **R1.T3: Resolve F3 in quran-notes follow-scroll E2E test** — covers: F3

**Result:** verified
**Checkpoint:** cb7f82f
**Evidence:** conductor/tracks/20261216-test-suite-speed-determinism/verification/phase-R1.md
