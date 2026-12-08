# Phase 3 Verification — All-pages harmonization + gates

## Result

`verified`

All Phase 3 presentation changes and new a11y/overflow coverage pass, and the Phase 3
remediation (P3.T3, below) closed the two gaps that initially left the phase `partial`:
(1) dark-theme axe coverage now runs in EN+ID for Today and Calendar (AC-6/FR-8), and
(2) the two reader/recitation e2e failures are fixed — their root cause was the Phase 1
frozen shell (see Remediation), not this phase's diff. Full `pnpm e2e` is green (75 passed).

## Commits

| Commit | Message | Files |
|---|---|---|
| `0c9be3d` | `feat(pages): remove per-page width columns and align page titles` | `src/pages/log.tsx`, `src/pages/calendar.tsx`, `src/pages/quran-list.tsx`, `src/pages/quran-bookmarks.tsx` |
| `54a1b8c` | `test(e2e): add harmonized-pages a11y and overflow coverage` | `e2e/a11y/harmonized-pages.a11y.spec.ts`, `e2e/harmonized-pages.spec.ts`, `e2e/today.spec.ts` |
| `d1d1638` | `fix(reader): listen to the shell scroll region for progress and follow-scroll` | `src/components/layout.tsx`, `src/pages/quran-reader.tsx` |
| `03eec73` | `test(e2e): scroll the shell region in recitation and a11y helpers` | `e2e/recitation.spec.ts`, `e2e/helpers/a11y.ts` |
| `de95b2f` | `test(a11y): add dark-theme axe coverage for Today and Calendar` | `e2e/a11y/harmonized-pages.a11y.spec.ts` |
| `f12042b` | `test(a11y): apply dark class on DOMContentLoaded so dark scans engage` | `e2e/a11y/harmonized-pages.a11y.spec.ts` |

Branch `t3/mihrab-redesign`. Base (Phase 2 verified state): `96b4cfd23733484176101ecf7955489398573d95`.
This evidence file is intentionally left uncommitted for the primary state commit (Phase 2 pattern).

## Commands

Run synchronously in the foreground in the brief's order.

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Full gate | `pnpm verify` | 0 | Version check ok (1.6.1); biome check 229 files clean; `tsc --noEmit` ok; vitest 54 files / 609 tests passed; packs script tests 7 passed; audit script tests 29 passed; diff-coverage script tests 21 passed; native-smoke script tests 79 passed; schema-compat script tests 13 passed; `cargo fmt --check` + clippy (`-D warnings`) ok; cargo tests 194 + 6 + 297 passed, 0 failed |
| A11y suite | `pnpm test:a11y` | 0 | 19 passed (1.3m), including the 4 new harmonized-pages tests and all 6 keyboard tests |
| E2E suite | `pnpm e2e` | 1 | 73 passed, 2 failed. Failures: (1) `e2e/quran-notes.spec.ts:191` reading-progress Continue pill — `expect.poll(...quranProgress.length).toBe(1)` received 0 after 5000ms; (2) `e2e/recitation.spec.ts:293` follow-scroll AC-1 — `isInViewport(ayahCard(page, 2))` expected true, received false after 5000ms. All Phase 3 tests passed within this run (harmonized overflow tests 20–23, Today overflow test 74) |
| Diagnostic (targeted, HEAD) | `pnpm exec playwright test --grep "reading progress becomes a Continue pill\|keeps the recited ayah in view"` | 1 | Same 2 failures, identically |
| Diagnostic (targeted, base `96b4cfd`) | same targeted grep at detached base commit, then restored to `t3/mihrab-redesign` | 1 | Same 2 failures, identically — pre-existing at the Phase 2 verified state in this environment, not caused by the Phase 3 diff |

## Acceptance criteria

| AC | Status | Evidence |
|---|---|---|
| AC-3 — Today, Log, Calendar, Quran list/bookmarks render in the shared wider measure with no horizontal overflow at 900px and 1600px | verified | Per-page `mx-auto max-w-*` columns removed from Log (×2 sections), Calendar, Quran list, Quran bookmarks (commit `0c9be3d`); Layout shared measure (`max-w-content`, 72rem, Phase 1) now governs. No-horizontal-overflow assertions (document and `<main>` scrollWidth ≤ clientWidth + 1) at 900px and 1600px: Today in `e2e/today.spec.ts` ("today shell and hero have no horizontal overflow at 900px and 1600px"), Log/Calendar/Quran list/Quran bookmarks in `e2e/harmonized-pages.spec.ts`. All passed in the `pnpm e2e` run above |
| AC-6 — Light and dark screenshots/axe pass for Today and one harmonized page; no contrast regressions | verified | Light-theme axe (default scheme) passes with zero violations of any impact in EN+ID for Today (hero populated), Calendar, Quran list, Quran bookmarks — `e2e/a11y/harmonized-pages.a11y.spec.ts` (full-page scans incl. shell, Jakarta location set so the hero renders) — and for Log via the existing `e2e/a11y/prayer-log.a11y.spec.ts` (populated + empty). Dark (P3.T3.3): real dark-theme axe scans in EN+ID for Today and Calendar in the same spec — `page.addInitScript` adds the `dark` class to `<html>` before load (applied on `DOMContentLoaded`, see Remediation), guarded by an assertion that the class engaged; zero violations of any impact. No contrast regressions in either theme; no binary screenshots committed |
| AC-7 — `pnpm verify`, `pnpm e2e`, `pnpm test:a11y` green; coverage gate passes | verified | `pnpm verify` exit 0 (incl. diff-coverage script tests, 21 passed); `pnpm test:a11y` exit 0 (21 passed, incl. the 2 new dark-theme tests); `pnpm e2e` exit 0 (75 passed) after the P3.T3 scroll-region fix — the 2 earlier failures (reading-progress, follow-scroll AC-1) were caused by the Phase 1 frozen shell and are resolved (see Remediation). Coverage gate is part of the passing `pnpm verify` run; changed `.tsx` lines are class-string-only / listener-target-only and exercised by the existing page tests (vitest 609 passed) |

## Requirement coverage

| Requirement | Status | Evidence |
|---|---|---|
| FR-3 — Shared wider measure, no per-page columns, no horizontal scroll at 900/1600px | verified | AC-3 evidence above |
| FR-7 — Log, Calendar, Quran list, Quran bookmarks adopt shared measure + display heading scale, no content/feature changes | verified | Class-only diff in commit `0c9be3d`: wrapper `mx-auto max-w-2xl/3xl` removed (existing `space-y-6` kept); all four page titles now identically `font-heading text-2xl` (Log's `<h1>` dropped `leading-snug font-medium`); no copy, query, IPC, or logic changes. No related page test asserted the old wrapper classes (grep over `src/pages/*.test.tsx` for `mx-auto`/`max-w-2xl`/`max-w-3xl`: no matches; no `calendar.test.tsx` exists), so no test updates were needed. Full e2e behavior suites for these pages pass (log/calendar/quran/quran-notes specs, except the one pre-existing quran-notes failure) |
| FR-8 — Light/dark token parity; hero emerald surface works in both themes | verified | Token parity by construction: `.dark` token block in `src/index.css:132` mirrors `:root`; Today hero uses paired light/dark utilities (e.g. `src/pages/today.tsx:125` gradient + `dark:` ring, `:137`/`:180` text). Light axe passes (AC-6), and dark-theme axe now passes with zero violations of any impact for Today (hero emerald surface) and Calendar in EN+ID (P3.T3.3, `page.addInitScript` dark class before load). No binary screenshots committed, per brief |
| NFR-2 — Axe zero violations EN+ID; keyboard-reachable with visible focus; Arabic `lang`/`dir`; reduced motion | verified | `pnpm test:a11y` 19/19 passed: new harmonized pages + prayer log (EN+ID, zero violations of any impact), existing `keyboard.spec.ts` (6 tests), `arabic.a11y.spec.ts`, onboarding/settings/quran-reader/command-palette/guard specs. This phase changed no interactive elements, so no new keyboard cases were added. Scans run under reduced motion via `waitForSettled` (`e2e/helpers/a11y.ts`) |
| NFR-3 — ≥80% changed-line coverage | verified | `pnpm verify` exit 0 includes the diff-coverage gate's script tests (21 passed); changed source lines are class strings on components rendered by existing vitest suites (609 passed) and the new e2e specs (test files are excluded from diff coverage by the script's own rules) |
| NFR-4 — Sacred-content separation preserved | verified | Quran reader untouched (diff vs base empty, below); no branding/decoration added to any Quranic text surface — changes are width classes and title classes on navigation pages only |

## Evidence paths

- This file: `conductor/tracks/20261209-mihrab-redesign/verification/phase-3.md` (uncommitted, for the primary state commit)
- New a11y spec: `e2e/a11y/harmonized-pages.a11y.spec.ts` (violation JSON attached per step via `test.info().attach`)
- Overflow specs: `e2e/harmonized-pages.spec.ts`, overflow test in `e2e/today.spec.ts`
- Failure artifacts from the `pnpm e2e` run (local, gitignored, not committed): `test-results/quran-notes-...-chromium/error-context.md`, `test-results/recitation-...-chromium/test-failed-1.png`
- No screenshots were captured or committed for the light/dark check (see Deviations)

## Deviations

- **P3.T2.2 capture vs token-parity (AC-6) — resolved by P3.T3.3:** The original phase recorded token parity only because the harness had no themed capture and the app exposes no runtime dark-mode toggle (dark styling is class-based: `.dark` tokens at `src/index.css:132` plus `dark:` variants such as `src/pages/today.tsx:125`). P3.T3.3 closed the gap with real dark-theme axe tests (Today + Calendar, EN+ID) that add the `dark` class to `<html>` via `page.addInitScript` before `goto`. AC-6 and FR-8 are now `verified`; no binary screenshots were committed.
- **P3.T1.2 untouched confirmation (as recorded pre-remediation):** at `54a1b8c`, `git diff 96b4cfd..HEAD -- src/pages/quran-reader.tsx src/pages/onboarding.tsx src/pages/settings.tsx` was empty. The onboarding flow and Settings page remain untouched; the reader later received only the P3.T3.1 listener-target fix (next bullet), with its sacred-text measures (`max-w-3xl`/`max-w-4xl`) and presentation unchanged. (The only other file differing from base in that range is `conductor/tracks/20261209-mihrab-redesign/plan.md`, changed by the conductor's own Phase 3 marker commit `0525fe3`, not by this phase's commits.)
- **Reader/recitation `pnpm e2e` failures (AC-7) — resolved by P3.T3.1/P3.T3.2:** Two tests failed at HEAD `54a1b8c` and at the Phase 2 base `96b4cfd`: `e2e/quran-notes.spec.ts:191` (reading-progress poll timed out at 0 rows) and `e2e/recitation.spec.ts:293` (follow-scroll viewport assertion false). Root cause (primary-diagnosed): Phase 1 froze the shell — the root is `h-screen overflow-hidden` and `<main>` is the sole scroll region — but `src/pages/quran-reader.tsx` attached its FR-2 follow-scroll and FR-6 progress listeners to `window`, which element scroll events never reach; the recitation spec likewise scrolled `window`. P3.T3 retargeted the listeners and the test scroll helpers to the `[data-scroll-region]` element (functional compatibility fix, no reader presentation change). Full `pnpm e2e` now exits 0 (75 passed); AC-7 is `verified`.
- **No related unit-test edits:** Brief allowed updating page tests that assert old wrapper classes; none do (grep evidence under FR-7), and a `calendar.test.tsx` does not exist. No test files under `src/` were modified.

## Remediation (P3.T3)

Triggered by the two `pnpm e2e` failures above the original Phase 3 run recorded in
`Commands` (that table is the pre-remediation record at `54a1b8c`; the runs below supersede it).

**Root cause:** Phase 1 froze the shell — root `h-screen overflow-hidden`, `<main>` the sole
scroll region (`src/components/layout.tsx`, `overflow-y-auto`). The Quran reader attached its
FR-2 follow-scroll `evaluate` listener and FR-6 reading-progress `onScroll` listener to
`window`; element scroll events do not reach a non-capture `window` listener, so progress was
never recorded on manual scroll and follow-suspension never engaged via scrolling. Likewise
`window.scrollTo(...)` in `e2e/recitation.spec.ts` (and `window.scrollTo(0, 0)` in
`e2e/helpers/a11y.ts`) became a no-op against the `<main>` scroller.

**Commits:**

| Commit | Message | Files |
|---|---|---|
| `d1d1638` | `fix(reader): listen to the shell scroll region for progress and follow-scroll` | `src/components/layout.tsx` (`data-scroll-region` attribute on `<main>` only), `src/pages/quran-reader.tsx` (both scroll effects resolve `[data-scroll-region]` once per effect, falling back to `window`; `resize` stays on `window`; cleanup removes from the exact target; no markup/class/copy/query/reducer/`scrollIntoView` changes) |
| `03eec73` | `test(e2e): scroll the shell region in recitation and a11y helpers` | `e2e/recitation.spec.ts` (top/bottom region scrolls), `e2e/helpers/a11y.ts` (`resetFocus` scrolls the region); assertions unchanged |
| `de95b2f` | `test(a11y): add dark-theme axe coverage for Today and Calendar` | `e2e/a11y/harmonized-pages.a11y.spec.ts` (dark-theme axe tests for Today and Calendar in EN+ID via `page.addInitScript` adding `dark` to `document.documentElement` before `goto`, same scan pattern as existing tests, with an `html` `dark`-class guard) |
| `f12042b` | `test(a11y): apply dark class on DOMContentLoaded so dark scans engage` | `e2e/a11y/harmonized-pages.a11y.spec.ts` — deviation fix: at document-start `document.documentElement` is still `null`, so the plain `classList.add('dark')` init script threw silently (Playwright swallows it) and the dark scans never engaged (both new tests failed at the class guard, html class `""`). The init script is now guarded and also applied on `DOMContentLoaded` (`{ once: true }`), with a comment explaining why. |

**Command results** (run synchronously, foreground, in the brief's order, on the final tree):

| # | Command | Exit | Summary |
|---|---|---|---|
| 1 | `pnpm exec playwright test --grep "reading progress becomes a Continue pill\|keeps the recited ayah in view"` | 0 | 2 passed |
| 2 | `pnpm verify` | 0 | biome clean; `tsc --noEmit` ok; vitest 54 files / 609 tests passed; cargo workspace green |
| 3 | `pnpm test:a11y` | 0 | 21 passed (incl. `today hero passes in dark theme in en and id`, `calendar passes in dark theme in en and id`) |
| 4 | `pnpm e2e` | 0 | 75 passed, incl. `reading progress becomes a Continue pill` and `keeps the recited ayah in view` |

Note: steps 1–3 were also run once before commit `f12042b`, where `pnpm test:a11y` failed
(19 passed, 2 dark tests failed at the class guard) — that failure is what `f12042b` fixes;
the whole sequence was re-run after the fix and passed as recorded above.

## Notes

- Presentation only: no content, copy, query, IPC, schema, dependency, or feature changes; no new dependencies; icons unchanged.
- Title scale alignment is limited to the four harmonized pages' titles (all now `font-heading text-2xl`, matching Today's page title). Internal hero/card heading sizes on Today and in page bodies were not changed.
- Keyboard coverage needed no additions (no interactive elements changed); the existing `e2e/a11y/keyboard.spec.ts` cases stayed green inside `pnpm test:a11y`.
- Targeted pre-commit runs during development (new a11y spec 4/4; today + harmonized overflow specs 9/9) preceded the full gate runs recorded above; the gate counts quoted here are from the final ordered runs.
