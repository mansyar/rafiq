# Specification: Quran Bookmarks, Reading Notes & Reading Progress

**Track ID:** `quran-bookmarks-notes_20260825`
**Type:** Feature
**Status:** Draft → Approved

## Overview

Rafiq's Quran reader is read-only today: users can read, switch translations,
and listen to recitation, but they cannot mark an ayah or return to where they
stopped. This track adds three tightly-coupled, fully on-device capabilities
that deepen the reading experience and support the product's daily-practice
retention goal:

1. **Ayah bookmarks** — mark any ayah, optionally with a short note.
2. **Per-surah notes** — one study note per surah, edited from the reader header.
3. **Reading progress** — the last-read ayah per surah is tracked automatically;
   a "Continue" affordance lets users resume where they stopped, and the
   most-recently-read surah is surfaced on the Quran list.

All data lives in the local SQLite database (on-device, offline-first,
private) — consistent with Rafiq's core principles.

## Functional Requirements

### FR-1: Ayah bookmarks

- FR-1.1: The reader shows a bookmark toggle on every ayah card, as a **sibling**
  of the click-to-play card — never nested. Today the whole ayah card is one
  `<button>` that starts playback; bookmark/note controls must sit outside it to
  avoid invalid HTML and click conflicts.
- FR-1.2: Toggling bookmarks the ayah (persisted via `add_quran_bookmark`) or
  removes the bookmark (`remove_quran_bookmark`). Persisted state is reflected
  on the card.
- FR-1.3: A bookmarked ayah may carry an optional note (max 500 chars). Adding a
  note to an unbookmarked ayah **creates** the bookmark with the note (a note
  implies a bookmark — one concept, not two).
- FR-1.4: Notes are editable and clearable from the ayah card; clearing a note
  leaves the bookmark in place.

### FR-2: Per-surah notes

- FR-2.1: A note action in the reader header opens an editor for that surah's
  study note (max 2,000 chars).
- FR-2.2: A surah with a note shows an indicator in the reader header and in the
  Quran list; the note is editable and clearable.

### FR-3: Reading progress & resume

- FR-3.1: As the user scrolls the reader, the topmost in-view ayah is reported
  as the last-read position (debounced; no writes while recitation follow-scroll
  is active).
- FR-3.2: Opening a surah with saved progress shows a "Continue at ayah N" pill;
  activating it scrolls to that ayah (respecting `prefers-reduced-motion`). The
  pill is dismissed after use or when the user scrolls manually.
- FR-3.3: The Quran list page surfaces the most recently read surah ("Continue")
  when progress exists.

### FR-4: Bookmarks & notes list view

- FR-4.1: A dedicated view (route `/quran/bookmarks`) lists all bookmarks grouped
  by surah in Mushaf order, each showing surah name, ayah number, and note (if
  any).
- FR-4.2: Each entry has jump-to-ayah navigation into the reader and a delete
  action.
- FR-4.3: Surah notes are listed in the same view with edit affordances.
- FR-4.4: The view has loading, retryable error, and empty states; it is
  reachable from the Quran list header.

### FR-5: Data & commands (backend)

- FR-5.1: Schema **migration 4** (`SCHEMA_VERSION` 3→4) adds three tables:
  - `quran_bookmarks` — PK `(surah_id, ayah_number)`, nullable `note`,
    `created_at`, `updated_at`
  - `quran_surah_notes` — PK `surah_id`, `note`, `updated_at`
  - `quran_progress` — PK `surah_id`, `last_ayah`, `updated_at`
- FR-5.2: Tauri commands, each a pure `*_impl` + `#[tauri::command]` wrapper
  (existing convention):
  - `list_quran_bookmarks()` → all bookmarks joined with surah name + ayah text
    for the list view
  - `get_quran_bookmarks_for_surah(surah_id)` → bookmarks for one surah
  - `add_quran_bookmark(surah_id, ayah_number, note?)` → upsert
  - `remove_quran_bookmark(surah_id, ayah_number)` → rows removed (0/1)
  - `set_quran_bookmark_note(surah_id, ayah_number, note?)` → update/clear note
  - `get_quran_surah_note(surah_id)` / `set_quran_surah_note(surah_id, note?)`
    (`None` clears)
  - `report_quran_progress(surah_id, ayah_number)` → upsert last-read with
    timestamp
  - `get_quran_progress(surah_id)` / `get_quran_reading_summary()` → per-surah
    progress, most recently updated first
- FR-5.3: All inputs validated at the command boundary (surah 1..=114, ayah
  within surah bounds, note length limits); errors are friendly strings
  (existing convention).

### FR-6: Frontend seams

- FR-6.1: A tested `src/lib/quran-notes.ts` module mirrors types + invoke
  wrappers + helpers (e.g., a debounced progress reporter), following the
  `src/lib/quran.ts` pattern.
- FR-6.2: TanStack Query keys `['quran-bookmarks']`, `['quran-surah-notes', id]`,
  `['quran-progress', id]` with invalidation after every mutation.
- FR-6.3: i18n strings under the existing `quran.*` namespace (e.g.,
  `quran.bookmark`, `quran.bookmarked`, `quran.notePlaceholder`,
  `quran.continueReading`, `quran.bookmarksTitle`), added to **both** EN and ID
  catalogs with identical key paths and placeholder parity (the locale parity
  test stays green).

## Non-Functional Requirements

- **NFR-1 (Privacy):** bookmarks, notes, and progress never leave the device; no
  network requests introduced.
- **NFR-2 (Offline-first):** fully functional with no connection; bundled data
  only.
- **NFR-3 (Accessibility):** keyboard operable, visible focus, ARIA labels, no
  color-only indicators; `prefers-reduced-motion` respected.
- **NFR-4 (Sacred-text separation):** bookmark/note UI never intrudes on the
  Arabic mushaf text block; no decorative clutter (per `product-guidelines.md`).
- **NFR-5 (Quality gates):** Rust fmt/clippy (`-D warnings`)/tests; `pnpm check`,
  `tsc --noEmit`, `pnpm test`, `pnpm build`; E2E suite green.
- **NFR-6 (Performance):** bounded list queries (single pass), no N+1 over
  surahs; progress writes debounced.

## Acceptance Criteria

- **AC-1:** Bookmark an ayah from the reader; navigate away and back; the
  bookmark persists (fresh DB read).
- **AC-2:** Remove a bookmark; it disappears from the card and the list view.
- **AC-3:** Add, edit, and clear a note on an ayah; a note on an unbookmarked
  ayah creates the bookmark.
- **AC-4:** Add, edit, and clear a per-surah note from the reader header; the
  indicator reflects state.
- **AC-5:** Scroll the reader; reopen the surah → "Continue at ayah N" appears
  and jumps correctly; the Quran list shows the most recent surah.
- **AC-6:** Bookmarks list view groups by surah, jumps to the ayah, deletes
  entries, and shows loading/error/empty states.
- **AC-7:** EN and ID catalogs are structurally identical for all new keys.
- **AC-8:** Full regression gates pass; E2E covers bookmark persistence, note
  roundtrip, resume, and list navigation.

## Out of Scope

- Sharing or exporting notes/bookmarks (data export is a documented non-goal).
- Cloud sync / accounts.
- Tags, colors, categories, or custom ordering of bookmarks.
- Search across notes or Quran text.
- Tafsir or commentary content.
- Reading statistics/analytics (progress is positional only).
