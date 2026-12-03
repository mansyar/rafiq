# Phase 3 Verification - Reader Bookmarks and Notes

- **Status:** verified
- **Branch:** `feat/20261203-quran-bookmarks-notes-progress`
- **Base:** `9bf5eeef51c77f1fe09b6e74d6d95c01e58d4e33`
- **Head:** Phase 3 checkpoint (implementation, tests, and this evidence squashed)
- **Gate:** `pnpm verify` → exit 0

## Tasks

| Task | Status | Notes |
| --- | --- | --- |
| P3.T1.1 | done | `src/lib/quran-notes.ts` mirrors the Rust snake_case types (`QuranBookmark`, `QuranSurahNote`, `QuranProgress`, `QuranReadingSummaryEntry`), exports the 500/2,000 limits, and wraps all ten commands with camelCase Tauri arguments. |
| P3.T1.2 | done | Hierarchical `quranNotesKeys` (`all`, `bookmarks`, `bookmarksForSurah`, `surahNote`, `progress`, `readingSummary`) plus pure helpers and a debounced progress reporter, all covered by `quran-notes.test.ts`. |
| P3.T2.1 | done | Each ayah wrapper contains the play button and the bookmark/note controls as siblings; the footer row keeps controls out of the Arabic text (NFR-10). |
| P3.T2.2 | done | Toggle runs add/remove against persisted state, invalidates both bookmark keys, and exposes pending state through `aria-busy`/disabled buttons plus a `role="alert"` failure banner. |
| P3.T2.3 | done | Note dialog supports create-on-note (adds the bookmark with the note), edit, clear (empty note keeps the bookmark), 500-character limit with a live counter, unchanged-Save guard, and Escape/Cancel. |
| P3.T3.1 | done | Reader header shows an add/edit surah-note action and a non-color "Surah note saved" indicator; the dialog loads from `getQuranSurahNote` with loading/error states and saves/clears through `setQuranSurahNote` (empty clears). |
| P3.T3.2 | done | Translation selector, recitation play button, follow-scroll, auto-advance, `RecitationAudio`, `RecitationFooter`, and ayah click-to-play are preserved. |
| P3.T4.1 | done | Structurally identical EN/ID `quran.bookmarks`, `quran.notes`, and `quran.continueAt` blocks; locale parity test stays green. |
| P3.T4.2 | done | Tests cover ayah-specific accessible names, keyboard focus/activation, `aria-pressed`, dialog labelling/focus/Escape, `aria-describedby`, alerts, and the non-color note indicator. |
| P3.T5 | done | Gate run and evidence recorded. |
| brief: progress + Continue | done | The phase brief pulls `getQuranProgress`/`reportQuranProgress` debounced tracking and the reader Continue pill forward from plan Phase 4; no auto-jump, activation-only scrolling, one visit-long dismissal. |

## Files

New:

- `src/lib/quran-notes.ts` (250 lines)
- `src/lib/quran-notes.test.ts` (309)
- `src/components/quran-bookmark-control.tsx` (84)
- `src/components/quran-bookmark-control.test.tsx` (96)
- `src/components/quran-note-dialog.tsx` (235)
- `src/components/quran-note-dialog.test.tsx` (203)
- `src/components/quran-surah-note-dialog.tsx` (50)
- `src/pages/quran-reader.test.tsx` (384)

Modified:

- `src/pages/quran-reader.tsx` (733 total)
- `src/i18n/locales/en.json` (+34)
- `src/i18n/locales/id.json` (+34)

No dependency, `App.tsx`, `quran-list.tsx`, Rust, command, storage, plan, metadata,
or registry changes.

## Data layer

- Types use the backend's snake_case fields; timestamps are strings.
- Ten wrappers: `listQuranBookmarks`, `getQuranBookmarksForSurah`,
  `addQuranBookmark`, `removeQuranBookmark`, `setQuranBookmarkNote`,
  `getQuranSurahNote`, `setQuranSurahNote`, `reportQuranProgress`,
  `getQuranProgress`, `getQuranReadingSummary`. Components never call `invoke`.
- `normalizeBookmarkNote` trims, maps blank to `null`, and throws
  `QuranNoteTooLongError` (`code: 'quran-note-too-long'`, message
  `note is N characters; the limit is L`) past 500 Unicode code points.
  `normalizeSurahNote` does the same for 2,000 and returns `''` for blank input.
- `findBookmark`, `mostRecentlyRead`, `progressFraction` (zero-safe, clamped),
  and `topmostVisibleAyah` are pure and unit-tested.
- `createProgressReporter` replaces/restarts the 800 ms debounce, flushes the
  latest pending value immediately (no-op when empty), drops work on cancel,
  keeps one save in flight, preserves ordering through a promise chain, and
  still saves a newer value scheduled after a flush.

## Reader behavior

- Bookmark query and surah-note query load per surah; mutations invalidate
  `bookmarksForSurah`, `bookmarks`, and `surahNote` keys as appropriate. A
  failed bookmark query shows a retryable `role="alert"` and disables
  bookmark/note actions, so an unknown state is never shown as "unbookmarked".
- Manual scroll is measured with one `requestAnimationFrame` guard; the topmost
  visible card is scheduled to `reportQuranProgress`, then `progress` and
  `readingSummary` are invalidated. A failed progress write shows a
  non-blocking retryable `role="alert"`; Retry re-enters the reporter so its
  debounce and single-in-flight ordering are preserved.
- Writes are flushed on unmount/surah switch, `pagehide`, and hidden
  `visibilitychange`, then cancelled. Nothing is written on first render.
- Progress writes are suppressed while recitation is active, playing, and in
  the `following` phase, and for 1,000 ms after Continue or recitation jumps.
- Continue appears only when the stored `last_ayah > 1`, displays the ayah,
  scrolls only when activated with `preferredScrollBehavior()`, and is hidden
  for the rest of the visit after activation or ordinary manual scrolling.
  Initial render and programmatic jumps do not dismiss it. No auto-scroll on
  load.

## Commands and results

| Command | Result |
| --- | --- |
| `pnpm verify` | exit 0 |
| `pnpm check:versions` | ok (`1.4.1` across package/tauri/app/core/lock) |
| `pnpm check:ui` (biome + tsc) | 170 files checked, no findings; tsc clean |
| `pnpm test` (vitest) | 40 files, 343 tests passed |
| `pnpm test:audit` | 25 tests passed |
| `pnpm test:diff-coverage` | 21 tests passed |
| `pnpm test:native-smoke` | 18 tests passed |
| `pnpm test:schema-compat` | 10 tests passed |
| `pnpm check:rust` (fmt + clippy `-D warnings`) | clean |
| `cargo test --workspace` | 323 passed, 0 failed (132 app + 6 integration + 185 core) |

Totals: 343 Vitest + 74 Node script tests + 323 Rust tests = 740 passing.

## New tests (50)

- `src/lib/quran-notes.test.ts` (19): wrapper arguments, hierarchical keys,
  trimming/limits/Unicode parity, bookmark lookup, backend-most-recent order,
  clamped fraction, topmost selection, and all reporter paths.
- `src/components/quran-bookmark-control.test.tsx` (6): accessible names,
  pressed state, non-color note indicator, keyboard activation, callbacks, and
  pending disabled state.
- `src/components/quran-note-dialog.test.tsx` (10): modal labelling/focus/Escape,
  unchanged-Save guard, raw draft save, Clear visibility, error alerts,
  closed render, 2,000-character/loading state, query error, save/clear surface.
- `src/pages/quran-reader.test.tsx` (15): no nested controls, add/remove
  bookmark, note-implies-bookmark, clear-keeps-bookmark, surah-note indicator
  save/clear, Continue no-auto-scroll then jump, hidden without progress,
  manual-scroll dismissal but not on initial render, manual-scroll recording
  after flush, recitation-follow suppression, post-Continue suppression,
  retryable progress-save failure, and retryable bookmark-load failure with
  disabled controls.

## Primary-review fixes (commit `5a1469b`)

- FR-6 Continue now also dismisses on ordinary manual scrolling. Initial render
  and programmatic Continue/recitation jumps do not dismiss it; Continue
  activation dismisses as before.
- A failed bookmark query now renders a retryable `role="alert"` with a
  "Retry loading bookmarks" action. Bookmark and note actions are disabled
  while the query is loading or errored, preventing unseen notes from being
  overwritten; a successful refetch restores them.
- A failed progress write now renders a non-blocking retryable `role="alert"`
  with "Retry saving reading progress". Retry re-schedules the last attempted
  surah/ayah through the reporter (preserving debounce and ordering) and the
  alert clears on success. Reads and scrolling continue while it is shown.
- EN/ID strings added for both errors and their retry labels; locale parity
  remains green.

## Deviations

- The phase brief schedules progress tracking and the reader Continue control
  in this phase although `plan.md` lists them under Phase 4 (P4.T1,
  P4.T2.1–P4.T2.2). They were delivered here as directed. The Quran-list
  continue card and bookmarks view remain Phase 4.
- One formatting-only fix (`pnpm exec biome check --write` on changed files)
  preceded the first passing gate. No production behavior changed.
- Test-only jsdom stubs provide `requestAnimationFrame`, `getBoundingClientRect`,
  `scrollIntoView`, and `matchMedia`; no app code is stubbed for the gate.

## Primary verification

- Independent gate: `pnpm verify` on base `9bf5eee` plus the Phase 3 working
  tree, exit 0. The review-fix tree was re-gated on `5a1469b`, also exit 0.
- Biome checked 170 files with no findings; TypeScript clean.
- Vitest 40 files / 343 tests; Node script suites 25 + 21 + 18 + 10.
- Rust 323 tests passed; rustfmt and Clippy `-D warnings` clean.
- New-code scope is limited to the files above; `git diff --check` clean at
  commit time.
