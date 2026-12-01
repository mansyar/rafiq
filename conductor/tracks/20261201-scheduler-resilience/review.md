# Review: Scheduler resilience for sleep and clock changes

- **Track:** `20261201-scheduler-resilience`
- **Type:** `bug`
- **Branch:** `fix/20261201-scheduler-resilience`
- **Range:** `14501fe3f0531690e670eb0923752b477e561241..3785798`
- **Date:** `2026-12-02T01:10:49+11:00`
- **Verdict:** `PASS`

## Summary

The reconciliation loop is behaviourally correct. The target is retained across heartbeats without database access, a reschedule clears the target before recomputation, the watermark is checked before grace, every wait is positive and capped at 30 seconds, and a stale skip cannot cascade because the next target is strictly future.

Round 1 raised one Medium and two Low test-quality findings. Phase R1 closed all three with tests only and a one-line comment; production behaviour is unchanged from the round-1 reviewed code. Round 2 found no new issues and confirmed that the original F1 instruction was itself wrong: re-offering an undelivered 12:00 target at 12:05 must fire because no watermark was set, so the test correctly proves the drop through selection instead.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `pnpm test`; `cargo test --workspace` | pass | 276 Vitest; 300 Rust (121 app + 6 integration + 173 core) at `ff4829f` |
| coverage | `pnpm exec vitest run --coverage` | pass | 82.21% statements / 77.99% branches / 75.57% functions / 83.63% lines; R1 added tests only |
| lint / format | `pnpm check:rust`; `pnpm check:ui` | pass | rustfmt and Clippy `-D warnings`; Biome 142 files with one pre-existing warning |
| typecheck | `pnpm exec tsc --noEmit` | pass | no diagnostics |
| build | `pnpm build`; unsigned `pnpm tauri build` | pass | integrated evidence at `7eadc01`; MSI and NSIS produced |
| E2E | `pnpm e2e` | pass | 46 Playwright tests |
| whitespace | `git diff --check 14501fe..HEAD` | pass | clean |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1, P2.T1 | `MAX_WAIT`; every retained wait via `wait_for`; `recv_timeout`; heartbeat progression | covered |
| FR-2 | P1.T1, P1.T2 | `ReconcileState::decide`; `SchedulerCore::on_tick` | covered |
| FR-3 | P1.T2 | exact-target and inclusive-grace tests | covered |
| FR-4 | P1.T2 | 601-second and long-suspend skips; empty `Skip` arm | covered |
| FR-5 | P1.T1, P1.T3 | watermark checked before grace; repeated/backward tests | covered (instant identity) |
| FR-6 | P1.T3 | `anchor`; forward/backward clock tests | covered |
| FR-7 | P2.T2 | target cleared after fire/skip; recompute from anchor; derived next-day selection | covered |
| FR-8 | P2.T2, R1.T1 | reschedule clears target; overdue-in-grace drop test with control | covered |
| FR-9 | P2.T4 | unchanged `fire_prayer` and notification tests | covered |
| FR-10 | P1.T1, P2.T1 | positive minimum wait, cap, clear-on-fire/skip | covered |
| NFR-1 | P1.T1 | only `chrono` and `std`; no dependency change | covered |
| NFR-2 | P1.T1 | 30-second cap; heartbeat progression | covered |
| NFR-3 | P2.T1 | DB confined to `NeedTarget`; heartbeat only receives | covered (structural) |
| NFR-4 | P1.T1 | no network, telemetry, or persisted scheduler state | covered |
| NFR-5 | All phases | injected instants; no real sleeps or host clock | covered |
| NFR-6 | P2.T4 | no calculation, command, schema, or UI change | covered |
| AC-1 | P1.T3, P2.T3 | five-minute resume and repeated-tick tests | covered |
| AC-2 | P1.T2, P2.T3 | exactly ten minutes and 601-second tests | covered |
| AC-3 | P2.T3 | 30-minute and 2-hour resume tests | covered |
| AC-4 | P1.T3, P2.T3 | multi-target forward-jump tests | covered |
| AC-5 | P1.T3, P2.T3 | backward-jump tests | covered |
| AC-6 | P2.T2, R1.T1 | overdue-in-grace reschedule: control Fire, NeedTarget after clear, selection to Isha, post-grace Skip | covered |
| AC-7 | P2.T1, P2.T3, R1.T2 | constant-clock ticks plus 20 s → 1 s → one Fire → NeedTarget | covered |
| AC-8 | P2.T4 | unchanged existing scheduler tests | covered |
| AC-9 | P1.T4, P2.T4 | full gate and integrated evidence | covered |

## Findings

All findings are closed. No new findings were raised in round 2.

| ID | Severity | Status | Resolution |
| --- | --- | --- | --- |
| F1 | Medium | closed | `reschedule_drops_an_overdue_in_grace_target_without_firing` proves a retained target fires at 12:05, a reschedule clear returns `NeedTarget` without firing, selection moves to Isha 13:00, and the same instant is stale at 12:11. The `Ok(_)` arm documents the intentional drop. |
| F2 | Low | closed | `heartbeat_progression_fires_exactly_once_at_the_target` asserts `Wait(20 s)`, `Wait(1 s)`, one `Fire`, then `NeedTarget`. |
| F3 | Low | closed | `next_day_target_waits_at_the_cap_after_a_stale_skip` derives tomorrow's Fajr through `next_prayer_including_tomorrow` and asserts the pair before `set_target`. |

## Overrides

- None.

## Plan compliance

All 3 phases and 11 tasks are checked and verified (Phases 1, 2, and R1). Scope is confined to the new pure module and the scheduler loop; `fire_prayer`, `notification_body`, `read_toggle`, commands, schema, and frontend are byte-identical to base. R1 changed tests and one comment only; production logic did not change.

## Out of scope

- A pre-existing unused `should_fire` helper. This diff neither added, removed, nor orphaned it.
- Precise per-change coverage isolation. Global coverage is recorded; new scheduler code is fully exercised by unit tests.
- Native power events, persisted scheduler state, and missed-prayer UI, all excluded by the specification.

## Debt

- None.

## Doc sync

`updated` — `CHANGELOG.md` records that reminders reconcile every 30 seconds, fire once within the inclusive 10-minute grace window, never fire stale, and cannot double-fire after a backward clock change.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 1 | 2 | 0 |
| 2 | PASS | 0 | 0 | 0 | 0 | 3 |
