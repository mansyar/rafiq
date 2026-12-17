# Quran Full-Text Search — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Extend the Quran tab's existing search box so it also searches ayah text: the Uthmani Arabic and all three bundled translations (Sahih, Clear, Kemenag). Results appear in a labeled section below surah-name matches, and selecting a result opens the reader at that ayah via the existing `?ayah=` deep link. Everything stays offline and uses the already-bundled, signed Quran content pack.

## Problem / Motivation

The Quran tab currently searches only surah names/numbers (`search_surahs`). A user who remembers a phrase — in Arabic, English, or Indonesian — cannot locate the ayah without browsing manually. The daily-reading wedge is otherwise complete, so ayah search is the main gap between the app's feature set and a usable everyday Quran reader.

## Goals & Success Metrics

- **Goal:** Find ayahs by literal phrase in Arabic or any bundled translation, fully offline, with predictable matching and clear results.
- **Metric:** A 2+ character query returns ayah matches in Mushaf order in one search interaction; Rust unit tests, Vitest tests, E2E search-and-jump coverage, and axe scans in EN/ID all pass; no network call, schema migration, or new dependency is introduced.

## Scope

### In Scope

- Rust core ayah search over Arabic + Sahih + Clear + Kemenag with normalized token-AND matching.
- A `search_ayahs` Tauri command returning capped, structured results and a total match count.
- Unified search on `/quran`: existing search box drives surah results (unchanged max 20) and ayah results (max 50), shown in labeled sections.
- Ayah result rows with reference, localized surah name, matched-field excerpts, safe token highlighting, and reader deep-link navigation.
- Loading, error, empty, and "refine your search" states; EN/ID i18n parity; pack-change cache invalidation; Rust/frontend/E2E/a11y tests.
- Updated Tauri command contract guard, E2E mock layer, and docs (CHANGELOG/README if behavior is described there).

### Out of Scope

- Searching bookmark notes, search history/recent queries, or any new persisted setting.
- Stemming, fuzzy matching, Arabic morphology, regex queries, tafsir, or extra translations/reciters.
- A new route, command-palette entry, or keyboard shortcut.
- Reader UI changes beyond the existing `?ayah=` jump; bookmark/note/recitation behavior changes.
- New content packs, data schema changes, network calls, telemetry, or licensing changes.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Ayah search is gated at a trimmed query of at least 2 non-whitespace characters and uses the existing 300 ms debounce. Below the threshold, `/quran` shows the normal surah list and issues no ayah search request. | must |
| FR-2 | Core matching: an ayah matches when at least one of its four fields (`arabic`, `sahih`, `clear`, `kemenag`) contains every whitespace-separated query token as a literal substring after normalization. Latin matching is case-insensitive; Arabic matching ignores harakat/tatweel and folds common letter variants (alef forms → ا, ى → ي, ة → ه, ؤ → و, ئ → ي). Token order does not matter; no regex, stemming, or fuzzy matching. | must |
| FR-3 | The search response returns matches in Mushaf order (surah id, then ayah number), capped at an optional limit (default/cap 50, clamped 1–50), plus an accurate `total_matches` count. Each match identifies its surah id, ayah number, localized surah names and transliteration, and which fields matched with their original text, so no per-row follow-up call is needed. Empty, short, or normalization-empty queries return zero matches without panics. | must |
| FR-4 | On `/quran`, when the debounced query meets the threshold, the UI shows up to 20 surah matches under a "Surahs" heading and up to 50 ayah matches under an "Ayahs" heading. Empty sections are omitted; when both are empty a single localized "No results for …" message is shown. When `total_matches > 50`, a localized "Showing first 50 of N — refine your search" note is shown. | must |
| FR-5 | Each ayah result row links to `/quran/{surah_id}?ayah={ayah_number}` and displays the localized surah name and `surah:ayah` reference. It shows one excerpt per matched field, labeled with the translation's display name for translations; Arabic excerpts use `lang="ar" dir="rtl"` and the Arabic font. Excerpts are at most ~160 Unicode code points, centered on the first matching token with `…` where truncated, and query tokens are highlighted as React text (no HTML injection). | must |
| FR-6 | Search reads the active Quran corpus through the existing core registry, so the signed pack is the only data source. The quran-pack change invalidation includes the new ayah-search query key so installing/rolling back a pack refreshes cached results; no network access occurs. | must |
| FR-7 | All new UI text (headings, labels, counts, empty/refine/loading/error messages, translation field labels, updated search label/placeholder) is localized in `en.json` and `id.json` with parity, and surah names follow the current locale. | must |
| FR-8 | Surah and ayah searches run independently on the same debounced query: loading/error/empty state of one does not hide or block the other; status messages use live regions (`role="status"`) and errors use `role="alert"` with the existing calm error presentation. | must |
| FR-9 | Ayah search is exposed as a thin `search_ayahs` Tauri command over a tested `rafiq_core::quran` function, with a typed frontend wrapper. The registered-command contract guard (57 → 58) and E2E Tauri mock are updated. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Offline-first and privacy-first: zero network calls, telemetry, accounts, schema changes, new runtime dependencies, or new content sources/licenses. |
| NFR-2 | Responsive local search: one in-memory scan over the 6,236 ayahs × 4 fields per debounced query with one IPC round trip and results capped at 50; cached by exact query key so stale responses cannot render; no per-query disk I/O. |
| NFR-3 | Accessibility per product guidelines: semantic headings/lists/links, full keyboard reach with visible focus, visible text provides accessible names (no aria-label overriding visible words), Arabic text always carries `lang="ar" dir="rtl"`, highlight markup is safe React text, and axe any-impact scans pass on `/quran` in EN and ID. |
| NFR-4 | Robustness: literal (non-regex) matching, Unicode code-point-safe excerpting (never splits a surrogate pair), and no panic on empty, whitespace-only, punctuation-only, diacritic-only, very long, or mixed-script queries. |
| NFR-5 | Quality: Rust core normalization/matching/cap/order tests, Vitest tests for helpers and `QuranList` states, E2E search→reader-jump test, ≥80% changed-line coverage, `pnpm verify` and the integrated track gates pass. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | With an empty, 1-character, or whitespace-only query, no ayah search request is issued and the normal surah list is shown; clearing a query restores the list. | FR-1 |
| AC-2 | Rapid typing issues ayah search for the final trimmed query only after the 300 ms debounce; queries below 2 characters never call the command. | FR-1 |
| AC-3 | Case-insensitive multi-token queries match only ayahs where one field contains all tokens, in any order, in Mushaf order; regex metacharacters are treated literally. | FR-2, FR-3 |
| AC-4 | An undiacritized Arabic query matches Uthmani text containing harakat/tatweel and alef variants; a fully diacritized query matches too; a diacritics-only query returns no matches. | FR-2, FR-3 |
| AC-5 | Result lists never exceed 50; `total_matches` is accurate; a query with more than 50 matches shows the refine note with the correct total; core clamps out-of-range limits. | FR-3, FR-4 |
| AC-6 | A query matching both surah names and ayah text shows both labeled sections; selecting an ayah result navigates to `/quran/{id}?ayah={n}` and the reader jumps to that ayah. | FR-4, FR-5 |
| AC-7 | Every matched field appears once per row with its correct translation label; Arabic excerpt has `lang="ar"` and `dir="rtl"`; matched tokens are highlighted via text nodes; long text is truncated around the first match without splitting surrogate pairs. | FR-5, NFR-3, NFR-4 |
| AC-8 | When only one section has matches, the empty section is omitted; when neither has matches, exactly one localized no-results message appears. | FR-4 |
| AC-9 | Install/rollback invalidation test asserts the new ayah-search query key is invalidated with the quran pack, and search results are recomputed from the active corpus. | FR-6 |
| AC-10 | `en.json` and `id.json` have parity for all new keys; surah names, headings, counts, refine note, and labels render correctly in both locales. | FR-7 |
| AC-11 | If the ayah search fails, the error alert is shown while surah results remain visible, and vice versa; loading and result-count messages are announced via live regions. | FR-8 |
| AC-12 | The `search_ayahs` command is registered, the command-contract test passes with 58 commands, the E2E mock handles it, and the typed frontend wrapper is covered by tests. | FR-9 |
| AC-13 | Playwright covers a search flow with mocked IPC and a11y scans on `/quran` with active results in EN and ID pass with zero axe violations. | NFR-2, NFR-3, NFR-5 |

## Edge Cases

- Empty, 1-character, whitespace-only, punctuation-only, diacritics-only, or bidi-mark-only queries → no matches or no request per FR-1/FR-3.
- Query with regex characters (`.*+?[]()`) → literal matching.
- Query with extra internal whitespace or mixed case → split/collapse and normalize.
- Arabic query without harakat vs. Uthmani text with harakat; alef/ya/ta-marbuta variants.
- Query matching several translations → each matched field shown once, no duplicate ayah rows.
- More than 50 matches → 50 rows plus refine note; total remains accurate.
- Very long field text → excerpt bounded around first match with ellipses.
- Empty/missing Quran corpus → zero results, no panic; pack reload during active search → cache invalidated.
- Stale in-flight response after typing/clearing → never rendered for the current query.
- One query fails (IPC error) → other section still usable; error text localized.
- Locale switch while results are displayed → names/labels/messages update.
- Query with only Arabic diacritics that normalizes to empty → zero matches, no panic.

## Dependencies

- **Tracks:** none.
- **External:** existing bundled, signed `quran` content pack and its data model; existing reader `?ayah=` deep-link support; no new services, credentials, content, or licenses.

## Open Questions & Assumptions

- **Assumption:** Ayah search lives in `rafiq_core::quran` behind a new `search_ayahs` Tauri command rather than client-side JS, keeping domain matching in Rust and reading the live reloaded pack; this adds one command to the contract guard and mock.
- **Assumption:** "2 characters" means trimmed non-whitespace characters; the existing 300 ms debounce and TanStack Query pattern are reused.
- **Assumption:** Arabic normalization uses the folds listed in FR-2 (not stemming, not full morphological normalization); excerpts target ~160 code points with Unicode-safe slicing.
- **Assumption:** Results use Mushaf order with no relevance ranking; the refine note uses `total_matches`.
- **Assumption:** The existing `/quran` search surface is the only entry point; no command-palette item or shortcut is added.
- **Question:** none open.

## References

- `conductor/product.md`, `conductor/product-guidelines.md`, `conductor/tech-stack.md`, `conductor/workflow.md`
- Existing implementation: `crates/rafiq-core/src/quran/mod.rs`, `src-tauri/src/commands/quran.rs`, `src-tauri/src/commands.rs`, `src/lib/quran.ts`, `src/lib/packs.ts`, `src/pages/quran-list.tsx`, `src/pages/quran-reader.tsx`
- Tests: `src/pages/quran-list.test.tsx`, `src/lib/packs.test.ts`, `e2e/quran.spec.ts`, `e2e/a11y/harmonized-pages.a11y.spec.ts`, `e2e/helpers/mock-tauri.ts`
