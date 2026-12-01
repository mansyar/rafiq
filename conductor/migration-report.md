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
| `quran-bookmarks-notes_20260825` | `new` (reset) | branch, base_branch, base_sha, progress, review_verdict, doc_sync (all filled by this migration) | no | yes | Artifacts deleted on 2026-11-30 at the user's request; recover from Git history if the track is recreated. |

### Track notes

- The track was reset to its initialized state at the user's request. The
  in-flight Phase 1 work (Rust backend, migration 4, plan/metadata edits) was
  discarded after being backed up to
  `.conductor/backups/track-reset-20261106-225338/`
  (`uncommitted.patch`, `quran_notes.rs.bak`).
- `plan.md` is legacy v1: phases have no stable task IDs, no `Touches`/contract
  blocks, and no verification evidence paths. `spec.md` is v2-quality and can be
  imported as-is.
- The empty leftover `conductor/tracks/prayer-log-history_20260825/` directory
  was removed on 2026-11-30; the registry points at
  `conductor/archive/prayer-log-history_20260825/`.
- No `.conductor/worktrees/` directory exists.

## Resolved Questions & Assumptions

- **Resolved (2026-12-02) — Quran text licensing contradiction.** The Arabic
  Quran text is Tanzil Uthmani under CC BY 3.0 / Tanzil terms: verbatim only,
  with the Tanzil Project credited and a link to tanzil.net. It is **not public
  domain**. `conductor/product.md`, `conductor/tech-stack.md`, and the new root
  `ATTRIBUTION.md` now state this consistently.
- **Resolved (2026-12-02) — Recitation redistribution terms.** Recitation files
  are never bundled; Rafiq downloads them on demand from the Islamic Network CDN
  and caches them locally. Copyright stays with the reciter. The alquran.cloud
  terms (last updated 2026-11-13) permit personal and educational
  streaming/download, and note that a commercial product may be asked to remove
  the audio. `product.md` and `tech-stack.md` now carry the same wording.
- **Resolved (2026-12-02) — Root `ATTRIBUTION.md` was missing.** The root
  document now exists and is canonical for code, Quran text and translations,
  recitation, adhan audio, fonts, city data, daily content, and Hijri content.
  The three asset files are short pointers, and `scripts/generate-quran.mjs`
  writes a pointer instead of duplicating licence terms.
- **Resolved (2026-12-02) — Unverified bundled translations.** The `sahih` field
  now holds QuranEnc `en-rwwad` (Rowwad Translation Center v1.0.21) and the
  `kemenag` field holds QuranEnc `id-affairs` (Ministry of Religious Affairs
  v1.0.1), both republished under QuranEnc's permission conditions. The Clear
  Quran (`clear`, Talal Itani) remains under CC BY-ND 4.0 plus ClearQuran's
  additional permissions. JSON schema and ayah numbering are unchanged
  (114 surahs / 6,236 ayahs).

## Assumptions

- Rafiq distributions are free and non-commercial. If a paid build is planned,
  recitation and translation terms must be re-reviewed before distribution.

## Limits

- Legacy tracks are blocked by `conductor-implement`, `conductor-review`, and
  phase revert until they are recreated or manually repaired.
- Old specs and plans were not rewritten automatically.
- When a track is repaired, remove `legacy: true` from its metadata and update
  the spec/plan to the v2 contract.
- v2 runs sequentially in the current worktree and creates no worktrees.
