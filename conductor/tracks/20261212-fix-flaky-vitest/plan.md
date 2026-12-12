# Stabilize load-flaky Vitest gate — Implementation Plan

> **Branch:** `fix/20261212-fix-flaky-vitest`
> **Base:** `main` @ `1d9b3a0d24917d467d8c832e0d18e2e3d1d34c3a`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Flake root-cause and stabilization

- **Goal:** `pnpm verify` reliably green under parallel-lane load; no assertion weakening.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, AC-1, AC-2, AC-3, AC-4
- **Touches:** `vite.config.ts`, `src/components/command/command-palette.test.tsx` (and any other test file the evidence implicates), `scripts/verify.mjs` (only with recorded justification)
- **Verification:** `pnpm verify`
- **Status:** pending

- [ ] **P1.T1: Characterize the flake** — covers: FR-1, AC-1
  - [ ] **P1.T1.1: Baseline runs** — repeated `pnpm verify` + targeted stress loop on the known flaky file(s) under concurrent cargo load; record exact failures or honest non-reproduction with loop sizes
- [ ] **P1.T2: Root-cause fix** — covers: FR-2, FR-4, AC-2
  - [ ] **P1.T2.1: Fix** — Vitest config and/or async test handling (or justified `verify.mjs` concurrency limit); no skips, no loosened assertions
- [ ] **P1.T3: Stability evidence** — covers: FR-3, AC-3, AC-4
  - [ ] **P1.T3.1: Stress proof** — ≥5 consecutive `pnpm verify` green + ≥20 targeted iterations green; before/after timing recorded
  - [ ] **P1.T3.2: Evidence** — commands/results table incl. per-job CI conclusions named (never summarized unchecked)

<!--
The primary appends after acceptance:
**Result:** verified
**Checkpoint:** <short-sha>
**Evidence:** conductor/tracks/20261212-fix-flaky-vitest/verification/phase-1.md
-->
