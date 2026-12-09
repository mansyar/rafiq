# CI wall time: split the Rust job into parallel lint and coverage-test jobs — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Split the single serial `rust` job in `.github/workflows/ci.yml` (fmt → clippy →
llvm-cov test/coverage) into two independent parallel jobs: `rust-lint`
(fmt + clippy) and `rust-test` (llvm-cov test + coverage artifact upload).
`diff-coverage` is retargeted at the new test job. No gate changes: identical
commands, identical coverage artifact, identical 80% changed-line enforcement.

## Problem / Motivation

On the merge-push main run for `0335c00` (CI run 48326618901), the `rust` job
took 5.30m, entirely serial: setup + apt Tauri deps ≈0.73m, `cargo fmt --check`
0.03m, Clippy 1.85m, install cargo-llvm-cov ≈0.00m, `cargo llvm-cov` test run
2.53m. Clippy and the coverage test compile the same workspace independently
and have no data dependency, yet they run one after the other, and
`diff-coverage` (which needs the Rust coverage artifact) waits behind both.
After the Linux smoke fast-build profile landed (PR #52, 2.65m), this serial
job is one of the three longest links in the PR wall-clock chain. Every PR
pays ~1.85m of avoidable serial time.

## Goals & Success Metrics

- **Goal:** Run Rust lint and Rust test/coverage concurrently so the PR
  wall-clock chain shortens by roughly the clippy duration.
- **Metric:** On the track PR run, `max(rust-lint, rust-test)` job duration
  ≤ 4m00s (baseline: single `rust` job 5.30m on main run 48326618901), with
  both jobs and `diff-coverage` green. Step-level breakdown recorded in the
  phase evidence. A miss inside the recorded marginal band (≤4m30s with the
  duplicated-setup explanation evidenced) does not block merge; the tower
  decides at merge review.

## Scope

### In Scope

- Two jobs in `.github/workflows/ci.yml`: `rust-lint` and `rust-test`, neither
  declaring `needs` on the other.
- `diff-coverage` retargeted: `needs: [rust-test, frontend]`.
- `conductor/workflow.md` CI job table updated to describe the two jobs.
- Timing evidence: PR-run job durations and step breakdown vs the 5.30m
  baseline.

### Out of Scope

- `cargo-nextest` adoption or any change to how Rust tests run.
- Splitting or parallelising the test suite itself.
- Changing clippy flags, the coverage tool, or coverage thresholds.
- Windows/macOS smoke jobs, E2E workflow, Linux smoke job.
- Parallelising the local `pnpm verify` chain.
- Any `release.yml` or shipped Cargo profile change.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | CI defines two independent jobs, `rust-lint` and `rust-test`, on `ubuntu-latest`, neither needing the other; both run on `pull_request` and on pushes to `main`. | must |
| FR-2 | `rust-lint` runs exactly `cargo fmt --all --check` and `cargo clippy --workspace --all-targets --all-features -- -D warnings` — no step dropped, added, or re-flagged. | must |
| FR-3 | `rust-test` runs exactly the existing single llvm-cov compile (`cargo llvm-cov --workspace --all-features --cobertura --output-path coverage/cobertura.xml`) and uploads the unchanged `rust-coverage` artifact (name, path, retention-days 7). There is still deliberately no separate `cargo test` step. | must |
| FR-4 | `diff-coverage` declares `needs: [rust-test, frontend]` (not `rust-lint`) and is otherwise unchanged: PR-only, downloads both artifacts, enforces 80% changed-line coverage. | must |
| FR-5 | Both jobs keep the current job env (`CARGO_INCREMENTAL: "0"`, `CARGO_PROFILE_DEV_DEBUG: "1"`, `CARGO_PROFILE_TEST_DEBUG: "1"`), rust-cache config (`cache-targets: "false"`, `save-if` main-only), Tauri apt dependencies, and explicit `timeout-minutes` (test job ≤45 as today; lint job may be tighter but must cover its steps). | must |
| FR-6 | No required status check references the retired check name `Rust (fmt, clippy, test, coverage)`. Verified at spec time: `main` has no branch protection and no rulesets. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | No quality gate is loosened: same lint commands with `-D warnings`, same single instrumented test compile, same coverage artifact, same 80% diff-coverage enforcement. |
| NFR-2 | `.github/workflows/release.yml`, the shipped Cargo profiles, and all application code are untouched. |
| NFR-3 | Wall-time improvement is measured, not asserted: PR-run durations recorded against the 5.30m main-run baseline with a step breakdown. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | PR CI contains green `Rust lint (fmt, clippy)` and `Rust test + coverage` jobs with the exact commands of FR-2/FR-3. | FR-1, FR-2, FR-3 |
| AC-2 | `rust-coverage` artifact is uploaded by `rust-test` only; `diff-coverage` is green on the PR and needs only `[rust-test, frontend]`. | FR-3, FR-4 |
| AC-3 | Diff is confined to `.github/workflows/ci.yml` and the `conductor/workflow.md` job table (plus conductor track artifacts); `release.yml` unchanged. | FR-5, NFR-2 |
| AC-4 | `max(rust-lint, rust-test)` duration on the PR run ≤ 4m00s (marginal band ≤4m30s with evidenced duplicated-setup explanation), vs 5.30m baseline. | NFR-3 |
| AC-5 | `pnpm verify` passes locally on the track branch. | NFR-1 |

## Edge Cases

- **Duplicated setup:** both jobs pay checkout/toolchain/cache/apt (~0.7m) in
  parallel; accepted — runner minutes are cheaper than wall-clock latency.
- **Parallel cache saves on main:** both jobs keep `save-if: main`; a racing
  save is harmless (last write wins, registry-state only).
- **Lint failure vs diff-coverage:** `diff-coverage` does not need `rust-lint`,
  so it can go green while lint is red; the PR is still blocked by the red
  lint job itself. Accepted, recorded here.
- **Stale required-check rules:** if implementation discovers a branch
  protection/ruleset reference to the old check name (none exists at spec
  time), stop and report `blocked` rather than renaming silently.

## Dependencies

- **Tracks:** none. Depends on `20261210-ci-walltime-linux-smoke` (PR #52)
  only in the sense that its timings form the baseline; it is merged.
- **External:** GitHub Actions hosted runners; `gh` CLI for run/job timing
  evidence (already used by prior tracks).

## Open Questions & Assumptions

- **Assumption:** Hosted-runner parallelism is available for the two new jobs
  (true for all current CI jobs); no concurrency group serialises them — the
  workflow-level `concurrency` group is per-ref, not per-job.
- **Assumption:** Job timeouts: `rust-test` keeps 45m; `rust-lint` gets a
  tighter explicit timeout (e.g. 20m) since its baseline share was ~2.6m.

## References

- CI run 48326618901 (main @ `0335c00`): `rust` job 5.30m; step breakdown
  Clippy 1.85m, Test with coverage 2.53m, apt 0.38m.
- `.github/workflows/ci.yml` lines 17–63 (current `rust` job), line 158
  (`diff-coverage` needs).
- Prior track: `conductor/archive/20261210-ci-walltime-linux-smoke/spec.md`
  (marginal-miss band precedent).
