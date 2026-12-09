# Plan: CI wall time: cut the Windows native-smoke jobs

## Phase 1: Profile, optimize, verify

- **Goal:** both Windows native-smoke jobs ≤ 6 min warm on the track PR,
  with migration+IPC and installed-NSIS proofs unchanged and the shipped
  release profile untouched.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, AC-1, AC-2, AC-3, AC-4
- **Touches:**
  - `.github/workflows/ci.yml` (Windows jobs only)
  - `scripts/native-smoke.mjs`, `scripts/native-smoke-installed.mjs`
  - `scripts/native-smoke.test.mjs`, `scripts/native-smoke-installed.test.mjs`
  - `src-tauri/Cargo.toml` (smoke-isolated profile only)
- **Tasks:**
  - [x] P1.T1: Step-level profile of both jobs on a PR run: cache restore
    vs compile vs NSIS bundle/install vs launch/IPC timings, cold vs warm;
    record the dominant cost and the lever decision for each candidate
    (target caching, smoke profile, dedupe). covers: FR-1, AC-1
  - [x] P1.T2: Optimize both jobs per profile evidence (cache/profile
    changes confined to the Touches list); keep both proofs, evidence
    uploads, and self-tests intact. covers: FR-1, FR-2, FR-3, AC-1, AC-2,
    AC-3
  - [x] P1.T3: Verify on the track PR: both Windows jobs ≤ 6 min warm
    (cold time recorded), full proofs green, PR CI 12/12, release profile
    diff-clean. covers: FR-2, AC-2, AC-3, AC-4
- **Verification:** track PR CI job durations (Windows jobs warm);
  `pnpm test:native-smoke`; workflow/Cargo diff review vs FR-3/NFR-2.
- **Status:** in_progress
