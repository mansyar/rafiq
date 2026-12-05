## Summary

Adds a keyboard-first command palette (`Cmd/Ctrl+K`) and an in-app shortcut sheet
(`?`) to Rafiq, plus the command registry, fuzzy matcher and Quran deep-link resolver
behind them. Seven routes, any surah by name or number (with optional ayah), and today's
remaining prayers are reachable in a few keystrokes, with the whole surface proven by
axe and keyboard specs in both languages.

## Track

- **ID:** `20261205-command-palette`
- **Type:** feature
- **Spec:** [`conductor/archive/20261205-command-palette/spec.md`](conductor/archive/20261205-command-palette/spec.md)
- **Plan:** [`conductor/archive/20261205-command-palette/plan.md`](conductor/archive/20261205-command-palette/plan.md)
- **Review:** [`conductor/archive/20261205-command-palette/review.md`](conductor/archive/20261205-command-palette/review.md)

## What happened

| Phase | Checkpoint | Notable decisions |
|---|---|---|
| 1 — Command registry, matcher, ayah parser | `225b737` | pure module, injected `translate`, no i18n bootstrap |
| 2 — Accessible palette and actions | `4f3bac8` | listbox/combobox contract, `aria-activedescendant`, in-dialog focus trap |
| 3 — Layout wiring, global keys, sheet, locales | `235f2d8` | one mount in `Layout`, `?` suppressed in text fields, 577/577 locale keys |
| 4 — Keyboard and accessibility proof | `efd0fc7` | critical `aria-required-children` fixed; real Tab/Arrow/Home/End/Escape proofs |
| 5 — Documentation and full chain | `91f7019` | dated tech-stack note, new Keyboard Model section |
| Review fixes (3 rounds) | `72b033d`, `72b25c9`, `7d5696b` | see below |

## Requirements

- [x] FR-1 `Cmd/Ctrl+K` opens the palette everywhere except onboarding; Escape restores focus
- [x] FR-2 seven navigation commands
- [x] FR-3 Quran jump by number, `surah:ayah`, name, and name + ayah, with safe fallbacks
- [x] FR-4 log today's prayer, announcing the status the app actually recorded
- [x] FR-5 fuzzy subsequence matching with a localized empty state
- [x] FR-6 grouped, alphabetical list with full keyboard traversal
- [x] FR-7 `?` opens the shortcut sheet from the palette and globally
- [x] FR-8 en/id parity (577 keys each)
- [x] FR-9 axe clean in both locales
- [x] FR-10 no palette interaction with another dialog open

## Verification

| Layer | Command | Result |
|---|---|---|
| Configured gate | `pnpm verify` | exit 0 — Biome 211 files, `tsc`, 552 Vitest tests, audit, schema-compat, native smoke, rustfmt, Clippy, 435 Rust tests |
| Browser suite | `pnpm exec playwright test` | 62 passed (2.2m) |
| Accessibility | `pnpm test:a11y` | 13 passed (1.2m) — palette/sheet scanned in `en` and `id` |
| Dependencies | `pnpm audit:ci` | 0 cargo, 0 pnpm |
| Changed-line coverage | `scripts/diff-coverage.mjs` | PASS — TypeScript 245/253 (96.8%) |
| Latency (NFR-1) | Playwright probe, 10 opens | p95 **22 ms** (budget 100 ms) |

## Media

`.conductor/media/20261205-command-palette/palette.png`,
`palette-filtered.png`, `shortcut-sheet.png` (attached).

## Review

- **Verdict:** PASS
- **Rounds:** 3 (BLOCK, PASS WITH FINDINGS, PASS WITH FINDINGS — every finding closed)
- **Fixed:** 14 findings, including a critical ARIA structure bug, a Medium where the
  prayer name `dhuhr` deep-linked to a surah, and the stale-cache re-offer of a just-logged
  prayer.
- **Accepted/deferred:** none unresolved.

## Deviations and risks

- `availablePrayers` gating hides the prayer group if the log read fails persistently;
  the Rust insert rejects duplicates, so showing them would only surface an error.
- A bare partial name (`kahf`) stays in the fuzzy list rather than deep-linking; an
  explicit ayah (`kahf 10`) deep-links. This keeps `dhuhr` from claiming Adh-Dhaariyat.
- The mac-specific label renders as the literal `Cmd/Ctrl+K`; no platform helper exists.

## Follow-ups

- RM-12 packaged smoke on macOS/Linux (palette chords under a real window manager).
- RM-13 the 1.6.0 release.

## Rollback

Revert the merge commit; the palette is additive (`src/components/command/`, `src/lib/commands.ts`)
plus one mount point in `src/components/layout.tsx` and two locale blocks, with no schema,
IPC or dependency change.
