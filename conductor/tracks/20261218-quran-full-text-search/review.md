# Review: Quran full-text search

- **Track:** `20261218-quran-full-text-search`
- **Type:** `feature`
- **Branch:** `feat/20261218-quran-full-text-search`
- **Range:** `6b1b377da6859d2cd5202d82b4075bf641aca609..affcaa6`
- **Date:** `2026-12-18T07:55:08Z`
- **Verdict:** `PASS`

## Summary

Round 1 returned BLOCK for three findings (F1 High live-region count labels, F2 Medium code-point search gate, F3 Low duplicated search-limit literal). All three were fixed with tests in `affcaa6`, and delta re-review of `4ce9065..affcaa6` returned PASS with no findings and no new defects. The implementation follows the plan and spec across Rust core, IPC contract, frontend helpers, UI, pack invalidation, locales, and E2E/a11y coverage; all requirements are covered. The original review ran on a large diff using per-phase diffs plus a cross-phase integration diff, followed by a focused fix-delta re-review.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `pnpm verify` | pass | 10/10 steps in 27.93s; frontend 67 files/814 tests; Rust 542 passed; packs 7; schema-compat 13 |
| test | `pnpm e2e` | pass | 87 passed including 7 Quran search tests |
| a11y | `pnpm exec playwright test --project=a11y e2e/a11y/harmonized-pages.a11y.spec.ts` | pass | 6 passed including EN/ID active-search axe scans |
| coverage | `cargo llvm-cov --workspace --all-features --cobertura --output-path coverage/cobertura.xml` | pass | 542 Rust tests under instrumentation; Cobertura produced |
| coverage | `pnpm test:coverage` | pass | 67 files/814 tests; 94.01% statements, 87.59% branches, 95.26% functions, 96.04% lines |
| coverage | `pnpm coverage:diff --base origin/main` | pass | TS 121/124 (97.6%), Rust 84/101 (83.2%), threshold 80% |
| audit | `pnpm audit:ci` | pass | 0 Cargo/npm vulnerabilities |
| lint | `pnpm check` (inside `pnpm verify`) | pass | Biome clean; rustfmt + clippy `-D warnings` clean |
| typecheck | `pnpm exec tsc --noEmit` (inside `pnpm verify`) | pass | clean |
| build | `pnpm build` | pass | `tsc && vite build`, 2496 modules |
| native | `pnpm native:smoke` | pass | packaged Windows exe build/launch, migration, IPC, backup/restore smoke passed |

Checks were reused from `verification/integrated.md` (integrated code tree at `8e1289a`; subsequent `8d896db` changed only README/CHANGELOG/tech-stack docs, no application or test code). After the round-1 fixes in `affcaa6`, the affected layers were re-run: `pnpm verify` passed 10/10 in 24.91s (frontend 67 files/816 tests, +2), `pnpm e2e` passed 87/87 (58.0s), targeted a11y passed 6/6 (17.6s), and `pnpm build` passed; see `verification/phase-R1.md`.

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P2.T3.1, P2.T3.3, P3.T1.2 | `src/pages/quran-list.test.tsx`, `e2e/quran.spec.ts` | covered |
| FR-2 | P1.T1.1, P1.T1.2 | `crates/rafiq-core/src/quran/search.rs`, `src/lib/quran-search.test.ts` | covered |
| FR-3 | P1.T1.2, P1.T2.1, P2.T1.1 | `crates/rafiq-core/src/quran/search.rs`, `src-tauri/src/commands/quran.rs` | covered |
| FR-4 | P2.T3.2, P2.T3.3, P3.T1.2 | `src/pages/quran-list.test.tsx`, `e2e/quran.spec.ts` | covered |
| FR-5 | P2.T1.2, P2.T3.2, P2.T3.3, P3.T1 | `src/lib/quran-search.test.ts`, `src/pages/quran-list.test.tsx`, `e2e/quran.spec.ts` | covered |
| FR-6 | P2.T2.2 | `src/lib/packs.test.ts` | covered |
| FR-7 | P2.T2.1, P2.T3.3 | `src/lib/locale.test.ts`, `src/pages/quran-list.test.tsx` | covered |
| FR-8 | P2.T3.2, P2.T3.3 | `src/pages/quran-list.test.tsx` | covered |
| FR-9 | P1.T2.1, P1.T2.2, P2.T1.1, P2.T3.4 | `src-tauri/src/commands.rs`, `src-tauri/src/commands/quran.rs`, `src/lib/quran-search.test.ts`, `e2e/helpers/mock-tauri.ts` | covered |
| NFR-1 | P1.T1.2, P2.T1.1, P2.T3.4 | `pnpm verify`, `pnpm audit:ci`, `pnpm native:smoke` | covered |
| NFR-2 | P1.T1.2, P1.T2.1, P2.T3.1 | `crates/rafiq-core/src/quran/search.rs`, `src-tauri/src/commands/quran.rs`, `src/pages/quran-list.test.tsx`, `e2e/quran.spec.ts` | covered |
| NFR-3 | P2.T1.2, P2.T3.2, P2.T3.3, P3.T2.1 | `src/pages/quran-list.test.tsx`, `src/test/arabic-semantics.test.tsx`, `e2e/a11y/harmonized-pages.a11y.spec.ts` | covered |
| NFR-4 | P1.T1.1, P1.T1.2, P2.T1.2 | `crates/rafiq-core/src/quran/search.rs`, `src/lib/quran-search.test.ts` | covered |
| NFR-5 | P1.T1.1, P1.T2.1, P2.T3.3, P3.T1.1, P3.T2.1 | `pnpm verify`, `pnpm e2e`, `pnpm coverage:diff --base origin/main`, `pnpm build` | covered |
| AC-1 | P2.T3.1, P2.T3.3 | `src/pages/quran-list.test.tsx`, `e2e/quran.spec.ts` | covered |
| AC-2 | P2.T3.1, P2.T3.3 | `src/pages/quran-list.test.tsx` | covered |
| AC-3 | P1.T1.1, P1.T1.2 | `crates/rafiq-core/src/quran/search.rs` | covered |
| AC-4 | P1.T1.1, P1.T1.2 | `crates/rafiq-core/src/quran/search.rs` | covered |
| AC-5 | P1.T1.2, P1.T2.1, P2.T3.2 | `crates/rafiq-core/src/quran/search.rs`, `src-tauri/src/commands/quran.rs`, `src/pages/quran-list.test.tsx`, `e2e/quran.spec.ts` | covered |
| AC-6 | P2.T3.2, P3.T1.1 | `e2e/quran.spec.ts` | covered |
| AC-7 | P2.T1.2, P2.T3.2 | `src/lib/quran-search.test.ts`, `src/pages/quran-list.test.tsx` | covered |
| AC-8 | P2.T3.2, P2.T3.3 | `src/pages/quran-list.test.tsx`, `e2e/quran.spec.ts` | covered |
| AC-9 | P2.T2.2 | `src/lib/packs.test.ts` | covered |
| AC-10 | P2.T2.1, P2.T3.3 | `src/lib/locale.test.ts`, `src/pages/quran-list.test.tsx` | covered |
| AC-11 | P2.T3.2, P2.T3.3 | `src/pages/quran-list.test.tsx`, `e2e/a11y/harmonized-pages.a11y.spec.ts` | covered |
| AC-12 | P1.T2.1, P1.T2.2, P2.T1.1, P2.T3.4 | `src-tauri/src/commands.rs`, `src-tauri/src/commands/quran.rs`, `src/lib/quran-search.test.ts`, `e2e/quran.spec.ts` | covered |
| AC-13 | P3.T1, P3.T2.1 | `e2e/quran.spec.ts`, `e2e/a11y/harmonized-pages.a11y.spec.ts` | covered |

## Findings

### Critical

- none

### High

- **F1 — Result-count labels lack live-region semantics** — **Resolved in `affcaa6`**
  - **File:** `src/pages/quran-list.tsx:387, 416`
  - **What:** The localized surah and ayah result-count labels (`N surah(s)`, `N ayah(s)`) are plain `<span>` elements with no live-region semantics. Loading messages, refine note, and no-results use `role="status"`, but the result-count messages themselves are not announced.
  - **Why:** AC-11 and FR-8 require loading and result-count messages to be announced via live regions. Screen-reader users receive no announcement of how many surah/ayah results resolved, and the phase-2 AC-11 evidence only covers loading and errors, not counts.
  - **Fix:** Add `role="status"` (with `aria-live="polite"` if explicit) to the count labels at lines 387 and 416, or wrap both count messages in a single appropriately placed live region; keep the visible text as the accessible name.
  - **Requirement:** AC-11 / FR-8
  - **Test gap:** Add a QuranList test asserting the result count texts are exposed with `role="status"` (both when results exist and after debounce resolves), and update the phase-2 AC-11 evidence accordingly.

### Medium

- **F2 — Search gate counts UTF-16 code units instead of characters** — **Resolved in `affcaa6`**
  - **File:** `src/pages/quran-list.tsx:110`
  - **What:** `debounced.length >= 2` counts UTF-16 code units. A one-code-point astral character such as an emoji (`😀`) has length 2 and triggers both `searchSurahs` and `searchAyahs`, while the Rust core treats it as one character and returns zero matches.
  - **Why:** FR-1 and AC-1 require a query of at least two characters (one-character queries must issue no ayah search request and keep the normal surah list). For astral input the UI exceeds the threshold, sends unnecessary IPC requests, leaves the normal list, and shows "No results".
  - **Fix:** Compute the threshold by code points (`Array.from(debounced).length >= 2`) and keep the corresponding unit test aligned with the Rust/mock threshold.
  - **Requirement:** FR-1 / AC-1
  - **Test gap:** Add a QuranList test typing a single astral character (e.g. `😀`) and asserting debounce leaves `searchAyahs`/`searchSurahs` uncalled and the normal surah list visible, while a two-character astral query still searches.

### Low

- **F3 — Ayah search limit duplicated as a literal** — **Resolved in `affcaa6`**
  - **File:** `src/pages/quran-list.tsx:449`
  - **What:** The refine-note condition hardcodes the literal `50` (`total_matches > 50`), duplicating the limit passed to `searchAyahs` at line 127.
  - **Why:** If the ayah search limit changes, the refine condition can drift from the query limit.
  - **Fix:** Extract a single `AYAH_SEARCH_LIMIT` constant (50) and use it for both the `searchAyahs` call and the refine condition, or base the condition on `ayahResponse.total_matches > ayahMatches.length`.
  - **Requirement:** FR-4
  - **Test gap:** none

## Overrides

- none

## Plan compliance

All three planned phases are marked verified with checkpoints and evidence (`phase-1.md`, `phase-2.md`, `phase-3.md`). All 22 tasks are checked and implemented within the planned Touches. Integrated verification is recorded in `verification/integrated.md`. Pre-review documentation sync committed as `8d896db`.

## Out of scope

- none

## Debt

- none

## Doc sync

`none` — the round-1 fixes aligned implementation with existing spec behavior and changed no documented contract; the pre-review doc sync in `8d896db` remains accurate. Re-verification of the fixes is recorded in `verification/phase-R1.md` and reflected in `verification/integrated.md`.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | BLOCK | 0 | 1 | 1 | 1 | F1, F2, F3 |
| 2 (delta `4ce9065..affcaa6`) | PASS | 0 | 0 | 0 | 0 | — |
