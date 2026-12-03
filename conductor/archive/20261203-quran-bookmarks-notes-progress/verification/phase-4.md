# Phase 4 Verification — Reading Progress, Continue, and Bookmarks View

- **Status:** verified
- **Branch:** `feat/20261203-quran-bookmarks-notes-progress`
- **Base:** `1278a575ac5d20b2650aa48dff57bde94d02fe15` (`main`)
- **Head:** phase implementation commit (recorded in the phase report)
- **Gate:** `pnpm verify` → exit 0

## Tasks

| Task | Status | Notes |
| --- | --- | --- |
| P4.T1 | done | Debounced topmost-visible progress tracking shipped in Phase 3 (`8b819c6`); Phase 4 keeps it intact and re-verifies it through the reader regression suite. |
| P4.T2 | done | Reader Continue pill (Phase 3) plus the new Quran-list Continue card: `getQuranReadingSummary` under `quranNotesKeys.readingSummary()`, `mostRecentlyRead()`, card gated on `last_ayah > 1`, surah present in the list query, and no summary/list error. Card shows surah number/name, `Ayah N of M`, a `role="progressbar"` with `aria-valuemin/max/now/label`, and links to `/quran/<surah>?ayah=<last_ayah>` with no auto-navigation. Quran-list header links to `/quran/bookmarks`. |
| P4.T3 | done | New `/quran/bookmarks` page and route (placed before `quran/:id`). Single `listQuranBookmarks` query, `groupBookmarksBySurah` orders surahs ascending and ayahs ascending, names enriched from `listSurahs`, no scripture/translation text. Rows show surah name, ayah, timestamp, optional note; Jump/Edit note/Delete controls. Per-group child component loads `getQuranSurahNote`, supports Add/Edit/Clear through `QuranSurahNoteDialog`, and invalidates `quranNotesKeys.surahNote(surahId)`. Bookmark note edit/clear uses `setQuranBookmarkNote` (empty clears, keeps the bookmark). Delete uses `removeQuranBookmark` and invalidates the all-bookmarks key. Loading `role="status"`, retryable `role="alert"` with Retry refetch, empty state with a `/quran` link. |
| P4.T4 | done | Identical EN/ID `quran.bookmarksLink`, `quran.continue.*`, and `quran.bookmarksView.*` keys/placeholders (locale parity test green). Around 30 new tests across helpers, list, reader deep link, and bookmarks page, including keyboard names/focus-relevant controls and all required states. |
| P4.T5 | done | `pnpm verify` run to completion with exit 0; this evidence file records the result. |

## Files

New:

- `src/pages/quran-bookmarks.tsx`
- `src/pages/quran-bookmarks.test.tsx`
- `src/pages/quran-list.test.tsx`

Modified:

- `src/lib/quran-notes.ts` — `QuranBookmarkGroup`, `groupBookmarksBySurah`,
  `parseAyahParam`.
- `src/lib/quran-notes.test.ts` — grouping and ayah-parameter tests.
- `src/pages/quran-list.tsx` — reading-summary query, Continue card, bookmarks link.
- `src/pages/quran-reader.tsx` — `?ayah=` deep-link scroll with one-shot guard,
  1,000 ms progress suppression, Continue dismissal, invalid values ignored.
- `src/pages/quran-reader.test.tsx` — deep-link and invalid-value coverage; entry
  URL parameter added to the render helper.
- `src/App.tsx` — `quran/bookmarks` route before `quran/:id`.
- `src/i18n/locales/en.json`, `src/i18n/locales/id.json`.

No Rust, dependency, plan, metadata, registry, or Phase 5 tooling changes.

## Behavior

- The list card only renders when the most recent summary entry is meaningful
  (`last_ayah > 1`) and its surah is in the loaded list; summary failures leave
  the normal list usable and hide the card.
- Deep links parse the `?ayah=` value only after the surah loads, require an
  integer `1..ayah_count`, jump with `preferredScrollBehavior()`, fire once per
  surah/ayah pair, suppress progress writes for 1,000 ms, and dismiss Continue.
  Missing, non-numeric, zero, negative, and out-of-range values are ignored.
- Bookmark groups are pure-sorted copies; the input array is never mutated.
  Group-note queries/mutations live in a child component so hooks never run in
  a loop. Bookmarks remain after clearing a note.
- Timestamps are rendered with `Intl.DateTimeFormat` inside `<time dateTime>`.

## Tests

- `src/lib/quran-notes.test.ts` — grouping order, input immutability, empty
  grouping, and `parseAyahParam` valid/invalid boundaries.
- `src/pages/quran-list.test.tsx` — Continue card content/link/progressbar,
  empty and `last_ayah = 1` suppression, summary failure resilience, missing
  surah, and header bookmarks link.
- `src/pages/quran-reader.test.tsx` — valid deep link scrolls once, dismisses
  Continue, and suppresses progress; invalid values (`abc`, `0`, `-1`, `99`) are
  ignored without affecting the reader.
- `src/pages/quran-bookmarks.test.tsx` — Mushaf/ayah grouping, names and notes,
  jump hrefs, accessible names, delete + invalidation/refetch, delete failure,
  bookmark note save/clear, surah note load/edit/add/clear, surah-note retryable
  error, page loading/retryable error/empty states.
- `src/lib/locale.test.ts` — unchanged EN/ID key and placeholder parity remains
  green as part of `pnpm verify`.

## Commands / results

- `pnpm exec vitest run src/lib/quran-notes.test.ts src/pages/quran-list.test.tsx src/pages/quran-reader.test.tsx src/pages/quran-bookmarks.test.tsx` → 4 files, 63 tests passed.
- `pnpm exec biome check --write <changed files>` → formatting applied (4 files).
- `pnpm verify` → exit 0 (versions, UI guard, Vitest, audit, diff coverage,
  native smoke, schema compat, Biome/Rust checks, and workspace tests).

## Deviations

- P4.T1 progress tracking was delivered in Phase 3 by the pull-forward brief;
  Phase 4 only verifies it and does not reimplement it.
- The Quran-list Continue card is a link (not a button) so keyboard and
  middle-click navigation work; it has an explicit accessible name.
- Surah groups also show the Arabic surah name already present in `listSurahs`;
  this is metadata, not scripture or translation text.

## Primary verification

- Phase base `3b1e0f0`; code head `060b40c`.
- `git diff --stat 3b1e0f0..060b40c` was limited to the eleven Phase 4 Touches
  files; `git diff --check` passed.
- Independent `pnpm verify` exited 0 at `060b40c`: Biome checked 173 files with
  only the pre-existing `e2e/recitation.spec.ts:285` warning; tsc clean; Vitest
  42 files / 372 tests; audit 25/25; diff coverage 21/21; native-smoke self-tests
  18/18; schema-compat 10/10; rustfmt and Clippy `-D warnings` clean; Rust 323
  tests (132 app + 6 integration + 185 core), 0 failed.
- Deep-link logic was inspected: only integer `1..ayah_count` values are
  accepted, the jump runs once per surah/ayah pair, progress is suppressed for
  1,000 ms, and Continue is dismissed. The bookmarks route is registered before
  `quran/:id`.
- The list Continue card is gated on `last_ayah > 1`, a resolvable surah, and no
  query error; it links to `/quran/<id>?ayah=<n>` rather than auto-navigating.
- The bookmarks page uses pure sorted copies, keeps bookmarks when notes are
  cleared, exposes loading/retryable-error/empty states, and contains no
  scripture or translation text.
- Log: `.conductor/evidence/phase-4-primary-gate.log`.

## Blockers

None.
