# Review: Scheduler resilience for sleep and clock changes

- **Track:** `20261201-scheduler-resilience`
- **Type:** `bug`
- **Branch:** `fix/20261201-scheduler-resilience`
- **Range:** `14501fe3f0531690e670eb0923752b477e561241..d9c85d4`
- **Date:** `2026-12-02T00:56:06+11:00`
- **Verdict:** `PASS WITH FINDINGS`

## Summary

The reconciliation loop is behaviourally correct at HEAD: the target is retained across heartbeats without database access, reschedule clears the target before recomputation, the watermark is checked before grace, every wait is positive and capped at 30 seconds, and a stale skip cannot cascade because the next target is strictly future.

No Critical or High finding was raised. One Medium test gap leaves the overdue-in-grace half of AC-6 unexercised, while two Low test-quality gaps weaken the heartbeat and day-boundary proofs. Strict review requires all three to be fixed before the PR.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `pnpm test`; `cargo test --workspace` | pass | 276 Vitest; 298 Rust (119 app + 6 integration + 173 core) |
| coverage | `pnpm exec vitest run --coverage` | pass | 82.21% statements / 77.99% branches / 75.57% functions / 83.63% lines |
| lint / format | `pnpm check:rust`; `pnpm check:ui` | pass | rustfmt and Clippy `-D warnings`; Biome 142 files with one pre-existing warning |
| typecheck | `pnpm exec tsc --noEmit` | pass | no diagnostics |
| build | `pnpm build`; unsigned `pnpm tauri build` | pass | integrated evidence at `7eadc01`; MSI and NSIS produced |
| E2E | `pnpm e2e` | pass | 46 Playwright tests |
| whitespace | `git diff --check 14501fe..HEAD` | pass | clean after normalizing Phase 2 evidence ending |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1, P2.T1 | `MAX_WAIT`; every retained wait via `wait_for`; `recv_timeout` | covered |
| FR-2 | P1.T1, P1.T2 | `ReconcileState::decide`; `SchedulerCore::on_tick` | covered |
| FR-3 | P1.T2 | exact-target and inclusive-grace tests | covered |
| FR-4 | P1.T2 | 601-second and long-suspend skips; empty `Skip` arm | covered |
| FR-5 | P1.T1, P1.T3 | watermark checked before grace; repeated/backward tests | covered (instant identity) |
| FR-6 | P1.T3 | `anchor`; forward/backward clock tests | covered |
| FR-7 | P2.T2 | target cleared after fire/skip; recompute from anchor | covered |
| FR-8 | P2.T2 | reschedule clears target; far-future test | **partial** (F1) |
| FR-9 | P2.T4 | unchanged `fire_prayer` and notification tests | covered |
| FR-10 | P1.T1, P2.T1 | positive minimum wait, cap, clear-on-fire/skip | covered |
| NFR-1 | P1.T1 | only `chrono` and `std`; no dependency change | covered |
| NFR-2 | P1.T1 | 30-second cap | covered |
| NFR-3 | P2.T1 | DB confined to `NeedTarget`; heartbeat only receives | covered (structural) |
| NFR-4 | P1.T1 | no network, telemetry, or persisted scheduler state | covered |
| NFR-5 | All phases | injected instants; no real sleeps or host clock | covered |
| NFR-6 | P2.T4 | no calculation, command, schema, or UI change | covered |
| AC-1 | P1.T3, P2.T3 | five-minute resume and repeated-tick tests | covered |
| AC-2 | P1.T2, P2.T3 | exactly ten minutes and 601-second tests | covered |
| AC-3 | P2.T3 | 30-minute and 2-hour resume tests | covered |
| AC-4 | P1.T3, P2.T3 | multi-target forward-jump tests | covered |
| AC-5 | P1.T3, P2.T3 | backward-jump tests | covered |
| AC-6 | P2.T2 | far-future reschedule only | **partial** (F1) |
| AC-7 | P2.T1, P2.T3 | constant-clock heartbeat ticks | covered (negative only, F2) |
| AC-8 | P2.T4 | unchanged existing scheduler tests | covered |
| AC-9 | P1.T4, P2.T4 | full gate and integrated evidence | covered |

## Findings

### Critical

- None.

### High

- None.

### Medium

- **F1 — Overdue in-grace reschedule path is untested and its drop is undocumented**
  - **File:** `src-tauri/src/scheduler/mod.rs:601-609`, `:266-268`
  - **What:** The reschedule test retains a far-future `asr` target, so the AC-6 case it names — a reschedule while an overdue, in-grace target is retained — is never exercised. Production silently drops that reminder through `Ok(_) => clear_target()`.
  - **Why:** A regression that left the target intact would fire an overdue prayer after a settings change and still pass every test. The intentional drop is also undocumented.
  - **Fix:** Add a test with target `12:00` and now `12:05`: clear the target → `NeedTarget` and no `Fire`; re-offer the same instant → `Skip`. Document the intentional drop at the `Ok(_)` arm.
  - **Requirement:** FR-8, AC-6
  - **Test gap:** reschedule while the retained target is overdue but inside grace.

### Low

- **F2 — Heartbeat test uses a constant clock**
  - **File:** `src-tauri/src/scheduler/mod.rs:640-647`
  - **What:** `heartbeat_ticks_never_fire_a_far_target` calls `on_tick` 120 times with one instant, proving only the negative case.
  - **Why:** The central new behaviour — a timeout is a reconciliation, not a fire — is proven only by code shape.
  - **Fix:** Advance the injected clock from `11:59:40` to `11:59:59`, then `12:00:00`, asserting `Wait(20s)`, `Wait(MAX_WAIT)`, `Fire`, then `NeedTarget`.
  - **Requirement:** FR-1, NFR-2, AC-7
  - **Test gap:** heartbeat landing on the target fires exactly once.

- **F3 — Day-boundary test hand-sets its target**
  - **File:** `src-tauri/src/scheduler/mod.rs:628-638`
  - **What:** The test writes tomorrow's Fajr directly instead of deriving it from the prayer-time path.
  - **Why:** P2.T4.2 and the evidence present this as FR-7's cross-midnight proof, but the selection path is not exercised end to end.
  - **Fix:** Feed `next_prayer_including_tomorrow(&simple_day(), &simple_tomorrow(), anchor)` into `SchedulerCore::set_target` and assert `Wait(MAX_WAIT)`.
  - **Requirement:** FR-7
  - **Test gap:** anchor → next-day selection → decision chain.

## Overrides

- None.

## Plan compliance

All 8 planned tasks are checked and both phases are verified. Scope is confined to the new pure module and the scheduler loop; `fire_prayer`, `notification_body`, `read_toggle`, commands, schema, and frontend are byte-identical to base. Phase 2's AC-6 coverage is partial until F1 is fixed, and P2.T4.2's day-boundary proof is strengthened by F3.

## Out of scope

- A pre-existing unused `should_fire` helper. This diff neither added, removed, nor orphaned it.
- Precise per-change coverage isolation. Global coverage is recorded; new scheduler code is fully exercised by unit tests.

## Debt

- None. Strict review requires F1-F3 to be fixed in Phase R1.

## Doc sync

`pending` — `CHANGELOG.md` already records the user-visible scheduler behaviour; post-review sync will update this field.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 1 | 2 | 0 |
