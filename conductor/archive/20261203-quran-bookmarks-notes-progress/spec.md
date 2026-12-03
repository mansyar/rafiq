# Quran Bookmarks, Notes, and Reading Progress — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Rafiq's Quran reader is read-only today. This track adds three tightly coupled,
fully on-device capabilities: ayah bookmarks with optional notes, one study note
per surah, and automatic per-surah reading progress with a Continue affordance.
All state lives in the local SQLite database, keeps scripture content in the
bundled asset, and never leaves the device.

## Problem / Motivation

Readers can read, change translation, and listen, but cannot mark an ayah,
record a reflection, or return to where they stopped. Closing the app loses
their place and weakens the daily-reading habit the product is built around.
This feature is the next high-priority roadmap item and unlocks prayer
preferences and 1.5.0.

## Goals & Success Metrics

- **Goal:** A reader can bookmark ayahs, keep notes, and resume the last-read
  position without any network access.
- **Metric:** Bookmark/note/progress survive navigation and a full app restart;
  Continue resumes within one activation; migration from a real v3 database
  preserves all existing rows.
- **Metric:** EN and ID catalogs stay structurally identical and the full
  configured gate remains green.

## Scope

### In Scope

- Schema migration 4 with bookmarks, surah notes, and reading progress.
- Ten new Tauri commands in a dedicated `quran_notes` command module.
- Ayah bookmark toggle, optional note, and note-implies-bookmark behavior.
- One editable surah note per surah, shown in reader and list.
- Automatic, debounced, topmost-in-view per-surah progress tracking.
- Reader "Continue at ayah N" pill and most-recent Continue card on the Quran list.
- `/quran/bookmarks` view grouped in Mushaf order with jump, delete, and note editing.
- Loading, retryable error, and empty states throughout.
- EN/ID strings, keyboard/accessibility support, component/unit/E2E tests.
- Forward migration proof from schema v3, updated native smoke and compatibility tooling.

### Out of Scope

- Cloud sync, accounts, sharing, or any network request.
- Tags, colors, categories, bookmark ordering, or note search.
- Tafsir, commentary, or extra translation content.
- Reading statistics, streaks, or history beyond the per-surah last ayah.
- Encryption, export, backup, or restore (RM-9 owns backup).
- Markdown or rich-text notes; notes are plain text.
- Changes to prayer, recitation, Quran text, or translation licensing.
- Shipping 1.5.0 (RM-8 owns the release).

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | `SCHEMA_VERSION` advances from 3 to 4 with additive tables `quran_bookmarks`, `quran_surah_notes`, and `quran_progress`. Migrations 1–3 are unchanged and existing rows are preserved. | must |
| FR-2 | Every ayah card exposes a separate bookmark control outside the recitation button. Toggling persists or removes the bookmark and reflects the persisted state. | must |
| FR-3 | A bookmarked ayah may carry one plain-text note of at most 500 characters. Adding a note to an unbookmarked ayah creates the bookmark; editing or clearing the note preserves the bookmark. | must |
| FR-4 | Each surah may carry one plain-text study note of at most 2,000 characters. The reader header and Quran list indicate its presence; the note is editable and clearable. | must |
| FR-5 | The reader automatically records the topmost substantially visible ayah as the surah's last-read position, debounced and flushed on navigation/visibility loss. No progress writes occur while recitation follow-scroll owns the viewport. | must |
| FR-6 | Opening a surah with progress shows a "Continue at ayah N" pill without auto-jumping. Activating it scrolls to that ayah using reduced-motion-aware behavior; it is dismissed after use or manual scroll. | must |
| FR-7 | The Quran list surfaces the most recently read surah as a Continue card when progress exists. | must |
| FR-8 | `/quran/bookmarks` lists bookmarks grouped by surah in Mushaf order with surah name, ayah number, optional note, jump-to-ayah, and delete. Surah notes are listed/editable there. Loading, retryable error, and empty states are required. | must |
| FR-9 | The backend exposes: `list_quran_bookmarks`, `get_quran_bookmarks_for_surah`, `add_quran_bookmark`, `remove_quran_bookmark`, `set_quran_bookmark_note`, `get_quran_surah_note`, `set_quran_surah_note`, `report_quran_progress`, `get_quran_progress`, and `get_quran_reading_summary`. Each follows the existing `*_impl` + thin Tauri wrapper convention. | must |
| FR-10 | Command validation rejects surah IDs outside 1..=114, ayah numbers outside the selected surah's range, and notes over their limits, returning friendly errors. Repeated bookmark/progress writes are idempotent upserts. | must |
| FR-11 | Bookmark rows store only surah/ayah references, note text, and timestamps. Scripture and translation text are never duplicated into SQLite; list enrichment uses bundled Quran data. | must |
| FR-12 | A tested `src/lib/quran-notes.ts` owns mirror types, invoke wrappers, query keys, and progress debounce helpers. Components do not call `invoke` directly. | must |
| FR-13 | All new UI strings exist in both EN and ID catalogs with identical key paths and placeholders. | must |
| FR-14 | Bookmark, note, and progress controls are keyboard operable with visible focus, accessible names/states, and no color-only meaning. | must |
| FR-15 | Existing Quran reading, translation switching, recitation playback, follow-scroll, and command behavior remain unchanged except for the added controls. | must |
| FR-16 | Native smoke seeds a v2 database and expects v4 with the three new tables; schema compatibility proves a real v3 database becomes v4 while preserving prayer/settings rows. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Privacy: all data remains local; no network, telemetry, or external service is introduced. |
| NFR-2 | Offline-first: all features work with no connection using bundled Quran data only. |
| NFR-3 | Performance: bookmark list queries are single-pass, progress writes are debounced, and no N+1 query is introduced per surah/ayah. |
| NFR-4 | Storage bounds: note lengths and surah/ayah domains are enforced in both SQLite constraints and command validation. |
| NFR-5 | Accessibility: dialogs/editors trap focus, restore focus on close, and respect `prefers-reduced-motion`. |
| NFR-6 | Reliability: migration is transactional; a failed migration rolls back and leaves the existing database usable. |
| NFR-7 | Quality: `pnpm verify`, `pnpm build`, `pnpm e2e`, unsigned packaging, and the updated native migration smoke pass. |
| NFR-8 | Maintainability: the new command family stays in a dedicated module and respects the 400-production-line cap; the command-contract test is updated once and permanently. |
| NFR-9 | Compatibility: no new runtime dependency is required; existing Rust/TypeScript conventions and timestamp formats are reused. |
| NFR-10 | Sacred-text separation: bookmark/note controls never overlap or decorate the Arabic text block. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Bookmark an ayah, navigate away, return, and restart the app: the bookmark persists from a fresh DB read. | FR-1, FR-2 |
| AC-2 | Remove a bookmark: it disappears from the card and the bookmarks view. | FR-2, FR-8 |
| AC-3 | Add a note to an unbookmarked ayah; it becomes bookmarked. Edit and clear the note; the bookmark remains. | FR-3 |
| AC-4 | Add, edit, and clear a surah note; the reader header and Quran list indicators update. | FR-4 |
| AC-5 | Scroll a surah, reopen it: the pill shows the correct ayah and jumps only when activated; the Quran list shows that surah as Continue. | FR-5, FR-6, FR-7 |
| AC-6 | During recitation follow-scroll, no progress write is triggered by the programmatic scroll; playback behavior is unchanged. | FR-5, FR-15 |
| AC-7 | The bookmarks view groups in Mushaf order, jumps to an ayah, deletes an entry, edits a surah note, and renders loading/error/empty states. | FR-8 |
| AC-8 | EN/ID catalogs expose identical new key paths and placeholders. | FR-13 |
| AC-9 | Invalid surah/ayah IDs and over-limit notes are rejected by commands; repeated writes do not duplicate rows. | FR-9, FR-10 |
| AC-10 | A v3 database migrates to v4 with all existing prayer/settings/recitation rows preserved; native smoke and schema compatibility pass. | FR-1, FR-16 |
| AC-11 | Keyboard-only use can bookmark, edit/clear notes, resume, jump, and delete with visible focus and accessible names. | FR-14 |
| AC-12 | Full configured gate, build, E2E, package smoke, command-contract test, and 44-command expectation pass. | FR-15, NFR-7, NFR-8 |

## Edge Cases

- Note contains only whitespace: treat as cleared/null.
- Note at exactly 500/2,000 characters is accepted; one character over is rejected.
- Re-adding an existing bookmark or reporting the same progress is an idempotent upsert.
- A bookmark exists without a note; clearing a note must not delete the bookmark.
- A surah note row is deleted when cleared; no empty string row remains.
- Progress is at the last ayah, and the user opens the reader again.
- Rapid surah switches or unmount must not write progress for the wrong surah.
- App closes before the debounce expires: a best-effort flush runs on visibility loss/unmount.
- Programmatic jumps and recitation follow-scroll must not be recorded as manual reading.
- Invalid or missing Quran asset/ayah metadata returns a friendly error and no partial row.
- SQLite busy/locked errors surface as retryable UI errors, not panics.
- Notes may contain newlines and Arabic/Indonesian Unicode; no markup is interpreted.
- Switching translation does not change bookmark identity or notes.
- Bookmark list has zero items, one surah, and many surahs.
- Reduced-motion preference disables smooth scrolling.

## Dependencies

- **Tracks:** none.
- **External:** none. Uses existing SQLite storage, bundled Quran asset, TanStack Query, i18next, and current UI primitives.

## Open Questions & Assumptions

- **Assumption:** Reading progress stores only the last ayah per surah; no scroll offset, page, or history is persisted.
- **Assumption:** The Quran list fetches `get_quran_reading_summary` and picks the most recently updated row; backend ordering is authoritative for ties.
- **Assumption:** Bookmarks are ordered by surah then ayah; notes are plain text and trimmed at the edges before storage.
- **Assumption:** The command contract becomes 44 commands; if implementation needs fewer/more, the delta must be justified and the contract test updated once.
- **Assumption:** The existing SQLite timestamp convention is reusable as sortable UTC text.
- **Question:** Whether notes should be searchable is deferred; this track explicitly excludes note search.

## References

- Previous approved intent: `7a54e9b:conductor/tracks/quran-bookmarks-notes_20260825/spec.md`
- `conductor/product.md`
- `conductor/product-guidelines.md`
- `conductor/tech-stack.md`
- `conductor/workflow.md`
- `src/pages/quran-reader.tsx`
- `src/pages/quran-list.tsx`
- `src/lib/quran.ts`
- `src-tauri/src/commands/quran.rs`
- `crates/rafiq-core/src/quran/mod.rs`
- `crates/rafiq-core/src/storage/db.rs`
- `scripts/native-smoke.mjs`
- `scripts/schema-compat.mjs`
