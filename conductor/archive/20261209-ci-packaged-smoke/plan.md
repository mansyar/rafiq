# Plan: Add installed-layout packaged smoke to the PR gate

## Phase 1: Installed-layout harness, CI wiring, red/green proof

- **Goal:** A required Windows PR-gate job installs the unsigned package
  outside the workspace, launches it isolated, and asserts clean startup —
  proven red on the 1.7.0 defect class and green on current code.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, AC-1, AC-2, AC-3, AC-4
- **Touches:**
  - new/extended smoke harness under `scripts/` (e.g.
    `scripts/native-smoke-installed*.mjs`, reusing
    `scripts/native-smoke.mjs` CDP assertions where practical;
    `pnpm` script entry)
  - `.github/workflows/ci.yml` (new required job; cache reuse mirroring
    sibling native-smoke jobs)
  - harness unit tests under `scripts/` (`test:native-smoke` suite) for
    any refactored shared code
- **Tasks:**
  - [x] P1.T1: Build the installed-layout harness: unsigned package →
    silent install to prefix outside the repo → launch installed exe with
    isolated app-data → assert alive/responsive window + Quran reachable;
    capture stdout/stderr on failure. covers: FR-1, FR-4
  - [x] P1.T2: Wire the harness as a required Windows job in the PR gate
    (`ci.yml`), with artifact upload on failure; assess macOS/Linux
    installed-layout equivalents and either include or record deferral
    rationale in evidence. covers: FR-2
  - [x] P1.T3: Red/green proof: run harness green on current code; in a
    scratch worktree temporarily revert the Quran cfg-gate (PR #41) and
    show the harness goes red with the startup panic; record both runs in
    evidence (revert never committed). covers: FR-3
- **Verification:** `pnpm verify`; new CI job green on the track PR;
  evidence contains red + green installed-layout runs with the install
  prefix demonstrably outside the workspace.
- **Status:** pending
