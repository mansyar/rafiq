# Phase 4 verification — Keyboard and focus specs

Branch: `chore/20261205-accessibility-audit`
Phase base: `61892a82b45a56cb853897d793f6f2da6d967a84`
Verification command: `pnpm test:a11y && pnpm test`
Status: **blocked for the final re-run** — the primary ran `pnpm test:a11y` and measured **3 failed, 6 passed**. All three failures were harness bugs in this phase's new code (two from the wrong `set_location` argument shape, one from a Chromium warm-up Tab after a step change); no product defect was found by that run. Both bugs were fixed in the rework. This sandbox still denies every Playwright command, so the fixed spec has not been re-run here; the primary must re-run `pnpm test:a11y` (then `pnpm test`).

## Commits

| Commit | Subject |
| --- | --- |
| `1c5fe7e` | `test(a11y): add keyboard traversal and focus specs for audited surfaces` |
| `c351821` | `fix(a11y): add visible focus indicators to keyboard controls` |
| `546c510` | `fix(a11y): keep note dialog focus inside during pending save` |
| `87b430c` | `docs(a11y): record phase 4 keyboard verification and blockers` |
| `4d24ee2` | `fix(a11y): correct keyboard gate harness and record measured results` — `set_location` shape, warm-up Tab, this evidence update |

## Commands

| Command | Exit code | Tests / result |
| --- | --- | --- |
| `pnpm test:a11y` (primary, before rework) | 1 | 9 tests: 3 failed, 6 passed |
| `pnpm test:a11y` (rework attempt, subagent) | denied | `Permission denied: shell` — 0 tests run |
| `pnpm exec playwright test --project=a11y` (rework attempt) | denied | `Permission denied: shell` — 0 tests run |
| `playwright test --project=a11y` (rework attempt) | denied | `Permission denied: shell` — 0 tests run |
| `pnpm test` (before rework) | 0 | 47 files / 474 tests passed |
| `pnpm test` (after rework edits) | 0 | 47 files / 474 tests passed |
| `pnpm check` (before rework) | 0 | 197 files checked, no fixes applied |
| `pnpm check` (after rework edits) | 0 | 197 files checked, no fixes applied |
| `pnpm exec biome check …` (first attempt) | denied | `Permission denied: shell` — replaced with `pnpm check` |
| `pnpm check:ui`, `pnpm exec tsc --noEmit`, `pnpm e2e --project=a11y` | denied | `Permission denied: shell` — tsc ran in each pre-commit hook |
| `git status --short`, `git diff --stat`, `git diff` | 0 | diff reviewed |
| `git add` / `git commit` (×4, plus rework) | 0 | lefthook `biome` and `tsc` passed on every commit |

### Measured gate results (primary, before rework)

- 3 failures, all in the new keyboard spec:
  - `en/onboarding/language` — `auditFocusTraversal`: “Tab never entered the page's controls” at `e2e/helpers/a11y.ts:308`. The primary probed that after clicking Next, the detached Next button remains `document.activeElement`; the first real Tab goes to `BODY` and only the second reaches Skip.
  - log case — `seedLocation`: `page.evaluate: TypeError: Cannot read properties of undefined (reading 'latitude')` at `e2e/a11y/keyboard.spec.ts:71`, because `set_location` was invoked with the location fields at the top level instead of under `args.location`.
  - Arabic home case — same `seedLocation` error.
- 6 passes: the Quran reader keyboard case (traversal, surah/ayah note dialogs and mid-action Escape) plus the five pre-existing a11y specs. The mid-action Escape defect fixed in `546c510` is therefore confirmed in a real browser.

`pnpm test:a11y && pnpm test` was not executed as a chain here: shell chains are forbidden in this phase and every Playwright invocation is denied. `pnpm test` and `pnpm check` both pass after the rework.

## Acceptance criteria

| AC | Proof in code | Measured status |
| --- | --- | --- |
| FR-5 — Tab traversal | `auditFocusTraversal(page, step, 60)` in `e2e/helpers/a11y.ts` presses real `page.keyboard.press('Tab')`, reads focus from `document.activeElement`, fails when focus enters `[hidden]`, `[inert]`, `[aria-hidden="true"]` or zero-opacity content, and stops on wrap. Called for each onboarding step, the log, the reader and the Arabic home in `e2e/a11y/keyboard.spec.ts`. `tabToNamedControl` reaches Skip/Next/Finish, Remove Fajr, surah-note and ayah-note openers within 60 bounded presses. | Reader passed in the primary's run; the other three cases failed on the two harness bugs below, now fixed; re-run pending |
| FR-5 — visible focus indicator | `expectVisibleFocusIndicator` computes the focused element's outline style/width/colour, box-shadow and colour changes against its unfocused baseline; all three absent is a failure naming tag, class and accessible name. Applied to **every** control reached by `auditFocusTraversal` and by `tabToNamedControl`; no control is skipped silently. | Reader's full tab order passed; other surfaces re-run pending |
| FR-5 — dialog Escape + focus return | `expectEscapeRestoresFocus` asserts the transient surface is open, sends one real Escape, asserts it closed exactly once, asserts focus returned to the opener, then sends a second Escape and asserts it did not reopen. Exercised on the log's inline remove-confirm, the reader's surah-note dialog, the reader's ayah-note dialog, and the ayah-note dialog mid-save. | Reader's surah/ayah and mid-action Escape passed in a real browser; log confirm re-run pending (its failure was the harness `set_location` bug) |
| NFR-4 — keyboard indicator on every reachable control | Product fixes below give a `focus-visible` outline to every plain control that previously had none; computed-style assertions cover all reachable controls on the four surfaces. | Reader traversal passed with all indicators; other surfaces re-run pending |

## Surfaces

| Surface | Tab traversal proves | Focus indicator check | Dialogs exercised |
| --- | --- | --- | --- |
| `/onboarding` (welcome → language → location → method, en + id) | Skip, Next and Finish reachable by bounded real Tab presses; method step waits for `button[aria-pressed]:disabled` count 0 before probing; Enter advances each step using the real entry/exit contract | Every reachable control on all four steps, plus Skip, Next and Finish when focused | None |
| `/log` (populated 2026-07-03 fixture, location seeded) | Nav controls, today actions and week-grid buttons reachable; Remove Fajr must appear in the tracked control list and more than five buttons must be in the tab order | Every reachable control on the populated page, including the plain week-grid buttons | Inline remove-confirm: Escape closes once, Cancel disappears, focus returns to the armed Remove button |
| `/quran/1` (loaded surah, en + id) | Surah-note and ayah-note openers reachable; recitation player, translation toggles, back and prev/next links are all in the tab order | Every reachable control, including recitation preferences and navigation links that had no indicator | Surah-note dialog, ayah-note dialog, and ayah-note with a held `set_quran_bookmark_note` / `add_quran_bookmark`: Escape while Save is pending still closes and restores focus (passed in the primary's run) |
| `/` (Arabic-bearing home, location seeded) | Quran nav link reachable; Arabic content checked for `dir="rtl"`, non-empty Arabic text and `[lang="ar"]` presence | Every reachable control on the home surface | None |

## Findings and fixes

### Product fixes

| Defect exposed by the spec | Fix | Before → after |
| --- | --- | --- |
| No-location settings link had no keyboard indicator | `src/pages/log.tsx:214` | plain gold link → `focus-visible` gold outline |
| Week-grid cells are plain `<button>`s with no keyboard indicator | `src/pages/log.tsx:392` | bare `h-8 w-full` button → `focus-visible:outline-2 … outline-gold-500` |
| Invalid-surah back link and reader back link had no indicator | `src/pages/quran-reader.tsx:372`, `:391` | plain gold links → gold `focus-visible` outline |
| Translation toggle buttons had no indicator | `src/pages/quran-reader.tsx:496` | transition-only classes → added gold `focus-visible` outline |
| Previous/next surah links had no indicator | `src/pages/quran-reader.tsx:679`, `:689` | plain bordered links → gold `focus-visible` outline |
| Recitation player's plain buttons (play, speed, repeat modes, auto-advance, footer play/stop, retry) had no indicator | `src/components/recitation-player.tsx:9-12` and the six controls using `FOCUS_RING` | all bare buttons → shared gold `focus-visible` outline |
| Welcome-step carousel dots had no indicator | `src/components/onboarding/welcome-step.tsx:87` | bare dot button → rounded gold `focus-visible` outline |
| While a note save is pending, Save/Clear disable and the browser drops their focus to `<body>`, so the dialog's Escape handler no longer fires | `src/components/quran-note-dialog.tsx:84-90` (pending effect refocuses the enabled textarea) and `:106-111` (Tab swallowed while pending, same contract as `ConfirmDialog`) | focus lost mid-action → focus stays inside the modal and Escape cancels (confirmed by the primary's passing reader case) |

### Harness fixes

| Issue | Fix |
| --- | --- |
| Log confirm opener resolved as `li:first-of-type button`, which matches two buttons once armed (strict-mode failure) | target the opener by its accessible Remove-Fajr name instead |
| Method step's footer control is Finish, not Next | look up localized Finish (`Selesai`) on that step |
| Biome import ordering and line wrapping in the new spec/helper | applied manually; `pnpm check` clean before and after rework |
| **Rework:** `seedLocation` passed `{city_id, latitude, longitude}` while the mock handler reads `args.location` — 2 gate failures | `e2e/a11y/keyboard.spec.ts:73-77` now invokes `set_location` with `{ location: { city_id: 'jakarta-id-1', latitude: null, longitude: null } }`, matching `e2e/a11y/prayer-log.a11y.spec.ts:61` |
| **Rework:** after a step change the unmounted Next button remains `document.activeElement`; Chromium's first Tab lands on `BODY`, which made `auditFocusTraversal` fail on its first press | `e2e/helpers/a11y.ts` now counts at most 3 warm-up presses and `continue`s only when `index === null`, `tag === 'BODY'`, no controls visited yet, and fewer than 3 warm-ups seen; every other null case still breaks or fails as before, the hidden/inert check is unchanged, `maxPresses` is unchanged, and the final `visited.length > 0` assertion is unchanged |

No axe rule, tag, impact threshold, viewport, selector or `.skip` was weakened. No new locale copy was added; `en.json` / `id.json` are untouched.

## Deviations (files outside Touches)

| File | Reason |
| --- | --- |
| `src/components/recitation-player.tsx` | Its plain buttons are reachable on the reader surface and failed the visible-focus requirement; the fix belongs in the shared component, not in `quran-reader.tsx`. |
| `src/components/onboarding/welcome-step.tsx` | The carousel dot buttons are reachable on the welcome step and had no indicator; owned by the step component, outside `Touches`. |
| `src/components/quran-note-dialog.tsx` | The mid-action Escape case exposed a real pending-focus defect in the shared note editor; fixed by reusing the existing `ConfirmDialog` pending-focus contract. |

## Unverified / for the primary

- The reworked spec has not run here: every Playwright command (`pnpm test:a11y`, `pnpm exec playwright test --project=a11y`, `playwright test --project=a11y`) was denied again after the rework. The primary must re-run `pnpm test:a11y` and `pnpm test`; expected result is 9 passed, 0 failed.
- The warm-up allowance is bounded to 3 presses and is documented in `auditFocusTraversal`; if a real run still reports “Tab never entered the page's controls”, investigate the actual step transition rather than raising `maxPresses` or removing the indicator checks.
- `pnpm exec tsc --noEmit` was denied as a shell command, but lefthook's `tsc` passed on every staged commit, including the rework.
- No generated files or lockfiles were modified.
## Primary verification

| Command | Exit | Evidence |
| --- | --- | --- |
| `pnpm test:a11y` (first run) | 1 | `3 failed, 6 passed` (55.8s): the reader traversal, mid-action Escape and dialog focus-return cases already passed; the two `seedLocation` failures came from the wrong `set_location` shape, the onboarding failure from the warm-up Tab after a step unmount |
| `pnpm test:a11y` (after rework 1) | 1 | `1 failed, 8 passed` (3.8m): still `en/onboarding/language: Tab never entered the page's controls`, because the new warm-up branch compared `state.tag === 'BODY'` while `readFocus` returns `tagName.toLowerCase()` |
| `pnpm test:a11y` (after the case fix, `5778510`) | 0 | `9 passed (1.7m)` - onboarding, prayer log, Quran reader, Arabic home, plus the five Phase 1-3 a11y specs |
| `pnpm test` | 0 | 47 files, 474 tests |
| `pnpm verify` | 0 | full configured gate |

Two primary fixes on top of the rework:

1. `e2e/helpers/a11y.ts` - `state.tag === 'body'` (was `'BODY'`). `readFocus` lowercases the tag, so the documented warm-up allowance never fired and the onboarding traversal failed on the first step change. This was a case bug, not a focus-order defect: an untouched probe confirmed the first Tab after a step unmount lands on `body` and the second reaches Skip.
2. The reworked `seedLocation` shape and the warm-up comment are kept exactly as specified; `maxPresses`, the hidden/inert check and the final `visited.length` assertion are unchanged.

Load sensitivity: two full `pnpm test` runs under load reported 2-3 failures in `quran-asset.test.ts`, `quran-reader.test.tsx` and `settings.test.tsx`; all three spec files pass in isolation and the suite passes unloaded (74/474 clean, then 474/474). This is the same load flake recorded in Phases 2 and 3, not a regression.

AC coverage: FR-5 by the four keyboard specs (tab reachability, visible indicator on every reachable control, Escape plus focus return, mid-action Escape), NFR-4 by the same assertions failing loudly with the element's tag, class and name.
