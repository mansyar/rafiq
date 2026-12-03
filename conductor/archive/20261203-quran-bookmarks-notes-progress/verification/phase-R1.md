# Phase R1 — Review Fixes

- **Status:** complete
- **Branch:** `feat/20261203-quran-bookmarks-notes-progress`
- **Phase base:** `650bd07`
- **Commit:** `19fbc48` (implementation, tests, and E2E harness)
- **Evidence:** this file is intentionally uncommitted

## Findings addressed

| Finding | Fix |
| ------- | --- |
| F1 | The Quran list renders a textual/icon surah-note indicator (`Note`) from the library snapshot and opens a page-level surah-note editor for each row, including add, edit, and clear. |
| F2 | The bookmarks view reads one `QuranLibrarySnapshot` via `getQuranLibrarySnapshot()` / `quranNotesKeys.library()`; it no longer fans out one `getQuranSurahNote` request per bookmark group. |
| F3 | Note-only surahs are included by `groupQuranLibrary()` and rendered even with no bookmarks. Deleting the last bookmark leaves its surah note visible because notes are held independently of bookmark rows. |
| F4 | `topmostVisibleAyah()` requires the visible part of a card to be at least half its height, so a one-pixel bottom sliver cannot become the current ayah. |
| F5 | Continue is offered for `last_ayah >= 1` on both the Quran list and the reader, including a neutral `Continue at ayah 1` label with no automatic jump. |
| F6 | Progress timestamps use `SecondsFormat::Millis`; the reading summary orders same-second writes deterministically by their millisecond timestamps. |
| F7 | The E2E mock counts note limits in Unicode code points (`[...trimmed].length`), and an E2E test round-trips an astral emoji in an ayah note. |

## Task table

| ID    | Task | Status |
| ----- | ---- | ------ |
| R1.T1 | Expose one library snapshot and remove per-group note queries | done |
| R1.T2 | Show/edit surah notes from the Quran list and include note-only surahs | done |
| R1.T3 | Require substantial viewport visibility and offer Continue for ayah 1 | done |
| R1.T4 | Store millisecond timestamps and prove deterministic most-recent ordering | done |
| R1.T5 | Align mock note limits with Unicode code points and cover astral text | done |
| R1.T6 | Run the phase gate and record evidence | done |

## Files changed

- `crates/rafiq-core/src/storage/quran_notes.rs`
- `src-tauri/src/commands/quran_notes.rs`
- `src/lib/quran-notes.ts`, `src/lib/quran-notes.test.ts`
- `src/pages/quran-list.tsx`, `src/pages/quran-list.test.tsx`
- `src/pages/quran-bookmarks.tsx`, `src/pages/quran-bookmarks.test.tsx`
- `src/pages/quran-reader.tsx`, `src/pages/quran-reader.test.tsx`
- `e2e/helpers/mock-tauri.ts`, `e2e/quran-notes.spec.ts`
- `conductor/tracks/20261203-quran-bookmarks-notes-progress/verification/phase-R1.md`
  (this evidence file, uncommitted)

No schema change, no version bump, no dependency change, no network call, no
backup/export, and no note-search work was added.

## Contract

`list_quran_bookmarks` remains the only library command and returns one
`QuranLibrarySnapshot { bookmarks, surah_notes }`. No eleventh `quran_notes`
command was added; `src-tauri/src/commands.rs` still freezes 44 commands.

## Tests

- Rust core: `list_surah_notes` ordering; millisecond timestamp formatting;
  same-second reading-summary ordering with `.100Z` / `.900Z`.
- Tauri commands: snapshot returns bookmarks plus ascending surah notes.
- `quran-notes.test.ts`: snapshot wrapper and `library()` key; sliver rejected;
  half-visible card accepted; library grouping including note-only surahs.
- `quran-list.test.tsx`: indicator absent/present, single snapshot request,
  add/edit/clear dialog, Continue at ayah 1.
- `quran-bookmarks.test.tsx`: one snapshot request, note-only group, note kept
  after deleting the last bookmark, page-level note edit, error/empty states.
- `quran-reader.test.tsx`: Continue at ayah 1 shows without auto-jump.
- E2E: astral Unicode note round-trip; all prior bookmark/note/progress flows.

## Final gate

Command (working tree also contains this uncommitted evidence file):

```text
pnpm verify && pnpm e2e && git diff --check
```

Result: exit **0**.

- `pnpm verify`: Biome clean, `tsc --noEmit` clean; Vitest **42 files / 385
  tests passed**; audit **25 passed**; diff-coverage **21 passed**; native-smoke
  **23 passed**; schema-compat **13 passed**; rustfmt and Clippy `-D warnings`
  clean; Rust **133 app + 6 integration + 187 core tests passed**.
- `pnpm e2e`: **53 passed**, including 7 `quran-notes.spec.ts` tests.
- `git diff --check`: no output, exit 0.

## Primary verification

Phase base `650bd07`; reviewed code head `19fbc48`. Diff: 12 files, all within
R1 Touches. Independent command `pnpm verify && pnpm e2e && git diff --check`
(exact), log `.conductor/evidence/phase-R1-primary-gate.log`:

```text
SUMMARY verify=0 e2e=0 diff=0 HEAD=19fbc48
```

- `pnpm verify`: exit 0; 42 Vitest files / 385 tests; 25 audit tests; 21
  diff-coverage tests; 23 native-smoke tests; 13 schema-compat tests; Rust 133
  app + 6 integration + 187 core = 326 tests; rustfmt/Clippy clean; Biome clean
  apart from the pre-existing `e2e/recitation.spec.ts:285` warning; tsc clean.
- `pnpm e2e`: exit 0; 53 tests passed.
- `git diff --check`: exit 0.
- Evidence read-back confirms `list_quran_bookmarks` returns
  `QuranLibrarySnapshot` without changing the 44-command contract, the 50%
  visibility rule, Continue at ayah 1, millisecond timestamps, note-only
  groups, and code-point mock limits.

## Notes

- One earlier full-gate attempt hit an unrelated recitation auto-advance timing
  flake (`e2e/recitation.spec.ts`, expected `2 : 1`, observed `3 : 1`). The
  standalone E2E suite passed 53/53 immediately after, and the final full gate
  above passed 53/53. No recitation code or test was changed.
- Query invalidation: full-library consumers invalidate
  `quranNotesKeys.library()`; the reader additionally invalidates
  `bookmarksForSurah` for its own per-surah data.
