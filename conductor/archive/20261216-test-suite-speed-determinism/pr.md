## Summary

Makes the unit and Playwright E2E suites faster and deterministic without touching production code: pure `src/lib` suites now run in Vitest's `node` environment with DOM suites pinned to `jsdom`, the worker pool uses a top-level `maxWorkers: 4`, `waitFor` polling in the three heaviest unit files is tightened, all seven fixed E2E sleeps are replaced with condition waits, `waitForPrayerPrompt` now fails loudly, the Quran reload flake is fixed at root cause, and one strictly duplicated E2E test was removed after an overlap audit. Review findings on the new waits were fixed in Phase R1 and re-reviewed to `PASS`.

## Track

- **ID:** `20261216-test-suite-speed-determinism`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261216-test-suite-speed-determinism/spec.md`](conductor/archive/20261216-test-suite-speed-determinism/spec.md)
- **Plan:** [`conductor/archive/20261216-test-suite-speed-determinism/plan.md`](conductor/archive/20261216-test-suite-speed-determinism/plan.md)
- **Review:** [`conductor/archive/20261216-test-suite-speed-determinism/review.md`](conductor/archive/20261216-test-suite-speed-determinism/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Unit suite speed and polling | Pure non-DOM suites in `node`, DOM suites in `jsdom`; tighten `waitFor` polling in settings/adhan-player/command-palette | verified | `5bdaab1` | Warm `pnpm test` 33.99s → ~20.5s (≥20% target met); pool switched to `vmThreads` with Vitest 5 top-level `maxWorkers: 4` |
| 2: E2E determinism and flake fix | Remove all `waitForTimeout` sleeps; make `waitForPrayerPrompt` fail loudly; root-cause and fix Quran reload flake | verified | `2dca85a` | Seven sleeps removed; helper test proves rejection; Quran stress 11/11 zero retries at `PW_WORKERS=2`; `playwright.config.ts` unchanged |
| 3: Overlap audit and coverage-gated removal | Document unit/E2E overlap; remove only strict duplicates under unchanged coverage thresholds | verified | `03f0428` | Audit matrix added; one duplicate onboarding test removed (81 → 80 chromium E2E tests); coverage 93.79/86.76/94.73/95.88 vs 90/84/91/93 |
| R1: Review fixes | Fix three Medium findings in replacement condition waits | verified | `cb7f82f` | Adhan play-call counter + IPC/rAF barriers; Quran search excludes bookmarks and waits for 114 links; follow-scroll debounce anchored to post-scroll time |

## Requirements

- [x] `FR-1` / `AC-1` — Vitest node/jsdom split; warm `pnpm test` wall time improved >20% with identical passing tests (`vite.config.ts`, phase-1 evidence)
- [x] `FR-2` / `AC-2` — zero `waitForTimeout` in `e2e/**/*.spec.ts` and `e2e/helpers/*.ts`; `pnpm e2e` 80/80 green
- [x] `FR-3` / `AC-3` — `waitForPrayerPrompt` throws a diagnostic error on missing prompt; `e2e/helpers/prayer.test.ts` proves rejection
- [x] `FR-4` / `AC-4` — Quran reload/render flake root-caused and fixed in test code; repeated `PW_WORKERS=2 --retries=0` runs pass with zero retries
- [x] `FR-5` / `AC-5` — tightened `waitFor` polling in settings, adhan-player, and command-palette tests; repeated 5/5 passes
- [x] `FR-6` / `AC-6` — overlap audit matrix; one strict duplicate removed; coverage thresholds unchanged (90/84/91/93) and met
- [x] `FR-7` / `AC-7` — before/after timings, repetition results, and root-cause notes recorded in phase evidence
- [x] `NFR-1` — `pnpm verify` exits 0 (10/10 steps, 66 files / 783 tests, Rust 211+6+303+1)
- [x] `NFR-2` — diff confined to 12 test/helper/config-test files and `conductor/**`; no production `src/`, `src-tauri/`, or `.github/workflows/**` changes
- [x] `NFR-3` — no `.skip`, no weakened assertions, unchanged coverage thresholds
- [x] `NFR-4` — deterministic repeats with zero retries/flakes

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| unit / static / typecheck | `pnpm verify` | pass (10/10 in 31.04s; Vitest 66 files / 783 tests; Biome 265; Rust 211+6+303+1) | `conductor/archive/20261216-test-suite-speed-determinism/verification/phase-R1.md` |
| coverage | `pnpm test:coverage` | pass (93.79 / 86.76 / 94.73 / 95.88% vs 90/84/91/93) | `conductor/archive/20261216-test-suite-speed-determinism/verification/phase-3.md` |
| build | `pnpm build` | pass (2479 modules, pre-existing >500 kB chunk advisory) | `conductor/archive/20261216-test-suite-speed-determinism/verification/integrated.md` |
| audit | `pnpm audit:ci` | pass (0 vulnerabilities) | `conductor/archive/20261216-test-suite-speed-determinism/verification/integrated.md` |
| e2e | `pnpm e2e` | pass (80/80 in ~42s) | `conductor/archive/20261216-test-suite-speed-determinism/verification/phase-R1.md` |
| stress | `CI=1 PW_WORKERS=2 pnpm exec playwright test e2e/quran.spec.ts e2e/quran-notes.spec.ts --workers=2 --retries=0 --reporter=list` | pass (11/11 in 24.0s, zero retries; plus three earlier full runs) | `conductor/archive/20261216-test-suite-speed-determinism/verification/phase-R1.md` |
| native smoke | `pnpm native:smoke` | local host limitation (packaged build succeeded; WebView2 CDP attach timed out before checks) | `conductor/archive/20261216-test-suite-speed-determinism/verification/integrated.md`; CI `native-smoke` on `windows-latest` is authoritative |

## Review

- **Verdict:** `PASS`
- **Rounds:** 2
- **Fixed:** 3 findings (F1–F3 in Phase R1)
- **Accepted/deferred:** 0 (strict review)

## Deviations and risks

- Vitest pool changed from `threads` to `vmThreads` with top-level `maxWorkers: 4` inside the `vite.config.ts` test block to hold the speedup reliably under host-load drift; no test assertions, skips, or thresholds changed.
- `conductor/tech-stack.md` gained a small dated note recording the E2E count change (81 → 80) and unchanged coverage thresholds.
- Local `pnpm native:smoke` could not attach to the WebView2 CDP endpoint on this host after a successful packaged build; the diff changes no production or Tauri files, and the CI `native-smoke` job remains authoritative.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

Test-only and conductor-doc changes; no data migration or feature flag to roll back.
