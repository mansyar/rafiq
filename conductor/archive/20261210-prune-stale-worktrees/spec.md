# Prune stale worktrees and local branches — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

One evidence-gated cleanup pass over local git state: inventory every stale
worktree directory and local branch left behind by finished tower workers,
prove each one safe to delete, then remove the proven ones. This reclaims
tens of GB of disk (each dead worker worktree carries a Rust `target/` plus
`node_modules`, ~3.6 GB measured) and stops the pile from growing every cycle.

## Problem / Motivation

Every tower worker runs in its own worktree under
`C:/Users/Ansyar/.t3/worktrees/muslim-companion/`; when a track completes the
worktree directory and its local branches are left behind. At last count there
are 16 stale registered worktrees (13 detached HEAD, 3 on stale branches),
18 directories on disk (at least one unregistered orphan), and 11 stale local
branches. A measured sample dead worktree is 3.59 GB / 32,793 files, so the
pile is on the order of 50 GB and grows by one worktree per completed track.
The same proof pattern was already executed safely for one worktree in
`20261210-conductor-state-cleanup` (ancestor check, empty `git ls-remote`,
clean porcelain, `git branch -d`).

## Goals & Success Metrics

- **Goal:** every stale worktree directory and stale local branch is either
  removed with per-entry recorded proofs, or explicitly kept with the failing
  proof named.
- **Metric:** AC-1…AC-4 pass; `git worktree list` and `git branch` after the
  pass show only the main worktree/branch plus any reported keeps.

## Scope

### In Scope

- Inventory of all worktree directories under the T3 worktrees root
  (registered and unregistered), local branches, HEADs, tree cleanliness,
  and remote-branch existence.
- Removal of proven-safe stale worktrees (detached or branched) and
  replacement of the known `git worktree remove` exit-255 orphan case.
- Deletion of proven-merged stale local branches with `git branch -d`.

### Out of Scope

- The main worktree (`D:/Projects/muslim-companion`) and any live worker
  worktree (a worktree whose track is still running in the tower ledger).
- Any tracked-file change outside `conductor/**` track artifacts; no code,
  CI, or dependency changes.
- Remote branches (none expected; anything with a remote ref is kept and
  reported, never deleted remotely).
- Rewriting history or force-deleting (`git branch -D`) any branch.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Inventory every worktree directory under the T3 worktrees root — registered (`git worktree list`) and unregistered orphans — plus every local branch: path/name, HEAD sha, attached branch if any, `git status --porcelain` cleanliness, and remote-branch existence (`git ls-remote`), recorded in evidence before any deletion. | must |
| FR-2 | A stale worktree is removed only when all proofs hold and are recorded: HEAD is an ancestor of `origin/main` (`git merge-base --is-ancestor` exit 0), tree is clean, and no remote branch exists for its attached branch (detached HEADs trivially satisfy the last). Any failed proof → worktree kept and reported with the failing proof named. | must |
| FR-3 | Stale local branches are deleted only with `git branch -d` (merged-only semantics) after their worktree (if any) is removed, and only when the branch tip is an ancestor of `origin/main`; failures are kept and reported. `git branch -D` is forbidden. | must |
| FR-4 | If `git worktree remove` exits non-zero leaving an ignored-files orphan directory (known Windows behavior), the directory may be deleted with `rmdir /s /q` only after the FR-2 proofs were recorded for that entry. | must |
| FR-5 | The main worktree, any worktree belonging to a still-running tower track (per `.conductor/control-tower.json`), and any entry failing FR-2/FR-3 proofs are never touched. The committed diff stays within `conductor/**`. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | No force operations anywhere: no `branch -D`, no `worktree remove --force`, no remote deletion, no history rewrite. |
| NFR-2 | The standard local gate stays green: `pnpm verify` exits 0. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Evidence inventory lists every candidate entry (worktree dirs registered + orphan, local branches) with HEAD, cleanliness, remote existence, and the per-entry proof results; every kept entry names its failing proof. | FR-1, FR-2, FR-5 |
| AC-2 | Post-pass `git worktree list` shows only the main worktree (plus any reported keeps), the worktrees root contains no unregistered stale directories (plus reported keeps), and `git branch` shows only `main` (plus reported keeps). | FR-2, FR-3, FR-4 |
| AC-3 | Committed diff is confined to `conductor/**`; no tracked code/CI/config file changes. | FR-5 |
| AC-4 | `pnpm verify` exits 0. | NFR-2 |

## Edge Cases

- `git worktree remove` exit 255 with only ignored files (e.g. `target/`,
  `node_modules/`) left behind: FR-4 applies — proofs first, then `rmdir`.
- A branched stale worktree whose branch was never merged (HEAD not ancestor
  of `origin/main`): keep everything, report; the branch may hold the only
  copy of work — never force.
- A directory on disk with no `.git` registration and no detectable HEAD:
  treat as orphan cargo — record size/contents summary; delete only if it is
  inside the T3 worktrees root and clearly a worker checkout remnant;
  otherwise keep and report.
- Locked worktree (git metadata `locked` reason): keep and report the reason.

## Dependencies

- **Tracks:** none. Proof pattern proven by `20261210-conductor-state-cleanup`.
- **External:** local git state only; `origin/main` as the ancestor oracle.

## Open Questions & Assumptions

- **Assumption:** `conductor/roadmap.md` Now/Next/Later buckets are empty
  (checked this cycle); this is operational hygiene, not roadmap work.
- **Assumption:** All stale entries belong to tracks already merged and
  cleaned per the tower ledger (checked this cycle: all entries `cleaned`),
  so ancestor-of-`origin/main` should hold for nearly all; FR-2 decides
  per entry regardless.

## References

- `conductor/archive/20261210-conductor-state-cleanup/verification/phase-1.md` (proof pattern + exit-255 behavior)
- `.conductor/control-tower.json` (live-track check source)
- Sample measurement: `t3-801292e8-0ae095c31e8e91a4` = 3.59 GB, 32,793 files
