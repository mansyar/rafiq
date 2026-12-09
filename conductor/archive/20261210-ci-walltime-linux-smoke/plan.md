# Implementation Plan: CI wall time: fast-build profile for the Linux native smoke job

- **Track ID:** `20261210-ci-walltime-linux-smoke`
- **Type:** chore
- **Phases:** 1 · **Tasks:** 2

## Phase 1: Linux smoke fast-build overrides with parity evidence

- **Goal:** Linux native smoke job carries the Windows-parity
  `CARGO_PROFILE_RELEASE_*` override set, scoped to that job only, with
  before/after timing evidence and all 15 checks green on the PR run.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, NFR-1, NFR-2, AC-1, AC-2, AC-3, AC-4
- **Touches:** `.github/workflows/ci.yml`, `conductor/tracks/20261210-ci-walltime-linux-smoke/**`
- **Verification:** PR CI Linux job green (15/15 checks) with job duration
  ≤ 3m30s; `gh api` step durations before/after recorded in
  `verification/phase-1.md`; `git diff --name-only` confined to `ci.yml` +
  conductor artifacts; native smoke self-tests pass locally.
- **Status:** verified
- **Result:** PR run 48323566490 Linux job 3m27s (baseline 6.97m), build+drive
  143s (baseline 334s), 15/15 checks green, evidence artifact uploaded.
- **Checkpoint:** 3cddeca
- **Evidence:** `verification/phase-1.md`, `verification/integrated.md`, `review.md`

### Tasks

- [x] **P1.T1: Record baseline and apply the overrides** — covers: FR-1, FR-2, FR-4
  - [x] **P1.T1.1: Record baseline timings** — pull Linux job + step durations
    for the latest completed `main` CI run via `gh api` (reference run
    48313415119: job 6.97m, build+drive 5.57m, apt 0.78m) into
    `verification/phase-1.md`.
  - [x] **P1.T1.2: Add override env to the Linux job** — insert the four
    `CARGO_PROFILE_RELEASE_*` entries (opt-level `"0"`, codegen-units `"256"`,
    LTO `"false"`, split-debuginfo `"off"`) into the `native-smoke-linux` job
    env in `ci.yml`, mirroring ci.yml:198-201. Then prove scope:
    `git diff --name-only` shows only `ci.yml` (+ track artifacts);
    `release.yml` and `src-tauri/Cargo.toml` untouched. Run the Linux native
    smoke self-tests locally using the same command as the CI "Native smoke
    self-tests" step, plus `pnpm check:ui`.

- [x] **P1.T2: Prove parity and timing on the PR run** — covers: FR-3
  - [x] **P1.T2.1: PR CI evidence** — after PR creation, watch CI; pull the PR
    run's Linux job step durations via `gh api`; confirm 15/15 checks green,
    evidence artifact uploaded, job ≤ 3m30s (record actuals and cache state);
    append before/after table to `verification/phase-1.md`. A red Linux job
    (build rejection or WebDriver timeouts) is a hard stop with the step log
    as evidence — do not improvise fallback values.
