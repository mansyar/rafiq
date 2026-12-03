# Review — Quran Bookmarks, Notes, and Reading Progress

- **Track:** `20261203-quran-bookmarks-notes-progress`
- **Type:** feature
- **Branch:** `feat/20261203-quran-bookmarks-notes-progress`
- **Range:** `1278a575ac5d20b2650aa48dff57bde94d02fe15..4ef9ff2`
- **Date:** 2026-12-03
- **Verdict:** BLOCK

## Summary

Schema v4, the storage repository, the frozen 44-command contract, note
semantics, progress suppression, and the real v2→v4 / v3→v4 migration proofs
are sound. However, FR-4/AC-4's Quran-list surah-note indicator is absent while
integrated evidence marks it covered. The bookmarks view also performs one
surah-note query per group and cannot surface note-only surahs. These are
correctness and acceptance-criteria gaps, so the track is blocked until the
Review Fixes phase passes.

## Verification

| Layer | Command | Result | Evidence |
| ----- | ------- | ------ | -------- |
| Verify | `pnpm verify` | PASS (reported at `c173201`) | `.conductor/evidence/phase-5-primary-gate.log` |
| Build | `pnpm build` | PASS (reported at `c173201`) | same |
| E2E | `pnpm e2e` | PASS 52 tests (reported) | same |
| Package | unsigned Tauri build | PASS (reported) | same |
| Native migration | `pnpm native:smoke` | PASS (reported) | `.conductor/evidence/native-smoke-2026-12-03T04-03-37-017Z/` |
| Schema compatibility | `pnpm native:compat` | PASS (reported) | `.conductor/evidence/phase-5-primary-gate.log` |
| Whitespace | `git diff --check` | PASS | same |

## Requirements

| ID | Status | Note |
| -- | ------ | ---- |
| FR-1 | covered | additive schema v4 and migration proof |
| FR-2 | covered | reader bookmark control and persistence |
| FR-3 | covered | note implies bookmark; clear keeps bookmark |
| FR-4 | partial | reader header exists; Quran list indicator missing (F1) |
| FR-5 | covered | progress suppression and debounce |
| FR-6 | covered | Continue pill without auto-jump |
| FR-7 | covered | list Continue card |
| FR-8 | partial | note-only surahs missing from bookmarks view (F3) |
| FR-9 | covered | ten commands; 44-command contract |
| FR-10 | covered | validation and idempotent upserts |
| FR-11 | covered | references only; no scripture duplication |
| FR-12 | covered | frontend data module owns IPC |
| FR-13 | covered | EN/ID parity tests |
| FR-14 | covered | accessible controls and focus |
| FR-15 | covered | existing behavior tests green |
| FR-16 | covered | native smoke and schema compatibility |
| NFR-1 | covered | local only |
| NFR-2 | covered | bundled data only |
| NFR-3 | partial | bookmark page issues one query per group (F2) |
| NFR-4 | covered | SQLite and command bounds |
| NFR-5 | covered | focus trap/restore and reduced motion |
| NFR-6 | covered | transactional migration |
| NFR-7 | covered | final chain passes |
| NFR-8 | covered | 240-line dedicated module; contract test |
| NFR-9 | covered | no new dependency |
| NFR-10 | covered | controls outside Arabic block |
| AC-1 | covered | restart persistence |
| AC-2 | covered | delete from both surfaces |
| AC-3 | covered | note/clear semantics |
| AC-4 | missing | list indicator absent (F1) |
| AC-5 | covered | Continue and jump behavior |
| AC-6 | covered | no writes during follow-scroll |
| AC-7 | covered | bookmarks view interactions |
| AC-8 | covered | locale parity |
| AC-9 | covered | invalid input rejection |
| AC-10 | covered | real migrations |
| AC-11 | covered | keyboard flows |
| AC-12 | covered | final gate |

## Findings

### F1 — High — Quran list never shows a surah note

- **File:** `src/pages/quran-list.tsx:181-213`
- **What:** Rows render number, names, ayah count, and revelation type only.
  There is no surah-note read, indicator, or edit action, while FR-4 and AC-4
  require the list to indicate a note and update when it changes.
- **Why:** An acceptance criterion is unmet and the integrated evidence falsely
  marks it covered.
- **Fix:** Source all surah notes in one library snapshot, show a non-color
  presence indicator per row, and provide an edit action.
- **Requirement:** FR-4 / AC-4
- **Test gap:** Assert indicator presence/absence and edit action in
  `src/pages/quran-list.test.tsx`.

### F2 — Medium — One surah-note query per bookmark group

- **File:** `src/pages/quran-bookmarks.tsx:62-65`
- **What:** Each `BookmarkGroup` mounts its own `getQuranSurahNote` query, so the
  page performs up to 114 IPC reads and refetches per group; a test codifies the
  fan-out.
- **Why:** NFR-3 forbids an N+1 query per surah/ayah.
- **Fix:** Read bookmarks and all surah notes in one command snapshot and select
  per group from that result.
- **Requirement:** NFR-3

### F3 — Medium — Note-only surahs are invisible in the bookmarks view

- **File:** `src/pages/quran-bookmarks.tsx:293,354`
- **What:** Groups are built only from bookmarks, so a surah note with no
  bookmarks never appears, and deleting a surah's last bookmark hides its note.
- **Why:** FR-8 requires surah notes to be listed and editable in this view.
- **Fix:** Include note-only surahs as editable groups and include notes in the
  empty-state decision.
- **Requirement:** FR-8
- **Test gap:** A surah note without bookmarks remains listed and clearable and
  suppresses the empty state.

### F4 — Low — A 1-pixel sliver can win the reading position

- **File:** `src/lib/quran-notes.ts:207-215`
- **What:** `topmostVisibleAyah` accepts any positive intersection.
- **Why:** FR-5 requires the topmost *substantially* visible ayah; a sliver can
  make resume land one ayah early.
- **Fix:** Require at least half of the card or a defined minimum visible extent.
- **Requirement:** FR-5
- **Test gap:** A bottom-edge sliver must not beat a fully visible following
  card.

### F5 — Low — Progress at ayah 1 is hidden

- **File:** `src/pages/quran-reader.tsx:335`, `src/pages/quran-list.tsx:62-66`
- **What:** Both Continue controls require `last_ayah > 1`.
- **Why:** FR-6/FR-7/AC-5 say progress exists, without excluding ayah 1.
- **Fix:** Offer the controls for `last_ayah >= 1`, or document the exclusion and
  prevent a shallow recent row from hiding a deeper position.
- **Requirement:** FR-6 / FR-7 / AC-5

### F6 — Low — Same-second progress writes can sort incorrectly

- **File:** `crates/rafiq-core/src/storage/quran_notes.rs:333,356`
- **What:** Timestamps are truncated to seconds, so two writes in one second tie
  and lower `surah_id` can win.
- **Why:** The list Continue card can show an older surah after fast switching.
- **Fix:** Store millisecond precision and cover same-second ordering.
- **Requirement:** FR-7
- **Test gap:** Fixed-clock writes within one second assert the later row sorts
  first.

### F7 — Low — Mock counts UTF-16 units rather than code points

- **File:** `e2e/helpers/mock-tauri.ts:434-438`
- **What:** The mock uses `trimmed.length`, while Rust and the frontend count
  Unicode code points.
- **Why:** Astral characters are rejected by the mock even when the backend
  accepts them.
- **Fix:** Count with `[...trimmed].length` and cover astral text.
- **Requirement:** NFR-4

## Overrides

None.

## Plan compliance

All five planned phases were marked verified, but `P3.T3.1` under-scoped FR-4 by
omitting the Quran-list indicator. Phase R1 has been appended for all review
findings.

## Out of scope

Tags/colors, note search, backup/export, network sync, release/version work.

## Debt

None; strict mode requires every finding fixed before the PR.

## Doc sync

Pending.

## History

| Round | Verdict | Counts | Fixed |
| ----- | ------- | ------ | ----- |
| 1 | BLOCK | 0 Critical, 1 High, 2 Medium, 4 Low | 0 |
