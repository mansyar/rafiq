# Verification — Phase R1: Review Fixes

- **Track:** `20261218-quran-full-text-search`
- **Phase:** R1 (review fix round 1)
- **Date:** `2026-12-18T07:55:00Z`
- **Branch:** `feat/20261218-quran-full-text-search`
- **Base commit:** `4ce9065`
- **Result:** verified

## Findings Resolved

| Finding | Severity | Resolution |
| --- | --- | --- |
| F1 — Result-count labels lack live-region semantics | High | Added `role="status"` and `aria-live="polite"` to both the surah and ayah result-count labels in `src/pages/quran-list.tsx`; added `announces surah and ayah result counts in live regions once results resolve`; updated the phase-2 AC-11 evidence row. |
| F2 — Search gate counts UTF-16 code units | Medium | Changed the search gate to `Array.from(debounced).length >= 2`; added `keeps the normal surah list for a single astral character and searches two astral characters`; updated the phase-2 AC-1 evidence row. |
| F3 — Ayah search limit duplicated | Low | Extracted `AYAH_SEARCH_LIMIT = 50` and used it for both the `searchAyahs` call and the refine-note condition. |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| verify | `pnpm verify` | 0 | 10/10 steps passed in 24.91s; frontend 67 files / 816 tests (+2); Rust 214 + 6 + 321 + 1 passed; Biome/tsc/rustfmt/clippy clean; packs, audit, diff-coverage, native-smoke, schema-compat steps passed |
| e2e | `pnpm e2e` | 0 | 87 passed (58.0s), including 7 Quran search tests |
| a11y | `pnpm exec playwright test --project=a11y e2e/a11y/harmonized-pages.a11y.spec.ts` | 0 | 6 passed (17.6s), including EN/ID active-search axe scans |
| build | `pnpm build` | 0 | `tsc && vite build`, 2496 modules, built in 1.13s |

## Notes

Fixes are limited to `src/pages/quran-list.tsx`, `src/pages/quran-list.test.tsx`, and the updated phase-2 evidence notes. Delta re-review follows.
