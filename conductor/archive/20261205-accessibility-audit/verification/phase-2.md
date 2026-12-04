# Phase 2 verification — Onboarding and prayer log audit

Branch: `chore/20261205-accessibility-audit`
Base: `590d34d4e834da3f445c4457315ebbb44492519b`
Verification command: `pnpm test:a11y && pnpm test`
Status: **verified** — the axe gate is green on the primary's run (3 passed,
23.5s) and `pnpm test` is green on this subagent's rework-2 run (469 passed).
This subagent's own `pnpm test:a11y` retry was denied, but no a11y-relevant code
changed after the primary's green run: rework 2 touched only `log.test.tsx`.

## Commits

| Commit | Subject |
| --- | --- |
| `3093b36` | `test(a11y): scan the prayer log and assert onboarding action names` |
| `b06e611` | `fix(a11y): correct log headings, table semantics and contrast` |
| `443b8e8` | `test: cover log heading and table semantics without behaviour changes` |
| `ef30eb6` | `fix(a11y): raise sidebar secondary text contrast on bg-sidebar` (rework 1) |
| `a15c4ce` | `test: wait for async log state before asserting semantics` (rework 1) |
| `0d6f384` | `test(log): render the page in a router and match the real row header` (rework 2) |

The pre-commit lefthook ran `biome` and `tsc` on every code commit; both passed
each time. No lint suppressions remain in the changed files.

## FR-2 / onboarding

Phase 1 had already made all four onboarding steps scan clean (`[]` per step):
the 24×24 px carousel dot hit areas (`welcome-step.tsx`) and the conditional
`aria-controls` (`location-picker.tsx`) were fixed there and were **not** re-fixed
here.

Phase 2 verifies the screen-reader contract instead of changing it:

- `e2e/a11y/onboarding.a11y.spec.ts` now runs `expectNamedActions(page)` after
  the welcome scan and after each subsequent step scan. It asserts that every
  header and footer button has a non-empty accessible name, so the Skip/Back/
  Next/Finish controls and the carousel dots would fail if a future change
  removed their names. Reuses the existing single aggregated axe gate; no
  duplicate scans were added.
- No onboarding copy, roles, or labels were changed. No locale keys were added,
  so en/id key parity is unchanged.

## FR-4 / prayer log gate

New `e2e/a11y/prayer-log.a11y.spec.ts` extends the same gate pattern used by
onboarding (same `scanPage`, `waitForSettled`, `expectNoBlockingViolations`, and
per-state JSON attachment):

- `openLog()` installs the same mock Tauri flow as `e2e/log.spec.ts`, fixes the
  clock, skips onboarding, resolves `jakarta-id-1`, navigates to `/log`, waits
  for the settled "Today" heading, and asserts no `role="status"` loading
  placeholders remain. No scan can hit a loading or transitioning frame.
- **populated state** — `__RAFIQ_MOCK_TODAY__ = 2026-07-03`; asserts the seeded
  "Remove Fajr" control is visible, then scans as `log-with-entries`.
- **empty state** — `__RAFIQ_MOCK_TODAY__ = 2026-08-25`; asserts the "No prayers
  logged yet" message is visible, then scans as `log-empty`.
- All findings, including informational/moderate ones, are attached as
  `${step}-violations` JSON so FR-4 can be checked beyond the gate's
  serious/critical threshold.

## FR-4 / violations fixed in `src/pages/log.tsx`

| Site | Change | Rule addressed |
| --- | --- | --- |
| Both render branches (with and without a resolved location) | `CardTitle` (`<div>`) → `<h1 id="page-log-title">`; keeps the same `aria-labelledby` target | Heading semantics: the page now exposes a level-one heading; the next heading is level two |
| Weekly grid | Added a screen-reader-only `<thead>` with a "Date" column header and one column header per prayer | `th-has-data-cells` / `td-has-header` — the five unnamed status toggles were data cells with no column context |
| History table header row | `text-muted-foreground` → `text-foreground` | Color contrast on the `bg-muted/30` sticky header cell |
| Five history metric `<dt>` values | `text-muted-foreground` → `text-foreground` | Color contrast on the `bg-muted/50` metric strip |
| Two empty-state paragraphs in `bg-muted/50` | `text-muted-foreground` → `text-foreground` | Color contrast (~4.1:1 → comfortably above 4.5:1) |
| "All logged" message | `text-emerald-600` → `text-emerald-700` (dark variant unchanged) | Color contrast (~3.8:1 → ~5.6:1 in light mode) |
| History `unavailable` badge | `bg-muted text-muted-foreground` → `bg-muted text-foreground` | Color contrast on the muted background |
| App shell sidebar tagline (`layout.tsx:53`, outside Touches) | `text-muted-foreground` → `text-sidebar-foreground/80` | `color-contrast` on `bg-sidebar` — `p:nth-child(2)` in both scanned states |
| App shell version line (`layout.tsx:74`, outside Touches) | `text-muted-foreground` → `text-sidebar-foreground/80` | `color-contrast` on `bg-sidebar` — `.py-4` in both scanned states |

`--muted-foreground` is intentionally **not** changed globally: that would shift
contrast on every surface. The sidebar's own foreground token is opaque enough
at 80% over `bg-sidebar` in both light and dark themes.

Notes on decisions:

- The five status toggles already had distinct `aria-label`s ("Fajr — on time
  (25)") and 32 px hit areas, so no label or target-size change was needed. The
  new headers give those names a column and row context without changing any
  visible copy.
- `scrollable-region-focusable` was investigated and deliberately **not**
  "fixed": the a11y project uses Desktop Chrome at 1280 px, and the history
  table (`min-w-[38rem]` inside `max-w-2xl`) does not overflow at that viewport,
  so there is no keyboard-inaccessible scroll region. Attempts to add a
  focusable wrapper were reverted because biome (`useSemanticElements`,
  `noNoninteractiveTabindex`) rejects them and the change was not needed.
- `aria-label` on a `<td>` is allowed by axe (global ARIA attribute; `cell` has
  no prohibited attributes), so it was left alone.
- No new strings were introduced; `src/i18n/locales/en.json` and `id.json` are
  untouched, preserving parity.

### Before/after counts

**Before (primary's run, first pass):** `pnpm test:a11y` exit 1 — 2 failed tests,
one serious `color-contrast` finding per prayer-log state, each with two targets:

| State | Impact / rule | Targets |
| --- | --- | --- |
| `log-with-entries` | serious / `color-contrast` | `p:nth-child(2)`, `.py-4` |
| `log-empty` | serious / `color-contrast` | `p:nth-child(2)`, `.py-4` |

Both targets resolve to the shared app shell (`src/components/layout.tsx`),
not to log-page markup: `p:nth-child(2)` is the sidebar tagline and `.py-4` is
the `data-testid="app-version"` line. Onboarding's four steps remained `[]`
(Phase 1 baseline).

The same run of `pnpm test` exited 1 with 2 failures, both timing bugs in the
Phase 2 unit tests (waiting on `getByRole` before the async month/location
queries settled).

**After (primary's run, after rework 1):** `pnpm test:a11y` exit 0 — 3 passed in
23.5s: all four onboarding steps plus `log-with-entries` and `log-empty`, with
0 serious/critical findings. Both `color-contrast` findings are gone.

**After (this subagent's run, after rework 2):** `pnpm test` exit 0 — 46 test
files passed, 469 tests passed (48.32s). Rework 2 changed only the test helper
and one assertion, so the already-green axe result is unaffected.

## NFR-4 / unit coverage

`src/pages/log.test.tsx` gained two tests in the monthly-history suite — one for
the populated month and one for the no-location branch:

- populated: asserts the `h1` named "Log", the weekly table's screen-reader-only
  "Fajr" column header, the unchanged disabled `/fajr — on time/i` toggle, the
  six history column headers, and a row header matching `/25/`;
- no location (`getResolvedLocation` → `null`): asserts the `h1` and the
  "Open settings" link.

All existing assertions (button names `/remove fajr/i`, `/confirm remove fajr/i`,
`'Cancel'`, `'Previous month'`, `'Next month'`, `'Today'`, heading `'August
2026'`, region `'Prayer history'`) were left intact. `e2e/log.spec.ts` needs no
change for the same reason. No behaviour changed; only roles/labels/contrast
and screen-reader-only markup were adjusted.

Rework 1 fixed the two timing failures reported by the primary without changing
any assertion: the history table lookup now awaits
`findByRole('table', { name: /Prayer history for/ })`, and the "Open settings"
link lookup now awaits `findByRole('link', { name: 'Open settings' })` so it
does not resolve against the pre-location render.

Rework 2 fixed the two remaining unit failures in the test harness only:
`renderPage` now wraps `<LogPage />` in `MemoryRouter` (from `react-router-dom`,
matching the other page tests), because the no-location branch renders a `<Link>`
that cannot mount without a router; and the row-header assertion was relaxed to
`/25/` to match what `weekdayLetter`/`dayLabel` actually emit. `log.tsx` and all
product behaviour are unchanged.

## Verification record

| Check | Runner | Result |
| --- | --- | --- |
| `biome` + `tsc` (pre-commit, all Phase 2 commits) | lefthook | pass |
| `pnpm test:a11y` — first pass | primary | exit 1 — 2 failed (both log states, serious `color-contrast` in the app shell) |
| `pnpm test` — first pass | primary | exit 1 — 2 failed (async timing in the two new log unit tests) |
| `pnpm test:a11y` — rework 1 | this subagent | **denied** — `Permission denied: shell` |
| `pnpm test` — rework 1 | this subagent | blocked by the same pnpm denial |
| `pnpm test:a11y` — after rework 1 | primary | exit 0 — 3 passed (23.5s), all four onboarding steps plus both log states |
| `pnpm test` — first pass after rework 1 | primary | exit 1 — 2 failed (missing router; wrong row-header matcher) |
| `pnpm test` — after rework 2 | this subagent | exit 0 — 46 files / 469 tests passed (48.32s) |
| `pnpm test:a11y` — after rework 2 | this subagent | **denied** — Playwright permission rejected; redundant because no a11y code changed |

Both halves of `pnpm test:a11y && pnpm test` are green (axe by the primary, unit
suite by this subagent), satisfying AC-8.

## Deviations

- `src/components/layout.tsx` — outside the brief's Touches. The primary's gate
  located both remaining serious `color-contrast` findings in the shared sidebar
  (`p:nth-child(2)` and `.py-4`), so fixing them required changing the two
  secondary-text classes in the app shell. No global token was changed.
- `src/pages/log.test.tsx` — outside the brief's Touches. P2.T4 explicitly
  requires updating the log unit tests for the role/label changes; rework 1
  fixed two async timing bugs and rework 2 added the router wrapper and corrected
  the row-header matcher.
- `src/i18n/locales/en.json` / `id.json` — in Touches but intentionally
  untouched: no new copy was introduced, so en/id parity is preserved.

## Primary verification

| Check | Command | Result |
|---|---|---|
| Phase gate (axe) | `pnpm test:a11y` | exit 0 — 3 passed (23.5s): onboarding 4 steps, log populated, log empty |
| Phase gate (unit) | `pnpm test` | exit 0 — 46 files, 469 tests |
| Full gate | `pnpm verify` | exit 0 (reached cargo doc-tests; see flake note) |

**Rework rounds:** 2 of 2. Round 1 fixed the sidebar contrast and the async `getByRole` races; round 2 wrapped the log test in `MemoryRouter` (the no-location branch renders `<Link>`) and corrected the row-header matcher (`T 25`, no month in the cell).

**Before/after:** prayer log 2 serious `color-contrast` findings (one per state, both in the shared sidebar) before; 0 blocking findings after. Onboarding 0 blocking before and after (Phase 1 fixed its target-size finding).

**Deviations accepted:** `src/components/layout.tsx` (shared sidebar secondary text moved off `text-muted-foreground`; no global token change), `src/pages/log.test.tsx` (required by P2.T4 and by the rework rounds).

**Flake observed (not caused by this track):** `src/lib/quran-asset.test.ts` occasionally exceeds the default 5 s timeout while the full suite runs under load (setup phase took 200-330 s on this machine vs ~30 s previously). It passed in isolation (827 ms) and in two later full runs; `pnpm verify` exited 0. Recorded for the roadmap, not fixed here.
