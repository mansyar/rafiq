# Phase 3 Verification — Prayer Preferences UI

Track: `20261203-prayer-preferences`
Branch: `feat/20261203-prayer-preferences`
Status: verified by the primary agent.

## Goal

Users can edit every prayer preference in a keyboard-operable Settings card, and
Today marks prayers whose reminders are off without hiding them. Covers FR-2,
FR-3 (UI), FR-4 (UI), FR-6 (UI), FR-8, FR-12, NFR-4.

## Tasks completed

- **P3.T1** — Added typed prayer-preference contract and Tauri wrappers in
  `src/lib/prayer-preferences.ts`, extended `ResolvedLocation` with
  `location_timezone`, `location_timezone_source`, and `timezone_fallback`,
  added `'override'` to `TimezoneSource`, updated every frontend fixture that
  constructs `ResolvedLocation`, and added wrapper/guard tests.
  Commit: `141f21e` `feat(ui): add typed prayer preference access`.
- **P3.T2** — Added the Prayer Reminders card to Settings with five per-prayer
  switches, master notification/adhan switches, a native volume range with a
  live output and gesture/keyboard commit, location/custom IANA timezone
  selection with datalist and inline validation, and a three-option
  high-latitude select. Each field has an independent mutation and invalidates
  prayer preferences, resolved location, prayer times, and method. Added EN/ID
  strings and Settings tests.
  Commit: `ebf0634` `feat(settings): add prayer reminders card`.
- **P3.T3** — Today queries preferences, shows a subtle `BellOff` marker with an
  accessible name for disabled prayers while keeping rows and times visible,
  and labels timezone override and fallback states. Added Today tests and
  locale strings.
  Commit: `a60523f` `feat(today): mark prayers with reminders off`.

## Verification

Intended command from the phase brief:

```text
pnpm check:ui && pnpm test
```

Result: **not runnable as one command in this subagent.** The sandbox rejects
`pnpm check:ui` (and `pnpm run check:ui`) with `permission.rejected: Permission
denied: shell`, and chained `&&` commands are prohibited. This was reported to
the primary agent as a blocker instead of claiming the combined command passed.

Checks run individually:

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `pnpm exec tsc --noEmit` | exit 0, no output |
| Tests | `pnpm test` | exit 0, 43 files / 417 tests passed, no warnings |
| Biome | pre-commit `lefthook` hook (`biome`) | passed on all three commits; it auto-fixed formatting on T2 and T3 |

Targeted runs during implementation: `src/pages/today.test.tsx` + locale parity
(13 passed), and `src/pages/settings.test.tsx` + locale parity (15 passed).

No test warnings, unhandled rejections, or act warnings were observed.

## Acceptance-criteria coverage

- **AC-7 (UI/accessibility/parity)** — Native buttons with visible labels and
  `aria-pressed`; `aria-labelledby` for master and prayer switches; real
  `<label htmlFor>` for volume, timezone input, and high-latitude select; live
  `<output aria-live="polite">`; field errors use `role="alert"`; native range
  commits on pointer up, key up, and blur; datalist suggestions; locale parity
  tested by `src/lib/locale.test.ts`.
- **AC-4 (timezone override UI)** — "Use location timezone" is selected by
  default; a custom IANA zone is validated with `Intl.DateTimeFormat` before
  saving; invalid input shows an inline accessible error and does not call the
  backend; Today labels overrides and location fallbacks distinctly.
- **AC-5 (high-latitude rules)** — Three rules are selectable with short
  explanations; the default remains `middle_of_the_night`, preserving previous
  results.
- **AC-2 (disabled prayer visibility)** — A disabled prayer keeps its row, time,
  and ordering; it gains only a muted `BellOff` marker whose accessible name is
  `today.reminderOff` with the prayer name. No dimming or hiding.
- **AC-8 (UI persistence)** — Settings reads persisted values through
  `getPrayerPreferences` and writes normalized values through
  `setPrayerPreferences`; no client cache or localStorage is used.
- **FR-2** — Marker behavior above.
- **FR-3 / FR-4 / FR-6 (UI)** — Volume, timezone, and high-latitude controls
  write the corresponding patch fields.
- **FR-8** — Prayer Reminders card contains the five switches, volume, timezone,
  and high-latitude controls, and explains that reminders are separate from
  prayer times.
- **FR-12** — EN/ID catalogs updated with identical paths and placeholders.
- **NFR-4** — Labels, accessible names, keyboard operation, non-color state
  (`aria-pressed` plus On/Off text), and alert semantics.

## Files changed

- `src/lib/prayer-preferences.ts` (new)
- `src/lib/prayer-preferences.test.ts` (new)
- `src/lib/prayer.ts`
- `src/pages/settings.tsx`
- `src/pages/settings.test.tsx`
- `src/pages/today.tsx`
- `src/pages/today.test.tsx`
- `src/i18n/locales/en.json`
- `src/i18n/locales/id.json`
- `src/pages/log.test.tsx` (fixture only)
- `src/components/prayer-prompt.test.tsx` (fixture only)

## Deviations

- `src/pages/log.test.tsx` and `src/components/prayer-prompt.test.tsx` are
  outside the listed Phase 3 production touches but construct `ResolvedLocation`
  fixtures and required the three new fields to type-check.
- The `today.*` locale keys were committed with the Settings commit because both
  catalogs were edited before task-level staging; the Today code consuming them
  is in the Today commit.
- No Rust, audio, E2E, documentation, or Conductor state files were changed.
- Audible adhan preview/playback and packaged audio are **Phase 4** and were not
  implemented here.

## Primary verification

- Re-ran the exact gate independently after the subagent finished: `pnpm check:ui && pnpm test` exited `0`. Biome checked 177 files with no fixes, `tsc --noEmit` was clean, and Vitest reported 43 files / 417 tests passed.
- Reviewed the Settings and Today diffs: all five prayer switches, both master switches, the native 0-100 volume range with a live output, validated IANA timezone with suggestions, and the three-rule high-latitude select are present and keyboard reachable. Today keeps disabled prayer rows, times, and next-prayer state, adding only an accessible `BellOff` marker.
- Today labels the `override` source and the invalid-zone fallback separately; the location timezone remains available from `location_timezone`.
- All changed files are within the Phase 3 `Touches` list or the two fixture-only test files listed as deviations; the locale keys committed with the Settings task are consumed in the Today task.
- No Rust, audio, E2E, documentation, or Conductor state file was changed by the phase.

Checkpoint: `a60523f`
