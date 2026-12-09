# Plan: CI wall time: cut the macOS native-smoke job

## Phase 1: Profile, optimize, verify the macOS smoke job

- **Goal:** `native-smoke-macos` job ≤ 8 min (from 16.1 min) with the
  packaged launch + migration + SIGTERM proof intact and all CI green.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, AC-1, AC-2, AC-3, AC-4
- **Touches:**
  - `.github/workflows/ci.yml` (`native-smoke-macos` job only)
  - `scripts/native-smoke-macos.mjs`
  - `scripts/native/macos.test.mjs`, `scripts/native-smoke.test.mjs`
    (self-tests if script behavior changes)
  - `src-tauri/Cargo.toml` (`[profile]` sections only, isolated to smoke
    build; shipped release profile unchanged unless evidence-justified)
  - `conductor/tech-stack.md` (CI timing note, applied by primary agent at
    doc-sync)
- **Tasks:**
  - [ ] P1.T1: Profile the 13.87-min step (cargo compile/link vs bundling
    vs launch/migration wait) from CI logs or script timing; record baseline
    phase split in evidence. covers: FR-1, AC-1
  - [ ] P1.T2: Apply evidence-backed cuts (target cache with correct key,
    smoke-isolated Cargo profile, sccache, redundant-work removal); measure
    a CI run ≤ 8 min or record the remaining bottleneck. covers: FR-2,
    FR-3, AC-2
  - [ ] P1.T3: Full verification: track PR CI 12/12 green incl. evidence
    artifact, `pnpm test:native-smoke`, `pnpm verify`; confirm proof
    semantics and cache safety unchanged. covers: FR-3, AC-3, AC-4
- **Verification:** track PR CI (all jobs, job timings before/after in
  evidence); `pnpm test:native-smoke`; `pnpm verify`.
- **Status:** pending
