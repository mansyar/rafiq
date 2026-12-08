# Phase 2 Verification — Today hero + live countdown

- Track: 20261209-mihrab-redesign — Mihrab UI redesign: frozen shell, Today hero, all-pages harmonization
- Phase: 2 — Today hero + live countdown
- Date: 2026-12-09
- Branch: t3/mihrab-redesign
- Base commit: 7fa3f46a410de7bcbfeed1cf904c4e10bc960e59
- Head commit: 4d9725d5038cead490bcfdcd8d5560c7d2b8e9ee

## Result

verified

## Commits

| Commit | Summary |
| --- | --- |
| 99236c1 | feat(today): add prayer countdown helper and ticking hook |
| 64076fc | feat(today): add next-prayer hero with live countdown and two-column layout |
| 4d9725d | test(today): cover countdown boundary, completed state, and hook cleanup |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Static | `pnpm exec biome check --write src/pages/today.tsx src/lib/prayer-countdown.ts src/i18n/locales/en.json src/i18n/locales/id.json` | 0 | Biome clean after fixes (SVG `aria-hidden` on the ring). |
| Static | `pnpm exec biome check --write src/pages/today.test.tsx` | 0 | Biome clean (formatting fixed). |
| Types | `pnpm exec tsc --noEmit` | 0 | TypeScript passes. |
| Unit (targeted) | `pnpm exec vitest run src/pages/today.test.tsx` | 0 | 20/20 Today tests pass (7 pre-existing + 5 hero integration + 7 helper + 1 hook cleanup). |
| Full verification | `pnpm verify` | 0 | check:versions ok; biome 227 files; tsc ok; vitest 54 files / 609 tests passed; packs 7, audit 29, diff-coverage 21, native-smoke 79, schema-compat 13 passed; cargo fmt/clippy clean; cargo tests 194 + 297 + 6 passed. |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-4 | Hero shows the correct next prayer, its time, and a countdown that decreases each second and flips at the boundary (fake-timer tests incl. after-Isha) | `src/pages/today.test.tsx`: hero renders Dhuhr with `in 5:29/5:30:…` from fixtures; fake-timer test decrements the countdown then flips to Asr at the Dhuhr boundary; after-Isha tests cover tomorrow-Fajr completed state and the no-invented-countdown failure path; pure-helper tests pin seconds/progress at boundaries; `useNow` test asserts ticking + `clearInterval` on unmount. Full `pnpm verify` passes (609 tests). | verified |
| AC-5 | Prayer rows show done/next states with tabular times; reflection/events column stacks below the list at narrow widths | `src/pages/today.tsx`: rows compute done (past, incl. sunrise) with a `Check` icon, next from `getNextPrayer` with existing `aria-current="true"` and gold pulse, upcoming plain; times use `tabular-nums` at `text-base` (`text-lg` semibold when next); reminder-off `BellOff` `role="img"` preserved. Two-column body is `grid-cols-1 lg:grid-cols-[1.55fr_1fr]` with `DailyReflectionCard` + `UpcomingEventsStrip` (unchanged components) in the right column. Pre-existing Today tests (times, reminder indicators) still pass. | verified |
| AC-6 | Light and dark screenshots/axe pass for Today; no contrast regressions | Hero surface uses theme tokens with `dark:` variants in both themes (emerald-100/50/gold-50 light, emerald-950/900/gold-950 dark), countdown is real text, the progress-ring SVG is decorative (`aria-hidden` on wrapper and svg, `focusable="false"`), ring transition respects `motion-reduce`. Full `pnpm verify` (incl. biome a11y rules and the 609-test suite) passes. No screenshot capture was taken in this phase, so visual/axe evidence for Today specifically is not attached here. | partial |

Requirement coverage: FR-4 (hero with name/large tabular time/1s countdown/progress ring, location/method demoted to quiet meta under the hero), FR-5 (boundary flip incl. after-Isha completed state; interval cleanup tested), FR-6 (done/next/upcoming rows, larger tabular numerals, right column stacking at narrow widths), FR-8 (emerald surface token parity in both themes), NFR-2 (decorative ring hidden from AT, countdown as real text, `motion-reduce` on the non-essential ring transition; `<time dateTime>` preserved), NFR-5 (existing queries/preferences reused; tomorrow's times fetched via the existing `getPrayerTimes` command with the next location-local date, no new IPC; loading `role="status"`, not-set, and `QueryError` retry-of-all-queries states preserved — retry now also refetches tomorrow's times).

## Evidence paths

- `src/lib/prayer-countdown.ts` — pure `getCountdownState` (delegates ordering to existing `getNextPrayer`; segment progress clamped to [0,1]; 0 before Fajr, 1 when completed), `formatCountdown` (`H:MM:SS`, never negative), `nextDateString`, and the `useNow` 1s ticking hook with unmount cleanup.
- `src/pages/today.tsx` — `NextPrayerHero` (tick state isolated to the hero), quiet meta line, two-column body, enlarged prayer rows; page-level `mx-auto max-w-2xl` removed so the shared Phase 1 measure applies.
- `src/i18n/locales/en.json`, `src/i18n/locales/id.json` — new `today.nextPrayerLabel`, `today.countdownIn`, `today.tomorrow` keys in both catalogs (existing keys unchanged).
- `src/pages/today.test.tsx` — boundary/fake-timer, after-Isha, ID-locale, pure-helper, and hook-cleanup tests (20/20 pass).
- This report: `conductor/tracks/20261209-mihrab-redesign/verification/phase-2.md` (left uncommitted for the primary state commit, per brief).

## Deviations

None. All changes stayed within the declared Touches (`src/pages/today.tsx`, new `src/lib/prayer-countdown.ts`, `src/pages/today.test.tsx`, EN/ID i18n catalogs) plus this evidence file. `DailyReflectionCard` and `UpcomingEventsStrip` were not edited.

## Notes

- The tomorrow-times query runs alongside today's (same `['prayer-times', date, …]` key shape with the next date). Its loading/error state intentionally does not gate the page: after Isha with tomorrow unavailable, the hero shows the completed text with no invented countdown or time (tested).
- Ring percentage text sits inside the `aria-hidden` wrapper; the countdown is carried by real sub-line text (`Next: Dhuhr at 12:00 • in 5:29:59`), and after Isha by `in H:MM:SS • tomorrow`.
- Hero time renders through `<time dateTime={iso}>` like the rows.
- AC-6 is marked partial only because no screenshot/axe capture specific to Today was produced in this phase; the contracted verification command (`pnpm verify`) passes in full.
