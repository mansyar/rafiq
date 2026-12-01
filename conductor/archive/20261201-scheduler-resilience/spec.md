# Scheduler resilience for sleep and clock changes - Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Make the desktop prayer scheduler reconcile against the real wall clock often
enough that a prayer crossed during system suspend, resume, or a clock change
still produces the right outcome: one timely reminder inside a short grace
window, no stale reminder after it, and no duplicate reminder for the same
prayer.

## Problem / Motivation

Rafiq's scheduler currently sleeps in one `recv_timeout` call for the entire
distance to the next prayer. If the machine suspends across that instant, the
timer can deliver late, and the loop has no age check before calling
`fire_prayer`. A clock jump is likewise invisible until the long wait ends. The
only duplicate guard is a local 61-second sleep, so the decision is tied to loop
timing rather than prayer identity. Users can therefore receive a stale adhan or
notification, or miss the reminder entirely, which breaks the 1.3.0 "Trust"
goal.

## Goals & Success Metrics

- **Goal:** A prayer crossed during suspend, resume, or a clock jump produces
  exactly one reminder when it is at most 10 minutes old, and none when it is
  older.
- **Metric:** Deterministic decision-level tests cover 0, +5, +10, +10:01
  minutes, long suspend, forward jump, backward jump, and repeated reschedule;
  the full workflow gate passes.

## Scope

### In Scope

- Replace the single long scheduler wait with a reconciliation loop capped at
  30-second heartbeat intervals.
- Add a pure decision function for `Wait`, `Fire`, and `Skip` based on now,
  scheduled prayer, last fired prayer, and a 10-minute grace window.
- Track the last fired prayer instant in process so repeated ticks and
  reschedules cannot double-fire it.
- Recompute the next prayer after a fire or a stale skip, including across the
  UTC day boundary.
- Preserve `request_reschedule()` as an immediate wake path for settings and
  location changes.
- Deterministic unit tests using injected instants; no real sleeping in tests.

### Out of Scope

- Native OS suspend/resume or clock-change event APIs.
- Persisting scheduler state across app restarts.
- Catch-up summaries or a new missed-prayer UI.
- Changing prayer calculations, timezone resolution, notification copy, signal
  payloads, adhan playback, or user toggles.
- Delivering reminders while the Rafiq process is not running.

## Bug Details

- **Reproduction steps:**
  1. Configure a location and enable notifications/adhan.
  2. Leave Rafiq running in the tray with the next prayer at 12:00.
  3. Suspend the machine before 12:00 and resume at 12:05 or 12:30.
  4. Observe whether a reminder fires, when it fires, and whether it repeats.
- **Expected behavior:** Resume at 12:05 produces exactly one 12:00 reminder;
  resume at 12:30 produces none and waits for the next prayer.
- **Actual behavior:** The thread wakes from the long wait and calls
  `fire_prayer` for the overdue instant without checking age, so a stale
  reminder can appear; a clock change can delay or advance the wait without
  reconciliation.
- **Root-cause hypothesis:** `spawn_scheduler` computes one duration and blocks
  in `rx.recv_timeout(duration)` without a periodic wall-clock tick. The
  `wait <= 0` branch fires immediately, the timeout branch fires immediately,
  and the post-fire 61-second sleep is the only duplicate guard.
- **Regression test:** A `reconcile` test with a 12:00 scheduled instant and
  `now = 12:30` must return `Skip` and no fire; the same test at `12:05` must
  return exactly one `Fire`. Both fail or cannot compile before the decision
  seam exists, and repeated ticks at `12:05` must not produce a second `Fire`.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | While waiting for a prayer, the scheduler must reconcile with the current wall clock at least every 30 seconds, regardless of how far away the target is. | must |
| FR-2 | A pure decision function must classify each reconciliation as `Wait`, `Fire`, or `Skip` from now, the scheduled prayer, the last fired prayer, and the 10-minute grace window. | must |
| FR-3 | `Fire` applies when `0 <= now - instant <= 600 seconds` and that prayer instant has not already fired. | must |
| FR-4 | `Skip` applies when `now - instant > 600 seconds`; the scheduler must not notify, play adhan, or emit `prayer-fired` for that stale instant. | must |
| FR-5 | After a `Fire`, the scheduler must record the prayer identity and instant as a last-fired watermark; no instant at or before that watermark may fire again, even after a backward clock change or reschedule. | must |
| FR-6 | A forward clock jump must fire once if the prayer is inside the grace window and skip it if older; a backward jump must not fire early, create a negative wait, or re-fire an already handled instant. | must |
| FR-7 | After a fire or stale skip, the scheduler must recompute the next upcoming prayer from the current wall clock, including the next UTC day. | must |
| FR-8 | `request_reschedule()` must still wake the scheduler immediately and recompute without firing an unrelated overdue prayer. | must |
| FR-9 | Existing notification title/body, location timezone formatting, adhan event payload, `prayer-fired` payload, and independent notification/adhan toggles must remain unchanged. | must |
| FR-10 | The loop must not spin, sleep for a negative duration, or fire the same prayer repeatedly while catching up. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | The solution must remain portable across Windows, macOS, and Linux using only the existing standard library and crate set; no OS-specific power APIs or new dependencies. |
| NFR-2 | A resume or clock change must be detected by the next heartbeat, with no more than 30 seconds of added latency beyond OS scheduling. |
| NFR-3 | Heartbeat reconciliation must not acquire the SQLite lock or recompute prayer times unless the target has been reached, the date/zone changed, or a reschedule was requested. |
| NFR-4 | No network access, telemetry, or new persisted data is introduced. |
| NFR-5 | Tests must use injected instants and must not depend on the host clock, real sleeps, or wall-clock timing. |
| NFR-6 | Prayer calculation output, command signatures, database schema, and UI behavior outside reminder timing must not change. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | A simulated resume 5 minutes after a prayer produces exactly one `Fire`, and one subsequent scheduler tick produces none. | FR-2, FR-3, FR-5 |
| AC-2 | A resume at exactly 10 minutes still fires; at 10 minutes and 1 second it returns `Skip` and emits no reminder. | FR-3, FR-4 |
| AC-3 | A resume 30 minutes or 2 hours after a prayer skips it, emits no notification/adhan/event, and schedules the next upcoming prayer. | FR-4, FR-7 |
| AC-4 | A forward clock jump across multiple prayers skips all stale prayers, waits for the next future one, and does not cascade reminders. | FR-6, FR-7, FR-10 |
| AC-5 | A backward clock jump after a prayer fired does not fire it again and does not produce an early reminder. | FR-5, FR-6 |
| AC-6 | A reschedule during a wait wakes immediately, recomputes, and does not fire an unrelated overdue prayer. | FR-8 |
| AC-7 | While the target is hours away, each wait is capped at 30 seconds and heartbeat ticks do not lock the database. | FR-1, NFR-2, NFR-3 |
| AC-8 | Existing tests for notification body, timezone, toggles, payloads, and prayer selection still pass unchanged. | FR-9, NFR-6 |
| AC-9 | The configured phase gate and full workflow gate pass; frontend tests remain unchanged unless a test-only fixture requires an update. | NFR-5, NFR-6 |

## Edge Cases

- Resume exactly at the scheduled instant or inside the inclusive grace boundary.
- Resume milliseconds after the grace boundary.
- Suspend across one prayer, several prayers, midnight, or an entire day.
- Forward clock jump over multiple prayers; backward jump before the target or
  after a fire.
- Reschedule arriving during the 30-second heartbeat wait.
- No configured location, invalid stored location, or prayer calculation error:
  preserve the existing polling/error recovery behavior.
- Both notification and adhan disabled: no scheduled reminder fires, while the
  existing `prayer-fired` prompt behavior remains as today.
- Day boundary and DST: the next prayer recomputation must use the existing
  timezone-aware prayer calculation path, not a fixed 24-hour addition.
- App restart: no catch-up for prayers that passed while the process was not
  running; the scheduler starts from the next future prayer.

## Dependencies

- **Tracks:** none. The timezone-correctness track is merged in `14501fe`.
- **External:** none.

## Open Questions & Assumptions

- **Assumption:** The grace window is exactly 600 seconds, inclusive at the
  boundary; older prayers are stale and skipped.
- **Assumption:** The heartbeat is a 30-second cap on each wait, not a new
  persisted schedule.
- **Assumption:** Scheduler resilience applies while the Rafiq process remains
  alive (including tray/background); process exit and restart do not replay
  missed prayers.
- **Assumption:** No native power-event integration is added in this track.
- **Assumption:** Existing `fire_prayer` remains the single emission point so
  notification/adhan toggles and payload contracts stay unchanged.

## References

- `conductor/product.md` - 1.3.0 Trust, item 3, Scheduler resilience.
- `src-tauri/src/scheduler/mod.rs` - current long-wait loop, `next_prayer`,
  `next_prayer_including_tomorrow`, `fire_prayer`.
- `src-tauri/src/commands.rs` - `resolve_stored_location`,
  `resolve_prayer_method`, `AppState`.
- `conductor/tracks/20261201-prayer-time-correctness` - merged timezone contract
  for notification bodies and location zones.
