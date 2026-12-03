## Summary

Adds Quran bookmarks, ayah and surah notes, automatic reading progress, Continue
entry points, and a bookmarks view. Schema moves additively from v3 to v4 with
`quran_bookmarks`, `quran_surah_notes`, and `quran_progress`. Ten `quran_notes`
commands grow the frozen Tauri contract from 34 to 44. Existing Quran text and
translations are referenced, never copied into notes or bookmarks.

No version bump, release work, network access, backup/export, or note search is
included.

## Track

- **ID:** `20261203-quran-bookmarks-notes-progress`
- **Type:** feature
- **Spec:** [`./spec.md`](./spec.md)
- **Plan:** [`./plan.md`](./plan.md)
- **Review:** [`./review.md`](./review.md)

## What happened

| Phase | Outcome |
| ----- | ------- |
| 1. Schema v4 and storage | Added the three tables, migration 4, a validated repository, and v3-to-v4 migration tests |
| 2. Tauri command family | Added ten commands and `*_impl` functions; contract is exactly 44 |
| 3. Reader bookmarks and notes | Added bookmark toggle, note dialogs, automatic progress, and reader Continue |
| 4. Continue and bookmarks view | Added Quran-list Continue card, `?ayah=` deep links, `/quran/bookmarks`, note-only groups, and states |
| 5. Migration tooling and proof | Updated native smoke to v2-to-v4, schema compatibility to real v3-to-v4, and added 7 Quran-note E2E tests |
| R1. Review fixes | Fixed seven round-1 findings, including the Quran-list note indicator, N+1 reads, and note-only groups |
| R2. Final fixes | Fixed four round-2 findings and three round-3 Lows: stale note overwrite, tall-ayah progress, serialization/astral tests, async focus, and code-point counters |

## Requirements

- **FR-1..FR-4:** schema v4; reader bookmark controls; note implies bookmark and clearing keeps bookmark; reader and list note indicators/editors.
- **FR-5..FR-8:** debounced topmost-visible progress, suppression during recitation follow-scroll, Continue without auto-jump, and the bookmarks view.
- **FR-9..FR-12:** frozen 44-command surface, validation, references-only storage, and a typed frontend data layer.
- **FR-13..FR-16:** EN/ID parity, accessible focus behavior, preserved reader behavior, and native migration proofs.
- **NFR-1..NFR-10:** offline/no new runtime dependency, bundled data, no per-group N+1, consistent limits, focus trap, transactional migration, passing gates, module line cap, unchanged packaging, and sibling bookmark controls.
- **AC-1..AC-12:** bookmark/note persistence and deletion, indicators, ayah-1 Continue, follow-scroll suppression, bookmarks states, locale parity, limit rejection, real v3-to-v4 migration, keyboard coverage, and the final gate.

## Verification

Verified code HEAD: `d688c9d`.

| Command | Result |
| ------- | ------ |
| `pnpm verify` | PASS: 42 Vitest files / 394 tests; Rust 134 app + 6 integration + 188 core |
| `pnpm e2e` | PASS: 53 Playwright tests across 10 specs |
| `pnpm build` | PASS |
| `pnpm tauri build --config scripts/tauri-unsigned.json` | PASS: unsigned MSI and NSIS |
| `pnpm native:smoke` | PASS: seeded v2 to v4; real bookmark/prayer IPC; restart read-back; no console/page errors |
| `pnpm native:compat` | PASS: real v3 to v4; preserved rows; `ok: true` |
| `git diff --check` | PASS |

Evidence:

- `conductor/archive/20261203-quran-bookmarks-notes-progress/verification/integrated.md`
- `conductor/archive/20261203-quran-bookmarks-notes-progress/verification/phase-1.md` through `phase-5.md`, `phase-R1.md`, `phase-R2.md`
- `.conductor/evidence/phase-R2-final-gate.log`
- `.conductor/evidence/phase-R2-final-extended.log`

## Review

- **Verdict:** PASS
- **Rounds:** 4
- **Findings fixed:** 14
- **Deferred:** 0
- **Overrides:** none

Round 1 was BLOCK (1 High, 2 Medium, 4 Low). Rounds 2 and 3 were PASS WITH
FINDINGS, and round 4 confirmed all findings closed. The two allowed code-fix
phases were R1 and R2; the round-3 Lows were completed as an R2 follow-up.

## Deviations and risks

- Reading progress and the reader Continue control were delivered in Phase 3 and
  verified again in Phase 4. This changes the planned phase placement, not the
  scope.
- R1 changed `list_quran_bookmarks` to return a `QuranLibrarySnapshot` rather
  than a bookmark array, keeping the same command name and the 44-command
  contract while removing per-group note reads. This is an internal IPC payload
  change only; frontend and backend ship together.
- `e2e/quran.spec.ts` excludes the new `/quran/bookmarks` link when asserting
  114 surah links. The surah count itself is unchanged.
- The native smoke and compatibility drivers are Windows-only and run outside
  the default `pnpm verify`; CI and the final gate run them explicitly.
- The bookmarks snapshot can grow with the user's data, but it is bounded by one
  row per bookmarked ayah or noted surah and avoids a per-surah query fan-out.
- OS binaries remain unsigned; this track does not touch packaging or updater
  signing.
- The first PR CI run failed changed-line coverage on Rust (`324/454`, 71.4%)
  because the ten new Tauri wrappers were never invoked by unit tests. Fix
  `63b1368` adds a `tauri::test` MockRuntime IPC test covering all ten wrappers;
  the reproduced local result is `430/449` Rust covered (95.8%) and TypeScript
  remains 96.1%. No threshold, exclusion, or ignore was added. Evidence:
  `verification/ci-fix.md`.

## Follow-ups

- Prayer preferences (RM-7) can build on the stored settings and the new schema.
- Note search, tags, export, and sync remain out of scope.
- A future release track should cut the next version; this PR does not.

## Rollback

Revert the merge commit on `main`:

```bash
git revert -m 1 <merge-commit>
```

Schema v4 tables are additive; a rollback to a pre-v4 binary leaves the new
tables unused and does not alter existing prayer, settings, or recitation data.
