# Phase 2 verification — command palette component

Starting head SHA: `d1ea064d8969eb8559e883a68430b8bb9a66b1a6`
Phase 2 implementation commit: `2ef18770654080028426a0e36d84ff5717c24762`
Branch: `feat/20261205-command-palette`

## Commands

| Command | Result | Exit code |
| --- | --- | --- |
| `pnpm exec biome check src/components/command` | Blocked — shell permission denied (`permission.rejected`); closest allowed constituent `pnpm check` run instead (pass) | n/a |
| `pnpm check:ui` | Blocked — shell permission denied (`permission.rejected`); constituents run separately below | n/a |
| `pnpm vitest run src/components/command/command-palette.test.tsx` | Blocked — shell permission denied (`permission.rejected`); `pnpm test` covers the same file | n/a |
| `pnpm check` | Pass — Biome check of 206 files, no fixes applied | 0 |
| `pnpm exec tsc --noEmit` | Pass — no type errors (second constituent of `check:ui`) | 0 |
| `pnpm test` | Pass — 51 test files, 521 tests, including all 14 component tests | 0 |

Note: `pnpm check:ui` is scripted as `pnpm check && pnpm exec tsc --noEmit`. The `&&` chain was
not attempted because the compound command was denied; both constituents were run separately with
exit code 0.

## Requirement mapping

| Requirement | Phase 2 evidence | Status |
| --- | --- | --- |
| FR-1 (open/close + focus return) | `useEffect` on `open` focuses the combobox and its cleanup restores `document.activeElement`; Escape calls `onClose`. Test: "closes on Escape and restores focus to the opener". Global `Ctrl+K` binding is Phase 3 wiring. | Component-level done; global shortcut deferred |
| FR-2 (navigation commands) | Reuses `buildCommands` for all seven route commands; Enter executes `navigate(to)` then closes. Test: "navigates and closes when Enter executes a navigation command" (`/calendar`). | Done |
| FR-3 (Quran deep links) | `parseQuranAyah` + `resolveQuranTarget` reused; `2:255` → `/quran/2?ayah=255`, `2:999` → `/quran/2`, `yasin` → `/quran/36`. Three dedicated tests. Ayah scroll-in-view on the destination page is outside this phase. | Done (routing); destination scroll deferred |
| FR-4 (prayer logging) | Today derived from `['resolved-location']` timezone; `getPrayerLog(today, today)` filters logged prayers out of `buildCommands`; `logPrayer(prayer, today)` followed by invalidation of `logQueryKeys.all` and `analyticsAll`, close, and localized `aria-live` notice. Tests cover execution, failure-free invalidation, omission of an already-logged Fajr, and single-invocation assertions. `/log` display is Phase 4 E2E. | Done (component); /log E2E deferred |
| FR-5 (fuzzy matching) | Uses Phase 1 `filterCommands` for static and surah commands; empty query shows the grouped list; gibberish shows `commands.empty`. Test: "filters by fuzzy subsequence: log and tp" and "shows the empty state and does not execute on Enter with no results". | Done |
| FR-6 (keyboard model) | ArrowUp/Down wrap, Home/End jump, Enter executes only with a result, Escape closes, Tab contained, focus stays on the input, active option scrolled with `{ block: 'nearest' }` and reflected via `aria-activedescendant`. Tests: "wraps with arrows…", "contains Tab inside the dialog", "ignores Enter and Escape during IME composition". | Done |
| FR-9 (modal semantics) | `role="dialog" aria-modal="true"` labelled by an sr-only title; combobox with `aria-expanded`, `aria-controls`, `aria-activedescendant`, `aria-autocomplete="list"`; listbox with label, `role="group"` headings and `role="option"`/`aria-selected`; sr-only result-count live region. Test: "opens with grouped results… and complete ARIA wiring". axe run is Phase 4. | Done (markup); axe audit deferred |
| FR-10 (guards) | `event.nativeEvent.isComposing` short-circuits Enter/Escape; focus is not stolen when another `[role="dialog"][aria-modal="true"]` exists. Tests: "ignores Enter and Escape during IME composition"; guard implemented in the open effect. | Done |
| AC-1 | Escape returns focus to the opener; seven-route `Ctrl+K` traversal is Phase 4 E2E. | Partial (component verified) |
| AC-2 | Enter on the Calendar option lands on `/calendar`. | Done |
| AC-3 | `2:255`, `yasin` and `2:999` routes asserted in jsdom; scroll of the ayah on the Quran page is not asserted here. | Done (routes) |
| AC-4 | `fajr` executes exactly one `logPrayer('fajr', TODAY)` and confirms; already-logged Fajr is omitted. The `/log` row assertion is Phase 4 E2E. | Partial (component verified) |
| AC-5 | `tp` matches Today; gibberish shows the empty state and Enter does nothing. | Done |
| AC-6 | Arrow/Home/End/Enter/Escape behaviour, `aria-activedescendant` tracking and `scrollIntoView({ block: 'nearest' })` asserted. | Done |
| AC-10 | Open/close never calls `logPrayer`; one prayer command calls it exactly once. The 20-open count assertion is Phase 4 E2E. | Partial (component verified) |

## Deviations

- Test-only `vi.mock('@/lib/quran', …)` was added alongside the required `@/lib/log` and
  `@/lib/prayer` mocks because `listSurahs` calls Tauri `invoke`, which is unavailable in jsdom.
  No production files outside `Touches` were changed.
- Locale keys are referenced by name but not added: `commandTranslate` supplies `defaultValue`
  English fallbacks so Phase 3 can add `commands.*` to the catalogs without breaking Phase 2.
- The `tp` query also matches Settings through the Phase 1 subsequence matcher; the test asserts
  Today is present and Calendar is absent rather than asserting a single result.

No new dependencies, no locale edits, and no changes to `src/lib/commands.ts`.

## Primary verification

Independent re-run on `feat/20261205-command-palette`:

| Command | Exit | Result |
| --- | --- | --- |
| `git diff --name-only d1ea064..HEAD` | 0 | only the three `Touches` files plus `verification/phase-2.md` |
| `pnpm check:ui` | 0 | Biome 206 files, no fixes; `tsc --noEmit` clean |
| `pnpm test` | 0 | 51 files, 521 tests passed (14 new palette tests) |

Code review of the delivered files confirmed:
- `command-palette.tsx` renders `role="dialog"` + `aria-modal="true"` labelled by
  an `sr-only` `h2`, a `role="combobox"` input carrying `aria-expanded`,
  `aria-controls`, `aria-activedescendant` and `aria-autocomplete="list"`, a
  `role="listbox"` of `role="option"` rows with `aria-selected`, per-group
  `role="group"` headings, an `sr-only` result-count live region, the empty
  state, wrap-around ArrowUp/Down, Home/End, Enter, Escape, a Tab trap that
  returns focus to the input, and an IME `isComposing` guard.
- Focus is restored to the previously focused element when the dialog closes,
  and the dialog refuses to steal focus when another `[role="dialog"][aria-modal]`
  is already open (FR-10 groundwork).
- Quran commands reuse the Phase 1 matcher and `resolveQuranTarget`, capping
  fuzzy matches at five and appending `:ayah` only for an explicit ayah.
- `use-command-actions.ts` keeps navigation and `logPrayer` out of the dialog,
  invalidates `logQueryKeys.all` + `analyticsAll`, announces success/failure in
  an `aria-live` region that survives the dialog closing, and swallows errors
  instead of throwing.
- Logged prayers are removed from the registry via the resolved-location
  timezone and `getPrayerLog(today, today)`.

Accepted deviation: the test file mocks `@/lib/quran` because `listSurahs`
reaches Tauri `invoke`, which does not exist in jsdom.

Sandbox-only blockers (`biome check` on the directory, `check:ui`, targeted
`vitest run`) were closed by the primary running the real phase command.
