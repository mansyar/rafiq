## Summary

Adds an axe-based accessibility gate to the project and uses it to find and fix real defects. The app's four core surfaces — onboarding, prayer log, Quran reader and the Arabic-bearing pages — are now scanned in both `en` and `id` on every pull request, blocking on any finding, with keyboard traversal, visible focus and Escape/focus-return proved by Playwright specs. Along the way the gate caught nine genuine problems that no previous check could see, including 8×8 px carousel dots, a dangling `aria-controls`, three controls whose `aria-label` erased their visible text from their accessible name, and a note dialog that lost focus when Escape was pressed mid-save.

## Track

- **ID:** `20261205-accessibility-audit`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261205-accessibility-audit/spec.md`](conductor/archive/20261205-accessibility-audit/spec.md)
- **Plan:** [`conductor/archive/20261205-accessibility-audit/plan.md`](conductor/archive/20261205-accessibility-audit/plan.md)
- **Review:** [`conductor/archive/20261205-accessibility-audit/review.md`](conductor/archive/20261205-accessibility-audit/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Gate foundation | axe harness, `pnpm test:a11y`, isolated `a11y` project, single-OS CI job | verified | `7527b39` | Two rework rounds; found the dot hit areas and the dangling `aria-controls`. `waitForSettled` freezes motion because mid-transition contrast findings were non-deterministic. |
| 2: Onboarding and prayer log | zero findings on both surfaces | verified | `8323de8` | Remaining contrast findings were in the *shared sidebar*, outside the phase's Touches; recorded as a deviation. `log.test.tsx` gained a `MemoryRouter`. |
| 3: Quran reader, Arabic, locale matrix | reader clean, `lang`/`dir` contract, `en`+`id` | verified | `cd89e7a` | `aria-label` overrides on the ayah buttons, the surah-note button and the daily-reflection link all erased visible text (WCAG 2.5.3); replaced with `sr-only` context. Play at `emerald-700` is ≈5.5:1. |
| 4: Keyboard and focus | tab reachability, visible focus, Escape/focus return | verified | `2457d8b` | Found five components with no focus indicator and the mid-save focus defect. The last failure was my own harness bug: `state.tag === 'BODY'` against a lowercased tag name. |
| 5: Guard, docs, full verification | prove the gate fails, document it, close green | verified | `1cd690b` | Guard injects real violations; `meta-viewport` at moderate is the WCAG-tagged non-blocking sample (`region` is best-practice and filtered out). |

## Requirements

- [x] `FR-1` – axe with the WCAG 2.2 A/AA tag set, no `disableRules` (`e2e/helpers/a11y.ts`)
- [x] `FR-2` – every violation on the four core surfaces fixed (`e2e/a11y/*.a11y.spec.ts`)
- [x] `FR-3` – both locales audited, matrix cannot shrink (`e2e/helpers/locale.ts`, `locale.test.ts`)
- [x] `FR-4` – zero violations of any impact, not just blocking (`expectNoViolationsOfAnyImpact`)
- [x] `FR-5` – keyboard operation incl. mid-action Escape and focus return (`e2e/a11y/keyboard.spec.ts`)
- [x] `FR-6`/`FR-7` – Arabic `lang="ar"`/`dir="rtl"` enforced (`src/test/arabic-semantics.test.tsx`)
- [x] `FR-8` – `pnpm test:a11y` + `Accessibility (axe, Chromium)` CI job (`ci.yml`)
- [x] `FR-9` – guard proves the gate fails (`e2e/a11y/guard.spec.ts`)
- [x] `FR-10` – documented threshold, helper API and add-a-screen recipe (`tech-stack.md`, `product-guidelines.md`)
- [x] `NFR-1`–`NFR-7` – job under budget, exact dev-dependency pins, deterministic scans, no runtime dependency, locale parity, no Rust/IPC change
- [x] `AC-1`–`AC-5`, `AC-7`–`AC-10` – met with named tests
- [ ] `AC-6` – job exists and runs, but cannot be a *required* check: `main` has no branch protection. Recorded override.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| unit | `pnpm test` | pass — 48 files / 478 tests | `conductor/archive/20261205-accessibility-audit/verification/integrated.md` |
| a11y gate | `pnpm test:a11y` | pass — 11 tests, both locales | `verification/phase-5.md`, `verification/integrated.md` |
| e2e | `pnpm exec playwright test` | pass — 61 tests (3-OS matrix count unchanged) | `verification/integrated.md` |
| full | `pnpm verify` | pass — exit 0 | `verification/integrated.md` |
| audit | `pnpm audit:ci` | pass — 0 advisories | `verification/integrated.md` |

## Review

- **Verdict:** `PASS`
- **Rounds:** 2
- **Fixed:** 9 findings (1 Medium + 3 Low in round 1, then 1 Medium + 3 Low found by the round-2 reviewer, all fixed)
- **Accepted/deferred:** 1 (`AC-6` — branch protection is a repo setting)

## Deviations and risks

- Several fixes land outside the phase's declared `Touches`, always because the finding was in a shared component (`layout.tsx` sidebar, `location-picker.tsx`, `recitation-player.tsx`, `welcome-step.tsx`, `quran-note-dialog.tsx`, `daily-reflection-card.tsx`). All are recorded per phase.
- `e2e/today.spec.ts`, `e2e/quran-notes.spec.ts`, `quran-reader.test.tsx` and `quran-bookmarks.test.tsx` selectors were updated where an `aria-label` was removed; each still asserts the same requirement through content-derived names, and axe now guards the rule those overrides violated.
- The gate does not cover real screen-reader sessions, native window chrome or the tray — stated in `product-guidelines.md` rather than implied.
- `pnpm test` is load-sensitive in this repo (`quran-asset.test.ts`, and sometimes `quran-reader`/`settings` under CPU contention); every failure seen in this track passed on an unloaded re-run.

## Follow-ups

- Enable branch protection on `main` so the `Accessibility (axe, Chromium)` job becomes a required check (closes the `AC-6` override).

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

The gate is additive: reverting removes the `pnpm test:a11y` script, the `a11y` Playwright project and the CI job. The product fixes are ordinary component changes with no data or schema impact.
