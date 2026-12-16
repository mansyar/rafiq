# Speed up and stabilize the unit and E2E test suite - Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Consolidate the test-suite critique follow-ups (roadmap RM-23 through RM-26) into one track: split the Vitest environments so pure `src/lib` suites run in `node` and only DOM suites use `jsdom`; remove every fixed sleep from the E2E suite and make `waitForPrayerPrompt` fail loudly; fix the macOS shard 2/2 `quran-notes` / `quran.spec` reload-timeout flake; tighten unit `waitFor` polling; and remove only strictly duplicated tests under a coverage gate.

## Problem / Motivation

- **Unit speed:** the Vitest unit suite (66 test files / 781 tests) takes ~49s on a warm machine, but only ~5% is test execution — ~56% is environment setup (jsdom for every file), 22% transform, 13% import, 4% setup; 66 isolated workers pay ~7.7s startup each. `vite.config.ts` configures a single default environment.
- **E2E non-determinism:** 7 fixed `waitForTimeout` sleeps remain (`adhan.spec` 1.5s x2, `calendar.spec` 300ms x2, `quran.spec` 400ms, `quran-notes.spec` 100ms, `recitation.spec` 1600ms) plus the 200ms silent fallback in `e2e/helpers/prayer.ts` (a missing prompt can still pass).
- **Live flake:** macOS shard 2/2 (`PW_WORKERS=2`) failed on `quran-notes.spec.ts:145` (`page.reload` 30s timeout, both attempts) on main run `49244122256` @ `68b9ef2` and again on Dependabot PR #63's check; `quran.spec.ts:38` failed its first attempt then passed on retry. The main E2E gate is red because of it.
- **Unpolished unit layer:** heavy `waitFor` polling (settings 36, adhan-player 16, command-palette 13); unit/e2e overlap is unaudited (settings has 31 unit tests plus e2e; onboarding step/page suites plus e2e; 9 a11y specs multiply runtime).

## Goals & Success Metrics

- **Goal:** make the unit and E2E test suites fast, deterministic, free of fixed timers, and free of unnecessary duplication without losing meaningful coverage.
- **Metric:**
  - Same-machine warm `pnpm test` wall time improves by at least 20% versus the recorded baseline, all tests pass.
  - Zero fixed `waitForTimeout` sleeps in `e2e/**/*.spec.ts` and `e2e/helpers/*.ts`; `waitForPrayerPrompt` fails loudly when the prompt is missing.
  - Targeted repeated runs of the Quran specs at `PW_WORKERS=2` pass without retry-dependent passes.
  - Coverage thresholds unchanged (90/84/91/93) and met, with any removed tests justified as strictly duplicated.

## Scope

### In Scope

- Vitest environment split (config and/or per-file environment docblocks) so pure non-DOM suites run in `node` and DOM suites stay `jsdom`.
- Removal of all fixed `waitForTimeout` sleeps in e2e specs and helpers, replaced by condition-based waits.
- `waitForPrayerPrompt` fail-loud behavior and its helper test.
- Root-cause investigation and test-code fix for the `quran-notes.spec.ts:145` and `quran.spec.ts:38` reload-timeout flake under `PW_WORKERS=2`.
- Tightening unit `waitFor` polling in settings, adhan-player, and command-palette tests where evidence supports.
- Unit/e2e overlap audit and coverage-gated removal of strictly duplicated tests.
- Evidence recording before/after timings, repetition results, and root-cause notes.

### Out of Scope

- Production `src/` behavior changes and any `src-tauri/` changes.
- `.github/workflows/**` changes.
- `.skip`, weakened assertions, or coverage threshold changes.
- Handling or merging Dependabot PRs.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Vitest runs pure non-DOM suites in `node` and DOM suites in `jsdom` (per-file environment or projects), with setup working in both and identical pass/fail results. | must |
| FR-2 | Zero fixed `waitForTimeout` sleeps remain in `e2e/**/*.spec.ts` and `e2e/helpers/*.ts`; all are replaced by condition-based waits. | must |
| FR-3 | `waitForPrayerPrompt` throws/fails loudly with a clear message when the prompt never appears within its bound; no silent return. | must |
| FR-4 | `quran-notes.spec.ts:145` and `quran.spec.ts:38` no longer fail from fixed-time/reload assumptions: root cause documented, fix in test/helper/config code, repeated stress under `PW_WORKERS=2` passes without relying on retries. | must |
| FR-5 | `waitFor` polling in settings, adhan-player, and command-palette unit tests is tightened where evidence supports, without added flakiness. | should |
| FR-6 | Unit/e2e overlap audit recorded; only strictly duplicated tests removed with duplication evidence; coverage thresholds (90/84/91/93) unchanged and met. | should |
| FR-7 | Evidence records before/after same-machine timings, repetition results, and root-cause notes. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | `pnpm verify` exits 0; existing lint, typecheck, and coverage gates are unchanged. |
| NFR-2 | Diff is confined to test files/helpers, the `vite.config.ts` test block, `playwright.config.ts` only if required, and conductor docs/evidence; no production code or workflow changes. |
| NFR-3 | No `.skip`, no weakened assertions, no threshold reductions; new tests only to preserve coverage from deletions. |
| NFR-4 | Deterministic repeats: unit and e2e pass without retries/flakes; avoid real timers. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Same-machine warm `pnpm test` wall time improves by at least 20% versus the recorded baseline, and all tests pass. | FR-1 |
| AC-2 | Grep finds no `waitForTimeout` in e2e specs/helpers (outside helper-test mocks); local e2e suite is green. | FR-2 |
| AC-3 | A helper test proves `waitForPrayerPrompt` rejects/throws when the prompt is missing. | FR-3 |
| AC-4 | Targeted stress of the two Quran specs at `PW_WORKERS=2` (at least 3 full runs or at least 20 repeats of the failing test) passes with zero retry-dependent passes; root cause is recorded. | FR-4 |
| AC-5 | Settings, adhan-player, and command-palette tests pass repeatedly with tightened polling. | FR-5 |
| AC-6 | The audit lists kept/removed tests with duplication evidence; `pnpm test:coverage` is green at unchanged thresholds. | FR-6 |
| AC-7 | The evidence file has a before/after timing table and repetition results; `pnpm verify` exits 0. | FR-7 |

## Edge Cases

- A node-classified test that imports a module touching DOM APIs must stay in `jsdom`.
- The shared setup file uses jsdom-only APIs and may need guarding or per-project setup.
- Tests using fake timers must remain unaffected by environment changes.
- The helper's error must distinguish "prompt absent" from a slow CI machine.
- The flake may be load-driven, so stress iterations must repeat under load.

## Dependencies

- **Tracks:** none
- **External:** none

## Open Questions & Assumptions

- **Assumption:** Vitest can split environments via per-file environment or projects without changing assertions or worker settings.
- **Assumption:** coverage-gated removal means zero coverage threshold changes.
- **Assumption:** if the `quran-notes` root cause turns out to be production code, stop and report blocked to the tower.
- **Assumption:** `.github/workflows/**` stays untouched.

## References

- `conductor/roadmap.md` RM-23 through RM-26
- CI run `49244122256` (main E2E macOS shard 2/2 failure)
- Dependabot PR #63 checks (same failure)
- `vite.config.ts`, `playwright.config.ts`, `e2e/helpers/prayer.ts`, `e2e/quran-notes.spec.ts`, `e2e/quran.spec.ts`
