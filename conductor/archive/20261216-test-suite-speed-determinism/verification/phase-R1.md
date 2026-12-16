# Phase R1 Verification — Review Fixes

Track: `20261216-test-suite-speed-determinism` — Phase R1 (strict review fix loop).
Branch: `chore/20261216-test-suite-speed-determinism`, phase base `080d659`.
Scope: all three Medium findings F1/F2/F3 from `review.md` fixed at root cause, within Touches only.

## Findings resolved

| Finding | File:line (after fix) | Exact behavioral fix |
| --- | --- | --- |
| F1 — silent-prayer assertion passed on poll 0 (`el.paused === true` is the initial state of a fresh `<audio>`; async `getAdhanEnabled()` / `readVolume()` / `audio.play()` had not settled) | `e2e/adhan.spec.ts:79` (`installPlayCounter`), `:104` (`expectAdhanSilent`), `:126` (`expect(state.playCalls).toBe(0)`); installed before both silent triggers at `:180` and `:219` | Before each trigger, wrap `HTMLMediaElement.prototype.play` at runtime and increment `window.__ADHAN_PLAY_CALLS__` only for the `[data-testid="adhan-audio"]` element — counts real `play()` **attempts**, which cannot false-pass when autoplay blocks the `play` event. After the prompt is visible, flush one IPC round-trip (`invoke('get_setting', { key: 'adhan_enabled' })`) plus two `requestAnimationFrame` barriers so all pending promise chains settle; then assert `playCalls === 0`, `paused === true`, and `currentTime === 0`. The retained positive test ("plays the bundled adhan…", untouched) still passes. |
| F2 — search wait counted `/quran/bookmarks` and could pass at count 1 before the 300 ms debounce/filter ran | `e2e/quran.spec.ts:25` (locator), `:28` (`toHaveCount(114)`) | Scoped the locator to `a[href^="/quran/"]:not([href="/quran/bookmarks"])` so only surah links count, and `await expect(links).toHaveCount(114, { timeout: 10_000 })` **before** `input.fill('Al-Faatiha')`. The subsequent `< 114` and `> 0` polls now start from the confirmed full 114-surah list and cannot be satisfied by the bookmarks link or by an unfiltered list. |
| F3 — follow-scroll debounce window measured from playback start instead of the last scroll step (each step restarts the 800 ms timer, so `currentTime > 0.8` could be reached early) | `e2e/quran-notes.spec.ts:292` (`timeAfterScroll`), `:309` (`toBeGreaterThan(timeAfterScroll + 0.8)`) | Read `audio.currentTime` from `[data-testid="recitation-audio"]` immediately after the 12-frame scroll loop into `timeAfterScroll`, then poll `audio.currentTime > timeAfterScroll + 0.8` before asserting `__PROGRESS_CALLS__ === 0`. The 800 ms debounce window is now measured from the last scroll step, so the no-progress assertion cannot run early. |

## Commands (all run synchronously in the foreground)

| Command | Exit code | Summary |
| --- | --- | --- |
| `pnpm verify` | 0 | 10/10 verify steps passed in 18.16 s. Vitest 66 files / 783 tests passed; Biome 265 files clean; `tsc --noEmit` clean; Rust tests 211 + 6 + 303 + 1 passing plus doc tests; audit (38), diff-coverage (21), native-smoke (89), schema-compat (13), pack-content (7) script suites passed. |
| `pnpm e2e` | 0 | 80/80 Playwright tests passed in 43.7 s, zero failures. Includes all touched specs: adhan (8), quran (4), quran-notes (6). |
| `$env:CI='1'; $env:PW_WORKERS='2'; pnpm exec playwright test e2e/quran.spec.ts e2e/quran-notes.spec.ts --workers=2 --retries=0 --reporter=list; $code=$LASTEXITCODE; Remove-Item Env:CI; Remove-Item Env:PW_WORKERS; exit $code` | 0 | Targeted flake stress at 2 workers with zero retries: **11/11 passed** in 16.3 s, zero retries, zero failures (quran 5 + quran-notes 6). |

## Confirms

- No `.skip` added; no weakened assertions — all original assertions retained and strengthened with additional deterministic preconditions (F1 now also asserts `playCalls === 0` and `currentTime === 0`; F2 adds `toHaveCount(114)`; F3 tightens the poll bound to `timeAfterScroll + 0.8`).
- No production code, config, or threshold changes: edits are confined to `e2e/adhan.spec.ts`, `e2e/quran.spec.ts`, `e2e/quran-notes.spec.ts`, and this evidence file. Test timeouts (10 000 ms) and the 0.8 s debounce constant in the spec were left unchanged; the `+ 0.8` offset is read from audio playback rather than any production threshold.
- No conductor state files (`plan.md`, `review.md`, `metadata.json`, `tracks.md`, …) were edited.
- All three commands were run in the foreground and exited 0; no success is claimed without a green run.

## Primary verification

Verified independently by the primary agent at HEAD `347e906` (phase base `080d659`, clean
working tree) before acceptance:

| Check | Command | Exit | Result |
|---|---|---:|---|
| Phase guard | `phase_guard.py --track 20261216-test-suite-speed-determinism --phase R1 --phase-base 080d6590a645585c08e724d5f2b899ba654c3e82 --reported-commits 987d458,347e906` | 0 | `ok: true`; `outside_touches: []`, `state_violations: []`, `secret_violations: []`, `can_squash: true` |
| Full verification | `pnpm verify` | 0 | 10/10 steps passed in 31.04s; Vitest 66 files / 783 tests; Biome 265 files clean; Rust 211+6+303+1 pass |
| Local E2E | `pnpm e2e` | 0 | 80/80 passed in 1.1m |
| Targeted stress | `CI=1 PW_WORKERS=2 pnpm exec playwright test e2e/quran.spec.ts e2e/quran-notes.spec.ts --workers=2 --retries=0 --reporter=list` | 0 | 11/11 passed in 24.0s, zero retries |

Diff inspected: F1 installs a `play()` attempt counter before both silent-prayer triggers,
flushes IPC + two rAF barriers, and asserts zero play calls / paused / currentTime 0; F2
filters the bookmarks link from the locator and confirms 114 surah links before searching;
F3 snapshots audio `currentTime` after the 12-frame scroll loop and waits `+0.8s` before
checking no progress write. No `.skip`, no weakened assertion, no production/config/threshold
change. F1, F2, F3 fixed.
