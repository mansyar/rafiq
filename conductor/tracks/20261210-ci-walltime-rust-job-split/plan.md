# CI wall time: split the Rust job into parallel lint and coverage-test jobs — Implementation Plan

> **Branch:** `chore/20261210-ci-walltime-rust-job-split`
> **Base:** `main` @ `0335c00fdcb3462a6b5df6681c0c81ddbfcee531`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Split the Rust job

- **Goal:** `ci.yml` runs `rust-lint` (fmt + clippy) and `rust-test` (llvm-cov
  + coverage upload) in parallel with `diff-coverage` needing `rust-test`
  only, and the PR-run wall time for the Rust chain drops from 5.30m toward
  ≤4m00s with all gates unchanged.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-5, FR-6, NFR-1, NFR-2, NFR-3, AC-1, AC-2, AC-3, AC-5 (AC-4 is measured on the PR run at the integrated gate)
- **Touches:** `.github/workflows/ci.yml`, `conductor/workflow.md`
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **P1.T1: Split the `rust` job into `rust-lint` and `rust-test`** — covers: FR-1, FR-2, FR-3, FR-5
  - [x] **P1.T1.1: `rust-lint` job ("Rust lint (fmt, clippy)")** — checkout, toolchain with rustfmt+clippy components, rust-cache, apt deps, `cargo fmt --all --check`, Clippy `-D warnings`; explicit tighter timeout; FR-5 env/cache kept verbatim.
  - [x] **P1.T1.2: `rust-test` job ("Rust test + coverage")** — checkout, toolchain, rust-cache, apt deps, install cargo-llvm-cov, single llvm-cov compile writing `coverage/cobertura.xml`, upload `rust-coverage` artifact unchanged; 45m timeout kept; FR-5 env/cache kept verbatim. Neither job declares `needs`.
- [x] **P1.T2: Retarget `diff-coverage` and update the workflow job table** — covers: FR-4, FR-6, AC-3
  - [x] **P1.T2.1: `diff-coverage` `needs: [rust-test, frontend]`** — all other steps, conditions, and downloads unchanged.
  - [x] **P1.T2.2: `conductor/workflow.md` CI job table** — replace the single `rust` row with `rust-lint` and `rust-test` rows describing exactly what each proves/uploads; no other workflow prose changes.
- [ ] **P1.T3: Verify gates locally and on the PR run** — covers: AC-1, AC-2, AC-4, AC-5, NFR-1, NFR-3
  - [x] **P1.T3.1: Local gate** — `pnpm verify` green on the track branch; YAML parses.
  - [ ] **P1.T3.2: PR-run timing evidence** — after the PR opens, record both job durations and step breakdowns from the run API vs the 5.30m baseline (main run 48326618901); confirm `diff-coverage` green and `rust-coverage` uploaded by `rust-test` only. Note: `gh` job JSON via the API uses `id`, not `databaseId`.

**Result:** verified (P1.T3.2 / AC-4 PR-run timing pending at the integrated gate, after the PR opens)
**Checkpoint:** fd4c4d4
**Evidence:** conductor/tracks/20261210-ci-walltime-rust-job-split/verification/phase-1.md
