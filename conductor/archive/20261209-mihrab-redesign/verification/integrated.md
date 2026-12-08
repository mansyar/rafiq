# Integrated Verification — Mihrab UI redesign

- **Track:** `20261209-mihrab-redesign`
- **Phase:** Integrated verification (whole track)
- **Date:** `2026-12-09T08:43:08+11:00`
- **Branch:** `t3/mihrab-redesign`
- **Base commit:** `4a23b34235df6fe6e7c44fe16806feb4c7e578e8` (`main`)
- **Head commit:** `ada1a4ee2254880fedc46ddfd1af307db5879e5a` (source head `f12042b25db9f28d1be7c0045fc3799a1f4d142b`; gates ran on this tree)
- **Result:** `verified`

## Commands

Run by the primary agent synchronously, foreground, on the final tree at `ada1a4e`.

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| gate | `pnpm verify` | 0 | check:versions (1.6.1), biome, `tsc --noEmit`, vitest 54 files / 609 tests, audit/native-smoke/schema-compat/diff-coverage script tests, cargo fmt + clippy `-D warnings`, cargo tests 194 + 6 + 297 passed |
| audit | `pnpm audit:ci` | 0 | Cargo audit gate PASS (0 vulnerabilities); pnpm audit gate PASS (0 vulnerabilities) |
| build | `pnpm build` | 0 | Vite production build succeeded (chunk-size warning only, pre-existing) |
| a11y | `pnpm test:a11y` | 0 | 21 passed, incl. new harmonized-pages EN+ID light + dark axe tests (Today, Calendar, Quran list/bookmarks, prayer log) and keyboard specs |
| e2e | `pnpm e2e` | 0 | 75 passed, incl. reading-progress Continue pill and recitation follow-scroll AC-1, 900px/1600px no-horizontal-overflow tests for Today + harmonized pages |
| native | `pnpm native:smoke` | 0 | Packaged exe launched; Today UI rendered with Jakarta prayer times; v2→v3 migration, IPC, restart read-back, backup/restore of all seven tables passed (`.conductor/evidence/native-smoke-2026-12-08T21-37-16-188Z`) |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | At 900×600, scrolling the Quran reader or Log page leaves the sidebar fully visible and stationary (e2e or documented manual evidence) | `verification/phase-1.md`; layout tests; e2e `sidebar stays stationary at 900x600 while main scrolls` in `e2e/harmonized-pages.spec.ts` (review fix round 1, F-3) | pass |
| AC-2 | Hijri chip matches the app's Hijri conversion for the current date in EN and ID | `verification/phase-1.md`; `layout.test.tsx`; a11y arabic spec green | pass |
| AC-3 | Today, Log, Calendar, Quran list/bookmarks render in the shared wider measure with no horizontal overflow at 900px and 1600px | `verification/phase-3.md`; `e2e/harmonized-pages.spec.ts`, Today overflow test in integrated e2e | pass |
| AC-4 | Hero shows the correct next prayer, its time, and a countdown that decreases each second and flips at the boundary (fake-timer unit tests incl. after-Isha) | `verification/phase-2.md` + `verification/review-fix.md` (F-1 boundary recompute of hero and list); `today.test.tsx` fake-timer tests | pass |
| AC-5 | Prayer rows show done/next states with tabular times; reflection/events column stacks below the list at narrow widths | `verification/phase-2.md` + `verification/review-fix.md` (F-1 `aria-current`/done flip at boundary, F-2 sr-only done text); two-column grid in `today.tsx` | pass |
| AC-6 | Light + dark axe pass for Today and one harmonized page; no contrast regressions | `verification/phase-3.md` P3.T3.3; dark-theme axe EN+ID (Today, Calendar) in integrated `pnpm test:a11y`; no binary screenshots committed (repo convention) | pass |
| AC-7 | `pnpm verify`, `pnpm e2e`, `pnpm test:a11y` green; coverage gate passes | Integrated runs above (all exit 0) + fix-round reruns below; local `pnpm coverage:diff --base origin/main` PASS (81/85, 95.3% vs 80% threshold); CI diff-coverage job enforces 80% changed-line coverage on the PR | pass |

## Review fix round 1 (post-integrated, primary-run)

Review `PASS WITH FINDINGS` (F-1 Medium, F-2..F-5 Low) on `4a23b34..29559b3`; fixes at
`969f698` (boundary recompute + sr-only done + single completed message) and `1b4e177`
(900×600 stationary-sidebar e2e). Evidence: `verification/review-fix.md`. Dispositions in
`review.md`.

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit | `pnpm exec vitest run src/pages/today.test.tsx src/components/layout.test.tsx` | 0 | 38 passed (incl. F-1 boundary flip, F-2 sr done, F-5 single completed message) |
| gate | `pnpm verify` | 0 | vitest 54 files / 614 tests; cargo 194 + 6 + 297; all script gates |
| e2e | `pnpm exec playwright test e2e/today.spec.ts e2e/harmonized-pages.spec.ts` | 0 | 10 passed, incl. 900×600 stationary-sidebar test (F-3) |
| coverage | `pnpm test:coverage` then `pnpm coverage:diff --base origin/main` | 0 | TypeScript 81/85 covered (95.3%) — PASS vs 80% |

## Evidence

- `conductor/tracks/20261209-mihrab-redesign/verification/phase-1.md`
- `conductor/tracks/20261209-mihrab-redesign/verification/phase-2.md`
- `conductor/tracks/20261209-mihrab-redesign/verification/phase-3.md` (incl. P3.T3 remediation section)
- `.conductor/evidence/native-smoke-2026-12-08T21-37-16-188Z` (native smoke artifacts, local)

## Deviations

- **P3.T3 remediation (reader scroll region):** Phase 1's frozen shell made `<main>` the
  scroll region; the reader's FR-2/FR-6 `window` scroll listeners silently stopped firing,
  breaking reading-progress recording and follow-scroll suspension (2 e2e failures).
  Fixed functionally in `d1d1638` (listeners retargeted to `[data-scroll-region]`, no
  presentation change) with e2e helper alignment (`03eec73`). Approved implicitly by
  AC-7's green-gate requirement; recorded in `phase-3.md`.
- **AC-6 screenshots:** dark evidence is axe-based (real `.dark`-class themed scans),
  not committed binary screenshots — the repo harness commits no screenshots
  (Playwright `only-on-failure`); recorded honestly rather than claiming captures.

## Notes

- No new dependencies, IPC, schema, or native changes; diff vs `main` is presentation
  (shell, hero, harmonized page wrappers) + tests + the P3.T3 scroll-listener fix.
- Quran reader presentation and onboarding untouched (verified in Phase 3 evidence;
  reader diff limited to scroll-listener targets).
- CI on the PR (`.github/workflows/ci.yml`: rust, frontend coverage, audit, diff-coverage,
  native-smoke) is the remaining external gate; watch after PR creation per skill.
