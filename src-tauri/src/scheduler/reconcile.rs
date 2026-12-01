//! Pure reconciliation state machine for the prayer scheduler.
//!
//! Given injected instants, decides whether to keep waiting, fire, or skip.
//! No clock, I/O, or OS calls live here, so the rules stay deterministic and
//! testable without real sleeps.

use chrono::{DateTime, TimeDelta, Utc};
use std::time::Duration;

/// Maximum age at which a prayer is still considered timely, inclusive.
pub const GRACE: Duration = Duration::from_secs(600);

/// Longest interval between wall-clock reconciliations.
pub const MAX_WAIT: Duration = Duration::from_secs(30);

/// Outcome of reconciling one scheduled target against the current instant.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Reconcile {
    /// Sleep for this long, then reconcile again.
    Wait(Duration),
    /// The target is due and inside the grace window.
    Fire,
    /// The target is stale or has already been handled.
    Skip,
}

/// Tracks the last fired prayer instant across reconciliations.
#[derive(Debug, Default, Clone, Copy)]
pub struct ReconcileState {
    last_fired: Option<DateTime<Utc>>,
}

impl ReconcileState {
    pub fn new() -> Self {
        Self::default()
    }

    /// The instant attributed to the most recent `Fire`, if any.
    pub fn last_fired(&self) -> Option<DateTime<Utc>> {
        self.last_fired
    }

    /// Anchor for computing the next target: never earlier than the last fire,
    /// so a backward clock cannot re-enter an already handled prayer.
    pub fn anchor(&self, now: DateTime<Utc>) -> DateTime<Utc> {
        match self.last_fired {
            Some(fired) if fired > now => fired,
            _ => now,
        }
    }

    /// Classify `scheduled` at `now` and record a `Fire` as the watermark.
    pub fn decide(&mut self, now: DateTime<Utc>, scheduled: DateTime<Utc>) -> Reconcile {
        // An instant at or before the watermark has already been handled
        // (or is ordered behind it) and must never fire again.
        if self.last_fired.is_some_and(|fired| scheduled <= fired) {
            return Reconcile::Skip;
        }

        if scheduled > now {
            return Reconcile::Wait(wait_for(scheduled - now));
        }

        let timely = (now - scheduled).to_std().is_ok_and(|age| age <= GRACE);
        if timely {
            self.last_fired = Some(scheduled);
            Reconcile::Fire
        } else {
            Reconcile::Skip
        }
    }
}

/// Ceils a positive remainder to whole milliseconds so a sub-millisecond wait
/// cannot become zero, then caps it at the heartbeat.
fn wait_for(remaining: TimeDelta) -> Duration {
    let micros = remaining.num_microseconds().unwrap_or(i64::MAX);
    let millis = (micros as u64).div_ceil(1000).max(1);
    Duration::from_millis(millis).min(MAX_WAIT)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dt(s: &str) -> DateTime<Utc> {
        s.parse::<DateTime<Utc>>().unwrap()
    }

    fn target() -> DateTime<Utc> {
        dt("2026-12-01T12:00:00Z")
    }

    fn assert_bounded_wait(outcome: Reconcile) -> Duration {
        match outcome {
            Reconcile::Wait(wait) => {
                assert!(!wait.is_zero(), "wait must be positive: {wait:?}");
                assert!(wait <= MAX_WAIT, "wait must be capped at 30s: {wait:?}");
                wait
            }
            other => panic!("expected Wait, got {other:?}"),
        }
    }

    // ── Grace and wait boundaries (P1.T2) ───────────────────────────────────

    #[test]
    fn waits_for_a_target_hours_away_at_the_heartbeat_cap() {
        let mut state = ReconcileState::new();
        let now = dt("2026-12-01T10:00:00Z");
        assert_eq!(state.decide(now, target()), Reconcile::Wait(MAX_WAIT));
        assert_eq!(state.decide(now, target()), Reconcile::Wait(MAX_WAIT));
    }

    #[test]
    fn waits_exactly_the_remaining_time_when_under_the_cap() {
        let mut state = ReconcileState::new();
        let now = dt("2026-12-01T11:59:50Z");
        assert_eq!(
            state.decide(now, target()),
            Reconcile::Wait(Duration::from_secs(10))
        );
    }

    #[test]
    fn waits_are_always_positive_and_bounded_for_future_targets() {
        let mut state = ReconcileState::new();
        for offset in [
            TimeDelta::nanoseconds(1),
            TimeDelta::microseconds(500),
            TimeDelta::milliseconds(1),
            TimeDelta::milliseconds(1200),
            TimeDelta::seconds(1),
            TimeDelta::seconds(29),
            TimeDelta::seconds(30),
            TimeDelta::seconds(31),
            TimeDelta::hours(2),
        ] {
            let now = target() - offset;
            assert_bounded_wait(state.decide(now, target()));
        }
    }

    #[test]
    fn sub_millisecond_remainders_round_up_to_one_millisecond() {
        let mut state = ReconcileState::new();
        let now = target() - TimeDelta::microseconds(500);
        assert_eq!(
            state.decide(now, target()),
            Reconcile::Wait(Duration::from_millis(1))
        );

        let now = target() - TimeDelta::microseconds(1200);
        assert_eq!(
            state.decide(now, target()),
            Reconcile::Wait(Duration::from_millis(2))
        );
    }

    #[test]
    fn fires_at_the_exact_target() {
        let mut state = ReconcileState::new();
        assert_eq!(state.decide(target(), target()), Reconcile::Fire);
        assert_eq!(state.last_fired(), Some(target()));
    }

    #[test]
    fn fires_inside_the_inclusive_grace_window() {
        for offset in [
            TimeDelta::seconds(1),
            TimeDelta::minutes(5),
            TimeDelta::minutes(10),
        ] {
            let mut state = ReconcileState::new();
            let now = target() + offset;
            assert_eq!(
                state.decide(now, target()),
                Reconcile::Fire,
                "offset {offset:?}"
            );
            assert_eq!(state.last_fired(), Some(target()));
        }
    }

    #[test]
    fn skips_one_second_past_the_grace_window() {
        let mut state = ReconcileState::new();
        let now = target() + TimeDelta::minutes(10) + TimeDelta::seconds(1);
        assert_eq!(state.decide(now, target()), Reconcile::Skip);
        assert_eq!(state.last_fired(), None);
    }

    #[test]
    fn skips_long_suspends() {
        for offset in [TimeDelta::minutes(30), TimeDelta::hours(2)] {
            let mut state = ReconcileState::new();
            let now = target() + offset;
            assert_eq!(
                state.decide(now, target()),
                Reconcile::Skip,
                "offset {offset:?}"
            );
            assert_eq!(state.last_fired(), None);
        }
    }

    #[test]
    fn skip_does_not_move_the_watermark() {
        let mut state = ReconcileState::new();
        assert_eq!(state.decide(target(), target()), Reconcile::Fire);

        let later = target() + TimeDelta::minutes(30);
        assert_eq!(state.decide(later, target()), Reconcile::Skip);
        assert_eq!(state.last_fired(), Some(target()));
    }

    // ── Last-fired watermark (P1.T3) ────────────────────────────────────────

    #[test]
    fn second_decision_for_the_same_target_skips_without_moving_the_watermark() {
        let mut state = ReconcileState::new();
        let now = target() + TimeDelta::minutes(5);
        assert_eq!(state.decide(now, target()), Reconcile::Fire);
        assert_eq!(state.last_fired(), Some(target()));

        assert_eq!(state.decide(now, target()), Reconcile::Skip);
        assert_eq!(state.last_fired(), Some(target()));
    }

    #[test]
    fn repeated_ticks_during_grace_fire_only_once() {
        let mut state = ReconcileState::new();
        assert_eq!(state.decide(target(), target()), Reconcile::Fire);

        for tick in 1..=5 {
            let now = target() + TimeDelta::seconds(tick);
            assert_eq!(state.decide(now, target()), Reconcile::Skip);
        }
        assert_eq!(state.last_fired(), Some(target()));
    }

    #[test]
    fn backward_clock_cannot_refire_an_handled_target() {
        let mut state = ReconcileState::new();
        assert_eq!(
            state.decide(target() + TimeDelta::minutes(5), target()),
            Reconcile::Fire
        );

        // Clock jumps back before the prayer: no early reminder.
        let now = target() - TimeDelta::minutes(10);
        assert_eq!(state.decide(now, target()), Reconcile::Skip);
        assert_eq!(state.last_fired(), Some(target()));
    }

    #[test]
    fn anchor_uses_now_without_a_watermark_and_the_watermark_with_a_backward_clock() {
        let now = target() - TimeDelta::hours(1);
        let state = ReconcileState::new();
        assert_eq!(state.anchor(now), now);

        let mut state = ReconcileState::new();
        assert_eq!(
            state.decide(target() + TimeDelta::seconds(1), target()),
            Reconcile::Fire
        );

        // Forward clock: now is still the later instant.
        let later = target() + TimeDelta::hours(1);
        assert_eq!(state.anchor(later), later);

        // Backward clock: the watermark holds the anchor forward.
        assert_eq!(state.anchor(now), target());
    }

    // ── Forward jumps and multiple stale prayers (P1.T4) ────────────────────

    #[test]
    fn forward_jump_skips_every_stale_target_without_cascading() {
        let mut state = ReconcileState::new();
        let now = dt("2026-12-01T14:00:00Z");

        for stale in [
            "2026-12-01T02:00:00Z",
            "2026-12-01T06:00:00Z",
            "2026-12-01T09:00:00Z",
            "2026-12-01T12:00:00Z",
            "2026-12-01T13:00:00Z",
        ] {
            assert_eq!(state.decide(now, dt(stale)), Reconcile::Skip, "{stale}");
        }
        assert_eq!(state.last_fired(), None);
    }

    #[test]
    fn next_target_after_a_skip_waits_from_the_watermark_aware_anchor() {
        let mut state = ReconcileState::new();
        let now = dt("2026-12-01T14:00:00Z");
        assert_eq!(
            state.decide(now, dt("2026-12-01T13:00:00Z")),
            Reconcile::Skip
        );

        let anchor = state.anchor(now);
        assert_eq!(anchor, now);

        let next = dt("2026-12-02T02:00:00Z");
        let wait = assert_bounded_wait(state.decide(anchor, next));
        assert_eq!(wait, MAX_WAIT, "far target must wait one heartbeat");
    }

    #[test]
    fn after_a_fire_the_next_future_target_waits_instead_of_refiring() {
        let mut state = ReconcileState::new();
        let now = target() + TimeDelta::minutes(1);
        assert_eq!(state.decide(now, target()), Reconcile::Fire);

        let next = dt("2026-12-01T15:00:00Z");
        let anchor = state.anchor(now);
        assert_eq!(anchor, now);
        assert_bounded_wait(state.decide(anchor, next));
        assert_eq!(state.last_fired(), Some(target()));
    }
}
