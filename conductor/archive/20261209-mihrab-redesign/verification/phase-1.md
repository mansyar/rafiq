# Phase 1 Verification — Frozen shell + sidebar glanceables

- Track: 20261209-mihrab-redesign — Mihrab UI redesign: frozen shell, Today hero, all-pages harmonization
- Phase: 1 — Frozen shell + sidebar glanceables
- Date: 2026-12-09
- Branch: t3/mihrab-redesign
- Base commit: abc54c9a84d62f5e3c88bb17277a06cd432ef031
- Head commit (verified code/test commits): 9346e29463fe83a32b74a990bb7dea560453ad5f
  - 56e474a feat(layout): freeze shell with pinned Hijri and palette hint
  - 9346e29 test(layout): cover frozen shell and sidebar glanceables
  - This evidence file is committed on top as a docs commit.
- Result: verified

## Commands

| Layer | Command | Exit | Summary |
|---|---|---:|---|
| Unit (targeted) | `pnpm exec vitest run src/components/layout.test.tsx` | 0 | 13/13 passed (6 pre-existing shortcut/version + 7 new frozen-shell/Hijri tests) |
| Full gate | `pnpm verify` (first run) | 1 | Failed at tsc: `layout.test.tsx(237,7): Type 'string' is not assignable to type 'City'` — fixture used a string for `ResolvedLocation.city`. Fixed fixture and Layout's city read (`city?.name`). |
| Full gate | `pnpm verify` (second run) | 0 | biome clean (226 files), tsc clean, vitest 54 files / 596 tests, pack tests 7, audit tests 29, diff-coverage script tests 21, native-smoke 79, schema-compat 13, cargo fmt/clippy clean, cargo workspace tests (194 + 6 + 297) |
| Build (extra) | `pnpm build` | 0 | `tsc && vite build` passed; `max-w-content` utility confirmed present in built CSS |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-1 | At 900x600 the sidebar stays visible/stationary while only `<main>` scrolls | Root is `flex h-screen overflow-hidden`; aside is `h-full w-52 shrink-0 flex-col`; main is `min-w-0 flex-1 overflow-y-auto overflow-x-hidden` and does not contain the aside. Asserted in `Layout frozen shell` tests in `src/components/layout.test.tsx`. No GUI run in this environment; verified structurally via DOM/class tests. | verified |
| AC-2 | Sidebar Hijri chip matches the app conversion in EN and ID | Chip uses the existing `todayHijri` IPC (same `['hijri-today']` query key as Calendar). Tests assert the Arabic line renders with `lang="ar"`/`dir="rtl"` (`٢٥ جمادى الآخرة ١٤٤٨هـ` for the fixture `{day:25, month:6, year:1448}`) and the localized Latin line below it (`Jumada al-Thani 1448` in EN, `Jumadil Akhir 1448` in ID), plus `sidebar.hijriLabel` in both catalogs and no chip when the conversion is unavailable. | verified |
| AC-6 | Phase renders in light/dark and passes axe checks | Ice/ink tokens only (no hard-coded colors) in the new sidebar block; full `pnpm verify` suite (including a11y tests) passed. | verified |

Scope coverage: FR-1 (frozen shell, pinned footer), FR-2 (Hijri chip EN+ID via existing conversion), FR-3 (shared `--content-measure: 72rem` token + `max-w-content` utility applied in Layout's main region; page-level narrower measures and the Quran reader's own measure are unchanged), FR-8 (Arabic `lang`/`dir`, non-interactive hint), NFR-1 (no new dependencies/fonts/IPC/schema), NFR-2 (EN/ID parity), NFR-5 (palette/shortcut/focus wiring untouched; pre-existing shortcut tests still pass).

## Evidence paths

- `src/components/layout.tsx` — frozen shell, pinned sidebar footer (Hijri chip, Ctrl/K hint, version), shared content measure wrapper
- `src/index.css` — `--content-measure` token and `max-w-content` utility
- `src/i18n/locales/en.json`, `src/i18n/locales/id.json` — `sidebar.hijriLabel`, `sidebar.paletteHint`
- `src/components/layout.test.tsx` — frozen-shell and Hijri-chip test suites
- `conductor/tracks/20261209-mihrab-redesign/verification/phase-1.md` — this report

## Deviations

None outside Touches. In-scope choices recorded for review:

- Sidebar width changed from `w-56` to `w-52` (208px) to match the Direction A mockup shell.
- The Latin Hijri line appends ` · <city>` only when the already-resolved location has a city (mockup shows `Jumadilakhir 1448 · Jakarta`); otherwise it is just month + year. Reuses the existing resolved-location query — no new IPC.
- Arabic-Indic digits are a presentation-only mapping in `layout.tsx`; the conversion itself remains `today_hijri`.

## Notes

- The Ctrl/K hint is a non-interactive paragraph with two `<kbd>` elements matching the mockup; it does not add a tab stop or alter palette/focus behavior (NFR-5).
- The version footer remains the last element of the pinned sidebar footer, after the hint, preserving the existing `app-version` testid and never-invented-version behavior.
- Page-level measures (`max-w-2xl`/`max-w-3xl`/`max-w-4xl`) were intentionally not edited in this phase; harmonization onto the shared measure belongs to later phases per the plan.
