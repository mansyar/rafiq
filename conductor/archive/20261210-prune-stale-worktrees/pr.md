## Summary

Prunes stale local worktrees and branches left behind by merged Conductor tracks. Every candidate was inventoried and proven (ancestor of `origin/main`, clean tree, no remote ref, not live) before removal: 13 registered worktrees and 2 empty orphan dirs deleted, 9 local branches deleted with `git branch -d`. Everything unproven remains and is named in the evidence with its failing proof.

## Track

- **ID:** `20261210-prune-stale-worktrees`
- **Type:** chore
- **Spec:** [`conductor/archive/20261210-prune-stale-worktrees/spec.md`](conductor/archive/20261210-prune-stale-worktrees/spec.md)
- **Plan:** [`conductor/archive/20261210-prune-stale-worktrees/plan.md`](conductor/archive/20261210-prune-stale-worktrees/plan.md)
- **Review:** [`conductor/archive/20261210-prune-stale-worktrees/review.md`](conductor/archive/20261210-prune-stale-worktrees/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Inventory, prove, and prune | Inventory every stale worktree/branch, remove only proof-passing entries, verify post-state and diff scope | verified | `d419ae9` | Pass-1 ancestor approximation superseded by primary literal `merge-base` re-verification before any deletion; 12 `git worktree remove` exit-255 remnants handled per FR-4; 1 empty in-use dir remains as reported keep |

## Requirements

- [x] `FR-1` — full inventory (19 dirs, 18 branches) recorded before any deletion (test: `conductor/archive/20261210-prune-stale-worktrees/verification/phase-1.md`)
- [x] `FR-2` — worktrees removed only where ancestor + clean + no-remote-ref proofs all pass
- [x] `FR-3` — branches deleted only with `git branch -d` after worktree removal, tip ancestor of `origin/main`
- [x] `FR-4` — orphan/remnant dirs removed only after proofs (`rmdir /s /q`); in-use empty dir reported as keep
- [x] `FR-5` — main worktree and live worker worktrees untouched; tracked diff confined to `conductor/**`
- [x] `NFR-1` — no force operations anywhere (`-D`/`--force` never used for deletions)
- [x] `NFR-2` — `pnpm verify` exit 0
- [x] `AC-1` — evidence lists every candidate with HEAD/cleanliness/remote/proofs; keeps name the failing proof
- [x] `AC-2` — post-state verified: only `main` + reported keeps remain
- [x] `AC-3` — committed diff confined to `conductor/**`
- [x] `AC-4` — `pnpm verify` exit 0

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| gate | `pnpm verify` (primary run 2) | pass — exit 0, 10/10 steps in 53.92s | `conductor/archive/20261210-prune-stale-worktrees/verification/phase-1.md` |
| integrated (reuse) | `pnpm verify` at checkpoint `d419ae9`; zero non-`conductor/**` changes since | pass | `conductor/archive/20261210-prune-stale-worktrees/verification/integrated.md` |
| review | independent re-derivation of branch/worktree/diff state by `conductor-reviewer` | PASS WITH FINDINGS (1 Low, fixed) | `conductor/archive/20261210-prune-stale-worktrees/review.md` |

Earlier `pnpm verify` attempts (5) failed on load-sensitive flakes under full-machine saturation with concurrent lanes — different step each time, no code changed by this track; the timing test passes isolated in 0.31s. Full sequence recorded in `phase-1.md` §(d).

## Review

- **Verdict:** `PASS WITH FINDINGS`
- **Rounds:** 1
- **Fixed:** 1 finding (F1, Low — FR-4 enumeration wording in phase-1 evidence)
- **Accepted/deferred:** 0

## Deviations and risks

- Phase execution split: removals were primary-run after literal re-verification (the phase agent's shell permissions do not include `git worktree`/`merge-base`); pass-1 approximations disclosed in evidence. No safety impact — deletions only after proofs passed.
- `t3-801292e8-0ae095c31e8e91a4` remains as an empty, deregistered directory (`rmdir` exit 32, in-use handle) — reported keep per spec FR-4 edge case; contents already deleted, nothing to lose.
- Kept ancestor-FAIL branches/worktrees hold commits not on `origin/main`; retaining them is per spec (unmerging is a separate decision).

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

Local worktree/branch deletions are not tracked-file changes and are not restored by a revert; deleted branches' tips were ancestors of `origin/main`, so no commits are lost. The one empty in-use directory can be removed with `rmdir /s /q` once its handle releases.
