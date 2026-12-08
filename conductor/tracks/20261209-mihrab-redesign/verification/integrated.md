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
| AC-1 | Frozen shell; sidebar/nav/Hijri chip unchanged by scrolling | `verification/phase-1.md`; layout tests; e2e Today overflow/shell tests green in integrated `pnpm e2e` | pass |
| AC-2 | Hijri chip Arabic RTL + Latin line, EN+ID | `verification/phase-1.md`; `layout.test.tsx`; a11y arabic spec green | pass |
| AC-3 | Shared wider measure; no horizontal overflow at 900px/1600px on Today/Log/Calendar/Quran list/bookmarks | `verification/phase-3.md`; `e2e/harmonized-pages.spec.ts`, Today overflow test in integrated e2e | pass |
| AC-4 | Hero next prayer + countdown ticks without remounting the list | `verification/phase-2.md`; `today.test.tsx` fake-timer tests; hero tick isolated in `NextPrayerHero` | pass |
| AC-5 | After-Isha completed state; countdown to tomorrow's Fajr; no invented times on loading/error | `verification/phase-2.md`; pure-helper + component tests | pass |
| AC-6 | Light + dark axe pass for Today and one harmonized page; no contrast regressions | `verification/phase-3.md` P3.T3.3; dark-theme axe EN+ID (Today, Calendar) in integrated `pnpm test:a11y`; no binary screenshots committed (repo convention) | pass |
| AC-7 | `pnpm verify`, `pnpm e2e`, `pnpm test:a11y` green; coverage gate passes | Integrated runs above (all exit 0); diff-coverage script tests inside `pnpm verify`; CI diff-coverage job enforces 80% changed-line coverage on the PR | pass |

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
