# Review — Accessibility Audit and Gate

Track: `20261205-accessibility-audit`
Branch: `chore/20261205-accessibility-audit`
Range reviewed: `5fb7fe2..HEAD` (base = `origin/main` at `5fb7fe2`)
Reviewers: independent `conductor-reviewer` subagent, two rounds.

## Round 1 verdict: PASS WITH FINDINGS

No blocker, no major. The reviewer verified by reading each spec and helper that the gate
is not vacuous: no `disableRules`, no impact filtering that lets serious findings through,
no viewport reduction, no `.skip`, no loosened selector; the `a11y` project only runs under
`--project=a11y`, so the 3-OS chromium matrix keeps its 61 tests; and the guard spec
injects real violations, asserts rejection, removes them and re-scans clean.

Product fixes were judged behaviourally correct, not test-bent: the `aria-label` →
visible-text + `sr-only` conversions keep good names, the `location-picker` conditional
`aria-controls` removes a real dangling IDREF, the `emerald-700` change is ≈5.5:1, and the
note dialog still closes on Escape with focus returned while holding focus mid-save.

## Findings and resolutions

| # | Sev | Finding | Resolution |
| --- | --- | --- | --- |
| F1 | Medium | The locale anti-skip assertion compared `completed` with `[...AUDIT_LOCALES]`, so deleting a locale from that one list shrank both sides and still passed. | `e2e/helpers/locale.ts` now exports a frozen `REQUIRED_LOCALES = ['en','id']`; `AUDIT_LOCALES` derives from it, and `runLocaleMatrix` asserts both the audit list and the completed runs against `REQUIRED_LOCALES`. Two independent assertions now fail on any dropped locale. |
| F2 | Medium | Only serious/critical findings were asserted, so a new moderate regression passed even though FR-4/AC-1 require zero violations of any impact. | New `expectNoViolationsOfAnyImpact` in `e2e/helpers/a11y.ts`, called on every audited surface (all four onboarding steps, both log states, reader loading+loaded, and all four Arabic e2e pages: reflection, Quran list, calendar, bookmarks). The gate now proves **zero** findings, and still passes with the stricter assertion. |
| F3 | Low | `WCAG_TAGS` omitted `wcag22a`, so "WCAG 2.2 A/AA" was really 2.0/2.1 A/AA + 2.2 AA. | `'wcag22a'` added. Gate re-run green with it. |
| F4 | Low | `expectNoBlockingViolations(..., locale)` passed an argument the helper did not accept; it was silently dropped and only escaped `tsc` because `e2e/` is outside `tsconfig`'s `include`. | Helper gained an optional `context?: string` used to prefix the failure message; all call sites now pass it deliberately. |
| F5 | Low | `emulateMedia({ reducedMotion: 'reduce' })` ran after `goto`, so mount-time `matchMedia` readers (the onboarding carousel) kept auto-advancing during scans. | `runLocaleMatrix` now sets reduced motion on the fresh page **before** the first navigation and before the mock installs, and `waitForSettled` keeps the transition freeze. |

Round 1 also reported, not as findings: the `today.spec.ts` link lookup is scoped by the
"Ayah of the Day" region instead of the removed label, and `label-content-name-mismatch`
now guards that surface, so the requirement is still asserted.

## Round 2 verdict: PASS WITH FINDINGS, then fixed

A second reviewer checked each of F1–F5 against the code rather than the commit messages.
It confirmed F2–F5 (the any-impact assertions really do run on every surface and the scan
does report sub-serious findings — the guard spec proves it; the tag list only widened; the
`context` parameter is consumed; reduced motion is applied before the first navigation; the
Arabic spec refactor keeps its labels and attachments). It then found that the F1 fix was
not two-sided: `AUDIT_LOCALES` was assigned the same array as `REQUIRED_LOCALES`, so the
new cross-check was a tautology, and the docstrings claimed a separation that did not
exist. It also caught that the fix commit left `tech-stack.md` documenting the old
serious/critical-only threshold and an add-a-screen recipe that would reproduce the hole.

Round-2 findings and their fixes:

| # | Sev | Finding | Resolution |
| --- | --- | --- | --- |
| R2-F1 | Medium | `AUDIT_LOCALES` and `REQUIRED_LOCALES` were the same array, so the list assertion could never fail. | `e2e/helpers/locale.ts` now derives from one list and asserts it against a hand-written `EXPECTED_COVERAGE` literal; new `e2e/helpers/locale.test.ts` asserts the literal `['en','id']`, that both locales are audited, that reduced motion is applied, and that an incomplete audit fails. 4 tests. |
| R2-F2 | Low | `tech-stack.md` still described serious/critical-only blocking and told contributors to assert with `expectNoBlockingViolations`. | Note rewritten: zero violations of any impact, `expectNoViolationsOfAnyImpact` in the helper list and in the add-a-screen recipe, with the blocking helper explained as the guard's tool. |
| R2-F3 | Low | Nothing proved `expectNoViolationsOfAnyImpact` rejects a moderate finding. | `guard.spec.ts` now asserts it accepts `[]`, rejects the observed `meta-viewport` moderate finding, and still lets `expectNoBlockingViolations` pass on it. |
| R2-F4 | Low | `review.md`/`integrated.md` said "five Arabic surfaces"; the e2e spec audits four pages. | Corrected to four e2e pages named explicitly, with the five-component unit test as its own evidence. |

After the round-2 fixes: `pnpm test:a11y` 11 passed, `pnpm test` 48 files / 478 tests
(four new locale-helper tests), `pnpm verify` exit 0.

**Final verdict: PASS.** No blocker, no open major or medium finding; AC-6 remains the one
recorded override.

## Acceptance criteria

| AC | Verdict | Evidence |
| --- | --- | --- |
| AC-1 | met | `expectNoViolationsOfAnyImpact` on every audited surface, both locales; `pnpm test:a11y` 11 passed |
| AC-2 | met | `runLocaleMatrix` asserts `AUDIT_LOCALES` ≡ `REQUIRED_LOCALES`; 11 passed |
| AC-3 | met | `keyboard.spec.ts` four cases, incl. mid-action Escape and focus return |
| AC-4 | met | `src/test/arabic-semantics.test.tsx` (five components) + `arabic.a11y.spec.ts` |
| AC-5 | met | `html[lang]` asserted per locale; `src/i18n/index.ts` syncs on init and `languageChanged` |
| AC-6 | **partial (override)** | Job `Accessibility (axe, Chromium)` exists in `ci.yml` and runs on PRs and `main`. It cannot be a *required* check because `main` has no branch protection. |
| AC-7 | met | `guard.spec.ts` injects, rejects, removes, re-scans clean |
| AC-8 | met | `pnpm verify` 0; full Playwright 61 passed; `pnpm test:a11y` 11 passed |
| AC-9 | met | `pnpm audit:ci` 0 advisories; both axe packages exact `devDependencies` |
| AC-10 | met | `tech-stack.md` dated 2026-12-05 note; `product-guidelines.md` Accessibility Expectations |

### Override — AC-6

- **Scope:** the "required" half of AC-6 only. The job is present, runs on the right events
  and is observed on PR #25.
- **Why:** `main` has no branch protection, so no check can be enforced. Adding branch
  protection is a repository setting outside this track's code surface.
- **Consequence:** a red Accessibility job is visible and blocking-by-convention, not
  blocking-by-rule. Recorded in `verification/integrated.md`.

## Verification after the fixes

| Command | Result |
| --- | --- |
| `pnpm test:a11y` | exit 0 — 11 passed (1.3m) with zero-any-impact assertions and `wcag22a` |
| `pnpm test` | exit 0 — 47 files / 474 tests |
| `pnpm verify` | exit 0 — full configured pipeline |

Fix commit: `99b90ac` `fix(a11y): make the gate assert every impact and freeze the locale matrix`
(6 files, +56/−13).

## Doc sync

`updated` — `product.md` feature 10 (Accessible by contract), `tech-stack.md` dated gate
note, `product-guidelines.md` Accessibility Expectations.
