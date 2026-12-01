# Phase 2 Verification — Resilient runtime loop and parity

| Field | Value |
| --- | --- |
| Track | `20261201-scheduler-resilience` — Make the prayer scheduler resilient to sleep and clock changes |
| Phase | 2 — Resilient runtime loop and parity |
| Date | 2026-12-02 |
| Branch | `fix/20261201-scheduler-resilience` |
| Phase base | `27d776c151fec325fa7d6d71d1947433c0bff9b4` |
| Phase head | `aad5fe1c0e5687df3e4cbc90fb1ca946052753b5` |
| Result | **verified** |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static (UI) | `pnpm check:ui` (via phase gate) | 0 | Biome checked 142 files with one pre-existing warning in `e2e/recitation.spec.ts:285` (unused `page`), non-blocking; `tsc --noEmit` clean |
| unit (frontend) | `pnpm test` (via phase gate) | 0 | 30 files, 276 tests passed |
| static (Rust) | `pnpm check:rust` (via phase gate) | 0 | `cargo fmt --all --check` clean; workspace Clippy `-D warnings` clean |
| unit (Rust) | `cargo test --workspace` (via phase gate) | 0 | 173 `rafiq-core` + 119 app unit + 6 integration tests passed, 0 failed; includes 9 new `scheduler::tests` coordinator sequences |
| gate | `pnpm check:ui && pnpm test && pnpm check:rust && cargo test --workspace` | 0 | Full exact phase command passed end to end on the second attempt |
| gate (retry) | same exact command | 1 (first attempt) | Only `cargo fmt --all --check` failed: rustfmt wanted two long `assert_eq!` calls in the new tests wrapped. Formatting applied by hand exactly as rustfmt specified; no behavior changed |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-3 | A resume 30 minutes or 2 hours after a prayer skips it, emits no notification/adhan/event, and schedules the next upcoming prayer. | `resume_thirty_minutes_or_two_hours_late_skips_without_firing` (+30 min, +2 h → `Skip`, then `NeedTarget`); `next_day_target_waits_at_the_cap_after_a_stale_skip`; the loop's `Tick::Skip` arm calls nothing and the next `NeedTarget` recomputes through `compute_next_prayer(&conn, core.anchor(now))` | pass |
| AC-6 | A reschedule during a wait wakes immediately, recomputes, and does not fire an unrelated overdue prayer. | `reschedule_during_a_wait_needs_a_target_instead_of_firing` (`Wait` → `clear_target()` → `NeedTarget`); production `Ok(_)` branch of `rx.recv_timeout` clears the target, and `next_prayer` selects strictly future instants only | pass |
| AC-7 | While the target is hours away, each wait is capped at 30 seconds and heartbeat ticks do not lock the database. | `heartbeat_ticks_never_fire_a_far_target` (120 repeated ticks → `Wait(MAX_WAIT)`, never `Fire`); `forward_clock_jump_skips_the_stale_target_then_waits_capped`; the `Tick::Wait` arm only calls `rx.recv_timeout` — the DB lock and `compute_next_prayer` live exclusively on `Tick::NeedTarget`, and `fire_prayer` only on `Tick::Fire` | pass |
| AC-8 | Existing tests for notification body, timezone, toggles, payloads, and prayer selection still pass unchanged. | `git diff` of `scheduler/mod.rs` is additive in `mod tests`; `notification_body_*` (5), `should_fire_requires_either_toggle`, `next_prayer_*` (5), `next_prayer_including_tomorrow_after_isha_returns_tomorrow_fajr` all pass unchanged in the gate | pass |
| AC-9 | The configured phase gate and full workflow gate pass; frontend tests remain unchanged. | Exact gate exit 0 above; Vitest still 30 files / 276 tests with no test-file change; no frontend source change | pass |

## Requirements Covered

| ID | Requirement | Evidence | Status |
| --- | --- | --- | --- |
| FR-7 | Recompute the next prayer from the current wall clock after fire or stale skip, including the next UTC day. | Target cleared on `Fire`/`Skip`; `NeedTarget` calls `compute_next_prayer(&conn, core.anchor(now))`; `next_day_target_waits_at_the_cap_after_a_stale_skip` asserts tomorrow's Fajr yields `Wait(MAX_WAIT)` | pass |
| FR-8 | `request_reschedule()` wakes immediately and recomputes without firing an unrelated overdue prayer. | `Tick::Wait` → `Ok(_)` → `clear_target()`; `reschedule_during_a_wait_needs_a_target_instead_of_firing`; `reschedule_after_a_fire_waits_for_the_new_target` | pass |
| FR-9 | Notification title/body, timezone formatting, adhan payload, `prayer-fired` payload, and independent toggles unchanged. | `fire_prayer`, `notification_body`, `read_toggle` untouched; existing body/timezone/toggle tests pass; `fire_prayer` remains the only emission point | pass |
| FR-10 | No spin, negative sleep, or repeated fire while catching up. | Every `Wait` comes from `reconcile::wait_for` (`1 ms..=30 s`, never negative); `on_tick` clears the target on fire/skip so the same instant cannot fire twice; heartbeat test runs 120 ticks without a fire | pass |
| NFR-1 | Portable, no OS power APIs, no new dependency. | No `Cargo.toml`/lockfile change; only `std` and `chrono` used | pass |
| NFR-2 | Resume or clock change detected by the next heartbeat, ≤30 s added latency. | `MAX_WAIT` = 30 s caps every retained-target wait; heartbeat test | pass |
| NFR-3 | Heartbeats must not acquire SQLite or recompute prayer times. | `on_tick` is pure; `Tick::Wait` arm does not touch `AppState`/`conn` | pass |
| NFR-4 | No network, telemetry, or new persisted data. | Diff is one module; no new state serialized | pass |
| NFR-5 | Tests use injected instants, no host clock or real sleeps. | All new tests call `on_tick(dt(...))` / `set_target`; new tests never call `Utc::now()` or `sleep` | pass |
| NFR-6 | Prayer calculation, command signatures, schema, and UI behavior unchanged. | `compute_next_prayer` signature and queries untouched; `git diff --stat` shows one file | pass |

## Tasks

| Task | Status | Evidence |
| --- | --- | --- |
| P2.T1 — Replace the unbounded sleep with a 30-second heartbeat | done | `SchedulerCore` retains `target`; `Tick::Wait` feeds `rx.recv_timeout`; `Timeout` loops back into `on_tick` instead of firing |
| P2.T2 — Recompute after fire, skip, and reschedule | done | `Fire`/`Skip` clear the target, `NeedTarget` recomputes from `core.anchor(now)`; reschedule clears and recomputes; no post-fire sleep |
| P2.T3 — Add sequence tests for suspend, clock jump, and reschedule | done | 9 new tests in `scheduler::tests` |
| P2.T4 — Prove behavior parity and the full gate | done | Existing tests unchanged and passing; day-boundary assertion; exact gate exit 0 |

## Files Changed

- `src-tauri/src/scheduler/mod.rs` (`SchedulerCore`, `Tick`, `wait_for_reschedule`, rewritten `spawn_scheduler` loop, 9 sequence tests)
- `conductor/tracks/20261201-scheduler-resilience/verification/phase-2.md` (this report)

## Deviations

None. No file outside the phase `Touches`, no new dependency, schema, command, or frontend change, and no Conductor state edit.

## Notes

- `SchedulerCore { target, state }` is the shared seam: the production loop and the tests run the same `on_tick` transitions. `on_tick` reads no clock and touches no SQLite; it returns `NeedTarget`, `Wait(d)`, `Fire { prayer, instant }`, or `Skip`, and clears the retained target on `Fire` and `Skip`.
- The loop calls `Utc::now()` once per iteration, then `on_tick`. `NeedTarget` is the only branch that locks the DB and calls `compute_next_prayer(&conn, core.anchor(now))`; `Wait` only calls `rx.recv_timeout(duration)`.
- A heartbeat timeout is another reconciliation: the target is retained and the loop re-evaluates the wall clock. `Ok` from the channel is a reschedule: the target is cleared and recomputed from the watermark-aware anchor, so an overdue prayer is never fired by the reschedule itself.
- The post-fire 61-second sleep is gone. `ReconcileState` records the fired instant as the watermark, `anchor(now) = max(now, last_fired)`, and `next_prayer` only returns instants strictly after the anchor, so the recomputation is the duplicate guard.
- `None` (no location) and calculation/lock errors wait on `RETRY_WAIT` (60 s) through the same reschedule channel, preserving the old polling and error-recovery behavior; this 60 s wait only happens when no target is retained.
- Day boundary: the anchor after a fire/skip is the current wall clock, not a fixed +24 h offset, and the next-day target is capped at `MAX_WAIT`.
- Log messages and `fire_prayer` emission order (notification → `prayer-fired` → `prayer-time`) are unchanged, so payload and toggle parity hold.
- The first gate attempt failed only on rustfmt line wrapping in two new `assert_eq!` calls; the formatting change is whitespace-only. No other check failed in that run.
- Biome's single warning in `e2e/recitation.spec.ts:285` is pre-existing and outside this phase's `Touches`.
- Test totals after this phase: 298 Rust tests (173 `rafiq-core` + 119 app unit + 6 integration) and 276 Vitest tests in 30 files. The app unit count includes the 9 new coordinator sequence tests.
- The evidence file is committed separately from the implementation commit; the phase head above identifies the implementation commit.

## Primary verification

Run by the primary agent at `99cdf9f` on 2026-12-02 after inspecting the complete diff against `27d776c`.

The exact gate was run as its four configured commands in sequence:

```text
pnpm check:ui
pnpm test
pnpm check:rust
cargo test --workspace
```

| Layer | Exit | Result |
| --- | --- | --- |
| `pnpm check:ui` | 0 | Biome checked 142 files; only the pre-existing `e2e/recitation.spec.ts:285` warning. `tsc --noEmit` clean. |
| `pnpm test` | 0 | 30 files / 276 tests passed. |
| `pnpm check:rust` | 0 | `cargo fmt --all --check` clean; workspace Clippy `-D warnings` clean. |
| `cargo test --workspace` | 0 | 298 passed, 0 failed: 119 app unit + 0 main + 6 integration + 173 `rafiq-core`; includes 9 coordinator sequence tests and 16 reconciliation tests. |

`git diff --check` exited 0. `git status --porcelain` was clean before this evidence edit. The inspected range contained only `src-tauri/src/scheduler/mod.rs` and this evidence file. Production review confirmed:

- The target is retained between ticks and `Tick::Wait` only calls `rx.recv_timeout`.
- SQLite and `compute_next_prayer` run only on `Tick::NeedTarget`.
- `Fire` and `Skip` clear the target; the next target is computed from `max(now, last_fired)`.
- Reschedule clears the target without firing the retained prayer.
- The post-fire fixed sleep is gone; `fire_prayer` remains the single emission point.
- Existing notification, timezone, toggle, payload, and prayer-selection tests are unchanged.

Result: **accepted**.

