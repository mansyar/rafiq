## Summary

Extend the Quran tab's existing search box to search ayah text offline across Uthmani Arabic and all three bundled translations (Sahih, Clear, Kemenag). Results appear in labeled Surahs and Ayahs sections with safe highlighted excerpts, localized EN/ID states, accessible live regions, and deep links that open the reader at the selected ayah.

## Track

- **ID:** `20261218-quran-full-text-search`
- **Type:** `feature`
- **Spec:** [`conductor/archive/20261218-quran-full-text-search/spec.md`](conductor/archive/20261218-quran-full-text-search/spec.md)
- **Plan:** [`conductor/archive/20261218-quran-full-text-search/plan.md`](conductor/archive/20261218-quran-full-text-search/plan.md)
- **Review:** [`conductor/archive/20261218-quran-full-text-search/review.md`](conductor/archive/20261218-quran-full-text-search/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Core ayah search and command contract | Normalized token-AND ayah search in `rafiq_core::quran` and registered `search_ayahs` command (57→58 contract) | verified | `3478898` | 18 core search tests + 3 command tests; no new dependencies or schema changes |
| 2: Unified Quran search UI | Shared debounced surah/ayah search, accessible grouped results, safe excerpts/highlights, EN/ID states, pack invalidation | verified | `54eb66e` | 18 helper/wrapper tests + 13 QuranList search tests; review fixes in `affcaa6` |
| 3: E2E search flow and accessibility coverage | Playwright search→reader jump with mocked IPC and EN/ID axe scans on active results | verified | `a5ceec2` | 7 new E2E tests; active-result axe scans EN/ID |

## Requirements

- [x] `FR-1` — Trimmed ≥2-character (code-point) query gate with 300 ms debounce; below threshold keeps normal surah list and issues no ayah search (tests: `src/pages/quran-list.test.tsx`, `e2e/quran.spec.ts`)
- [x] `FR-2` — Core normalized literal token-AND matching across Arabic and all three translations; Latin case-insensitive, Arabic harakat/tatweel/variant folds, any token order, Mushaf order (test: `crates/rafiq-core/src/quran/search.rs`)
- [x] `FR-3` — Structured capped response (1–50, default 50), accurate `total_matches`, matched-field original text, safe empty/short queries (tests: `crates/rafiq-core/src/quran/search.rs`, `src-tauri/src/commands/quran.rs`)
- [x] `FR-4` — Labeled Surahs/Ayahs sections, max 20 surahs / 50 ayahs, omit empty sections, single localized empty state, refine note for >50 matches (tests: `src/pages/quran-list.test.tsx`, `e2e/quran.spec.ts`)
- [x] `FR-5` — Ayah rows link to `/quran/{id}?ayah={n}` with localized surah name, `surah:ayah` ref, per-match ~160 code-point excerpts, RTL Arabic attributes/font, React-text highlighting (tests: `src/lib/quran-search.test.ts`, `src/pages/quran-list.test.tsx`, `e2e/quran.spec.ts`)
- [x] `FR-6` — Search reads the active signed Quran corpus; quran pack install/rollback invalidates the ayah-search query key (test: `src/lib/packs.test.ts`)
- [x] `FR-7` — English/Indonesian i18n parity for search labels, headings, counts, states, and field labels; localized surah names (tests: `src/lib/locale.test.ts`, `src/pages/quran-list.test.tsx`)
- [x] `FR-8` — Independent surah/ayah queries and loading/error/empty states; `role="status"` live regions for loading, counts, refine note, empty state; `role="alert"` for errors (tests: `src/pages/quran-list.test.tsx`)
- [x] `FR-9` — `search_ayahs` Tauri command over tested core function, typed frontend wrapper, 58-command contract guard, and E2E mock handling (tests: `src-tauri/src/commands.rs`, `src-tauri/src/commands/quran.rs`, `src/lib/quran-search.test.ts`, `e2e/helpers/mock-tauri.ts`)
- [x] `NFR-1` — Offline/privacy-first: no network calls, telemetry, schema changes, new dependencies, or content sources
- [x] `NFR-2` — Single in-memory scan, one IPC round trip per debounced query, exact-key query caching, no per-query disk I/O
- [x] `NFR-3` — Accessible headings/lists/links, keyboard reach, visible-text names, Arabic `lang`/`dir`, safe highlighting, axe zero violations on `/quran` active results (EN/ID)
- [x] `NFR-4` — Literal regex-safe matching, Unicode-safe excerpt slicing, no panics on edge-case queries
- [x] `NFR-5` — Rust/Vitest/E2E/a11y coverage, ≥80% changed-line coverage, `pnpm verify` and integrated gates pass
- [x] `AC-1` — Empty/1-char/whitespace queries issue no ayah request and show normal list; clearing restores it (`src/pages/quran-list.test.tsx`, `e2e/quran.spec.ts`)
- [x] `AC-2` — Debounce sends final trimmed query only; below-threshold queries never call command (`src/pages/quran-list.test.tsx`, `e2e/quran.spec.ts`)
- [x] `AC-3` — Case-insensitive multi-token AND in any order, Mushaf order, regex chars literal (`crates/rafiq-core/src/quran/search.rs`)
- [x] `AC-4` — Undiacritized/diacritized Arabic variant matching; diacritics-only returns no matches (`crates/rafiq-core/src/quran/search.rs`)
- [x] `AC-5` — Cap at 50, accurate total, refine note with correct total, limit clamping (`crates/rafiq-core/src/quran/search.rs`, `src/pages/quran-list.test.tsx`, `e2e/quran.spec.ts`)
- [x] `AC-6` — Both labeled sections render and selecting ayah opens `/quran/{id}?ayah={n}` at the reader jump target (`e2e/quran.spec.ts`)
- [x] `AC-7` — Each matched field appears once with correct label, Arabic RTL attributes, highlighted text nodes, Unicode-safe truncation around first match (`src/lib/quran-search.test.ts`, `src/pages/quran-list.test.tsx`)
- [x] `AC-8` — Single-section results omit empty section; no matches shows exactly one localized empty state (`src/pages/quran-list.test.tsx`, `e2e/quran.spec.ts`)
- [x] `AC-9` — Pack install/rollback invalidation includes ayah-search key (`src/lib/packs.test.ts`)
- [x] `AC-10` — EN/ID locale parity and correct rendering in both locales (`src/lib/locale.test.ts`, `src/pages/quran-list.test.tsx`, `e2e/quran.spec.ts`)
- [x] `AC-11` — Ayah error leaves surah results usable and vice versa; loading and result-count messages are live regions (`src/pages/quran-list.test.tsx`)
- [x] `AC-12` — Registered `search_ayahs`, 58-command contract, E2E mock, typed wrapper tested (`src-tauri/src/commands.rs`, `src-tauri/src/commands/quran.rs`, `src/lib/quran-search.test.ts`)
- [x] `AC-13` — Playwright search flow with mocked IPC and zero-violation axe scans on active `/quran` results in EN/ID (`e2e/quran.spec.ts`, `e2e/a11y/harmonized-pages.a11y.spec.ts`)

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static + unit | `pnpm verify` | pass | `conductor/archive/20261218-quran-full-text-search/verification/integrated.md` — 10/10 steps; frontend 816 tests; Rust 542 tests |
| E2E | `pnpm e2e` | pass | `conductor/archive/20261218-quran-full-text-search/verification/integrated.md` — 87 passed |
| a11y | `pnpm exec playwright test --project=a11y e2e/a11y/harmonized-pages.a11y.spec.ts` | pass | `conductor/archive/20261218-quran-full-text-search/verification/integrated.md` — 6 passed incl. active-search axe EN/ID |
| coverage | `pnpm test:coverage` / `cargo llvm-cov` / `pnpm coverage:diff --base origin/main` | pass | `conductor/archive/20261218-quran-full-text-search/verification/integrated.md` — diff coverage TS 97.6%, Rust 83.2% (gate 80%) |
| audit | `pnpm audit:ci` | pass | `conductor/archive/20261218-quran-full-text-search/verification/integrated.md` — 0 vulnerabilities |
| build | `pnpm build` | pass | `conductor/archive/20261218-quran-full-text-search/verification/integrated.md` |
| native | `pnpm native:smoke` | pass | `conductor/archive/20261218-quran-full-text-search/verification/integrated.md` — Windows packaged exe IPC/migration/backup-restore smoke |

## Media

Unified Quran search on `/quran` showing the Surahs and Ayahs sections with highlighted excerpts for the query "Yusuf" (captured on the branch at `de3a0d4`, code tree unchanged since `affcaa6`):

![Unified Quran search results](https://github.com/user-attachments/assets/d5641637-0711-48c1-bcbf-5fffdcc395cb)

## Review

- **Verdict:** `PASS`
- **Rounds:** 2 (round 1 BLOCK; round 2 delta PASS)
- **Fixed:** 3 findings (F1 live-region count labels, F2 code-point search gate, F3 search-limit constant)
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- None. All changes stayed within the planned Touches; schema remains v4 and no dependencies were added.
- Risk: search is an in-memory scan over 6,236 ayahs × 4 fields per debounced query, bounded by the 300 ms debounce and 50-row cap; measured under the integrated coverage/E2E layers.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No schema migration or data changes; reverting restores surah-name-only search and removes the `search_ayahs` command (contract returns 57→58 reverse).
