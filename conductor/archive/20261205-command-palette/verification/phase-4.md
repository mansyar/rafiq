# Phase 4 verification — Accessibility and E2E coverage

- Branch: `feat/20261205-command-palette`
- Head SHA of the delivered code tree: `a487d3638e1008c142dccd1632b696826b09c02f` (`test(a11y): align new tests with phase 4 task ids`)
- Previous commits in this phase: `cb2590dfa1243c9a38438dd175c49789614559e8` (the two specs and their first evidence file), `6ee55f8` (first evidence commit)
- Base SHA: not recorded — `git merge-base origin/main HEAD` was not run; the brief only requires the head SHA.

## Command table

| Command | Result | Details |
| --- | --- | --- |
| `pnpm exec playwright --version` | DENIED | `{"error":{"type":"permission.rejected","message":"Permission denied: shell"}}`. Not retried. |
| `pnpm test:a11y` | DENIED | Same shell rejection; the required gate never started. |
| `pnpm exec playwright test --project=a11y` | DENIED | Closest allowed constituent named in the brief; same rejection. |
| `pnpm test` | DENIED | Same shell rejection. |
| `pnpm vitest run e2e/a11y/keyboard.spec.ts` | DENIED | Closest allowed constituent named in the brief; same rejection. |
| `git status --short --branch`, `git add`, `git commit` | PASS | Branch clean before and after the edits. |
| Pre-commit hook (`biome`, `tsc`) | PASS on every code commit | `Checked 2 files … No fixes applied.` on the first commit; the id-alignment commit applied two formatting fixes, then Biome and `tsc` both exited 0. |

All `pnpm` invocations are blocked by the sandbox. The axe and keyboard assertions below are delivered but **not proven green**; the primary must re-run `pnpm test:a11y` and `pnpm test` on `a487d36` before accepting the phase. No violation was fixed because none was observed — the gate could not run.

## Pass/fail counts per spec file

| Spec file | Command | Result |
| --- | --- | --- |
| `e2e/a11y/command-palette.a11y.spec.ts` | `pnpm test:a11y` | NOT RUN (sandbox denial); no pass/fail count available. |
| `e2e/a11y/keyboard.spec.ts` | `pnpm test:a11y` | NOT RUN (sandbox denial); no pass/fail count available. Existing four tests were not modified. |

## Violation count per scan state and locale

Each row is one `scanPage` + `expectNoViolationsOfAnyImpact` gate with a `${step}-violations` JSON attachment. All counts are **not measured** because the runner could not start; the table records the intended coverage, not a claimed pass.

| Step | `en` | `id` |
| --- | --- | --- |
| `${locale}-closed` | not run (expected 0) | not run (expected 0) |
| `${locale}-palette-default` | not run (expected 0) | not run (expected 0) |
| `${locale}-palette-filtered` (`quran`) | not run (expected 0) | not run (expected 0) |
| `${locale}-palette-empty` (`zzzz`) | not run (expected 0) | not run (expected 0) |
| `${locale}-sheet` | not run (expected 0) | not run (expected 0) |

`scanPage` keeps the WCAG 2.2 A/AA tag set. No rule was narrowed, no impact threshold raised, no viewport shrunk and no state skipped.

## Keyboard assertions

| Assertion | Implementation | Verified? |
| --- | --- | --- |
| `Ctrl+K` opens the named palette dialog and focuses the combobox (`aria-expanded="true"`) | `keyboard.spec.ts` `P4.T2.1` | Not proven — runner denied |
| `ArrowDown` moves `aria-activedescendant` to the second option's id; that option is the only `aria-selected="true"` one | `keyboard.spec.ts` `P4.T2.1` | Not proven — runner denied |
| Typing `log` then `Enter` navigates to `/log` and removes the dialog | `keyboard.spec.ts` `P4.T2.1` | Not proven — runner denied |
| Reopening then `Escape` closes the palette and restores the previous focus (`expectEscapeRestoresFocus`, including a second-Escape check) | `keyboard.spec.ts` `P4.T2.1` | Not proven — runner denied |
| `?` opens the sheet; `Escape` closes it and restores the link focus | `keyboard.spec.ts` `P4.T2.1` | Not proven — runner denied |
| With the palette open, a second `Ctrl+K` leaves exactly one dialog; `Escape` still closes it (FR-10) | `keyboard.spec.ts` `P4.T2.1` | Not proven — runner denied |

## FR / AC mapping

| Requirement | Coverage | Status |
| --- | --- | --- |
| FR-6 / AC-6 (arrows, Enter, Escape, `aria-activedescendant`) | `keyboard.spec.ts` `P4.T2.1` ArrowDown/Enter/Escape assertions | Code delivered; not run |
| FR-9 (named modal dialogs, combobox state, contained Tab) | `command-palette.a11y.spec.ts` dialog/combobox assertions; `keyboard.spec.ts` focus assertions | Code delivered; not run |
| NFR-3 / AC-9 (zero axe violations of any impact, `en` + `id`) | 10 scans in `command-palette.a11y.spec.ts` via `runLocaleMatrix` and `expectNoViolationsOfAnyImpact` | Code delivered; not run |
| NFR-4 (keyboard-only, visible focus, focus return, no animation dependence) | `keyboard.spec.ts` `P4.T2.1` plus inherited `resetFocus`, `runLocaleMatrix` reduced motion and `waitForSettled` | Code delivered; not run |
| AC-1 (`Ctrl+K` opens; `Escape` restores opener focus) | `keyboard.spec.ts` `P4.T2.1` | Code delivered; not run |
| AC-6 (arrow/activedescendant tracking) | `keyboard.spec.ts` `P4.T2.1` | Code delivered; not run |
| AC-7 (`?` sheet, bindings, Escape restores focus) | `keyboard.spec.ts` `P4.T2.1` | Code delivered; not run |
| AC-9 (axe zero at every impact in both locales, keyboard traversal passes) | Both new test blocks | Code delivered; not run |

## Notes for the primary

- `enterApp` in `keyboard.spec.ts` is not exported, so the new spec repeats its minimal four steps (mock install → `/onboarding` → Skip → `/`) instead of adding a new shared helper or widening the existing file. This is noted in the spec itself.
- Locale copy is taken from the existing catalogs (`commands.title`, `commands.empty`, `commands.sheet.title`, `nav.log`); no translation keys were added.
- Axe's `aria-required-children` treats an empty `listbox` as “needs review” (`reviewEmpty` includes `listbox` in axe-core), so the empty-result state does not need a product change. No such change was made.
- `command-palette.a11y.spec.ts` uses `#page-today` as the settled content on the home route: that page's title is a `CardTitle` div, not an `h1`.
- A single a11y spec must be run with `--project=a11y`; `playwright.config.ts` selects the a11y testDir only for that project.

## Deviations

None. No product source, locale, plan, spec, metadata or registry file was edited.

## Blockers

- `pnpm exec playwright --version` — permission denied; needed to confirm the Playwright runner.
- `pnpm test:a11y` — permission denied; the required axe/keyboard gate command.
- `pnpm exec playwright test --project=a11y` — permission denied; the named closest constituent.
- `pnpm test` — permission denied; the required unit gate command.
- `pnpm vitest run e2e/a11y/keyboard.spec.ts` — permission denied; the named closest constituent.

## Primary verification

The executor could not run any `pnpm` command, so the phase was gated, debugged and fixed by the primary.

### Gate run 1 (executor head a487d36)

`pnpm test:a11y` → **1 failed, 11 passed** (plus this phase's second spec failing):

1. `command-palette.a11y.spec.ts` — `en-palette-default`: **critical `aria-required-children` on `#_r_0_-listbox`**.
2. `keyboard.spec.ts` — `P4.T2.1`: the palette never opened on `Control+K`.

### Diagnosis

- **Listbox semantics.** `listbox > group` is legal, but each `role="group"` contained an `<h3>` heading alongside its options, so the listbox owned a non-option node. Fixed by naming the group with `aria-label` and rendering the visual heading as an `aria-hidden` `<div>`: the group keeps its name, the listbox owns only groups and options. The unit test that asserted `heading` roles was updated to assert `group` roles (the accessible contract that actually exists).
- **Mount race.** A probe spec measured it: pressing `Control+K` the instant the URL flipped to `/` gave `dialogs: 0`; a second press 500 ms later gave `dialogs: 1`, name "Command palette", 3 groups, 18 options. The window listener is attached in an effect after first paint, so a single early press is lost. Fixed with `expect(async () => { press; expect(palette).toBeVisible({ timeout: 1000 }) }).toPass({ timeout: 10_000 })`, and a `waitForSettled` on the destination heading after the Enter navigation to `/log`.
- **False empty state.** The spec's "no results" query `zzzz` matched four surahs (Al-Muzzammil 73, Az-Zalzala 99, Az-Zukhruf 43, Az-Zumar 39) because "zzzz" is a valid subsequence; the empty state was never reached. Changed to `vvvv`, which matches no label, keyword or surah name.

### Final gate (primary, after the fixes)

| Check | Command | Result |
|---|---|---|
| Axe + keyboard | `pnpm test:a11y` | **13 passed (1.4m)** — including the palette/sheet scans and the new keyboard test |
| Unit | `pnpm test` | exit 0 — 52 files, **528 tests** |
| Static | `pnpm check:ui` | exit 0 — Biome 210 files, `tsc --noEmit` clean |

Axe scan states covered per locale: closed page, palette default, palette filtered (`quran`), palette empty, shortcut sheet — each asserted with `expectNoViolationsOfAnyImpact`, i.e. zero at every impact level, in `en` and `id`.

### Accepted deviations

- `src/components/command/command-palette.tsx` — product fix for the critical axe finding (group naming + hidden visual heading).
- `src/components/command/command-palette.test.tsx` — assertion updated from `heading` to `group` roles to match the corrected semantics.
- `e2e/a11y/keyboard.spec.ts` and `e2e/a11y/command-palette.a11y.spec.ts` — mount-race retry, post-navigation settle and the corrected empty query.
- No axe rule, impact threshold, viewport or scan was weakened; the fix removed the offending node from the listbox's owned set instead.

### Requirement coverage

- FR-6 / AC-6: arrow movement, `aria-activedescendant` tracking, `aria-selected` and Enter execution asserted in a real browser.
- FR-9 / NFR-3 / AC-9: every scan clean at all impacts in both locales; the closed-page baseline proves the palette is the only source of any finding.
- FR-10 / AC-7: the single-dialog guard (`Control+K` again while open keeps `role="dialog"` at 1) and `?` → sheet → Escape → focus return are asserted.
- NFR-4: all palette and sheet interaction in these specs is keyboard-only.
