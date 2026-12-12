# Review: Adhan stop control

- **Track:** `20261212-adhan-stop-control`
- **Type:** `bugfix`
- **Branch:** `fix/20261212-adhan-stop-control`
- **Range:** `1d9b3a0d24917d467d8c832e0d18e2e3d1d34c3a..680ddbea10f532351660e2a75df20211d785c1d4` (round 1); fix re-review range `f4c1c43..8e3904a` (round 2)
- **Date:** `2026-12-12T17:22:53+11:00` (round 1); round 2 re-review `2026-12-12`
- **Verdict:** `PASS` (round 2; round 1 was `PASS WITH FINDINGS` with F1/F2, both fixed in Phase R1 and re-verified clean)

## Summary

All functional requirements (FR-1..FR-5, NFR-1, NFR-2) and acceptance criteria are implemented through the single shared pause+rewind stop handler and verified by unit, Rust-model, and E2E evidence; the diff stays within the planned touches plus four recorded minimal deviations. Round 1 (`PASS WITH FINDINGS`) raised F1 (Medium: a stop issued while `audio.play()` is still pending could be overridden by the pending start or surface a spurious blocked-autoplay notice) and F2 (Low: E2E listener-count predicate not updated for the third listener). Both were fixed in Phase R1 (`8e3904a`); the round-2 re-review returned **PASS** with no new findings and no regressions spotted. Final verdict: **PASS**.

## Verification

Checks reused from integrated verification at `6655cfa` (only docs changed after it, at `680ddbe`); reviewer did not re-run suites.

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `pnpm verify` (includes vitest 779, cargo workspace, packs/audit/coverage/native-smoke/schema-compat) | pass (exit 0, 10/10) | `verification/integrated.md`, primary rerun |
| e2e | `pnpm e2e e2e/adhan.spec.ts` | pass (8 passed) | primary rerun; recorded in `verification/integrated.md` |
| lint | `pnpm check` (via verify `check:ui` Biome + `check:rust` fmt/clippy -D warnings) | pass | `verification/integrated.md` |
| typecheck | `pnpm exec tsc --noEmit` (via verify) | pass | `verification/integrated.md` |
| build | covered by verify lanes (tsc + cargo test compile); no separate `pnpm build` in configured verify chain | pass | `verification/integrated.md` |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T2 (`prayer-prompt.tsx` Stop button) | `prayer-prompt.test.tsx`, `adhan-player.test.tsx`, E2E prompt-Stop | covered |
| FR-2 | P1.T2 (`dismiss`, Esc handler) | unit Dismiss/Esc, E2E Dismiss/Esc | covered |
| FR-3 | P1.T1 (indicator + `promptVisible` sync) | unit indicator suite, E2E indicator | covered |
| FR-4 | P1.T2 (tray item + `adhan-stop-requested` listener) | Rust tray model tests, frontend listener test, E2E tray event incl. idle no-op; real OS tray click is a documented manual exception | covered |
| FR-5 | P1.T1/P1.T2 (stop never logs; scheduler untouched) | unit no-`log_prayer` assertions; E2E AC-1 later-prayer (asr) re-trigger resumes playback | covered |
| NFR-1 | P1.T2 | diff name list: no dep/lockfile/scheduler change; Rust only `tray/mod.rs` + `tray/runtime.rs` | covered |
| NFR-2 | P1.T3 | `pnpm verify` exit 0 primary rerun; en/id strings present | covered |
| AC-1 | P1.T2 | E2E prompt-Stop case (paused+rewound, Prayed still offered) | covered |
| AC-2 | P1.T2 | unit + E2E Dismiss/Esc stop proofs | covered |
| AC-3 | P1.T1 | unit + E2E indicator proof | covered |
| AC-4 | P1.T2 | Rust model tests + E2E tray-event proof incl. idle no-op | covered |
| AC-5 | P1.T3 | `pnpm verify` exit 0 (NFR-2) | covered |

Correction recorded during validation: primary's `integrated.md` initially labeled AC-5 with the FR-5 criterion; spec AC-5 is "`pnpm verify` exits 0" (NFR-2) and FR-5 is verified through AC-1. `integrated.md` corrected in the review commit.

## Findings

### Critical

- <none>

### High

- <none>

### Medium

- **F1 — Stop issued while `play()` is pending can be overridden / spurious blocked notice**
  - **File:** `src/components/adhan-player.tsx:113-129` (stop handler `:68-78`)
  - **What:** `attemptPlay` awaits `audio.play()` then unconditionally calls `markPlaying()`; the catch unconditionally sets the blocked notice. A stop (tray, Dismiss, Esc) landing between the `prayer-time` event and `play()` resolution only pauses/rewinds, after which the pending start either plays anyway (stop silently overridden) or `pause()` rejects the pending `play()` and the catch shows a misleading "playback was blocked" notice after a deliberate stop.
  - **Why:** FR-2/FR-4 stops are precisely likely to race playback start. Bounded and self-healing (indicator/prompt Stop reappears, notice dismissible, nothing logged), hence Medium.
  - **Fix:** Add a playback-generation ref incremented by the stop handler and at `attemptPlay` entry; after the await, only `markPlaying()` if the generation is unchanged and `!audio.paused`; in the catch, suppress `setBlocked(true)` when the generation changed (stop requested).
  - **Requirement:** FR-2, FR-4
  - **Test gap:** Unit test with a deferred `play()` promise in `adhan-player.test.tsx`: invoke `stopAdhan()` while pending, then resolve and separately reject; assert `playing === false` and no blocked notice.
  - **Status:** Fixed in Phase R1 (`8e3904a`) with both deferred-play tests; primary rerun: focused vitest 35 passed, adhan E2E 8 passed, `pnpm verify` exit 0.

### Low

- **F2 — E2E listener predicate not updated for the third listener**
  - **File:** `e2e/adhan.spec.ts:21-29`
  - **What:** `waitForEventListeners` still waits for `>= 2` listeners and its comment names only `prayer-fired`/`prayer-time`; the track added `adhan-stop-requested`, so `readyPlayer()` no longer guarantees the tray-stop listener is registered before tray tests emit on it.
  - **Why:** Latent flake in the FR-4 E2E case on slower CI; currently masked by `waitForPlaying` delay.
  - **Fix:** Raise threshold to `>= 3` and update the comment to list all three events.
  - **Requirement:** FR-4 / AC-4 (test reliability)
  - **Test gap:** The harness predicate itself.
  - **Status:** Fixed in Phase R1 (`8e3904a`): threshold `>= 3`, comment lists all three events.

## Overrides

- <none>

## Plan compliance

Phase 1 is marked verified with checkpoint `99d6e7a` and evidence `verification/phase-1.md`; every P1 task is implemented. Touches deviations (new `src/lib/adhan-playback.ts`, `stopAdhan` DTO field, `src-tauri/src/tray/mod.rs` pure model, mock emitter bridge) are recorded in `phase-1.md` and confirmed minimal. No task was silently dropped. Review-fix Phase R1 is appended below in `plan.md` for F1/F2.

## Out of scope

- Real OS tray-click exercise (headless CI cannot click a tray icon); covered by Rust model tests + event round-trip + E2E tray-event case. Pre-existing manual-check exception, not a finding.

## Debt

- <none deferred; F1/F2 fixed in Phase R1 (`8e3904a`, evidence `verification/phase-R1.md`)>

## Doc sync

`updated` — README, `conductor/product.md`, and `conductor/tech-stack.md` synced at `680ddbe` before this review; fix Phase R1 changes no documented behavior, so no further sync is expected (revisit if R1 evidence says otherwise).

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 1 | 1 | 0 (assigned to Phase R1) |
