# CI wall time: cut the macOS native-smoke job

## Overview

PR feedback latency is dominated by one CI job. Measured on the last
successful CI run (2026-12-09, merge of PR #46): the `native-smoke-macos` job
("macOS native smoke (launch + migration)") took **16.1 min** end-to-end,
while every other job finished in ≤ 8.9 min and the Frontend job took 0.9 min.
Since CI jobs run in parallel, this single job sets the wall-clock time
before a contributor learns whether a PR is green.

Step-level breakdown of that job: setup (checkout, pnpm, node, Rust
toolchain, rust-cache, install, self-tests) ≈ 2 min total, and the single
step **"Build, launch and verify migration" = 13.87 min**. That step runs
`pnpm native:smoke:macos` (`scripts/native-smoke-macos.mjs`), which performs
a full `pnpm tauri build` (release `.app` bundle, updater artifacts off),
then launches the bundle against a seeded schema-v2 database, verifies
migration, and requires a clean SIGTERM exit. The job uses
`Swatinem/rust-cache` with `cache-targets: "false"`, so dependencies are
restored but the app crate compile, link, and bundling repeat on every run
on the `macos-15-intel` runner.

This track profiles where those 13.9 minutes go inside the step and cuts the
job to ≤ 8 min with evidence-backed changes (target cache/profile tuning,
smoke-specific build configuration, cache-key hygiene), without weakening
what the job proves.

## Requirements

### Functional Requirements

- **FR-1 (profile):** Attribute the "Build, launch and verify migration"
  step's duration to its phases (cargo compile/link, Tauri bundling,
  launch/migration/SIGTERM wait) using CI log timestamps or script timing
  output; record the baseline split in track evidence.
- **FR-2 (cut):** Reduce the `native-smoke-macos` job from 16.1 min to
  **≤ 8 min** wall time on the same runner class, via evidence-backed
  changes only (e.g. enabling/restoring target cache with a correct key,
  a smoke-isolated Cargo profile, sccache, or removing redundant rebuild
  work the profile proves redundant).
- **FR-3 (proof preserved):** The job still proves the same thing on every
  PR: builds the real `.app` bundle, launches it against the seeded
  schema-v2 database, verifies migration, and requires a clean SIGTERM
  exit with evidence artifact upload. It remains in CI with the same trigger
  and required-check status; no other native-smoke job loses coverage.

### Non-Functional Requirements

- **NFR-1:** No product behavior changes. Touches are confined to
  `.github/workflows/ci.yml`, `scripts/native-smoke-macos.mjs` (and its
  self-tests), smoke-specific config it generates, and Cargo profile config
  **isolated to the smoke build** — the shipped release profile must not
  change unless separately justified in evidence.
- **NFR-2 (cache safety):** Cache changes must not mix smoke-build artifacts
  into release builds or vice versa; the existing `save-if` main-only policy
  (or an equivalent keying guarantee) is preserved.
- **NFR-3:** Other CI jobs' durations and required checks are unchanged;
  shared-script changes that affect Windows/Linux smoke jobs must be
  evidence-backed and keep their proofs intact.
- **NFR-4:** `pnpm test:native-smoke` self-tests and `pnpm verify` pass.

### Acceptance Criteria

- **AC-1 (FR-1):** Evidence records the baseline phase split (build /
  bundle / launch-wait) for the 13.87 min step.
- **AC-2 (FR-2):** A post-change CI run shows the `native-smoke-macos` job
  ≤ 8 min (or the measured floor with the remaining bottleneck named), with
  before/after step timings in evidence.
- **AC-3 (FR-3):** The job is green in the track PR CI, uploads the same
  evidence artifact, and still launches/migrates/SIGTERM-verifies as before;
  all 12 CI checks pass.
- **AC-4 (NFR-1..4):** Diff touches only allowed files; `pnpm verify` and
  `pnpm test:native-smoke` pass; shipped release profile unchanged (or
  change justified in evidence).

## Out of Scope

- Frontend coverage expansion (separate future track).
- Rust unit-test speed (cargo-nextest) — the 4.8 min Rust job is acceptable.
- Changing the macOS runner class or dropping the Intel arch proof.
- Releasing a new version.

## Dependencies

- None. Base `main` @ `6411606`.
- Baseline measurement: last successful CI run of 2026-12-09 (PR #46 merge),
  job `native-smoke-macos` 16.1 min, build step 13.87 min.
