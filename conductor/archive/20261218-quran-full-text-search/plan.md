# Quran Full-Text Search — Implementation Plan

> **Branch:** `feat/20261218-quran-full-text-search`
> **Base:** `main` @ `6b1b377da6859d2cd5202d82b4075bf641aca609`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Core ayah search and command contract

- **Goal:** `rafiq_core::quran` provides normalized token-AND ayah search over Arabic and all three translations, exposed as a registered `search_ayahs` Tauri command with a 58-command contract.
- **Depends on:** none
- **Covers:** FR-2, FR-3, FR-9, NFR-1, NFR-2, NFR-4; AC-3, AC-4, AC-5, AC-12
- **Touches:** `crates/rafiq-core/src/quran/**`, `src-tauri/src/commands/quran.rs`, `src-tauri/src/commands.rs`
- **Verification:** `pnpm verify`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 3478898
- **Evidence:** conductor/tracks/20261218-quran-full-text-search/verification/phase-1.md

- [x] **P1.T1: Implement normalized ayah search in core** — covers: FR-2, FR-3, NFR-2, NFR-4
  - [x] **P1.T1.1: Write failing core tests for normalization and matching** — Latin case, Arabic harakat/tatweel/alef/ya/ta-marbuta/hamza folds, mixed script, token AND within one field, token order independence, literal regex characters, whitespace/punctuation/diacritics-only queries, Mushaf order, limit clamp/default 50, accurate `total_matches`.
  - [x] **P1.T1.2: Implement `search_ayahs` core function and result types** — expose `AyahSearchMatch`/`AyahSearchResponse` with surah id/ayah number/localized names, matched fields with original text, and read from the existing `all_surahs()` snapshot (no new deps, schema, or I/O).
- [x] **P1.T2: Expose and register the `search_ayahs` Tauri command** — covers: FR-3, FR-9
  - [x] **P1.T2.1: Add `search_ayahs_impl` and `#[tauri::command] search_ayahs`** in `src-tauri/src/commands/quran.rs` with unit tests for empty query, limit clamping, and response shape.
  - [x] **P1.T2.2: Register the command and update the contract guard** — add to `generate_handler!`, update `EXPECTED_COMMANDS` from 57 to 58, and keep the exact-list assertion passing.

## Phase 2: Unified Quran search UI

- **Goal:** `/quran` drives surah and ayah search from the existing debounced search box, renders accessible grouped results with safe highlighted excerpts, localized states, and pack-change cache invalidation, with unit coverage.
- **Depends on:** Phase 1
- **Covers:** FR-1, FR-4, FR-5, FR-6, FR-7, FR-8, NFR-3, NFR-4, NFR-5; AC-1, AC-2, AC-5, AC-7, AC-8, AC-9, AC-10, AC-11
- **Touches:** `src/lib/quran.ts`, `src/lib/quran-search.ts`, `src/lib/quran-search.test.ts`, `src/lib/packs.ts`, `src/lib/packs.test.ts`, `src/pages/quran-list.tsx`, `src/pages/quran-list.test.tsx`, `src/i18n/locales/en.json`, `src/i18n/locales/id.json`, `e2e/helpers/mock-tauri.ts`
- **Verification:** `pnpm verify`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 54eb66e
- **Evidence:** conductor/tracks/20261218-quran-full-text-search/verification/phase-2.md

- [x] **P2.T1: Add typed ayah-search API wrapper and display helpers** — covers: FR-3, FR-5, FR-9, NFR-3, NFR-4
  - [x] **P2.T1.1: Add `searchAyahs` wrapper and response types** in `src/lib/quran.ts`, with frontend normalization/token helpers matching the core rules.
  - [x] **P2.T1.2: Implement safe excerpt and highlight helpers** with tests for ~160 code-point truncation around the first match, Unicode-safe slicing, Arabic harakat/alef normalization with index mapping, literal tokens, and no HTML injection.
- [x] **P2.T2: Add localized strings and pack-change invalidation** — covers: FR-6, FR-7
  - [x] **P2.T2.1: Add EN/ID keys** for search label/placeholder, section headings, counts, refine note, no-results/loading/error text, and matched-field labels; keep locale parity.
  - [x] **P2.T2.2: Add `['quran-ayah-search']` to `QURAN_QUERY_KEYS`** and update `packs.test.ts` so installing/rolling back the quran pack invalidates ayah results.
- [x] **P2.T3: Build unified search sections and states in `QuranList`** — covers: FR-1, FR-4, FR-5, FR-8, NFR-3
  - [x] **P2.T3.1: Wire independent surah and ayah queries** to the same trimmed, 2+ character, 300 ms debounced value; keep the surah list below the threshold and restore it when cleared.
  - [x] **P2.T3.2: Render labeled sections, ayah result rows, refine note, and combined empty state** — localized surah name + `surah:ayah` reference, per-matched-field excerpts (Arabic `lang="ar" dir="rtl"` with Arabic font; translation labels), highlighted tokens, deep links `/quran/{id}?ayah={n}`, and accessible status/alert regions.
  - [x] **P2.T3.3: Add `QuranList` unit tests** for gating/debounce, both/one/no sections, refine note, loading/error isolation, locale switching, RTL attributes, highlight rendering, and deep-link hrefs.
  - [x] **P2.T3.4: Add the `search_ayahs` case to the E2E Tauri mock** so mocked runs never fall through on search queries.

## Phase 3: E2E search flow and accessibility coverage

- **Goal:** Playwright proves the ayah search-to-reader jump with mocked IPC, and axe scans on `/quran` with active ayah results pass in EN and ID.
- **Depends on:** Phase 2
- **Covers:** FR-5, NFR-3, NFR-5; AC-6, AC-13
- **Touches:** `e2e/quran.spec.ts`, `e2e/a11y/harmonized-pages.a11y.spec.ts`
- **Verification:** `pnpm verify`, `pnpm e2e`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** a5ceec2
- **Evidence:** conductor/tracks/20261218-quran-full-text-search/verification/phase-3.md

- [x] **P3.T1: Add E2E coverage for ayah search and reader jump** — covers: FR-4, FR-5
  - [x] **P3.T1.1: Test unified results and navigation** — type a query that matches surah names and ayah fields, assert the labeled sections, select an ayah result, and verify `/quran/{id}?ayah={n}` and the reader jump target.
  - [x] **P3.T1.2: Test search states end to end** — under-threshold list, single-section result, refine note for >50 matches, and localized empty state in EN and ID; assert Arabic excerpts expose `lang="ar"`/`dir="rtl"`.
- [x] **P3.T2: Audit active search results with axe** — covers: NFR-3
  - [x] **P3.T2.1: Extend the harmonized-pages a11y `/quran` checks** to type an ayah query and wait for result rows before auditing, in both locales, keeping zero axe violations of any impact.
