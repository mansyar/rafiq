# Integrated Verification — 20261210-prune-stale-worktrees

- **Track:** `20261210-prune-stale-worktrees` — Prune stale worktrees and local branches
- **Branch:** `chore/20261210-prune-stale-worktrees`
- **Head (before this file):** `c5137d2`
- **Date:** 2026-12-10
- **Result:** PASS

## Method — freshness reuse (skill §5.1)

The final (only) phase's primary verification already passed on the exact
same code tree: `git diff --name-only d419ae9..HEAD -- . ':!conductor'` is
empty (the only changes since phase checkpoint `d419ae9` are this track's
`plan.md`, `metadata.json`, and `verification/phase-1.md` state edits). All
configured layers were therefore reused from the phase gate rather than
re-run; no product code exists in this track's diff (`conductor/**` only).

## Commands (reused from Phase 1 primary verification, checkpoint `d419ae9`)

Source: `conductor/tracks/20261210-prune-stale-worktrees/verification/phase-1.md`
(§(d) table + `## Primary verification`), logs `pnpm-verify-primary.log` /
`pnpm-verify-primary2.log` in the run directory.

| Command | Exit | Summary |
| --- | --- | --- |
| `pnpm verify` (primary run 2) | 0 | 10/10 steps passed in 53.92s — static (`check:versions`, `check:ui`, `check:rust`), unit (`test` 733/733, `cargo test --workspace`), packs, audit, diff-coverage, native-smoke, schema-compat |
| `cargo test -p rafiq-core exporting_ten_thousand` (isolated) | 0 | Load-sensitive timing test implicated in earlier flakes passed isolated in 0.31s |

### Flake record (honest history, no code changed by this track)

Five earlier `pnpm verify` attempts exited 1 under full-machine saturation
with the two verify lanes running concurrently — each time a different
load-sensitive step (15 Vitest worker-start timeouts; one flaky focus
assertion at 732/733; the cargo timing test at 2.01s and 1.92s vs its 1s
budget at 9/10 steps). The timing test passes isolated in 0.31s, and the
final foreground run passed 10/10. Full sequence is recorded in
`verification/phase-1.md` §(d).

## Scope confirmation

- Track diff vs base `d3ebce6` is confined to `conductor/**` (track setup,
  phase evidence, plan/metadata state). The pruned worktrees/branches are
  local git state, not tracked files (spec FR-5 / AC-3).
- Post-state (AC-2): registered worktrees = `main` + 3 ancestor-proof keeps
  + this track; T3 root additionally holds 1 empty deregistered in-use dir
  (`t3-801292e8…`, rmdir exit 32, reported keep); local branches = `main` +
  this track + 7 reported keeps. Full tables in `verification/phase-1.md`.
