# Phase 2 Verification — E2E determinism and flake fix

- **Track:** 20261216-test-suite-speed-determinism
- **Phase:** 2 — E2E determinism and flake fix
- **Date:** 2026-12-16
- **Branch:** `chore/20261216-test-suite-speed-determinism`
- **Phase base commit:** `242e6a91c5f6e7b7ef49a27b97cd77e5f7aed782`
- **Head commit at verification:** `0a31b83` (`test(e2e): replace fixed sleeps with condition waits and stabilize Quran specs`)
- **Result:** **verified**

## Summary

All seven fixed `waitForTimeout` sleeps in the e2e specs/helpers are gone, replaced by
condition waits on observable state (`expect.poll`, `waitForFunction`, `requestAnimationFrame`
barriers, and a real playback/audio `currentTime` signal). `waitForPrayerPrompt` now throws a
diagnostic error naming the missing prompt instead of silently falling back to a 200 ms sleep,
and the helper unit test proves both the success and missing-prompt paths.

The two Quran CI flakes were root-caused to cumulative full-document navigation cost under
2-worker CPU contention — specifically repeated re-bootstrap of the mock and repeated renders
of the 286-ayah Al-Baqara reader — not to mock JSON parsing (measured at ~15 ms per navigation).
Setup state is now seeded through mock IPC and the second surah transition is a client-side
link navigation. Three targeted stress runs at `PW_WORKERS=2` with `--retries=0` passed 11/11
each; the full `pnpm e2e` suite passed 81/81 and `pnpm verify` passed 10/10.

## Root-cause analysis

### Evidence that ruled out the obvious suspects

- `src-tauri/assets/quran/quran.json` is 4,919,081 bytes and `cities.json` is 644,184 bytes,
  but timing `JSON.parse` of each in Node averaged ~12.5 ms and ~2.6 ms respectively
  (~15 ms total). The 5.5 MB inline mock payload is **not** the dominant navigation cost, so
  thinning the fixture was correctly rejected (it would also break daily-content/ayah-link
  specs that resolve non-1/2 surahs).
- A pre-change targeted run (`CI=1 PW_WORKERS=2 … --workers=2 --retries=0`) took **52.9 s**
  for 11 tests. The first two tests took 22.9 s and 24.7 s, overlapping Vite's cold dependency
  optimization (~8 s of scanning/bundling) — confirming that first-load cost is real but
  insufficient on its own to explain a timeout in `bookmarks view navigates, groups, jumps,
  and deletes`, which ran in 9.9 s locally.
- Both CI failures share a surah-2 render: that test rendered Al-Baqara's 286 ayah cards twice
  (`bookmarkAyah(page, 2, 255)` and the deep-link jump), and `quran.spec.ts:38` rendered it once
  via a second `page.goto`. Each full navigation also re-runs `installMockTauri`'s `addInitScript`
  (Map/array construction, listener registration) and re-hydrates the app.

### Conclusion

Playwright reported the `quran-notes.spec.ts:145` failure at the test declaration line, which is
the signature of a **test timeout** (30 s), with `page.reload` simply the operation in flight.
On the constrained 2-worker macOS shard, cumulative full document loads plus heavy surah-2 DOM
renders consumed the whole budget. This is a test-design cost problem, not a production bug, so
no `src/`, `src-tauri/`, threshold, or workflow change was warranted.

### Fix

- `e2e/quran-notes.spec.ts`: seed the 2:255 bookmark through `add_quran_bookmark` mock IPC
  instead of a full `/quran/2` render. The deep-link jump still renders surah 2 once to prove
  the viewport assertion, so no assertion was weakened.
- `e2e/quran.spec.ts`: follow the reader's own `2 →` link (client-side route transition) instead
  of a second `page.goto('/quran/2')`, removing a second full load/mock bootstrap; added an
  explicit `toHaveURL` assertion, strengthening the test.
- Removed all fixed sleeps so tests wait only as long as the real condition needs (adhan silence
  via `expect.poll` on `paused`; calendar heading change via `expect.poll`; search debounce via
  result-link count; recitation repeat via `ended` event count; follow-scroll via
  `requestAnimationFrame` barriers plus audio `currentTime > 0.8 s`, which crosses the 800 ms
  progress-debounce window).

`playwright.config.ts` was **not** changed: no evidence required a timeout, retry, or worker
change. The CI fixture (`CI=1`, `PW_WORKERS=2`, `retries: 1`) was reproduced via
`CI=1 PW_WORKERS=2 … --workers=2 --retries=0`, so retries could not hide a flake.

## Commands table

| Layer | Command | Exit | Summary | Evidence |
|---|---|---:|---|---|
| Baseline (pre-change) | `CI=1 PW_WORKERS=2 pnpm exec playwright test e2e/quran.spec.ts e2e/quran-notes.spec.ts --workers=2 --retries=0 --reporter=list` | 0 | 11 passed in 52.9 s; first two tests 22.9 s / 24.7 s with Vite optimizer cold start; flaky test 9.9 s | this report |
| Inventory | `grep waitForTimeout e2e` | 0 | All seven fixed sleeps located at the brief's lines | this report |
| Types | `pnpm exec tsc --noEmit` | 0 | No type errors | this report |
| Lint | `pnpm exec biome check e2e` | 1 | Two formatter-only findings in `prayer.test.ts` / `recitation.spec.ts` | this report |
| Lint fix | `pnpm exec biome check --write e2e` | 0 | Fixed 2 files; no semantic changes | this report |
| Helper unit | `pnpm exec vitest run e2e/helpers/prayer.test.ts` | 0 | 1 file / 8 tests passed (was 6; +2 for `waitForPrayerPrompt`) | this report |
| E2E (first attempt) | `pnpm e2e` | 1 | 80/81; my first follow-scroll condition (`positionLabel` `1 : [2-7]`) never matched — fixture audio does not advance that label | this report |
| E2E (final) | `pnpm e2e` | 0 | **81 passed in 1.3 m** using audio `currentTime` as the progress condition | this report |
| Targeted retry | `pnpm exec playwright test e2e/quran-notes.spec.ts -g "recitation follow-scroll does not write reading progress" --retries=0 --reporter=list` | 0 | 1 passed in 4.6 s after the condition fix | this report |
| Stress 1 | `CI=1 PW_WORKERS=2 pnpm exec playwright test e2e/quran.spec.ts e2e/quran-notes.spec.ts --workers=2 --retries=0 --reporter=list` | 0 | 11 passed in 29.7 s | this report |
| Stress 2 | same command | 0 | 11 passed in 31.6 s | this report |
| Stress 3 | same command | 0 | 11 passed in 34.8 s | this report |
| **Verification** | `pnpm verify` | **0** | **10/10 steps passed in 40.09 s**: versions, Biome + `tsc`, Rust fmt/clippy, Rust tests (211 + 6 + 303 + 1), Vitest 66 files / 783 tests, packs 7, audit 38, diff-coverage 21, native-smoke 89, schema-compat 13 | this report |

## Stress results (`PW_WORKERS=2`, `--retries=0`)

| Run | Command | Exit | Result | Flaky test time | Total time |
|---:|---|---:|---|---:|---:|
| Baseline (before fix) | `CI=1 PW_WORKERS=2 … --workers=2 --retries=0` | 0 | 11 passed | 9.9 s | 52.9 s |
| 1 | `CI=1 PW_WORKERS=2 … --workers=2 --retries=0` | 0 | 11 passed | 6.4 s | 29.7 s |
| 2 | `CI=1 PW_WORKERS=2 … --workers=2 --retries=0` | 0 | 11 passed | 7.1 s | 31.6 s |
| 3 | `CI=1 PW_WORKERS=2 … --workers=2 --retries=0` | 0 | 11 passed | 6.8 s | 34.8 s |

All three runs passed on the first attempt with zero retries, satisfying the "≥3 full runs, zero
retry-dependent passes" requirement. The targeted suite is ~32–44 % faster than the measured
baseline. `quran.spec.ts:38` (reader/nav) passed in 3.3 s / 4.9 s / 7.0 s across the three runs.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| FR-2 | Zero fixed `waitForTimeout` sleeps remain in e2e specs/helpers | Final `grep waitForTimeout e2e` returned no matches; all seven sites converted to condition waits | pass |
| FR-3 | `waitForPrayerPrompt` fails loudly with a clear message distinguishing a missing prompt | `e2e/helpers/prayer.ts` throws `waitForPrayerPrompt: the "<prayer>" prompt did not appear within <n>ms (prayer-fired UI missing, not a slow fallback). Underlying wait: …` | pass |
| FR-4 | Condition-based waits only; no `.skip`, no weakened assertions | `expect.poll` on paused / heading / link-count / `ended` events / `currentTime`; `requestAnimationFrame` barriers; all original assertions preserved and `toHaveURL` added | pass |
| AC-2 | Grep finds no `waitForTimeout` outside helper-test mocks; local e2e green | No matches at all (the obsolete helper-test mock was removed too); `pnpm e2e` 81/81 | pass |
| AC-3 | Helper test proves rejection when the prompt is missing | `prayer.test.ts` rejects with `/prompt did not appear within 25ms.*prayer-fired UI missing/` and retains the underlying `/Timeout 25ms exceeded/`; 8/8 unit tests pass | pass |
| AC-4 | Targeted stress at `PW_WORKERS=2`, ≥3 full runs or ≥20 repeats, zero retry-dependent passes | 3 full runs of both Quran specs, 11/11 each, `--retries=0`, 29.7/31.6/34.8 s | pass |
| FR-7 | Evidence captured (root cause + stress + full verification) | This report; `pnpm verify` 10/10 | pass |

## Evidence paths

- `conductor/tracks/20261216-test-suite-speed-determinism/verification/phase-2.md` (this report).
- Code/evidence commits on `chore/20261216-test-suite-speed-determinism`: `0a31b83` (tests),
  followed by the commit of this file. All commands above were run synchronously in the
  foreground from the worktree root; their results are transcribed into the tables here (no
  separate raw log files were written under `.conductor/evidence/`).

## Deviations

- No `playwright.config.ts` change: the evidence showed a test-cost problem, not a timeout,
  retry, or worker-count problem, so the config was left untouched per the "only if evidence
  requires" rule.
- One initial condition-wait attempt (position label `1 : [2-7]`) failed because the stubbed
  long MP3 keeps that label at `1 : 1`; it was replaced with an audio `currentTime > 0.8 s`
  condition before the final green runs. This is a corrected condition, not a weakened
  assertion.
- No production `src/` or `src-tauri/` changes, no workflow changes, no `.skip`, no weakened
  assertions, and no threshold changes (90/84/91/93 remain).

## Notes

- I could not reproduce the exact macOS CI failure on this Windows host; the root cause is
  inferred from measured timing, the shared Al-Baqara render path, and the recorded failure
  signature (test timeout reported at the test declaration line). The fix removes the costly
  repeated navigations rather than increasing any timeout, and the stress runs demonstrate a
  large margin under the same worker setting.
- Vite's cold dependency optimization contributed to the first two tests of the baseline run;
  after the fix the whole targeted suite completes in ~30 s even with that cold start, so no
  warm-up hack was needed.
- `add_quran_bookmark` mock IPC seeds setup state only; the bookmarks view assertions (groups,
  deep-link jump, delete, reload persistence) remain unchanged and pass.
- Pre-commit hooks (Biome, `tsc`) passed on the code commit.

## Primary verification

Verified independently by the primary agent at HEAD `32cf3f2` (base `242e6a9`, clean
working tree) before acceptance:

| Check | Command | Exit | Result |
|---|---|---|---|
| Phase guard | `phase_guard.py --track 20261216-test-suite-speed-determinism --phase 2 --reported-commits 0a31b83,32cf3f2` | 0 | `ok: true`; `state_violations: []`, `secret_violations: []`, `outside_touches: []`, `can_squash: true` |
| Sleep grep | `grep -rn "waitForTimeout" e2e --include=*.ts` | 1 | No matches (zero fixed sleeps remain) |
| Full verification | `pnpm verify` | 0 | 10/10 steps passed in 40.14s; Vitest 66 files / 783 tests |
| Local E2E | `pnpm e2e` | 0 | 81/81 passed in 1.4m |
| Stress at `PW_WORKERS=2` | `CI=1 PW_WORKERS=2 pnpm exec playwright test e2e/quran.spec.ts e2e/quran-notes.spec.ts --workers=2 --retries=0 --reporter=list` | 0 | 11/11 passed in 28.1s, zero retries |

Diff inspected: seven fixed sleeps replaced with condition waits; `waitForPrayerPrompt` throws a
diagnostic error and its unit test covers success, missing prompt, and invalid prayer;
`quran-notes.spec.ts` seeds the 2:255 bookmark through mock IPC while preserving the deep-link
render and all assertions; `quran.spec.ts` uses the client-side next-surah link with an added
`toHaveURL` assertion. `playwright.config.ts`, production `src/`, `src-tauri/`, workflows, and
coverage thresholds are unchanged. AC-2, AC-3, AC-4, FR-7 satisfied.
