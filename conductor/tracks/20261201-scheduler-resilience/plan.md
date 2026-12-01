# Scheduler resilience for sleep and clock changes - Implementation Plan

> **Branch:** `fix/20261201-scheduler-resilience`
> **Base:** `main` @ `14501fe3f0531690e670eb0923752b477e561241`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Pure reconciliation engine

- **Goal:** Add a deterministic reconciliation state machine that decides `Wait`, `Fire`, or `Skip` from injected instants, enforces the 10-minute grace window, caps waiting at 30 seconds, and records a last-fired watermark.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-5, FR-6, FR-10, AC-1, AC-2, AC-4, AC-5, AC-7
- **Touches:** `src-tauri/src/scheduler/reconcile.rs`, `src-tauri/src/scheduler/mod.rs`
- **Verification:** `pnpm check:ui && pnpm test && pnpm check:rust && cargo test --workspace`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** e773740
- **Evidence:** conductor/tracks/20261201-scheduler-resilience/verification/phase-1.md

- [x] **P1.T1: Add the reconciliation module and state contract** - covers: FR-1, FR-2, FR-5
  - [x] **P1.T1.1: Define `Reconcile::{Wait(Duration), Fire, Skip}`, `GRACE` (600 s), and `MAX_WAIT` (30 s).**
  - [x] **P1.T1.2: Add `ReconcileState` with a last-fired watermark and a `decide(now, scheduled)` method that updates the watermark on `Fire`.**
  - [x] **P1.T1.3: Expose the next calculation anchor as `max(now, last_fired)` so a backward clock cannot re-enter an already handled prayer.**
- [x] **P1.T2: Test grace and wait boundaries** - covers: FR-3, FR-4, AC-1, AC-2
  - [x] **P1.T2.1: Cover before-target, exact target, +5 min, +10 min, +10 min 1 s, +30 min, and +2 h.**
  - [x] **P1.T2.2: Assert every `Wait` duration is at most 30 s and never negative.**
- [x] **P1.T3: Test the last-fired watermark** - covers: FR-5, FR-6, AC-1, AC-5
  - [x] **P1.T3.1: Assert a second decision for the same target after `Fire` returns `Skip` and does not move the watermark.**
  - [x] **P1.T3.2: Assert a backward clock that reaches the fired target again cannot fire it a second time.**
- [x] **P1.T4: Test forward jumps and multiple stale prayers** - covers: FR-6, FR-10, AC-4
  - [x] **P1.T4.1: Simulate a jump across several prayer targets and assert each stale target is skipped without a cascade.**
  - [x] **P1.T4.2: Assert advancing to the next target after a skip uses the watermark-aware anchor and yields `Wait`, not a tight loop.**

## Phase 2: Resilient runtime loop and parity

- **Goal:** Run the scheduler on capped 30-second reconciliations, fire or skip exactly once per target, recompute from the watermark-aware anchor after fire/skip or reschedule, and preserve all notification, adhan, payload, and toggle behavior.
- **Depends on:** Phase 1
- **Covers:** FR-7, FR-8, FR-9, FR-10, NFR-1, NFR-2, NFR-3, NFR-4, NFR-5, NFR-6, AC-3, AC-6, AC-7, AC-8, AC-9
- **Touches:** `src-tauri/src/scheduler/mod.rs`
- **Verification:** `pnpm check:ui && pnpm test && pnpm check:rust && cargo test --workspace`
- **Status:** verified

- [x] **P2.T1: Replace the unbounded sleep with a 30-second heartbeat** - covers: FR-1, FR-10, NFR-2, NFR-3, AC-7
  - [x] **P2.T1.1: Retain the current target between ticks; heartbeat ticks must not acquire the DB or recalculate prayer times.**
  - [x] **P2.T1.2: Use the reconciliation `Wait` duration for `recv_timeout` and treat a heartbeat timeout as another reconciliation, not as fire.**
- [x] **P2.T2: Recompute after fire, skip, and reschedule** - covers: FR-7, FR-8, AC-3, AC-6
  - [x] **P2.T2.1: After `Fire` or `Skip`, recompute the next prayer using the watermark-aware anchor, including across midnight.**
  - [x] **P2.T2.2: On `request_reschedule`, wake immediately and recompute with the current watermark; do not fire an unrelated overdue target.**
- [x] **P2.T3: Add sequence tests for suspend, clock jump, and reschedule** - covers: FR-2, FR-3, FR-4, FR-5, FR-6, AC-1, AC-2, AC-3, AC-4, AC-5, AC-6
  - [x] **P2.T3.1: Simulate a suspend that resumes at +5, +10, +30 min and +2 h and assert exactly one or zero fires as specified.**
  - [x] **P2.T3.2: Simulate forward and backward clock jumps across a retained target and assert no early, duplicate, or cascading fire.**
  - [x] **P2.T3.3: Simulate a reschedule during a wait and after a fire and assert immediate recomputation without a duplicate.**
- [x] **P2.T4: Prove behavior parity and the full gate** - covers: FR-9, NFR-1, NFR-4, NFR-5, NFR-6, AC-8, AC-9
  - [x] **P2.T4.1: Keep the existing notification body, timezone, toggle, payload, prayer-selection, and no-location tests passing unchanged.**
  - [x] **P2.T4.2: Add a day-boundary assertion for the next-target anchor and confirm no new dependency, schema, command, or frontend change.**
  - [x] **P2.T4.3: Run the exact phase gate and record results in phase evidence.**

**Result:** verified
**Checkpoint:** 60f7109
**Evidence:** conductor/tracks/20261201-scheduler-resilience/verification/phase-2.md

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1, F2, and F3 with behavioural tests and one clarifying comment; no production behaviour change.
- **Depends on:** Phase 2
- **Covers:** F1, F2, F3
- **Touches:** `src-tauri/src/scheduler/mod.rs`, `conductor/tracks/20261201-scheduler-resilience/verification/phase-R1.md`
- **Verification:** `pnpm check:ui && pnpm test && pnpm check:rust && cargo test --workspace`
- **Status:** verified
- **Checkpoint:** 73fc33e
- **Evidence:** conductor/tracks/20261201-scheduler-resilience/verification/phase-R1.md

- [x] **R1.T1: Cover the overdue in-grace reschedule path** — covers: F1
  - [x] **R1.T1.1: Retain a target that is overdue but inside grace, clear it as a reschedule does, and assert `NeedTarget` with no `Fire`.**
  - [x] **R1.T1.2: Re-offer the same instant after grace and assert `Skip`; document the intentional drop at the reschedule arm.**
- [x] **R1.T2: Prove heartbeat progression fires at the target** — covers: F2
  - [x] **R1.T2.1: Advance the injected clock from below the cap through the target and assert `Wait(20s)`, `Wait(1s)`, `Fire`, then `NeedTarget`.**
- [x] **R1.T3: Derive the next-day target through the selection path** — covers: F3
  - [x] **R1.T3.1: Feed `next_prayer_including_tomorrow` output into `SchedulerCore::set_target` and assert `Wait(MAX_WAIT)`.**
  - [x] **R1.T3.2: Run the phase gate and record results in `verification/phase-R1.md`.**
