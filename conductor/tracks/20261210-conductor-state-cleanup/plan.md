# Clean up stale conductor state — Implementation Plan

> **Branch:** `chore/20261210-conductor-state-cleanup`
> **Base:** `main` @ `3b2870dec93c47a51be8c3b1cf7db694be37ff49`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Repair conductor state

- **Goal:** Harden track archived with finalized metadata, both registry lines
  correct and resolving, stale harden refs removed under recorded proof —
  docs/refs only.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-5, AC-1, AC-2, AC-3, AC-4
- **Touches:** `conductor/archive/20261209-harden-pack-fallbacks/**`, `conductor/tracks/20261209-harden-pack-fallbacks/**`, `conductor/tracks.md`, `conductor/tracks/20261210-conductor-state-cleanup/**`
- **Verification:** `pnpm verify`
- **Status:** pending

- [ ] **P1.T1: Archive harden-pack-fallbacks and finalize metadata** — covers: FR-1, FR-2
  - [ ] **P1.T1.1: Move the track folder** — `git mv` `conductor/tracks/20261209-harden-pack-fallbacks` to `conductor/archive/20261209-harden-pack-fallbacks`, all artifacts intact
  - [ ] **P1.T1.2: Finalize archived metadata** — set status/archived_at/archive_path per FR-2, mirroring sibling archived metadata schema; retain pr_url, progress, review fields
- [ ] **P1.T2: Repair registry lines** — covers: FR-3
  - [ ] **P1.T2.1: Harden line** — mark `[x]`, link `./archive/20261209-harden-pack-fallbacks/index.md`
  - [ ] **P1.T2.2: E2E line and link check** — link `./archive/20261209-e2e-ci-walltime/index.md`; `Test-Path` both targets
- [ ] **P1.T3: Remove stale harden refs under proof** — covers: FR-4
  - [ ] **P1.T3.1: Proofs** — per branch: tip ancestor of `origin/main` and no remote branch; per worktree: clean status. Record results in evidence
  - [ ] **P1.T3.2: Deletions** — remove worktree `t3-0d58ff67-2a7b41887659e1ce` (if clean), then delete both branches (only items whose P1.T3.1 proof passed; skip + report the rest)
  - [ ] **P1.T3.3: Inventory** — list remaining stale worktrees/branches from `git worktree list` / `git branch -a` into evidence; delete nothing else

<!--
The primary appends after acceptance:
**Result:** verified
**Checkpoint:** <short-sha>
**Evidence:** conductor/tracks/20261210-conductor-state-cleanup/verification/phase-1.md
-->
