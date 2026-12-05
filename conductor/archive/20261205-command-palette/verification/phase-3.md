# Phase 3 verification — Global wiring, shortcut sheet and localization

- Branch: `feat/20261205-command-palette`
- Head SHA of the verified tree: `3cb028e73d34a03e60106a8258dce6258fe71d3b` (`feat(command): wire global shortcuts, shortcut sheet and locales`)
- Base SHA: not recorded — `git merge-base origin/main HEAD` was denied by the sandbox; the brief only requires the head SHA.

## Command table

| Command | Result | Details |
| --- | --- | --- |
| `pnpm check:ui` | DENIED (sandbox permission) | Shell rejected the command; the allowed constituents below were run instead. |
| `pnpm check` | PASS | Biome: `Checked 209 files`, no fixes applied, exit 0. |
| `pnpm exec tsc --noEmit` | PASS | No diagnostics, exit 0. |
| `pnpm test` | PASS | `Test Files 52 passed (52)`, `Tests 528 passed (528)`, exit 0. |

Initial failures, all fixed before the final green run:

1. `pnpm check` reported formatting in `use-global-shortcuts.ts` and unsorted imports in `layout.test.tsx`; both corrected, then re-run clean.
2. `pnpm exec tsc --noEmit` reported TS2339 on `use-command-actions.ts` lines 76/81 because the new `shortcuts` union member was narrowing into the prayer branch; an explicit guard was added (see Deviations).
3. `shortcut-sheet.test.tsx` focus-restore assertion initially failed because `fireEvent.click` does not move focus. The test now focuses the opener explicitly, matching a real click; the full suite is green.

Pre-commit hook also ran Biome and `tsc` successfully.

## FR / AC mapping

| Requirement | Implementation | Verification |
| --- | --- | --- |
| FR-1 (`Cmd/Ctrl+K` opens the palette on any authenticated route; Escape closes and restores focus) | `useGlobalShortcuts` mounted in `Layout`; `CommandPalette` retained focus/Escape behaviour | `layout.test.tsx` Ctrl+K test asserts the palette dialog; existing palette tests cover focus-in and Escape focus restore (`command-palette.test.tsx`) |
| FR-7 (`?` opens the sheet outside text fields; six bindings; Escape closes and restores focus) | Hook filters inputs/textarea/select/contenteditable and modifiers; `ShortcutSheet` renders the six translated key/value rows with Escape, Tab trap and focus restore | `layout.test.tsx` asserts `?` opens the sheet and is ignored in an input; `shortcut-sheet.test.tsx` asserts all six bindings, close button, Tab containment and Escape focus restore |
| FR-8 (identical `en`/`id` key sets for labels, keywords, groups, states, confirmations) | New `nav.bookmarks`, `nav.reader` and full `commands` block in both catalogs, Indonesian translated | `src/lib/locale.test.ts` parity test passes in the full `pnpm test` run |
| FR-10 (no palette over another modal; ignore IME composition) | Hook skips `isComposing` and returns when `[role="dialog"][aria-modal="true"]` exists | Existing palette IME-composition test passes; modal guard implemented in the hook (no dedicated Phase 3 test) |
| AC-7 (sheet lists documented bindings; Escape restores focus) | `ShortcutSheet` + hook | `shortcut-sheet.test.tsx`, `layout.test.tsx` |
| AC-8 (every new string renders in both locales; parity test passes) | Both catalogs updated | locale parity test in `pnpm test` |

Also covered: the palette's new shortcuts command closes the palette and calls `onOpenShortcuts` (`command-palette.test.tsx`), and the command is last in the navigate group with the `{ kind: 'shortcuts' }` target (`commands.test.ts`).

## New locale keys

- `nav.bookmarks`, `nav.reader` (previously referenced by the registry but missing from both catalogs)
- `commands.title`, `commands.placeholder`, `commands.listLabel`, `commands.resultCount`, `commands.empty`, `commands.logPrayer`, `commands.loggedPrayer`, `commands.logFailed`, `commands.showShortcuts`
- `commands.group.navigate`, `commands.group.quran`, `commands.group.prayers`
- `commands.sheet.title`, `commands.sheet.close`, `commands.sheet.description`
- `commands.sheet.keys.palette`, `.sheet`, `.move`, `.jump`, `.run`, `.close`
- `commands.sheet.bindings.palette`, `.sheet`, `.move`, `.jump`, `.run`, `.close`

## Deviations and assumptions

- `src/lib/commands.ts`: added the fourth target `{ kind: 'shortcuts' }` and the `help-shortcuts` navigate command. This is explicitly authorized by the Phase 3 brief (the plan's Phase 3 file list predates it) and recorded here as required by the evidence instructions.
- `src/components/command/use-command-actions.ts` (outside the brief's file list): added a two-line `if (target.kind === 'shortcuts') return;` guard. The new union member otherwise broke exhaustive narrowing (TS2339) at the prayer-log branch and would have tried to log `undefined` as a prayer if `run()` were called directly. The palette opens the sheet itself via `onOpenShortcuts`.
- macOS detection: no platform helper exists in `src`. The sheet therefore renders the literal `Cmd/Ctrl+K` label from `t('commands.sheet.bindings.palette')` in both locales rather than switching on platform.
- The exact keyboard names follow the brief's ids: `?`, `ArrowUp / ArrowDown`, `Home / End`, `Enter`, `Escape`.
- `pnpm check:ui` was denied; `pnpm check` plus `pnpm exec tsc --noEmit` are its two constituents and both pass.

## Primary verification

Re-run by the primary on the executor head plus one review fix, not taken from the executor report.

| Check | Command | Result |
|---|---|---|
| Static | `pnpm check:ui` | exit 0 — Biome 209 files, `tsc --noEmit` clean |
| Unit | `pnpm test` | exit 0 — 52 files, 528 tests |
| Diff scope | `git diff --name-only e5b0bfb7..HEAD` | 13 files: the 12 touched sources/locales plus this evidence file |
| Locale parity | flattened both JSONs | `en` 577 keys, `id` 577 keys, `onlyEn []`, `onlyId []` |
| Registry references | `en.nav` | now carries `bookmarks` and `reader`, so no literal key paths render |

### Primary review fix

`useGlobalShortcuts` takes its handlers in the effect dependency list, and `Layout` passed inline arrow functions, so the window listener was removed and re-added on every render. Replaced with two `useCallback` handlers (`openPalette`, `openShortcuts`) in `src/components/layout.tsx`. No behavioural change; `pnpm check:ui` and `pnpm test` were re-run after the edit.

### Accepted deviations

- `src/lib/commands.ts`: the fourth target `{ kind: 'shortcuts' }` and the `help-shortcuts` command, authorised by this phase's brief so the sheet is reachable from the palette.
- `src/components/command/use-command-actions.ts`: early return for `target.kind === 'shortcuts'`, required for TypeScript narrowing and to keep a shortcuts command from ever being treated as a prayer log.
- `src/components/command/shortcut-sheet.tsx`: no macOS-detection helper exists in `src`, so the sheet renders the literal `Cmd/Ctrl+K` binding string; the keycap text is not translated (correct — it is a key name).

### Coverage of the phase requirements

- FR-1 / AC-1: `Ctrl+K` opens the palette; covered by `layout.test.tsx` and by the `use-global-shortcuts` behaviour; the dialog guard refuses to open over another modal.
- FR-7 / AC-7: `?` opens the sheet outside text entry; the sheet lists all six bindings and restores focus on Escape via `previous?.focus()`.
- FR-8 / AC-8: 577 keys in both locales, zero drift; `nav.bookmarks`/`nav.reader` added, which also fixes two keys the registry referenced but neither locale defined.
- FR-10: `event.isComposing` ignored, `INPUT`/`TEXTAREA`/`SELECT`/`contentEditable` suppressed for `?`, modifier chords suppressed, and an existing `[role="dialog"][aria-modal="true"]` blocks Cmd/Ctrl+K. The second-dialog guard has no unit test of its own; it is asserted in Phase 4's keyboard/axe pass.
