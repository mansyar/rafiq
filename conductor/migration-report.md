# Conductor Migration Report

- **Date:** 2026-11-06
- **From:** Conductor 1.x
- **To:** Conductor 2.0
- **Mode:** Upgrade in place

## Context

- **Preserved:** `product.md`, `tech-stack.md`, `product-guidelines.md`,
  `code_styleguides/`
- **Regenerated:** `workflow.md` with Workflow Config and Verification Strategy
  (project-specific commands, 80% new-code coverage gate, static + unit per
  phase, PR policy)
- **Index:** merged in place; `<!-- conductor-version: 2 -->` marker and
  Capabilities added
- **Scaffolding:** `tracks.md` kept; `.conductor/` added to `.gitignore`;
  `conductor/tracks/` present
- **Agents:** installed (`conductor-phase`, `conductor-reviewer`) with project
  command allowlists
- **Pre-migration backup:** `.conductor/backups/conductor-v1-20261106-225355/`

## Tracks

| Track | Status | Missing metadata | Plan v2 | Spec v2 | Recommended action |
| --- | --- | --- | --- | --- | --- |
| `quran-bookmarks-notes_20260825` | `new` (reset) | branch, base_branch, base_sha, progress, review_verdict, doc_sync (all filled by this migration) | no | yes | Recreate with `conductor-new-track` using the existing `spec.md` as the import source, then archive this folder. |

### Track notes

- The track was reset to its initialized state at the user's request. The
  in-flight Phase 1 work (Rust backend, migration 4, plan/metadata edits) was
  discarded after being backed up to
  `.conductor/backups/track-reset-20261106-225338/`
  (`uncommitted.patch`, `quran_notes.rs.bak`).
- `plan.md` is legacy v1: phases have no stable task IDs, no `Touches`/contract
  blocks, and no verification evidence paths. `spec.md` is v2-quality and can be
  imported as-is.
- `conductor/tracks/prayer-log-history_20260825/` is an empty leftover directory;
  the registry already points at `conductor/archive/prayer-log-history_20260825/`.
  It is untracked and safe to remove whenever convenient.
- No `.conductor/worktrees/` directory exists.

## Open Questions & Assumptions

- **Quran text licensing contradiction.** `product.md` states the Arabic Quran
  text is public domain, while `src-tauri/assets/quran/ATTRIBUTION.md` credits
  Tanzil (CC BY 3.0 / Tanzil terms of use, attribution required). The attribution
  file is the safer source of truth; `product.md` should be corrected.
- **Recitation redistribution terms.** `product.md` records "commercial bundling
  allowed", while `tech-stack.md` records "free non-commercial redistribution,
  commercial with attribution" from alquran.cloud. Verify before any paid or
  bundled distribution.
- **Root `ATTRIBUTION.md` is missing** even though `product.md` references it;
  attribution currently lives only under `src-tauri/assets/` and
  `src/assets/audio/`.

## Limits

- Legacy tracks are blocked by `conductor-implement`, `conductor-review`, and
  phase revert until they are recreated or manually repaired.
- Old specs and plans were not rewritten automatically.
- When a track is repaired, remove `legacy: true` from its metadata and update
  the spec/plan to the v2 contract.
- v2 runs sequentially in the current worktree and creates no worktrees.
