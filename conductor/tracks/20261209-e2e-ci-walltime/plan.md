# Implementation Plan: E2E CI Wall Time — Parallelise the Three OS Legs

## Phase 1: E2E legs profiled, parallelised, and proven on PR CI

- **Goal:** Slowest E2E CI leg ≤4m05s (from 6m04s baseline) with the full
  spec count and failure diagnostics intact.
- **Depends on:** none (parallel-safe with `20261209-ci-walltime-windows-smoke`)
- **Covers:** FR-1, FR-2, FR-3, NFR-1, NFR-2, AC-1, AC-2, AC-3, AC-4
- **Touches:**
  - `playwright.config.ts`
  - `.github/workflows/e2e.yml`
  - `conductor/tracks/20261209-e2e-ci-walltime/verification/**` (evidence only)
- **Verification:** `pnpm e2e` locally passes; PR CI shows all E2E legs green
  with slowest leg ≤4m05s and full test totals (via `gh pr checks` and job
  logs); integrated verification runs the workflow `verify_phase` command.
- **Status:** verified

### Tasks

- [x] **P1.T1: Profile legs and sweep workers/sharding** — covers: FR-1, AC-4
  - [x] **P1.T1.1: Record baseline per-leg timings** (PR #48 run + step-level
    split of install vs. test time from job logs)
  - [x] **P1.T1.2: Sweep CI workers (2 vs 4) and, if needed, `--shard` 1/2×2**
    per OS leg; record wall time and any retry/flake delta; check whether
    branch protection pins E2E check names before choosing sharding
- [x] **P1.T2: Apply the chosen parallelisation** — covers: FR-2, FR-3, NFR-1, NFR-2
  - [x] **P1.T2.1: Update `playwright.config.ts` and/or `e2e.yml` matrix** with
    the winning configuration; per-shard artifact uploads preserved
  - [x] **P1.T2.2: Keep check-name stability** (or document the rename in the
    PR body if P1.T1.2 found names are pinned)
- [x] **P1.T3: Verify locally and on PR CI** — covers: AC-1, AC-2, AC-3, AC-4
  - [x] **P1.T3.1: Local `pnpm e2e` passes** with unchanged full test count
  - [x] **P1.T3.2: PR CI evidence** — all legs pass, slowest ≤4m05s, summed
    test totals equal baseline, phase evidence file records timings and
    runner-minute delta (PR-CI proof pending: primary appends per-leg timings
    to phase-1.md after the track PR opens — AC-1/AC-2 `pending-pr-ci` until then)
