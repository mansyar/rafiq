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
  - [x] P1.T1: Profile the 13.87-min step (cargo compile/link vs bundling
    vs launch/migration wait) from CI logs or script timing; record baseline
    phase split in evidence. covers: FR-1, AC-1
  - [x] P1.T2: Apply evidence-backed cuts (target cache with correct key,
    smoke-isolated Cargo profile, sccache, redundant-work removal); measure
    a CI run ≤ 8 min or record the remaining bottleneck. covers: FR-2,
    FR-3, AC-2
  - [x] P1.T3: Full verification: track PR CI 12/12 green incl. evidence
    artifact, `pnpm test:native-smoke`, `pnpm verify`; confirm proof
    semantics and cache safety unchanged. covers: FR-3, AC-3, AC-4
- **Verification:** track PR CI (all jobs, job timings before/after in
  evidence); `pnpm test:native-smoke`; `pnpm verify`.
- **Status:** verified
- **Result:** Baseline split recorded (cargo compile/link 13m30s = 97% of the
  13.87-min step; bundling ~1s, launch→migration 9.2s). Smoke-only job env
  profile (opt-level 1, codegen-units 256, LTO off) + sccache cut the macOS
  job 966s → 214s warm (628s cold) on PR #47 run 48265529912; proof semantics
  and cache-safety policy unchanged; 12/12 checks green on both attempts.
- **Checkpoint:** `6691120` (phase commit; review fix `57e7b36` on top)
- **Evidence:** `verification/phase-1.md`, `verification/integrated.md`
