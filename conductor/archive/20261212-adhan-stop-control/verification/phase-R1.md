# Phase R1 Verification — Review fixes for adhan stop control

- Track: `20261212-adhan-stop-control` (Adhan stop control)
- Phase: R1 — Review fixes (F1, F2 from `conductor/tracks/20261212-adhan-stop-control/review.md`)
- Date: 2026-12-12
- Branch: `fix/20261212-adhan-stop-control`
- Base commit: `f4c1c43a52a2e963d46d44bc6162808165927278`
- Head commit (code): `8e3904ad8dce8b27b4286df1bcb569a090966fac` (evidence commit follows on top)
- Result: **verified**

## Findings resolved

| Finding | Fix | Evidence | Status |
|---|---|---|---|
| F1 (Medium) — stop racing a pending `audio.play()` could be overridden by `markPlaying()` or surface a spurious blocked notice | `playbackGenerationRef` in `src/components/adhan-player.tsx`: incremented by the stop handler and at `attemptPlay` entry; after `await audio.play()`, `markPlaying()` / clearing the blocked notice happen only when the generation is unchanged and `!audio.paused`; in `catch`, `setBlocked(true)` is suppressed when the generation changed | Two new deferred-`play()` unit tests in `src/components/adhan-player.test.tsx` (stop while pending, then resolve asserts `playing === false` and no blocked notice; stop while pending, then reject asserts no blocked notice); targeted vitest run and `pnpm verify` green | resolved |
| F2 (Low) — E2E `waitForEventListeners` waited for `>= 2` listeners, allowing the `adhan-stop-requested` listener to race registration | Threshold raised to `>= 3` in `e2e/adhan.spec.ts`; comment now lists `prayer-fired`, `prayer-time`, and `adhan-stop-requested` | `pnpm e2e e2e/adhan.spec.ts` green (8 passed) | resolved |

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Unit (targeted) | `pnpm vitest run src/components/adhan-player.test.tsx` | 0 | 18 tests passed (16 existing + 2 new F1 deferred tests) |
| Full verify (attempt 1) | `pnpm verify` | 1 | Failed in `check:ui`: Biome `lint/suspicious/noAssignInExpressions` on `const generation = (playbackGenerationRef.current += 1);`; split into increment + capture statements |
| Full verify (attempt 2) | `pnpm verify` | 0 | `[verify] summary: 10/10 steps passed in 28.69s` (versions, Biome + tsc, unit — 781 tests, packs, audit, diff-coverage, native-smoke, schema-compat, `check:rust`, `cargo test --workspace`) |
| E2E | `pnpm e2e e2e/adhan.spec.ts` | 0 | 8 passed (8.1s), including the tray-stop and prompt Stop/Dismiss/Esc cases |

Per the brief, no PR exists for this phase, so no CI per-job conclusions exist to record; the table above
records local commands and exit codes precisely and does not claim CI results.

## Deviations

- `src/components/adhan-player.test.tsx` — `stubPlay` now emulates a real media element's `paused`
  state (set `false` when the play impl resolves, `true` when it rejects) and `stubPause` sets
  `paused = true`. Required because the brief's `!audio.paused` guard would otherwise fail under
  jsdom's stubbed `play()`, which never changes `paused`, breaking the existing indicator tests.
- `src/components/adhan-player.tsx` — in the generation-changed paths (success and catch), the code
  returns without calling `markStopped()`: the stop handler already marked stopped, and a newer
  `attemptPlay` may own the state, so an extra `markStopped()` could clobber it. `markStopped()` is
  still called when the generation is unchanged but the element is paused after a resolved `play()`.

## Notes

- One `pnpm verify` retry was used (Biome `noAssignInExpressions`); the fix split the
  increment/capture into two statements. Lint-only; the rerun was fully green (attempt 2).
- The two new F1 tests use a deferred `play()` gate (`resolvePlay` / `rejectPlay`) and the existing
  `stopAdhan()` store path, following the repo's deferred-promise test pattern.
