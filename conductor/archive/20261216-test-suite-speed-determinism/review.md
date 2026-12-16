# Review: Speed up and stabilize the unit and E2E test suite

- **Track:** `20261216-test-suite-speed-determinism`
- **Type:** `chore`
- **Branch:** `chore/20261216-test-suite-speed-determinism`
- **Range:** `68b9ef226231d806519fa6b2c419b48839a0ad75..848451a` (Round 1; code diff excludes `conductor/`: 12 files, 204 insertions, 54 deletions); Round 2 delta `080d659..HEAD` through `492e265` (code commit `cb7f82f`: 3 E2E spec files, 75 insertions, 13 deletions)
- **Date:** `2026-12-16`
- **Verdict:** `PASS`

## Summary

The track is in scope and functionally sound: the code diff is confined to test files,
test helpers, the `vite.config.ts` test block, and conductor docs; production `src/`,
`src-tauri/`, `.github/workflows/`, coverage thresholds, and skips are untouched. All three
phases, nine tasks, and the Round 1 review-fix phase are verified. The Round 1 review
returned `PASS WITH FINDINGS` with three Medium findings in replacement condition waits
(`e2e/adhan.spec.ts`, `e2e/quran.spec.ts`, `e2e/quran-notes.spec.ts`); all three were fixed
at root cause in Phase R1 (`cb7f82f`, `verification/phase-R1.md`) with no weakened
assertions. The Round 2 delta re-review confirmed each finding fixed, no new
Critical/High/Medium/Low defects, and a clean full-branch scope diff. Verdict: `PASS`.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test / static / unit | `pnpm verify` | pass (10/10, 20.69s; Vitest 66 files / 783 tests; Biome 265 files; Rust 211+6+303+1) | Reviewer independent run at `848451a` |
| coverage | `pnpm test:coverage` | pass (93.79 / 86.76 / 94.73 / 95.88% vs 90/84/91/93) | Reviewer independent run at `848451a` |
| lint / format | `pnpm verify` (`check:ui`, Biome) | pass (265 files clean) | Reviewer independent run at `848451a` |
| typecheck | `pnpm verify` (`check:ui`, `tsc --noEmit`) | pass | Reviewer independent run at `848451a` |
| build | `pnpm build` | pass (2479 modules, 797ms) | Reused from `verification/integrated.md` (`03f0428`; no code diff to HEAD) |
| e2e | `pnpm e2e` | pass (80/80 in 47.2s) | Reviewer independent run at `848451a` |
| audit | `pnpm audit:ci` | pass (0 vulnerabilities) | Reused from `verification/integrated.md` |
| stress | `CI=1 PW_WORKERS=2 pnpm exec playwright test e2e/quran.spec.ts e2e/quran-notes.spec.ts --workers=2 --retries=0 --reporter=list` | pass (11/11, zero retries; delegate 3 runs + primary 1 run) | Reused from `verification/phase-2.md` |
| sleep/skip grep | `rg -n 'waitForTimeout|\.skip\(|\.only\(' e2e/ src/` | pass (zero `waitForTimeout`, zero `.only`, only pre-existing conditional helper doc) | Reviewer independent run at `848451a` |
| native smoke | `pnpm native:smoke` | failed locally (environment) | `verification/integrated.md`: packaged build succeeded, WebView2 CDP attach timed out before checks; CI `native-smoke` authoritative |
| post-R1 test / static / unit | `pnpm verify` | pass (10/10 in 31.04s; Vitest 66 files / 783 tests; Biome 265; Rust 211+6+303+1) | Primary `verification/phase-R1.md` at `cb7f82f` |
| post-R1 e2e | `pnpm e2e` | pass (80/80 in 1.1m) | Primary `verification/phase-R1.md` at `cb7f82f` |
| post-R1 stress | `CI=1 PW_WORKERS=2 pnpm exec playwright test e2e/quran.spec.ts e2e/quran-notes.spec.ts --workers=2 --retries=0 --reporter=list` | pass (11/11 in 24.0s, zero retries) | Primary `verification/phase-R1.md` at `cb7f82f` |
| Round 2 delta spot-check | `pnpm exec playwright test e2e/adhan.spec.ts e2e/quran.spec.ts e2e/quran-notes.spec.ts --reporter=list` | pass (19/19 in 23.4s) | Reviewer independent run at `492e265` |
| Round 2 guardrail grep | `rg -n 'waitForTimeout\|\.skip\(\|\.only\(' e2e/ src/` | pass (zero matches; only pre-existing conditional helper doc) | Reviewer independent run at `492e265` |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 / AC-1 | P1.T1 | `vite.config.ts:21-35`; phase-1 evidence 33.99s → 19.86s/20.54s; fresh verify | covered |
| FR-2 / AC-2 | P2.T2 | zero `waitForTimeout`; `pnpm e2e` 80/80; partial quality caveat F1–F3 | covered (F1–F3 to fix) |
| FR-3 / AC-3 | P2.T2 | `e2e/helpers/prayer.ts:64-79`, `prayer.test.ts:80-94` (8/8) | covered |
| FR-4 / AC-4 | P2.T1/T2 | `quran-notes.spec.ts:49-61`, `quran.spec.ts:53-54`; 4 stress runs 11/11 zero retries; root cause in phase-2 | covered |
| FR-5 / AC-5 | P1.T2 | tightened RTL `waitFor` interval in 3 unit files; 5/5 repeats 71 tests each | covered |
| FR-6 / AC-6 | P3.T1/T2 | 9-row audit matrix; one strict duplicate removed; coverage thresholds unchanged and met | covered |
| FR-7 / AC-7 | All phases | before/after timings, repetition, root cause in evidence; `pnpm verify` exit 0 | covered |
| NFR-1 | All | `pnpm verify` + coverage green | covered |
| NFR-2 | All | test/helper/config-test/conductor-doc diff only; no `src/`/`src-tauri/`/workflow changes | covered |
| NFR-3 | All | no `.skip`, thresholds unchanged; F1's negative async assertion needs strengthening in R1 | covered after R1 |
| NFR-4 | All | deterministic repeats zero retries | covered |

## Findings

### Critical

- <none>

### High

- <none>

### Medium

All three Medium findings below were **resolved in Phase R1** (`fix(test): resolve review findings F1-F3 in E2E waits`, code commit `cb7f82f`, `verification/phase-R1.md`) and confirmed fixed by the Round 2 delta re-review; retained for history.

- **F1 — `expectAdhanSilent` can pass on poll 0 without letting async playback settle**
  - **File:** `e2e/adhan.spec.ts:79`
  - **What:** `expectAdhanSilent` polls `el.paused === true`, which is the initial state of the audio element and resolves immediately. `AdhanPlayer` triggers async `getAdhanEnabled()`, `readVolume()`, and `audio.play()` after `prayer-time` / `prayer-fired`.
  - **Why:** The wait is dead config at `timeout: 5000` and would false-pass even if a regression played audio, weakening the prior 1.5 s silence check (NFR-3).
  - **Fix:** Wrap/count `play` calls or attach a `play` event counter on `[data-testid="adhan-audio"]` before `trigger_test_prayer`; after prompt visible, flush an IPC round-trip plus two `requestAnimationFrame` barriers so pending promises settle, then assert `playCalls === 0`, `paused === true`, and `currentTime === 0`.
  - **Requirement:** FR-2, NFR-3
  - **Test gap:** Existing `adhan.spec.ts` silent-prayer test must prove no `play` was attempted and audio state stays silent after async settling.

- **F2 — Quran search wait does not exclude the bookmarks link or wait for initial 114 surahs**
  - **File:** `e2e/quran.spec.ts:31`
  - **What:** Search test polls `a[href^="/quran/"]` for count `< 114` and `> 0` without excluding `/quran/bookmarks` or first waiting for the initial 114 surah links.
  - **Why:** `quran-list.tsx` renders the bookmarks link before `listSurahs` resolves; count `1` satisfies both checks, letting the test pass before the 300ms search debounce/filter runs. The bookmarks link also keeps count `>= 1` even with zero surah results.
  - **Fix:** Use `page.locator('a[href^="/quran/"]:not([href="/quran/bookmarks"])')`, `await expect(links).toHaveCount(114)` before filling search, then poll count `< 114` and `> 0`.
  - **Requirement:** FR-4, NFR-3
  - **Test gap:** The search test must start from confirmed 114 surah links and count only actual surah links.

- **F3 — Follow-scroll debounce poll can fire before 800ms after the last scroll step**
  - **File:** `e2e/quran-notes.spec.ts:290`
  - **What:** Follow-scroll test polls `audio.currentTime > 0.8` from playback start, not `> 0.8` after the 12-step scroll loop finishes.
  - **Why:** `createProgressReporter` restarts its 800ms debounce on every scroll step. Playback advances while the 12 rAF steps run, so `currentTime > 0.8` may be satisfied before 800ms has elapsed after step 12, letting `expect(__PROGRESS_CALLS__).toBe(0)` run too early.
  - **Fix:** Read `timeAfterScroll` from `[data-testid="recitation-audio"]` immediately after the 12-frame loop, then poll `audio.currentTime > timeAfterScroll + 0.8` before asserting `__PROGRESS_CALLS__ === 0`.
  - **Requirement:** FR-2, FR-4, NFR-3
  - **Test gap:** Follow-scroll test must wait a full debounce window after the final scroll step before checking no progress was reported.

### Low

- <none>

## Overrides

- <none>

## Plan compliance

All three phases and the appended Phase R1 in `plan.md` are `Status: verified`, all nine
tasks plus R1 tasks are `[x]`, and checkpoints (`5bdaab1`, `2dca85a`, `03f0428`, `cb7f82f`)
and evidence files exist. No task was marked complete without verification. Accepted
deviations: Phase 1's `vmThreads` + top-level `maxWorkers: 4` config (in allowed file,
documented); Phase 3's dated factual note in `conductor/tech-stack.md` (listed Touches,
allowed by NFR-2). Round 2 scope check: full branch diff `68b9ef2..HEAD` excluding
`conductor/` remains the same 12 files; R1 delta is only the three E2E spec files.

## Out of scope

- Local `pnpm native:smoke` WebView2 CDP timeout after a successful build — host environment
  limitation, no production/Tauri files changed, CI `native-smoke` job is authoritative.
- Pre-existing Vite >500 kB chunk build advisory.

## Debt

- <none> (strict review; all three Medium findings are fixed in Phase R1)

## Doc sync

`none` — no additional product/tech-stack/spec updates were needed after the Phase R1 review fixes; the `conductor/tech-stack.md` dated note from Phase 3 already records the final 80-test chromium E2E count, unchanged Vitest counts, and unchanged coverage thresholds.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 3 | 0 | 0 |
| 2 | PASS | 0 | 0 | 0 | 0 | 3 |
