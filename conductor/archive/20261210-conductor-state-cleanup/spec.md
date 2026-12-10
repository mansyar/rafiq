# Clean up stale conductor state — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Documentation- and refs-only repair that brings conductor state back in line
with reality: archive the merged-but-unarchived `20261209-harden-pack-fallbacks`
track, fix two stale registry lines, and remove that track's stale local
branches and worktree under recorded safety proofs. Zero code changes.

## Problem / Motivation

`20261209-harden-pack-fallbacks` merged via PR #42 on 2026-12-09 but was never
archived: its folder still sits under `conductor/tracks/`, `metadata.json`
still says `in_progress` (with all phases/tasks done and `pr_url` set), and the
registry line is still `[~]`. The `20261209-e2e-ci-walltime` registry line links
`./tracks/20261209-e2e-ci-walltime/index.md` although the track lives under
`conductor/archive/`, so the link is broken. Two local branches
(`bugfix/20261209-harden-pack-fallbacks`, `t3/harden-pack-fallbacks`) and its
worktree (`t3-0d58ff67-2a7b41887659e1ce`) linger; 15 worktrees are registered
in total. Status surfaces therefore misreport a finished track as in-progress,
and stale refs accumulate until live work can no longer be told from dead.

## Goals & Success Metrics

- **Goal:** Archived harden track with finalized metadata, correct and
  resolving registry lines, stale harden refs removed under proof.
- **Metric:** AC-1…AC-4 checks pass; `verification/phase-1.md` records the
  ancestor/clean proofs (or explicit skip reasons) for every deletion.

## Scope

### In Scope

- Move `conductor/tracks/20261209-harden-pack-fallbacks/` to
  `conductor/archive/20261209-harden-pack-fallbacks/` and finalize its
  `metadata.json`.
- Repair the two stale lines in `conductor/tracks.md`.
- Delete the two stale harden branches and remove its worktree, each under
  recorded proof.
- Inventory the remaining stale worktrees/branches in evidence (no deletion).

### Out of Scope

- Deleting or pruning any other track's branches or worktrees.
- Any change under `src/`, `src-tauri/`, `scripts/`, `package.json`, or
  `.github/`.
- History rewrites or force operations of any kind.
- Editing other tracks' folders or archived metadata.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | `20261209-harden-pack-fallbacks` is moved from `conductor/tracks/` to `conductor/archive/20261209-harden-pack-fallbacks/` with all artifacts (spec, plan, review, index, metadata) intact; the source folder no longer exists. | must |
| FR-2 | Archived `metadata.json` shows `status: complete`, a set `archived_at`, `archive_path: conductor/archive/20261209-harden-pack-fallbacks`, and retains `pr_url` (PR #42), progress, and review fields; schema mirrors sibling archived tracks (e.g. `20261210-parallel-verify-lanes`). | must |
| FR-3 | Registry: the harden line is `[x]` linking `./archive/20261209-harden-pack-fallbacks/index.md`; the e2e line links `./archive/20261209-e2e-ci-walltime/index.md`; both targets exist on disk. | must |
| FR-4 | Local branches `bugfix/20261209-harden-pack-fallbacks` and `t3/harden-pack-fallbacks` are deleted and worktree `t3-0d58ff67-2a7b41887659e1ce` is removed, each deletion preceded by recorded proof (tip is an ancestor of `origin/main`, no remote branch exists, worktree is clean). If a proof fails, that item is skipped and reported; nothing is deleted for it. | must |
| FR-5 | The track diff is confined to `conductor/**` plus the ref deletions in FR-4; `src/`, `src-tauri/`, `scripts/`, `package.json`, and `.github/` are untouched. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | No history rewrite and no force operations; normal commits on the track branch only. |
| NFR-2 | Deletion safety: a ref or worktree is never removed while it holds unique or uncommitted work; the proof is recorded in evidence before removal. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Archive folder exists with spec, plan, review, index, and metadata; `conductor/tracks/20261209-harden-pack-fallbacks/` is absent; metadata fields match FR-2. | FR-1, FR-2 |
| AC-2 | Both registry links resolve to existing `index.md` files and the harden line is marked `[x]`. | FR-3 |
| AC-3 | `git branch -a` shows no harden branches and `git worktree list` shows no `t3-0d58ff67…` entry; evidence records the ancestor/clean/remote-absence proofs or explicit skip reasons. | FR-4 |
| AC-4 | `git diff --stat <base>..HEAD` lists only paths under `conductor/**`. | FR-5 |

## Edge Cases

- Worktree dirty or branch tip not an ancestor of `origin/main`: skip that
  deletion, record the reason in evidence and `pr.md`, continue the rest.
- Branch checked out in the stale worktree: remove the worktree before
  deleting its branch (order matters).
- Archived-metadata schema drift: mirror the nearest sibling archived track
  (`20261210-parallel-verify-lanes`) field-for-field.
- Registry link typo: verify both link targets exist with `Test-Path` before
  committing.

## Dependencies

- **Tracks:** none. `20261209-harden-pack-fallbacks` already merged (PR #42);
  its merged state is re-verified in P1.T3 before any deletion.
- **External:** none.

## Open Questions & Assumptions

- **Assumption:** `conductor/product.md` has no Open Questions/Assumptions
  section (searched); nothing there bears on this chore.
- **Assumption:** The other ~13 stale worktrees/branches are deliberately out
  of scope — inventoried in evidence for a possible future cleanup track, not
  deleted blind by this one.
- **Assumption:** The stale harden refs are local-only (remotes already gone);
  the worker re-verifies remote absence before deleting.

## References

- PR #42 (merge of `20261209-harden-pack-fallbacks`)
- `conductor/tracks.md` lines for harden-pack-fallbacks and e2e-ci-walltime
- `conductor/tracks/20261209-harden-pack-fallbacks/metadata.json`
