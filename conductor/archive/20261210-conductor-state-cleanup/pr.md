Clean stale conductor state: archive merged harden-pack-fallbacks track, fix registry links, delete stale local refs

## Summary

- Archive the already-merged `20261209-harden-pack-fallbacks` track from `conductor/tracks/` to `conductor/archive/` via `git mv`; finalize its metadata (`status: complete`, `archived_at`, `archive_path`; `pr_url` #42 and review verdict retained).
- Fix two stale `conductor/tracks.md` registry lines: harden now `[x]` linking `./archive/20261209-harden-pack-fallbacks/index.md`; e2e-ci-walltime now links `./archive/20261209-e2e-ci-walltime/index.md`.
- Delete stale local branches `bugfix/20261209-harden-pack-fallbacks` and `t3/harden-pack-fallbacks` and remove the harden worktree, only after recorded proofs (both tips ancestors of `origin/main`, no remotes, clean status).
- Inventory remaining stale conductor refs (branch names in historical docs, stale worktree path strings) without deleting them, per spec FR-5.

Conductor track: `20261210-conductor-state-cleanup` (spec `conductor/tracks/20261210-conductor-state-cleanup/spec.md`, plan phase 1).

## Verification

- `pnpm verify` exit 0 (10/10) at phase gate, integrated verification, and review-fix round.
- Review: PASS WITH FINDINGS (2 Low documentation-precision findings F1/F2, both fixed).
- Diff confined to `conductor/**`; no product code changed.

## Notes

- The harden worktree's ignored-files orphan directory was removed with `rmdir /s /q` after the recorded proofs (`git worktree remove` exited 255, `Directory not empty`); see `verification/phase-1.md` Deviations and review finding F1.
