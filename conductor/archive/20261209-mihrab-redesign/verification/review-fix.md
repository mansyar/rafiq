# Review Fix Round 1 — Evidence (Track 20261209-mihrab-redesign)

- **Branch:** `t3/mihrab-redesign`
- **Findings addressed:** F-1, F-2, F-3, F-5 (F-4 handled by the primary)
- **Status:** verified

## Per-finding fix summary

### F-1 (Medium) — Hero/list boundary desync
- `src/lib/prayer-countdown.ts`: added pure `getCountdownBoundaryKey({ now, timeZone, target })`
  returning `${todayDateString(now, timeZone)}|${target?.name ?? 'completed'}|${target?.time ?? ''}`.
  Stable within a countdown segment; changes at a prayer boundary or at local midnight.
- `src/pages/today.tsx`: `NextPrayerHero` keeps its per-second `useNow` tick local and now accepts
  optional `onBoundaryChange(boundaryKey, now)`, invoked from an effect keyed only on the boundary
  key (mount invocation accepted). `Today` stores `{ key, now }` boundary state (initial
  `now = Date.now()`), guarded so unchanged keys return the previous state (no per-second rerenders),
  passes `getNextPrayer(times.data, new Date(boundary.now))` for `next`, and uses `boundary.now`
  for `isDone`. The boundary-triggered rerender lets the existing per-render
  `todayDateString(new Date(), tz)` re-derive the location-local date (and its queries).
- Tests (`src/pages/today.test.tsx`, fake timers):
  - Dhuhr boundary flip: Dhuhr loses `aria-current`, Asr gains it, newly completed Dhuhr row shows done.
  - Midnight rollover: `getPrayerTimes` mocked by date (21/22/23 Aug fixtures); advancing past
    Jakarta midnight updates the footnote date to 2025-08-22, fetches that date, and the
    former-tomorrow Fajr becomes today's row (`datetime` + `aria-current` asserted).
  - Unit tests for `getCountdownBoundaryKey`: stable within a segment, changes at the Dhuhr
    boundary, changes at local midnight for the same target, `completed` segment for null target.

### F-2 (Low) — Programmatic done state
- Added `today.done` i18n key (EN `done`, ID `selesai`) in `src/i18n/locales/en.json` / `id.json`.
- Done rows render `<span className="sr-only">{t('today.done')}</span>` inside the name span after
  the prayer label, mirroring the BellOff sr pattern; the visual Check icon stays `aria-hidden`.
- Tests assert the sr-only `done` text (and `sr-only` class) on done rows and its absence on the
  next prayer row, and that the Check svg remains `aria-hidden="true"`.

### F-5 (Low) — Duplicated completed copy
- `src/pages/today.tsx`: when completed with no target, the fallback heading rendering
  `today.allCompleted` a second time is suppressed (`null` branch); the eyebrow carries the message,
  so it renders exactly once.
- Tomorrow-failure test now asserts `getAllByText('All prayers completed for today')` has length 1.

### F-3 (Low) — AC-1 stationary-sidebar e2e at 900×600
- `e2e/harmonized-pages.spec.ts`: new test "sidebar stays stationary at 900x600 while main scrolls".
  Sets viewport 900×600, opens the long Log page, records `aside` and `[data-testid="app-version"]`
  bounding boxes, asserts `[data-scroll-region]` overflows by >200px, scrolls it to the bottom,
  asserts `scrollTop` increased by >200, and asserts both boxes are unchanged and still visible.

## Commits

- `969f698` — `fix(today): recompute prayer list at countdown boundaries`
  (F-1 + F-2 + F-5: `src/lib/prayer-countdown.ts`, `src/pages/today.tsx`,
  `src/pages/today.test.tsx`, `src/i18n/locales/en.json`, `src/i18n/locales/id.json`)
- `1b4e177` — `test(e2e): prove stationary sidebar at 900x600`
  (F-3: `e2e/harmonized-pages.spec.ts`)

Note: F-2/F-5 were folded into the `fix(today)` commit rather than a separate `feat(today)`
commit because both fixes live in the same `today.tsx` hunks as F-1 (sentinel-suggested fold).

## Verification (synchronous foreground, in order)

1. `pnpm exec vitest run src/pages/today.test.tsx src/components/layout.test.tsx`
   — exit 0. Result: 2 test files passed, 38/38 tests passed.
2. `pnpm verify`
   — exit 0. Includes: version check ok (1.6.1 everywhere), `biome check .` clean (229 files),
   `tsc --noEmit` clean, vitest 54 files / 614 tests passed, pack-content 7/7, audit 29/29,
   diff-coverage script tests 21/21, native-smoke 79/79, schema-compat 13/13,
   `cargo fmt --check` + `clippy -D warnings` clean, `cargo test --workspace` passed
   (194 + 6 + 297 tests, 0 failed).
3. `pnpm exec playwright test e2e/today.spec.ts e2e/harmonized-pages.spec.ts`
   — exit 0. Result: 10/10 passed, including the new
   "sidebar stays stationary at 900x600 while main scrolls" e2e test.

## Notes

- This evidence file is intentionally left uncommitted for the primary.
- No conductor plan/spec/metadata/tracks/index/review/pr/integrated files were edited.
- No new dependencies, IPC, or schema changes.
