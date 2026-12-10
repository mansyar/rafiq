# Review — 20261210-prune-stale-worktrees

- **Track:** 20261210-prune-stale-worktrees — Prune stale worktrees and local branches
- **Type:** chore (local git-state cleanup; tracked diff confined to `conductor/**`)
- **Branch:** `chore/20261210-prune-stale-worktrees`
- **Range:** `d3ebce6be9ad3b71297a65ff6ea97fef02557712..0a0e629`
- **Date:** 2026-12-10
- **Verdict:** PASS WITH FINDINGS

## Summary

The prune's safety discipline is corroborated end-to-end (FR-1..FR-5,
NFR-1..NFR-2, AC-1..AC-4 all covered). The reviewer independently
re-derived every number from live state: 13 registered worktrees removed
(12 exit-255 → FR-4 `rmdir`, 1 full remove), 2 empty orphans removed, 9
branches deleted with `git branch -d` (no `-D`, no `--force`), T3 root now
5 dirs (3 ancestor-proof keeps + this track + 1 empty in-use keep),
9 local branches (main + this track + 7 reported keeps), kept HEADs
unchanged, tracked diff confined to `conductor/**`. One Low
documentation-precision finding (F1), fixed in the review-fix round.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| Phase gate | `pnpm verify` (primary, foreground) | PASS exit 0, 10/10 in 53.92s (run 2; 5 earlier load-sensitive flakes honestly recorded, no code changed) | verification/phase-1.md §(d) |
| Phase gate | guard inspector (`phase_guard.py`) | PASS (clean, no secrets, no outside-Touches; squashed to `d419ae9`) | verification/phase-1.md `## Primary verification` |
| Integrated | freshness reuse of phase gate (zero non-`conductor/**` changes since checkpoint `d419ae9`) | PASS | verification/integrated.md |
| Review checks | reviewer re-derived branch/worktree/diff/log state; gate not re-run (reuse) | PASS | this review |

## Requirements

| Req | Plan tasks | Evidence | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1.1, P1.T1.2 | phase-1.md proof tables (19 dirs, 18 branches); live-track check | covered |
| FR-2 | P1.T2.1 | primary literal re-verification log (`ancestor=True clean=True locked=False remoteFree=True` ×13); keeps name failing proof | covered |
| FR-3 | P1.T2.2 | `primary-prune.log`: 9 × `git branch -d` exit 0; reviewer `git branch -vv` | covered |
| FR-4 | P1.T2.1 | `primary-rmdir.log`; live T3 root (1 empty in-use dir remains, reported keep) | covered (see F1) |
| FR-5 | P1.T3.1, P1.T3.2 | diff vs base = 7 files, all `conductor/**`; main worktree untouched | covered |
| NFR-1 | P1.T2.1, P1.T2.2 | scripts/logs: no `-D`, no `--force`, no remote deletion | covered |
| NFR-2 | P1.T3.2 | primary `pnpm verify` run 2 exit 0, 10/10 in 53.92s | covered |
| AC-1–AC-4 | P1 | phase-1.md AC table; reviewer corroborated kept-branch ancestor FAILs via `git log origin/main..<branch>` | covered |

## Findings

### F1 (Low) — FR-4 enumeration miscount in phase-1 evidence

- **File:** `conductor/tracks/20261210-prune-stale-worktrees/verification/phase-1.md:81`
- **What:** The FR-4 bullet claimed "11 deleted fully" but enumerated only
  10 remnant names and then added "plus the 2 empty orphans below" — 12
  items under a claim of 11; the actual 11th remnant (`t3-9e918f85…`,
  deleted on the later retry) was omitted from the enumeration and appeared
  only in the next bullet. Summing the bullets as written gives 13 FR-4
  deletions instead of the correct 11 remnants + 2 orphans
  (`primary-rmdir.log` confirms: 10 first-pass rmdir exit 0, 2 exit-32
  keeps, 2 orphan exit 0).
- **Why:** Minor auditability friction in the track's core evidence; logs
  and live post-state already corroborate the true outcome.
- **Fix:** Rewrote the bullet to separate the passes: 10 remnants deleted
  in the first rmdir pass (named), `t3-9e918f85…` deleted on the later
  retry = 11 total, orphans separate. No state change needed.
- **Requirement:** FR-4. **Test gap:** none.
- **Disposition:** fixed in review-fix round 1 (primary-applied documentation fix).

## Plan compliance

Phase 1 has Status/Result `verified`, Checkpoint `d419ae9`, and Evidence
in plan.md; all 9 tasks `[x]`. Pass-1 ancestor/locked approximations are
disclosed in evidence and were superseded by primary literal
re-verification before any deletion. No secrets/PII in the diff.

## Out of scope

- The empty in-use dir `t3-801292e8-0ae095c31e8e91a4` (deregistered, 0
  entries, rmdir exit 32) — reported keep per FR-4 edge case; delete when
  the handle releases.
- `D:/Projects/muslim-companion/.worktrees/20261209-daily-hijri-packs` —
  outside this track's T3-root scope; untouched.
- Ancestor-FAIL kept branches/worktrees — retained per spec; unmerging
  them is a separate decision, not this track.

## Debt

None outstanding after round 1 fix. Accepted evidence limitation: five
earlier `pnpm verify` runs failed on load-sensitive flakes under
full-machine saturation (full sequence in phase-1.md §(d)); the final
foreground run passed 10/10 on the unchanged tree.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 0 | 1 (F1) | F1 in review-fix round 1 |

## Doc sync

none — this track changes local git state and conductor evidence only; no
product, tech-stack, or product-guideline content changed (pre-review sync
also `none`).
