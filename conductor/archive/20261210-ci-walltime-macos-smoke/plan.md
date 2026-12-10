# CI wall time: align macOS native smoke to opt-level 0 — Implementation Plan

> **Branch:** `chore/20261210-ci-walltime-macos-smoke`
> **Base:** `main` @ `a386ed8e7bcceb555ff0280eb9fa9a11b69c7da9`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Align macOS smoke profile

- **Goal:** macOS smoke compiles at opt-level 0; kept only if the PR run proves
  ≥15% Build-step saving with the job green.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, AC-1, AC-2, AC-3, AC-4
- **Touches:** `.github/workflows/ci.yml` (macOS job env only), `conductor/workflow.md` (only if it documents the macOS opt-level), `conductor/tracks/20261210-ci-walltime-macos-smoke/**`
- **Verification:** `pnpm verify`
- **Status:** complete (2026-12-10) — Phase 1 verified (`7d0f83b`), review PASS WITH FINDINGS (F1 fixed); P1.T3.2 verdict **ROLLBACK** (PR Build step 256s > 148.75s threshold; env restored to `1`, net no-change)

- [x] **P1.T1: Record baseline and confirm env block** — covers: FR-2
  - [x] **P1.T1.1: Baseline durations** — collect ≥3 recent main macOS job + Build-step durations (run ids, job step breakdowns) into evidence
  - [x] **P1.T1.2: Confirm the change site** — verify the macOS job env block (`opt-level=1`, sccache, codegen-units, LTO) and whether `conductor/workflow.md` documents it
- [x] **P1.T2: Align to opt-level 0** — covers: FR-1
  - [x] **P1.T2.1: Env change** — set macOS `CARGO_PROFILE_RELEASE_OPT_LEVEL=0` in `.github/workflows/ci.yml`; nothing else changes (`release.yml` untouched, no timeout edits)
  - [x] **P1.T2.2: Doc sync if needed** — update `conductor/workflow.md` profile note only if it names the macOS opt-level (not applicable: no mention found)
- [x] **P1.T3: Evidence and keep/rollback verdict** — covers: FR-3, FR-4, AC-1, AC-2, AC-3, AC-4
  - [x] **P1.T3.1: Local gate + diff scope** — `pnpm verify` exit 0; diff confined per AC-1
  - [x] **P1.T3.2: PR-run verdict** — from the PR-branch CI run (per-job conclusions named): Build step ≥15% below baseline median and job `success` → keep; otherwise roll back to `1` on-branch and record the no-change verdict with numbers (**ROLLBACK**: run 48495413529 Build step 256s > 148.75s threshold, macOS job `success`; env restored to `1`)

<!--
The primary appends after acceptance:
**Result:** verified
**Checkpoint:** <short-sha>
**Evidence:** conductor/tracks/20261210-ci-walltime-macos-smoke/verification/phase-1.md
-->
