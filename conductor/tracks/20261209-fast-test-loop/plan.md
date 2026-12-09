# Plan: Fast inner test loop: tiered lanes and parallel e2e

## Phase 1: Profile, speed up, tier, parallelize

- **Goal:** `pnpm test` ≤ 60s with test count preserved, a documented fast
  lane, safe e2e parallelism (or measured evidence to stay serial), and all
  gates/CI green.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, AC-1, AC-2, AC-3, AC-4
- **Touches:**
  - `vite.config.ts` (test block: pool, isolate, environment)
  - `src/test/setup.ts` (setup cost reduction only)
  - `package.json` (tiered lane scripts)
  - `playwright.config.ts` (workers / fullyParallel)
  - `.github/workflows/ci.yml` / `.github/workflows/e2e.yml` (sharding or job
    wiring only if evidence warrants; required-check coverage unchanged)
  - `src/**/*.test.*`, `e2e/helpers/*.test.ts` (environment annotations /
    speed-proven harness fixes only)
  - `conductor/tech-stack.md` (lane documentation, applied by primary agent
    at doc-sync)
- **Tasks:**
  - [x] P1.T1: Profile Vitest per-file durations; identify dominant costs
    (pool startup, jsdom env, slow tests, setup imports); record baseline
    evidence (wall time, slowest files, test count). covers: FR-1, AC-1
  - [x] P1.T2: Apply evidence-backed speedups (pool/isolation config,
    per-file environments, slow-test fixes); re-measure to ≤ 60s with test
    count preserved and zero new skips. covers: FR-1, FR-4, AC-1, AC-4
  - [x] P1.T3: Add tiered fast-lane script(s) + staged-verify guidance;
    enable safe e2e parallelism/sharding (or measured serial rationale);
    full verification incl. coverage gates and timed local e2e. covers:
    FR-2, FR-3, FR-4, AC-2, AC-3, AC-4
- **Verification:** `pnpm test` (timed, before/after in evidence);
  `pnpm test:coverage`; `pnpm test:diff-coverage`; `pnpm e2e` (timed);
  `pnpm verify`; track PR CI fully green incl. e2e + native-smoke jobs.
- **Status:** verified locally (Rust leg of `pnpm verify` deferred to PR CI toolchain — local rustc 1.92 < 1.94; see verification/phase-1.md)
