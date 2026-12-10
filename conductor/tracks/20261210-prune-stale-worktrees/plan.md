# Prune stale worktrees and local branches — Implementation Plan

> **Branch:** `chore/20261210-prune-stale-worktrees`
> **Base:** `main` @ `d3ebce6be9ad3b71297a65ff6ea97fef02557712`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Inventory, prove, and prune

- **Goal:** every stale worktree directory and local branch removed under recorded proofs, or kept with the failing proof named.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-5, AC-1, AC-2, AC-3, AC-4
- **Touches:** `conductor/tracks/20261210-prune-stale-worktrees/**` only (deletions are local git state, not tracked files), plus local worktree/branch state under `C:/Users/Ansyar/.t3/worktrees/muslim-companion/`
- **Verification:** `pnpm verify`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** d419ae9
- **Evidence:** conductor/tracks/20261210-prune-stale-worktrees/verification/phase-1.md

- [x] **P1.T1: Inventory and proofs** — covers: FR-1, FR-2 (proof side)
  - [x] **P1.T1.1: Full inventory** — registered worktrees, on-disk dirs (incl. orphans), local branches; per entry: HEAD, cleanliness, remote existence, live-track check against `.conductor/control-tower.json`
  - [x] **P1.T1.2: Ancestor proofs** — `git merge-base --is-ancestor <head> origin/main` per entry; record pass/fail table in evidence before any deletion
- [x] **P1.T2: Remove proven entries** — covers: FR-2, FR-3, FR-4
  - [x] **P1.T2.1: Worktree removal** — `git worktree remove` per proven entry; exit-255 orphans handled per FR-4 (`rmdir /s /q` only after proofs recorded)
  - [x] **P1.T2.2: Branch deletion** — `git branch -d` per proven stale branch; no `-D`, no remote deletions; failures kept + reported
- [x] **P1.T3: Post-state verification** — covers: FR-5, AC-1, AC-2, AC-3, AC-4
  - [x] **P1.T3.1: Post-state snapshot** — `git worktree list`, worktrees-root listing, `git branch`: only `main` (+ reported keeps with failing proofs)
  - [x] **P1.T3.2: Gate + diff scope** — `pnpm verify` exit 0; committed diff confined to `conductor/**`

<!--
The primary appends after acceptance:
**Result:** verified
**Checkpoint:** <short-sha>
**Evidence:** conductor/tracks/20261210-prune-stale-worktrees/verification/phase-1.md
-->
