# Rust DX & Build Performance — Implementation Plan

> **Branch:** `refactor/20261130-rust-dx-build-performance`
> **Base:** `main` @ `83aa51d0d6de78ca1ccd02c1b6f11cb87846e4b7`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Baseline and Guardrails

- **Goal:** Record reproducible baseline measurements and protect behavior before changing the build graph.
- **Depends on:** none
- **Covers:** FR-1, NFR-6, NFR-8, AC-1
- **Touches:** `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-1.md`
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **P1.T1: Record environment and repository baseline** — covers: FR-1
- [x] **P1.T2: Measure target size and artifact breakdown** — covers: FR-1
- [x] **P1.T3: Measure cold/warm check, test, and full verify timings** — covers: FR-1
- [x] **P1.T4: Record no-dependency-upgrade and test-count guardrails** — covers: NFR-6

**Result:** verified
**Checkpoint:** 20e27a7
**Evidence:** conductor/tracks/20261130-rust-dx-build-performance/verification/phase-1.md

## Phase 2: Cargo Artifact Diet

- **Goal:** Reduce local and release artifact size while preserving successful desktop builds.
- **Depends on:** Phase 1
- **Covers:** FR-2, FR-3, NFR-1, NFR-5, AC-2, AC-5
- **Touches:** `src-tauri/Cargo.toml`, `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`, `src-tauri/tauri.release.json`
- **Verification:** `pnpm verify && pnpm tauri build`
- **Status:** verified

- [x] **P2.T1: Add reduced-debug dev and test profiles** — covers: FR-2
- [x] **P2.T2: Remove desktop-unneeded staticlib and cdylib crate types** — covers: FR-3
- [x] **P2.T3: Verify rlib-only with cargo build and pnpm tauri build** — covers: FR-3
- [x] **P2.T4: Document the crate-type fallback and measure the new target size** — covers: NFR-1

**Result:** verified
**Checkpoint:** befee55
**Evidence:** conductor/tracks/20261130-rust-dx-build-performance/verification/phase-2.md

## Phase 3: Core Crate and Pure Domain Extraction

- **Goal:** Create a Tauri-free `rafiq-core` crate and move the pure domain modules into it.
- **Depends on:** Phase 2
- **Covers:** FR-4, NFR-3, AC-3, AC-6
- **Touches:** `Cargo.toml`, `src-tauri/Cargo.toml`, `crates/rafiq-core/**`, `src-tauri/src/lib.rs`, `src-tauri/src/commands.rs`, `src-tauri/src/{city,daily,hijri,hijri_events,log,prayer,quran,recitation,storage}/**`
- **Verification:** `cargo test -p rafiq-core && pnpm verify`
- **Status:** verified

- [x] **P3.T1: Add workspace and rafiq-core package skeleton** — covers: FR-4
- [x] **P3.T2: Move city, prayer, and hijri modules** — covers: FR-4
- [x] **P3.T3: Move quran, recitation, daily, log, and storage modules** — covers: FR-4
- [x] **P3.T4: Update app imports and command adapters without changing command names** — covers: FR-4
- [x] **P3.T5: Prove the core dependency graph excludes Tauri** — covers: NFR-3
- [x] **P3.T6: Measure and record the core check/test loop against baseline** — covers: AC-3

**Result:** verified
**Checkpoint:** a27e8f1
**Evidence:** conductor/tracks/20261130-rust-dx-build-performance/verification/phase-3.md

## Phase 4: Core Test and Behavior Parity

- **Goal:** Prove the extraction preserves all behavior, tests, schema, and data paths.
- **Depends on:** Phase 3
- **Covers:** FR-4, NFR-4, NFR-7, AC-7, AC-12
- **Touches:** `crates/rafiq-core/**`, `src-tauri/src/**`, `src-tauri/tests/**`, `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-4.md`
- **Verification:** `pnpm verify`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** a8c2a7e
- **Evidence:** conductor/tracks/20261130-rust-dx-build-performance/verification/phase-4.md

- [x] **P4.T1: Move or adapt domain tests without reducing test count** - covers: NFR-4
- [x] **P4.T2: Verify SQLite schema and database path parity** - covers: NFR-7
- [x] **P4.T3: Verify all 34 Tauri command contracts remain unchanged** - covers: NFR-7
- [x] **P4.T4: Run the full Rust test suite and compare counts** - covers: AC-7
- [x] **P4.T5: Run frontend and E2E suites against the extracted backend** - covers: AC-12
- [x] **P4.T6: Record parity evidence and any intentional test-location moves** - covers: NFR-4

## Phase 5: Fast and Full Verification Workflow

- **Goal:** Provide fast UI and Rust loops while keeping `pnpm verify` as the complete phase gate.
- **Depends on:** Phase 4
- **Covers:** FR-5, NFR-2, AC-4, AC-8
- **Touches:** `package.json`, `scripts/**`, `conductor/workflow.md`
- **Verification:** `pnpm check:ui && pnpm check:rust && pnpm verify`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 9463577
- **Evidence:** conductor/tracks/20261130-rust-dx-build-performance/verification/phase-5.md

- [x] **P5.T1: Add check:ui and check:rust fast commands** - covers: FR-5
- [x] **P5.T2: Keep pnpm verify as the full phase gate and document command ownership** - covers: FR-5
- [x] **P5.T3: Measure the new fast loops and full verify duration** - covers: NFR-2

## Phase 6: CI Compile Consolidation

- **Goal:** Run coverage once per pull request with CI settings that avoid duplicate Rust compilation.
- **Depends on:** Phase 5
- **Covers:** FR-6, FR-7, NFR-1, AC-9
- **Touches:** `.github/workflows/ci.yml`, `.github/workflows/e2e.yml`
- **Verification:** `pnpm verify && git diff --check`
- **Status:** verified (2026-12-01, checkpoint `27b60c4`)

- [x] **P6.T1: Replace cargo test plus tarpaulin with one coverage compile** — covers: FR-6
- [x] **P6.T2: Set non-incremental and reduced-debug CI environment** — covers: FR-7
- [x] **P6.T3: Tune or bound the Rust cache strategy for the new target size** — covers: NFR-1
- [x] **P6.T4: Validate workflow syntax and preserve coverage enforcement** — covers: AC-9

## Phase 7: Documentation and Final Measurement

- **Goal:** Document the new developer workflow and prove the final targets.
- **Depends on:** Phase 6
- **Covers:** FR-8, NFR-8, AC-10, AC-11
- **Touches:** `README.md`, `CHANGELOG.md`, `conductor/tech-stack.md`, `conductor/workflow.md`, `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-7.md`
- **Verification:** `pnpm verify && pnpm build && pnpm e2e`
- **Status:** verified

- [x] **P7.T1: Document fast/full commands and the rafiq-core boundary** — covers: FR-8
- [x] **P7.T2: Document target cleanup and the 20 GiB budget** — covers: FR-8
- [x] **P7.T3: Update tech stack, workflow, README, and changelog** — covers: FR-8
- [x] **P7.T4: Run the final size and timing measurements against baseline** - covers: NFR-8
- [x] **P7.T5: Run final frontend, Rust, build, and E2E verification** - covers: AC-10

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1–F4.
- **Depends on:** Phase 7
- **Covers:** F1, F2, F3, F4
- **Touches:** `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-6.md`, `.cargo/config.toml`, `lefthook.yml`, `.github/workflows/release.yml`, `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-R1.md`
- **Verification:** `pnpm verify && git diff --check`
- **Status:** verified

- [x] **R1.T1: Remove the Phase 6 evidence blank line at EOF** — covers: F1
- [x] **R1.T2: Correct the `.cargo/config.toml` target-dir comment** — covers: F2
- [x] **R1.T3: Extend the pre-commit rustfmt hook to the workspace** — covers: F3
- [x] **R1.T4: Align the release workflow cache with the workspace root** — covers: F4

**Result:** verified
**Checkpoint:** d5e17f3
**Evidence:** conductor/tracks/20261130-rust-dx-build-performance/verification/phase-R1.md
