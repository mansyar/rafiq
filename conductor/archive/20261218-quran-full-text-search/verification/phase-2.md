# Phase 2 Verification — Unified Quran search UI

| Field | Value |
| --- | --- |
| Track | `20261218-quran-full-text-search` — Quran full-text search |
| Phase | 2 — Unified Quran search UI |
| Date | 2026-12-18 |
| Branch | `feat/20261218-quran-full-text-search` |
| Phase base | `49a68b3e2020e3325d96e13354999726f5cb6219` |
| Phase head | `2c7f0fd4813ba5b3333e24ee184fb450d79cf8cd` |
| Result | **verified** |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (targeted, helpers) | `pnpm exec vitest run src/lib/quran-search.test.ts` | 0 | 18 tests passed: normalization/tokenization, excerpt truncation/surrogate safety, Arabic index mapping, literal tokens/markup, `searchAyahs` wrapper |
| unit (targeted, packs) | `pnpm exec vitest run src/lib/packs.test.ts src/lib/locale.test.ts` | 0 | 25 tests passed: quran pack invalidation includes `quran-ayah-search`; EN/ID catalog parity and placeholders match |
| unit (targeted, UI) | `pnpm exec vitest run src/pages/quran-list.test.tsx src/test/arabic-semantics.test.tsx` | 0 | 31 tests passed: 13 new unified-search cases plus existing list/notes/continue and Arabic semantics tests |
| unit (targeted, all touched suites) | `pnpm exec vitest run src/pages/quran-list.test.tsx src/lib/quran-search.test.ts src/lib/packs.test.ts src/lib/locale.test.ts src/test/arabic-semantics.test.tsx` | 0 | 5 files, 74 tests passed |
| static (targeted) | `pnpm exec tsc --noEmit` | 0 | Typecheck clean |
| static (UI) | `pnpm verify` → `pnpm check:ui` | 0 | Biome checked 269 files with no fixes; `tsc --noEmit` clean |
| static (Rust) | `pnpm verify` → `pnpm check:rust` | 0 | `cargo fmt --all --check` clean; workspace Clippy `-D warnings` clean |
| unit (frontend) | `pnpm verify` → `pnpm test` | 0 | 67 files, 814 tests passed (up from 66 files / 783 tests) |
| unit (Rust) | `pnpm verify` → `cargo test --workspace` | 0 | 214 app unit + 6 storage integration + 321 `rafiq-core` + 1 pack-startup pack seeding test passed, 0 failed |
| unit (packs) | `pnpm verify` → `pnpm test:packs` | 0 | 7 tests passed |
| unit (audit) | `pnpm verify` → `pnpm test:audit` | 0 | 38 tests passed |
| unit (diff-coverage) | `pnpm verify` → `pnpm test:diff-coverage` | 0 | 21 tests passed |
| unit (native-smoke) | `pnpm verify` → `pnpm test:native-smoke` | 0 | 89 tests passed |
| unit (schema-compat) | `pnpm verify` → `pnpm test:schema-compat` | 0 | 13 tests passed |
| gate (versions) | `pnpm verify` → `pnpm check:versions` | 0 | package / tauri / app / core / lock all `1.8.0` |
| gate | `pnpm verify` | 0 | Summary: 10/10 steps passed in 26.47s |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | With an empty, 1-character, or whitespace-only query, no ayah search request is issued and the normal surah list is shown; clearing a query restores the list. | `src/pages/quran-list.test.tsx`: `keeps the surah list and issues no ayah search below the 2-character threshold` (single `a`, whitespace-only `   `; asserts `searchAyahs`/`searchSurahs` not called and list still visible), `keeps the normal surah list for a single astral character and searches two astral characters`, `restores the surah list when the query is cleared` (clears back to filtered list only once) | pass |
| AC-2 | Rapid typing issues ayah search for the final trimmed query only after the 300 ms debounce; queries below 2 characters never call the command. | `src/pages/quran-list.test.tsx`: `debounces rapid typing to the final trimmed query only` (types `a`, `al`, `  Allah  `, asserts no call before debounce, then exactly one `searchSurahs('Allah', 20)` and one `searchAyahs('Allah', 50)`); below-threshold case in AC-1 test | pass |
| AC-5 | Result lists never exceed 50; `total_matches` is accurate; a query with more than 50 matches shows the refine note with the correct total; core clamps out-of-range limits. | `src/pages/quran-list.test.tsx`: `shows the refine note with the correct total when more than 50 ayahs match` (50 rows, `total_matches: 73` → `Showing first 50 of 73 — refine your search`, count `73 ayahs`); core clamping verified in Phase 1 (`limit_defaults_to_50_and_clamps_out_of_range_values`, `search_ayahs_impl_clamps_limit_to_1_through_50`) | pass |
| AC-7 | Every matched field appears once per row with its correct translation label; Arabic excerpt has `lang="ar"` and `dir="rtl"`; matched tokens are highlighted via text nodes; long text is truncated around the first match without splitting surrogate pairs. | `src/pages/quran-list.test.tsx`: `renders labeled sections with ayah details, highlights, RTL attributes and deep links` (Arabic + Sahih labels, Arabic `lang="ar"`, `dir="rtl"`, `font-arabic`, `<mark>` token, `2:255` reference, deep link `/quran/2?ayah=255`), `renders HTML-like excerpt text as plain text without injection`; `src/lib/quran-search.test.ts`: truncation to 160 code points around first match, no ellipsis within limit, surrogate-pair safety, Arabic harakat/alef index mapping, literal token matching, HTML-like markup stays plain text; `src/test/arabic-semantics.test.tsx` passes | pass |
| AC-8 | When only one section has matches, the empty section is omitted; when neither has matches, exactly one localized no-results message appears. | `src/pages/quran-list.test.tsx`: `omits the empty ayah section when only surahs match`, `omits the empty surah section when only ayahs match`, `shows exactly one no-results message when neither section matches` (`findAllByText('No results for “zzzz”')` has length 1) | pass |
| AC-9 | Install/rollback invalidation test asserts the new ayah-search query key is invalidated with the quran pack, and search results are recomputed from the active corpus. | `src/lib/packs.ts`: `['quran-ayah-search']` in `QURAN_QUERY_KEYS`; `src/lib/packs.test.ts`: quran invalidation asserts `['quran-ayah-search']`, cities and daily_hijri tests assert it is not invalidated; `src/pages/quran-list.tsx` uses `queryKey: ['quran-ayah-search', debounced]` and calls `searchAyahs`, which reads the active pack through the core registry | pass |
| AC-10 | `en.json` and `id.json` have parity for all new keys; surah names, headings, counts, refine note, and labels render correctly in both locales. | `src/lib/locale.test.ts` parity + placeholder tests pass; `src/pages/quran-list.test.tsx`: `updates surah names, labels, and counts when switching to Indonesian` (headings `Surah`/`Ayat`, `Arab`, `1 ayat`, Indonesian localized surah name `Sapi`, input label) | pass |
| AC-11 | If the ayah search fails, the error alert is shown while surah results remain visible, and vice versa; loading and result-count messages are announced via live regions. | `src/pages/quran-list.test.tsx`: `keeps surah results visible when ayah search fails` (`role="alert"` message while Surah results stay), `keeps ayah results visible when surah search fails` (surah alert while ayah link stays), `announces ayah loading in a live region without blocking surah results` (`role="status"` `Searching ayahs…` while surahs render), `announces surah and ayah result counts in live regions once results resolve` (both count labels `role="status"` + `aria-live="polite"`; added in review fix round 1) | pass |

## Tasks

| Task | Status | Commit | Evidence |
| --- | --- | --- | --- |
| P2.T1 — Add typed ayah-search API wrapper and display helpers | done | `bdec5ac` | `src/lib/quran.ts` (`AyahSearchField`, `MatchedAyahField`, `AyahSearchMatch`, `AyahSearchResponse`, `searchAyahs`); `src/lib/quran-search.ts` (`normalizeAyahSearchText`, `tokenizeAyahQuery`, `buildAyahExcerpt`); `src/lib/quran-search.test.ts` (18 tests) |
| P2.T2 — Add localized strings and pack-change invalidation | done | `815b41f` | `src/i18n/locales/en.json`, `src/i18n/locales/id.json` (`quran.search.*` keys for label/placeholder, headings, plural counts, loading/error, refine note, no-results, field labels; removed obsolete `quran.searchPlaceholder`/`quran.noResults`); `src/lib/packs.ts` (`['quran-ayah-search']`); `src/lib/packs.test.ts` |
| P2.T3 — Build unified search sections and states in `QuranList` | done | `2c7f0fd` | `src/pages/quran-list.tsx` (shared trimmed 300 ms debounced gate, independent surah/ayah queries, labeled sections, `AyahResultRow` with safe excerpts/highlights/RTL Arabic, refine note, combined empty state, live regions); `src/pages/quran-list.test.tsx` (13 new tests); `e2e/helpers/mock-tauri.ts` (`search_ayahs` case with mock normalization/matching); plural count keys refined in the two locale catalogs |

## Evidence Paths

- `src/lib/quran.ts` — typed ayah-search response types and `searchAyahs` invoke wrapper
- `src/lib/quran-search.ts` — frontend normalization/tokenization mirroring core rules, Unicode-safe excerpt and highlight segment builder
- `src/lib/quran-search.test.ts` — 18 helper and wrapper tests
- `src/lib/packs.ts` — `['quran-ayah-search']` added to `QURAN_QUERY_KEYS`
- `src/lib/packs.test.ts` — quran invalidation asserts the ayah-search key; other packs excluded
- `src/pages/quran-list.tsx` — unified search UI, sections, states, ayah result rows, accessible regions
- `src/pages/quran-list.test.tsx` — 13 new unified-search unit tests (26 total in file)
- `src/i18n/locales/en.json` and `src/i18n/locales/id.json` — `quran.search.*` localized keys with EN/ID parity
- `e2e/helpers/mock-tauri.ts` — `search_ayahs` mock case and matching normalization over bundled Quran data
- `conductor/tracks/20261218-quran-full-text-search/verification/phase-2.md` — this report

## Deviations

None. All code and test changes stayed within the phase `Touches`; no new dependency, schema change, content source, network call, or Conductor state file was edited. The `quran.search.*` catalog work from P2.T2 was refined with plural count keys (`surahCount_one/_other`, `ayahCount_one/_other`) in the P2.T3 commit to avoid "1 surahs"/"1 ayahs" copy; both catalogs remained in parity.

## Notes

- `searchAyahs(query, limit)` sends `search_ayahs` with `limit: null` when omitted and passes explicit limits through; the `/quran` UI calls it with limit `50` and `searchSurahs` with `20`, matching FR-4.
- Frontend normalization mirrors the Rust core: strips harakat/Quranic marks/tatweel/bidi marks, folds alef/ya/ta-marbuta/hamza variants, lowercases Latin, keeps punctuation literal, and filters whitespace/punctuation/diacritics-only tokens. Highlighting uses code-point arrays with an index map back to the original text, so vocalized Uthmani words are highlighted intact and surrogate pairs are never split.
- Excerpts default to 160 code points centered on the first matching token, with `…` only where truncated; segments are plain strings rendered as React text (`<mark>` for matches, no HTML injection).
- The search input uses a visible label (`quran.search.label`) plus placeholder (`quran.search.placeholder`) instead of an overriding `aria-label`, matching NFR-3.
- `pnpm verify` ran synchronously to completion: all 10 steps passed in 26.47s. Frontend count grew from 66 files / 783 tests to 67 files / 814 tests; Rust count remains 542 passed / 0 failed.

## Primary verification

| Field | Value |
| --- | --- |
| Verified by | Primary implementation session |
| Date | 2026-12-18 |
| Phase guard | `python .../phase_guard.py --track 20261218-quran-full-text-search --phase 2 --reported-commits bdec5ac,815b41f,2c7f0fd,b728ce2` — `ok: true`, clean working tree, no state/secret violations, no outside touches, `squash_guard.can_squash: true` |
| Verification command | `pnpm verify` |
| Exit code | 0 |
| Result | `[verify] summary: 10/10 steps passed in 24.62s` |
| Test counts observed | Frontend 67 files / 814 tests passed; Rust 214 app + 6 storage + 321 core + 1 pack = 542 passed, 0 failed |
| Static checks | Biome 269 files clean; `tsc --noEmit`; `cargo fmt --all --check`; workspace Clippy `-D warnings` clean |
| Acceptance review | AC-1, AC-2, AC-5, AC-7, AC-8, AC-9, AC-10, AC-11 reviewed against source and tests — pass |

Primary read `src/pages/quran-list.tsx`, `src/lib/quran.ts`, `src/lib/quran-search.ts`, the EN/ID search catalogs, and the phase evidence; the implementation matches FR-1 and FR-4 through FR-8 and stays within the phase Touches. Phase accepted and squashed into a single phase commit.
