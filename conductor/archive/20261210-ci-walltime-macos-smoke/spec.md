# CI wall time: align macOS native smoke to opt-level 0 fast-build — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

One-line CI change with an evidence gate: the macOS native-smoke job is the
only platform still compiling at cargo `opt-level=1`; align it to the
`opt-level=0` fast-build profile Windows/Linux already use, and keep the
change only if run durations prove a real Build-step saving.

## Problem / Motivation

The macOS smoke job now gates PR wall time: latest main runs show job durations
6.75m (run `48470972054`) and 6.12m (`48462060266`), with its
"Build, launch and verify migration" step growing 2.92m → 3.35m → 4.27m across
recent runs; cache restores are small, so this is compile time, not cold
caches. macOS uniquely carries `CARGO_PROFILE_RELEASE_OPT_LEVEL=1` while the
Windows and Linux smoke jobs use `0` (fast-build profile, proven by
`20261210-ci-walltime-linux-smoke`); the macOS job also has sccache, whose hits
only partially offset the higher optimization level. Every unnecessary minute
here is paid on every PR.

## Goals & Success Metrics

- **Goal:** macOS smoke Build step at least 15% faster than the recent-main
  baseline median, with launch+migration still verified, sustained on the PR
  run.
- **Metric:** AC-1…AC-4 pass; evidence tables ≥3 baseline and the PR-run
  durations with an explicit keep/rollback verdict.

## Scope

### In Scope

- macOS native-smoke job env in `.github/workflows/ci.yml`: `opt-level 1 → 0`.
- Baseline duration capture from recent main runs, before the change.
- Post-change duration evidence from the PR-branch CI run; keep/rollback
  decision per FR-3.
- `conductor/workflow.md` job-table/profile note update, only if it documents
  the macOS opt-level.

### Out of Scope

- Any other job's profile or steps; Windows/Linux jobs unchanged.
- `release.yml` (must stay override-free) and any release artifact change.
- Timeout increases to mask slower smoke drives; sccache configuration changes.
- Rust source or profile-file (`Cargo.toml`) changes.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | The macOS native-smoke job's `CARGO_PROFILE_RELEASE_OPT_LEVEL` changes from `1` to `0`; sccache setup, codegen-units, LTO, and every other job/workflow remain unchanged (`release.yml` untouched). | must |
| FR-2 | Before the change, ≥3 recent main-run macOS job durations and Build-step durations are recorded in evidence (run ids cited). | must |
| FR-3 | Keep/rollback is decided by the PR-branch run: keep only if the Build step is ≥15% below the FR-2 baseline median with the job green; otherwise roll the env back to `1` on the branch (net no-change) and record the verdict with numbers. No timeout changes are permitted. | must |
| FR-4 | The macOS smoke still verifies launch + migration: the job concludes `success` on the PR run (and, post-merge, on the merge-push run per tower CI rule). | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Diff confined to the macOS job env block in `.github/workflows/ci.yml` (plus `conductor/workflow.md` if it documents the profile) and track artifacts. |
| NFR-2 | The standard local gate stays green: `pnpm verify` exits 0. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Diff touches only the macOS job env (`opt-level=0`) and, if applicable, the `workflow.md` note; all other jobs and `release.yml` byte-identical. | FR-1, NFR-1 |
| AC-2 | Evidence tables ≥3 baseline durations (run ids) and the PR-run duration; the keep/rollback verdict follows FR-3's ≥15% rule with numbers stated. | FR-2, FR-3 |
| AC-3 | PR-branch CI run's macOS job conclusion is `success` (run id cited, per-job conclusion named). | FR-4 |
| AC-4 | `pnpm verify` exits 0. | NFR-2 |

## Edge Cases

- High run-to-run variance (macOS has swung 3.70m–6.75m): judge on the Build
  step against the baseline median, not a single job total; if the PR run is
  ambiguous (±15% band), re-run once via an empty push before deciding.
- `opt-level=0` binary makes the launch/migration drive slower: the job must
  still pass without timeout edits; a drive-step balloon >1m vs baseline
  counts as criterion unmet → rollback.
- sccache cold cache on the PR run inflates the result: note cache restore
  step durations in evidence; judge the Build step net of gross cache misses
  only if the restore steps show an anomaly, and say so explicitly.

## Dependencies

- **Tracks:** none. Follows the fast-build pattern proven by
  `20261210-ci-walltime-linux-smoke` (Linux) and the Windows smoke profile.
- **External:** GitHub Actions macOS runners (durations are the evidence).

## Open Questions & Assumptions

- **Assumption:** `conductor/roadmap.md` Now/Next/Later buckets are empty
  (checked this cycle); this continues the established CI-wall-time series.
- **Assumption:** The smoke job only launches the app and drives the migration
  check, so `opt-level=0` runtime cost is immaterial next to compile savings —
  FR-3's drive-step guard verifies this empirically.

## References

- Runs: `48470972054` (macOS 6.75m, Build 4.27m), `48462060266` (6.12m, Build 3.35m)
- `.github/workflows/ci.yml` macOS job env (`CARGO_PROFILE_RELEASE_OPT_LEVEL=1`, sccache)
- `conductor/archive/20261210-ci-walltime-linux-smoke/` (fast-build precedent)
