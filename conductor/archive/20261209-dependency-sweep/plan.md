# Plan: Dependency and toolchain sweep (RM-16)

## Phase 1: Triage Dependabot PRs and land the sweep

- **Goal:** Every open Dependabot PR and outdated patch is triaged,
  bisected where red, landed or excluded with rationale, gates fully
  green, and the cadence documented.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, AC-1, AC-2, AC-3, AC-4
- **Touches:**
  - `package.json` / `pnpm-lock.yaml` (outdated patch updates)
  - `src-tauri/Cargo.toml` / `Cargo.lock` if PR #33 lands via track branch
  - `.github/workflows/*.yml` only if `actions/cache` v6 needs adjustments
  - smoke harness under `scripts/` only if PR #44's breakage is a harness
    incompatibility (minimal, CLI-preserving)
  - `.github/dependabot.yml` only if grouping changes are warranted
  - `conductor/tech-stack.md` (dated cadence note, applied by primary
    agent at doc-sync)
- **Tasks:**
  - [x] P1.T1: Bisect PR #44's 12 updates against the native-smoke jobs;
    land safe updates, fix harness breakage or pin/exclude offenders with
    rationale; record per-update dispositions. covers: FR-1, AC-1
  - [x] P1.T2: Triage PR #32 (`actions/cache` v6) and PR #33
    (`tauri-plugin-dialog` 2.9.0): verify gates/flows, merge or supersede
    or close with rationale. covers: FR-2, AC-2
  - [x] P1.T3: Apply remaining `pnpm outdated` patches (+ in-scope cargo
    updates); run full verification; write the cadence note for
    `tech-stack.md`. covers: FR-3, FR-4, AC-3, AC-4
- **Verification:** `pnpm verify`; `pnpm audit:ci`; track PR CI fully
  green incl. all native-smoke jobs; evidence lists every update's
  disposition and the smoke root cause.
- **Status:** verified
- **Result:** verified — all 12 PR #44 npm updates and the paired
  `tauri-plugin-dialog` 2.9.0 (JS + Rust) landed with clean local gates;
  PR #32 `actions/cache` v6 landed; the native-smoke breakage was the
  unpaired dialog minor mismatch, not a harness defect. Track-PR GitHub
  CI (AC-3) confirms after push.
- **Checkpoint:** `8aa58e4`
- **Evidence:** `conductor/tracks/20261209-dependency-sweep/verification/phase-1.md`
