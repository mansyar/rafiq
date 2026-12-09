# CI wall time: cut the Windows native-smoke jobs

## Overview

After the macOS track (16.1 min → 214s warm), the two Windows native-smoke
jobs are the steady-state CI ceiling. Last measured successful `main` run
(2026-12-09): **Windows native smoke (migration + IPC) 9.7 min** and
**Windows native smoke (installed package) 9.4 min**, vs Rust 3.9 min,
Linux smoke 5.0 min, Frontend 0.7 min.

Both Windows jobs run on `windows-latest` with `Swatinem/rust-cache`
configured `cache-targets: "false"` (comment: "a Windows target dir does
not fit the cache budget any better than the Linux one"), so every run
recompiles the Tauri app from a cold target directory. The build-tree job
(`pnpm native:smoke` → `scripts/native-smoke.mjs`) compiles, launches,
migrates, and drives real IPC; the installed job
(`pnpm native:smoke:installed` → `scripts/native-smoke-installed.mjs`)
additionally builds an unsigned NSIS setup, installs it outside the
workspace, and drives only the installed exe over CDP — the gate that
catches the 1.7.0 startup panic a build-tree launch hides.

## Requirements

### Functional Requirements

- **FR-1 (profile, then cut both jobs):** Profile inside the dominant step
  of each Windows job (cache restore vs compile vs bundle/install vs
  launch/IPC), then optimize. Target: **each Windows job ≤ 6 min warm**
  (cache restored from `main`) on the track PR run. Candidate levers, in
  the proven macOS order: cache restored build artifacts where the
  size/restore tradeoff measures positive, smoke-isolated Cargo profile,
  avoiding duplicate compile work. Record the measured decision for each
  lever tried, including cache size/restore time if `cache-targets` is
  flipped.
- **FR-2 (same proofs):** Both jobs keep their full proof unchanged:
  build-tree launch + seeded migration + real IPC driving, and installed
  NSIS package installed outside the workspace with only the installed exe
  driven over CDP. Evidence artifacts (`result.json`, logs, screenshots)
  still upload on failure; `pnpm test:native-smoke` self-tests pass.
- **FR-3 (release profile untouched):** The shipped release Cargo profile
  and bundle configuration are unchanged. Any faster profile is isolated
  to the smoke builds (e.g. a dedicated Cargo profile activated only by
  the smoke scripts), never a change to what ships.

### Non-Functional Requirements

- **NFR-1:** No gate weakening: neither Windows job is deleted, skipped,
  downgraded to `continue-on-error`, or reduced to a compile-only check.
  Deduplication, if any, must preserve both proofs (build-tree IPC and
  installed-layout CDP).
- **NFR-2:** Changes confined to `.github/workflows/ci.yml` (the two
  Windows jobs), `scripts/native-smoke.mjs`,
  `scripts/native-smoke-installed.mjs` (+ their self-tests), and a
  smoke-isolated Cargo profile. No product code changes.
- **NFR-3:** Track PR CI 12/12 green, including both Windows jobs, macOS
  smoke, Rust, Frontend, Accessibility, audit, and diff-coverage.

### Acceptance Criteria

- **AC-1 (FR-1):** Track PR CI shows each Windows job ≤ 6 min in the warm
  case; the step-level profile and any cold-run time are recorded in
  evidence (no warm-only cherry-picking).
- **AC-2 (FR-2):** Both smoke proofs pass end-to-end on the PR run
  (migration + IPC; installed exe over CDP) with evidence artifacts
  uploaded; `pnpm test:native-smoke` passes.
- **AC-3 (FR-3, NFR-2):** Diff touches only the FR-allowed files; shipped
  release profile and bundle config byte-identical.
- **AC-4 (NFR-1, NFR-3):** No job weakened or removed (workflow diff
  check); PR CI 12/12 green.

## Out of Scope

- macOS/Linux smoke optimization (macOS done; Linux at 5.0 min is next
  only if Windows workovershoots).
- Sharing one compiled artifact between the two Windows jobs across
  runners, unless profiling shows duplicate compile dominates AND the
  sharing mechanism preserves both proofs (FR-2/NFR-1) — decision recorded
  in evidence either way.
- Rust unit-test speed (`cargo test`) — separate candidate track.
- Releasing a new version.

## Dependencies

- None. Base `main` @ `25b77fb`. Runs in parallel with
  `20261209-coverage-expansion` — file-disjoint by construction (NFR-2).
- Baseline measurement: tower-side CI timings 2026-12-09 (Overview).
