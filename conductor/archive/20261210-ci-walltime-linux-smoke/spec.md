# Track: CI wall time: fast-build profile for the Linux native smoke job

- **Track ID:** `20261210-ci-walltime-linux-smoke`
- **Type:** chore
- **Priority:** medium
- **Status:** new

## Overview

The Linux native smoke job (`native-smoke-linux` in `.github/workflows/ci.yml`) is
the slowest job in CI and therefore sets the PR wall-clock ceiling: on the latest
`main` run (48313415119, merge of PR #51 @ `2ac598c`) it took **6.97m**, of which
the "Build, drive WebDriver and verify persistence" step alone is **5.57m** (the
apt WebKitGTK/WebDriver install is another 0.78m). It is also the only smoke job
still building with the full release profile: the two Windows smoke jobs set
`CARGO_PROFILE_RELEASE_OPT_LEVEL: "0"` with `CODEGEN_UNITS: "256"`, `LTO: "false"`,
`SPLIT_DEBUGINFO: "off"` (ci.yml:198-201, 252-255), and the macOS job sets
opt-level `1` with codegen-units 256 and LTO off (ci.yml:303-306). Those overrides
are scoped to the smoke jobs only — provenance: archived tracks
`20261209-ci-walltime-windows-smoke` and `20261209-ci-walltime-macos-smoke`.

This track mirrors the Windows override set onto the Linux job. The shipped
release build is unaffected: `release.yml` carries no `CARGO_PROFILE_*` env, so
scoped job env in `ci.yml` cannot leak into release artifacts.

## Goals

- Linux native smoke job wall time ≤ **3m30s** (from 6.97m) on the PR run.
- Identical functional coverage: all 15 WebDriver checks pass and the same
  evidence artifact is produced.
- Shipped release profile provably untouched (zero diff outside the Linux job env).

## Scope

### In scope

- Add the `CARGO_PROFILE_RELEASE_*` override set (Windows parity) to the Linux
  native smoke job env in `.github/workflows/ci.yml`.
- Baseline-vs-after step timing evidence from GitHub Actions (`gh api` step
  durations for the Linux job, before on `main` and after on the PR).
- Conductor artifacts for this track.

### Out of scope

- Any change to `scripts/native-smoke-linux.mjs` logic (binary path contract
  `src-tauri/target/release/rafiq` is unaffected by `CARGO_PROFILE_*` env).
- Any change to other CI jobs (Windows/macOS smokes, Rust, frontend, a11y, audit),
  `release.yml`, or `src-tauri/Cargo.toml` `[profile.release]`.
- sccache or cache-strategy changes for Linux; dependency bumps.

## Requirements

### Functional Requirements

- **FR-1 (Baseline first):** Record pre-change Linux job and step durations from
  the latest completed `main` CI run (job + per-step timing via `gh api`), before
  editing `ci.yml`. Reference values from run 48313415119: job 6.97m,
  build+drive step 5.57m, apt install 0.78m.
- **FR-2 (Apply overrides):** Add to the Linux native smoke job env in `ci.yml`,
  mirroring the Windows smoke jobs exactly:
  `CARGO_PROFILE_RELEASE_OPT_LEVEL: "0"`, `CARGO_PROFILE_RELEASE_CODEGEN_UNITS: "256"`,
  `CARGO_PROFILE_RELEASE_LTO: "false"`, `CARGO_PROFILE_RELEASE_SPLIT_DEBUGINFO: "off"`.
- **FR-3 (Parity + timing):** On the PR run, the Linux job passes all 15
  WebDriver checks, uploads the same evidence artifact, and completes in
  ≤ 3m30s job wall time. Step durations are pulled via `gh api` as evidence.
- **FR-4 (Shipped profile untouched):** The diff is confined to the Linux job env
  block in `ci.yml` plus conductor artifacts. `release.yml` and
  `src-tauri/Cargo.toml` show zero diff (asserted via `git diff --name-only`).

### Non-Functional Requirements

- **NFR-1 (Surgical scope):** No script logic changes, no other job changes, no
  threshold/check removals. The 15-check battery and evidence set are unchanged.
- **NFR-2 (Profile-dir contract):** `CARGO_PROFILE_RELEASE_*` env does not rename
  the Cargo profile directory; the smoke script keeps resolving
  `target/release/rafiq` unchanged.

### Acceptance Criteria

- **AC-1** (FR-2, FR-4): `git diff` shows only the Linux job env additions in
  `ci.yml` (plus conductor artifacts); `release.yml` / `Cargo.toml` untouched.
- **AC-2** (FR-3): PR CI Linux native smoke job is green with all 15 checks
  passing and evidence artifact uploaded.
- **AC-3** (FR-3): PR-run Linux job duration ≤ 3m30s, with before/after step
  durations recorded (baseline per FR-1).
- **AC-4** (FR-1, FR-4): Native smoke self-tests (the CI "Native smoke
  self-tests" step command for Linux, `scripts/native/linux.test.mjs`) pass
  locally, and `pnpm check:ui` stays clean (no TS touched, but gates the diff).

(AC-1 → FR-2/FR-4, AC-2 → FR-3, AC-3 → FR-3, AC-4 → FR-1/FR-4.)

## Edge Cases & Failure Modes

- **opt-level 0 runtime slowdown:** the driven binary runs slower under
  opt-level 0, lengthening the drive portion of the step. Windows precedent
  shows a large net win anyway. If the PR run instead shows WebDriver timeouts
  or the drive portion ballooning, that is a hard stop: record evidence and
  escalate (opt-level 1 macOS-style fallback would be a spec amendment, not a
  silent change).
- **Runner variance:** single-run durations vary (Linux job read 5m43s on run
  48304275945 vs 6.97m on 48313415119 pre-change). AC-3 is judged on the PR run;
  a marginal miss (3m30s–4m00s) with a clearly dominant build-step reduction is
  recorded with the numbers, not hidden.
- **`SPLIT_DEBUGINFO: "off"` on Linux:** valid Cargo value; Windows job already
  ships it. If Cargo rejects it on the Linux toolchain, the PR run fails at
  build and the step log is the evidence — escalate, do not improvise.
- **Cache interplay:** rust-cache restores `target/`; profile env changes do not
  invalidate the binary path, but the first PR run may partially rebuild. Timing
  evidence should note cold/warm cache state from the step log.

## Dependencies

- None. Precedent tracks `20261209-ci-walltime-windows-smoke` and
  `20261209-ci-walltime-macos-smoke` are complete and merged.

## Open Questions & Assumptions

- Assumption: job-level `env:` placement mirrors the Windows/macOS jobs
  (ci.yml:198-201 et al.) and is the established pattern in this repo.
- Assumption: the Linux job cannot be run locally on the Windows dev host; PR CI
  is the confirming evidence (same posture as the macOS track).

## References

- `.github/workflows/ci.yml` — Linux job `native-smoke-linux`; Windows override
  sets at lines 198-201 and 252-255; macOS at 303-306.
- `.github/workflows/release.yml` — no `CARGO_PROFILE_*` env (shipped profile).
- `scripts/native-smoke-linux.mjs` — `pnpm tauri build --no-bundle`, binary
  `src-tauri/target/release/rafiq`, 15 `CHECK_IDS`.
- `scripts/native/linux.test.mjs` — Linux smoke self-tests.
- GitHub run 48313415119 job 148336309017 — baseline step durations (FR-1).
