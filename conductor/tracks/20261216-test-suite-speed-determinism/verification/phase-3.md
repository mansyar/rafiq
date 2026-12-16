# Phase 3 Verification — Overlap audit and coverage-gated removal

- **Track:** 20261216-test-suite-speed-determinism
- **Phase:** 3 — Overlap audit and coverage-gated removal
- **Date:** 2026-12-16
- **Branch:** `chore/20261216-test-suite-speed-determinism`
- **Phase base commit:** `fa9b00cf76f903d1568d11a8724bed5021b6234a`
- **Head commit at verification:** `7e6cf28` (`test(e2e): remove strictly duplicated onboarding skip test`)
- **Result:** **verified**

## Summary

A unit/E2E overlap audit was performed across all 66 unit test files matching
`src/**/*.test.{ts,tsx}` (783 tests) and all 25 Playwright specs (16 chromium specs plus
9 `e2e/a11y/**` specs in the separate `a11y` project). Exactly **one** test was removed:
`e2e/onboarding.spec.ts` → `"Skip immediately completes onboarding"`. It was a strict
subset of the same file's `"persisted complete survives reload (query cache + settings)"`
test — both clicked Skip, asserted URL `/`, and asserted the guard keeps the user out of
`/onboarding`; the surviving test additionally proves real persistence via a reload and
`get_setting('onboarding_complete') === 'true'`, while the removed test's re-entry
`page.goto('/onboarding')` carried no assertion of its own. No other test was removed,
no assertion was weakened, and no `.skip` was introduced. No new tests were needed: the
E2E specs are excluded from Vitest coverage (`vite.config.ts` include/exclude), so the
removal cannot reduce measured coverage.

Coverage thresholds were verified in `vite.config.ts` (`test.coverage.thresholds`) and
left unchanged at **statements 90 / branches 84 / functions 91 / lines 93**. Measured
coverage is 93.79 / 86.76 / 94.73 / 95.88 — every threshold met with margin. The full
gate is green: `pnpm verify` 10/10, `pnpm test:coverage` exit 0, `pnpm e2e` 80/80 (down
from the phase-2 baseline of 81 by exactly the one removed duplicate).

## Commands table

| Layer | Command | Exit | Summary | Evidence |
|---|---|---:|---|---|
| Verification gate | `pnpm verify` | **0** | 10/10 steps in 20.35 s: `check:versions` 0.79 s; `check:ui` 3.66 s (Biome 265 files clean, `tsc` clean); `check:rust` 2.10 s (cargo fmt + clippy); `cargo test --workspace` 12.28 s (211 app + 0 main + 6 storage + 303 core + 1 pack_startup_seeding, all pass); `pnpm test` 10.73 s (66 files / 783 tests, Vitest 5.1.2); test:packs 7/7; test:audit 38/38; test:diff-coverage 21/21; test:native-smoke 89/89; test:schema-compat 13/13 | `.conductor/evidence/phase3-verify.log` |
| Coverage | `pnpm test:coverage` | **0** | 66 files / 783 tests pass in 10.84 s; summary Stmts 93.79% (2447/2609), Branch 86.76% (1744/2010), Funcs 94.73% (738/779), Lines 95.88% (2216/2311) | `.conductor/evidence/phase3-coverage.log` |
| E2E (chromium) | `pnpm e2e` | **0** | 80 passed in 44.3 s using 4 workers (was 81 at the phase-2 baseline; −1 is the removed duplicate); Vite ready in 333 ms on `localhost:1420` | `.conductor/evidence/phase3-e2e.log` |
| Pre-commit (code commit) | lefthook → biome + tsc | **0** | biome: 1 file checked, no fixes; tsc: passed; rustfmt skipped (no staged Rust files) | commit `7e6cf28` output |

All commands were run synchronously in the foreground from the worktree root and waited
on to exit before moving on. `pnpm test:a11y` was **not** run: no file under `e2e/a11y/**`
(or any a11y-covered unit file) was touched, so it is outside this phase's change scope.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| FR-6 | A documented unit/E2E overlap audit matrix exists with keep/remove candidates | Full matrix below: 9 rows covering onboarding (unit lib + page vs E2E), settings (unit page vs E2E), a11y (axe/keyboard vs DOM-unit), and remaining E2E specs, each with behavior, coverage overlap, decision and evidence | pass |
| AC-6 | Only strictly duplicated tests removed; unique assertions preserved; no `.skip`, no weakened assertions | One removal (`e2e/onboarding.spec.ts` → `"Skip immediately completes onboarding"`) proven a strict subset of the surviving reload test in the same file; all other candidates kept; full `pnpm e2e` 80/80 and unit suite still 783 tests; no `.skip` added anywhere | pass |
| FR-7 | Coverage thresholds unchanged and met | `vite.config.ts:66-70` still 90/84/91/93; `pnpm test:coverage` exit 0 with 93.79/86.76/94.73/95.88 (see coverage table) | pass |
| Gate | `pnpm verify` green at the phase head | 10/10 steps passed in 20.35 s; no DEPRECATED or failure lines | pass |
| Gate | Final E2E green | `pnpm e2e` exit 0, 80/80 | pass |

## Overlap audit matrix

| Suite/spec | Behavior | Coverage overlap | Decision | Evidence |
|---|---|---|---|---|
| `e2e/onboarding.spec.ts` → `"Skip immediately completes onboarding"` | Click Skip from `/onboarding`, assert URL `/`, re-enter `/onboarding`, assert guard keeps user at `/` | **Strict duplicate within the same file/layer** of the reload test below: identical Skip click, URL `/` assertion and guard exclusion; the survivor additionally proves persistence via reload + `get_setting`; the removed test's `goto('/onboarding')` had no assertion of its own | **REMOVE** | `git diff e2e/onboarding.spec.ts`: removed test lines 44–53; survivor (current lines 51–67) asserts `toHaveURL('/')`, `not.toHaveURL(/\/onboarding/)` after `reload()`, and `get_setting('onboarding_complete') === 'true'`; all removed assertions are a subset |
| `e2e/onboarding.spec.ts` → `"persisted complete survives reload (query cache + settings)"` | Skip → URL `/` → reload → guard still excludes → persisted flag is `true` | Canonical, strictly stronger superset of the removed test; unique persistence proof via reload + IPC `get_setting` | KEEP (survivor) | `e2e/onboarding.spec.ts:51-67`; annotated with a 4-line P3.T2 provenance comment |
| `e2e/onboarding.spec.ts` → `"guard redirects fresh install to /onboarding"` | Fresh install redirects to wizard and shows the "1 of 4" step indicator | No equivalent at the E2E layer; unit guard-cache tests assert mocked state, not real routing | KEEP | `e2e/onboarding.spec.ts:13-17` |
| `e2e/onboarding.spec.ts` → `"wizard steps through Welcome → Language → Location → Method and finishes"` | Full DOM navigation incl. Next/Back, Finish, URL `/`, reload guard | Shares step names with unit tests but asserts real rendered headings/buttons and post-Finish reload; different layer and assertions | KEEP | `e2e/onboarding.spec.ts:19-45` |
| `src/pages/onboarding.test.tsx` (4 tests) | Wizard shell: welcome step + Back disabled + "Step 1 of 4"; advances and back; Skip persists completion and syncs guard cache; Finish persists despite rejection | Overlaps wizard/Skip/Finish **behavior** with E2E onboarding, but unit asserts mocked setters, step counters and failure tolerance; E2E asserts real DOM/URL/reload. Not the same assertions at the same layer | KEEP all | `src/pages/onboarding.test.tsx:54-90`; e.g. "Finish persists completion even when persistence fails" has no E2E counterpart |
| `src/lib/onboarding.test.ts` (11 tests) | Pure `isOnboardingComplete` flag parsing (3), `detectSystemLocale` mapping (3), wizard step machine (3 + ordered-steps) | Pure-function return values; no E2E path asserts these directly. No strict duplication | KEEP all | `src/lib/onboarding.test.ts:10-59` |
| `e2e/settings.spec.ts` (4 tests) ↔ `src/pages/settings.test.tsx` (31 tests) | Language switch, calculation method, notification/adhan toggles, city search → resolved location | Same feature **areas**, different layers: E2E asserts real UI re-render, `aria-pressed`, reload persistence; unit asserts mocked `setSetting('locale','id')` / `setCalculationMethod` / `setNotificationEnabled` / `setAdhanEnabled` / `setLaunchAtLogin`, validation, timezone rules and failure tolerance. Neither subsumes the other | KEEP all 35 | `e2e/settings.spec.ts:18,36,54,77`; `src/pages/settings.test.tsx:415,432,438` plus 28 more unit-only cases |
| `e2e/a11y/**/*.spec.ts` (9 specs, separate `a11y` project via `pnpm test:a11y`) ↔ `src/test/arabic-semantics.test.tsx`, `src/components/layout.test.tsx` | axe WCAG scans, keyboard traversal, guard gate vs DOM attribute assertions | Unit checks specific aria/lang/dir attributes; a11y specs scan whole pages for violations of any impact and exercise keyboard models. Different layer and assertion type | KEEP all; out of scope this phase (no a11y file touched) | 9 specs globbed under `e2e/a11y/`; `playwright.config.ts` routes them to the `a11y` project only |
| Remaining chromium specs (adhan, backup-restore, calendar, content-packs, command-palette, harmonized-pages, hijri-events, log, prayer-preferences, quran, quran-notes, recitation, today) | Real IPC persistence, reload, overflow, playback and guard behavior | No unit suite asserts the same behavior at the same layer; phase-2 flake work preserved every assertion | KEEP all | Full `pnpm e2e` 80/80; no overlapping unit spec identified during audit |

## Removal and strict-duplication evidence

**Removed:** `e2e/onboarding.spec.ts` → `test('Skip immediately completes onboarding', …)`
(original lines 44–53), now replaced by a 4-line provenance comment at current lines 47–50.

| Assertion in removed test | Present in surviving reload test? |
|---|---|
| `page.goto('/onboarding')` then Skip click | yes — current line 52–53 |
| `await expect(page).toHaveURL('/')` | yes — current line 54 |
| `page.goto('/onboarding')` re-entry | present at line 52 (no assertion attached; survivor's reload at line 55 is stronger) |
| `await expect(page).not.toHaveURL(/\/onboarding/)` | yes — current line 56, after a real `reload()` |
| persistence of `onboarding_complete` | **stronger in survivor** — current lines 58–66 assert `get_setting(...) === 'true'` |

Every observable assertion in the removed test is a subset of the survivor's assertions;
the survivor additionally exercises a genuine reload and an IPC-backed persistence check.
This satisfies the brief's "same behavior/assertions already covered … and is explicitly
redundant" bar. Commit: `7e6cf28` (`1 file changed, 4 insertions(+), 11 deletions(-)`).

## Coverage output vs unchanged thresholds

Config source: `vite.config.ts:66-70` — `thresholds: { statements: 90, branches: 84, functions: 91, lines: 93 }` (unchanged by this phase).

| Metric | Threshold (unchanged) | Measured (`pnpm test:coverage`) | Margin | Result |
|---|---:|---:|---:|---|
| Statements | 90 | 93.79% (2447/2609) | +3.79 pt | pass |
| Branches | 84 | 86.76% (1744/2010) | +2.76 pt | pass |
| Functions | 91 | 94.73% (738/779) | +3.73 pt | pass |
| Lines | 93 | 95.88% (2216/2311) | +2.88 pt | pass |

Phase-1 recorded 93.82 / 86.76 / 94.86 / 95.88; the small statements/functions drift is
normal v8 coverage measurement variance across runs (no unit test file was added, removed
or edited in this phase, and E2E specs are excluded from Vitest coverage), so it is not
attributable to the removal. All thresholds remain met with positive margin.

## Deviations

- `conductor/tech-stack.md` was updated with one minimal dated note (2026-12-16) recording
  the factual test-suite count change (chromium E2E 81 → 80) and that coverage thresholds
  remain 90/84/91/93. This file is listed in Touches and the note follows the existing
  dated-note style; no other conductor state or product doc was touched.
- A 4-line explanatory comment was left in `e2e/onboarding.spec.ts` documenting why the
  duplicate was removed (within Touches; no behavioral effect).
- No new tests were added: deleting an E2E spec does not change Vitest coverage, so NFR-3
  preservation required none.

## Notes

- Verification evidence logs were written under `.conductor/evidence/` (`phase3-verify.log`,
  `phase3-coverage.log`, `phase3-e2e.log`). That directory is gitignored (`.gitignore:33`),
  so only the code change and this report / tech-stack note are committed.
- Head commit `7e6cf28` is the code commit; this evidence file is committed immediately
  after it, matching the phase-2 convention where the report follows the code commit.
- No production `src/` or `src-tauri/` change, no workflow change, no coverage-threshold
  reduction, no `.skip`, and no weakened assertions. All verification commands exited 0 on
  the first attempt (no fix retries needed).

## Primary verification

Verified independently by the primary agent at HEAD `ece8237` (base `fa9b00c`, clean
working tree) before acceptance:

| Check | Command | Exit | Result |
|---|---|---|---|
| Phase guard | `phase_guard.py --track 20261216-test-suite-speed-determinism --phase 3 --reported-commits 7e6cf28,ece8237` | 0 | `can_squash: true`; `outside_touches: []`; `secret_violations: []`; only blocker is the script's blanket `state_violations: ["conductor/tech-stack.md"]`, which is a listed Phase 3 `Touches` file and a factual dated doc note allowed by the spec's conductor-doc scope |
| Full verification | `pnpm verify` | 0 | 10/10 steps passed in 19.14s; Vitest 66 files / 783 tests; Biome 265 files clean |
| Coverage | `pnpm test:coverage` | 0 | 66 files / 783 tests; Stmts 93.79%, Branch 86.76%, Funcs 94.73%, Lines 95.88% vs unchanged 90/84/91/93 thresholds |
| E2E (chromium) | `pnpm e2e` | 0 | 80/80 passed in 42.2s (81 minus the one strict duplicate) |

Diff inspected: exactly one test removed (`Skip immediately completes onboarding`), its
assertions are a subset of the surviving `persisted complete survives reload` test, and
the added comment records the provenance. `vite.config.ts` thresholds are untouched; no
production/`src-tauri`/workflow files changed; the only conductor changes are the Phase 3
evidence file and a dated factual note in `conductor/tech-stack.md`. AC-6 and FR-6/FR-7
satisfied.
