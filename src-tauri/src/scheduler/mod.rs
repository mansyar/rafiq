pub mod reconcile;

use chrono::{DateTime, Utc};
use tauri::{Emitter, Manager};

use rafiq_core::prayer::PrayerTimes;

use reconcile::{Reconcile, ReconcileState};

fn parse(s: &str) -> Option<DateTime<Utc>> {
    s.parse::<DateTime<Utc>>().ok()
}

/// Returns the next upcoming prayer (among the 5 daily prayers, sunrise excluded)
/// after `now` for the given `times`. Returns `None` if all prayers for the day
/// have passed. The caller may then compute tomorrow's times to find the next Fajr.
pub fn next_prayer(times: &PrayerTimes, now: DateTime<Utc>) -> Option<(String, DateTime<Utc>)> {
    let candidates = [
        ("fajr", &times.fajr),
        ("dhuhr", &times.dhuhr),
        ("asr", &times.asr),
        ("maghrib", &times.maghrib),
        ("isha", &times.isha),
    ];
    let mut best: Option<(String, DateTime<Utc>)> = None;
    for (name, s) in candidates {
        if let Some(dt) = parse(s) {
            if dt > now {
                match &best {
                    None => best = Some((name.to_string(), dt)),
                    Some((_, best_dt)) if dt < *best_dt => best = Some((name.to_string(), dt)),
                    _ => {}
                }
            }
        }
    }
    best
}

/// Whether the scheduler should emit *any* signal (notification or adhan).
/// Per spec FR-4.3 / FR-5.3 toggles are independent: a trigger should fire
/// when *either* notification or adhan is enabled (fire_prayer checks each
/// toggle independently to decide which channel to emit).
pub fn should_fire(notification_enabled: bool, adhan_enabled: bool) -> bool {
    notification_enabled || adhan_enabled
}

/// Given today's and tomorrow's prayer times, returns the next prayer instant.
/// If today's next is Some, returns it; otherwise returns tomorrow's Fajr.
pub fn next_prayer_including_tomorrow(
    today: &PrayerTimes,
    tomorrow: &PrayerTimes,
    now: DateTime<Utc>,
) -> Option<(String, DateTime<Utc>)> {
    if let Some(next) = next_prayer(today, now) {
        return Some(next);
    }
    // All of today's prayers have passed — next is tomorrow's earliest upcoming
    // (which for the spec is Fajr, but we reuse next_prayer for robustness).
    if let Some(next) = next_prayer(tomorrow, now) {
        return Some(next);
    }
    // Fallback: if parsing failed or tomorrow's times are also in the past
    // (unlikely), try tomorrow's Fajr directly.
    parse(&tomorrow.fajr).map(|dt| ("fajr".to_string(), dt))
}

// ── Background scheduler (desktop) ──────────────────────────────────────────

use std::sync::mpsc::{self, Sender};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

static RESCHEDULE_SENDER: OnceLock<Mutex<Option<Sender<()>>>> = OnceLock::new();

fn reschedule_sender() -> &'static Mutex<Option<Sender<()>>> {
    RESCHEDULE_SENDER.get_or_init(|| Mutex::new(None))
}

/// Signal the background scheduler to recompute the next prayer time
/// immediately (e.g., after location/method/toggle changes).
pub fn request_reschedule() {
    if let Some(lock) = RESCHEDULE_SENDER.get() {
        if let Ok(guard) = lock.lock() {
            if let Some(sender) = guard.as_ref() {
                let _ = sender.send(());
            }
        }
    }
}

fn read_toggle(conn: &rusqlite::Connection, key: &str) -> bool {
    // Tolerant read — missing means default enabled (per prayer.ts helpers).
    match crate::commands::get_setting_impl(conn, key) {
        Ok(Some(v)) => {
            let trimmed = v.trim();
            trimmed == "1" || trimmed == "true" || trimmed == "enabled"
        }
        Ok(None) => true,
        Err(_) => true,
    }
}

/// Compute the next prayer (name + instant) for the persisted location/method.
/// Returns `Ok(None)` when no location is configured, `Err` on calculation errors.
pub fn compute_next_prayer(
    conn: &rusqlite::Connection,
    now: DateTime<Utc>,
) -> Result<Option<(String, DateTime<Utc>)>, String> {
    let resolved = crate::commands::resolve_stored_location(conn)?;
    let Some(loc) = resolved else {
        return Ok(None);
    };
    let method = crate::commands::resolve_prayer_method(conn)?;
    let coords = rafiq_core::prayer::Coordinates {
        latitude: loc.latitude,
        longitude: loc.longitude,
    };

    // Compute for today and tomorrow (UTC dates — matches prayer engine's `Date` handling).
    let today_naive = now.date_naive();
    let tomorrow_naive = today_naive + chrono::Duration::days(1);

    let today_times = rafiq_core::prayer::calculate_prayer_times(today_naive, coords, method)?;
    let tomorrow_times =
        rafiq_core::prayer::calculate_prayer_times(tomorrow_naive, coords, method)?;

    Ok(next_prayer_including_tomorrow(
        &today_times,
        &tomorrow_times,
        now,
    ))
}

/// Backoff used only when no target is retained: a missing location, an
/// unreadable DB, or a failed calculation. A retained target always waits for
/// at most [`reconcile::MAX_WAIT`] instead.
const RETRY_WAIT: Duration = Duration::from_secs(60);

/// One reconciliation step requested by [`SchedulerCore::on_tick`].
#[derive(Debug, Clone, PartialEq, Eq)]
enum Tick {
    /// Nothing is retained: the loop must compute a target from the anchor.
    NeedTarget,
    /// Sleep at most this long, then reconcile again.
    Wait(Duration),
    /// Emit exactly one reminder for this prayer and instant.
    Fire {
        prayer: String,
        instant: DateTime<Utc>,
    },
    /// The retained target is stale or already handled: drop it silently.
    Skip,
}

/// Shared state transitions for the production loop and its tests.
///
/// The target is retained between ticks so a heartbeat only compares instants;
/// SQLite and prayer-time calculation stay on the `NeedTarget` path.
#[derive(Default)]
struct SchedulerCore {
    target: Option<(String, DateTime<Utc>)>,
    state: ReconcileState,
}

impl SchedulerCore {
    fn set_target(&mut self, prayer: String, instant: DateTime<Utc>) {
        self.target = Some((prayer, instant));
    }

    fn clear_target(&mut self) {
        self.target = None;
    }

    /// Instant to compute the next target from: never behind the last fire, so
    /// a backward clock cannot re-enter an already handled prayer.
    fn anchor(&self, now: DateTime<Utc>) -> DateTime<Utc> {
        self.state.anchor(now)
    }

    /// Decide what the loop should do now. Pure: no clock, I/O, or SQLite.
    fn on_tick(&mut self, now: DateTime<Utc>) -> Tick {
        let Some((prayer, instant)) = self.target.clone() else {
            return Tick::NeedTarget;
        };
        match self.state.decide(now, instant) {
            Reconcile::Wait(wait) => Tick::Wait(wait),
            Reconcile::Fire => {
                self.target = None;
                Tick::Fire { prayer, instant }
            }
            Reconcile::Skip => {
                self.target = None;
                Tick::Skip
            }
        }
    }
}

/// Wait for a reschedule signal or `timeout`. Returns `false` when every sender
/// is gone, which means the scheduler thread should exit.
fn wait_for_reschedule(rx: &mpsc::Receiver<()>, timeout: Duration) -> bool {
    !matches!(
        rx.recv_timeout(timeout),
        Err(mpsc::RecvTimeoutError::Disconnected)
    )
}

/// Spawn a background thread that reconciles against the wall clock at least
/// every 30 seconds, then fires a desktop notification and emits a
/// `prayer-time` event to the frontend for adhan playback. The thread wakes
/// early when `request_reschedule()` is called (e.g., after settings
/// mutations) and recomputes with the last-fired watermark. Runs only on
/// native (not in `cargo test`).
pub fn spawn_scheduler(app: tauri::AppHandle) {
    // Detached background thread: intentionally never joined; process exit tears it down.
    // In `cargo test` this function is never called, so the thread does not run during tests.
    let (tx, rx) = mpsc::channel::<()>();
    if let Ok(mut guard) = reschedule_sender().lock() {
        *guard = Some(tx);
    }

    std::thread::spawn(move || {
        let mut core = SchedulerCore::default();
        loop {
            let now = Utc::now();
            match core.on_tick(now) {
                Tick::NeedTarget => {
                    let next = {
                        // Short-lived lock on the DB — compute_next_prayer reads settings.
                        let state = app.state::<crate::commands::AppState>();
                        let conn = match state.conn.lock() {
                            Ok(g) => g,
                            Err(e) => {
                                eprintln!("[scheduler] could not lock DB: {e}");
                                if !wait_for_reschedule(&rx, RETRY_WAIT) {
                                    break;
                                }
                                continue;
                            }
                        };
                        match compute_next_prayer(&conn, core.anchor(now)) {
                            Ok(v) => v,
                            Err(e) => {
                                eprintln!("[scheduler] compute_next_prayer failed: {e}");
                                if !wait_for_reschedule(&rx, RETRY_WAIT) {
                                    break;
                                }
                                continue;
                            }
                        }
                    };

                    match next {
                        Some((prayer, instant)) => core.set_target(prayer, instant),
                        // No location configured — poll until one is set or a
                        // settings change asks for an immediate recompute.
                        None => {
                            if !wait_for_reschedule(&rx, RETRY_WAIT) {
                                break;
                            }
                        }
                    }
                }
                Tick::Wait(duration) => match rx.recv_timeout(duration) {
                    // Settings changed — drop the target and recompute with the
                    // current watermark so no unrelated overdue prayer fires.
                    // This intentionally discards a retained target even when it
                    // is already due but not yet fired: recomputation selects
                    // strictly after the watermark-aware anchor, so the dropped
                    // instant is never re-offered and cannot fire later.
                    Ok(_) => core.clear_target(),
                    // Heartbeat: the target is still pending, so reconcile again.
                    Err(mpsc::RecvTimeoutError::Timeout) => {}
                    Err(mpsc::RecvTimeoutError::Disconnected) => {
                        eprintln!("[scheduler] channel disconnected — exiting");
                        break;
                    }
                },
                // Single emission point; the watermark and the recomputation
                // that follows are the duplicate guard (no post-fire sleep).
                Tick::Fire { prayer, instant } => fire_prayer(&app, &prayer, instant),
                // Stale target: no notification, adhan, or event.
                Tick::Skip => {}
            }
        }
    });
}

fn fire_prayer(app: &tauri::AppHandle, prayer_name: &str, instant: DateTime<Utc>) {
    // Read toggles via a fresh DB lock (toggles are independent of prayer calc).
    // The location timezone is resolved under the same lock; without a location
    // (or when resolution fails) UTC is the explicit fallback.
    let (notification_enabled, adhan_enabled, timezone) = {
        let state = app.state::<crate::commands::AppState>();
        let conn = match state.conn.lock() {
            Ok(g) => g,
            Err(_) => {
                // Fallback: assume enabled if we cannot read.
                return;
            }
        };
        let timezone = crate::commands::resolve_stored_location(&conn)
            .ok()
            .flatten()
            .map(|loc| loc.timezone)
            .unwrap_or_else(|| "UTC".to_string());
        (
            read_toggle(&conn, "notification_enabled"),
            read_toggle(&conn, "adhan_enabled"),
            timezone,
        )
    };

    let title = format!("Time for {}", capitalize(prayer_name));
    let body = notification_body(prayer_name, instant, &timezone);

    if notification_enabled {
        use tauri_plugin_notification::NotificationExt;
        let res = app
            .notification()
            .builder()
            .title(title.clone())
            .body(body.clone())
            .show();
        if let Err(e) = res {
            eprintln!("[scheduler] notification failed: {e}");
        }
    }

    let payload = serde_json::json!({
        "prayer": prayer_name,
        "time": instant.to_rfc3339(),
    });

    // In-app prayer-time prompt: always emitted, independent of the
    // notification/adhan toggles — PrayerPrompt listens for "prayer-fired"
    // and offers the one-tap "Prayed" action on any screen.
    if let Err(e) = app.emit("prayer-fired", payload.clone()) {
        eprintln!("[scheduler] emit prayer-fired failed: {e}");
    }

    if adhan_enabled {
        // Emit to frontend for adhan audio playback (AdhanPlayer listens for "prayer-time").
        if let Err(e) = app.emit("prayer-time", payload) {
            eprintln!("[scheduler] emit prayer-time failed: {e}");
        }
    }
}

/// Formats the notification body as the prayer's wall-clock time in `timezone`
/// plus an explicit zone label. The host zone is never consulted: an invalid or
/// unknown zone falls back to UTC (which is how `instant` is already expressed).
fn notification_body(prayer_name: &str, instant: DateTime<Utc>, timezone: &str) -> String {
    let (clock, label) = match jiff::tz::TimeZone::get(timezone) {
        Ok(zone) => {
            let timestamp = jiff::Timestamp::from_second(instant.timestamp())
                .expect("chrono instants are representable as jiff timestamps");
            let time = timestamp.to_zoned(zone).time();
            (
                format!("{:02}:{:02}", time.hour(), time.minute()),
                timezone.to_string(),
            )
        }
        Err(_) => (instant.format("%H:%M").to_string(), "UTC".to_string()),
    };
    format!(
        "{} prayer time — {} ({})",
        capitalize(prayer_name),
        clock,
        label
    )
}

fn capitalize(s: &str) -> String {
    let mut chars = s.chars();
    match chars.next() {
        None => String::new(),
        Some(f) => f.to_uppercase().collect::<String>() + chars.as_str(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::scheduler::reconcile::MAX_WAIT;

    fn dt(s: &str) -> DateTime<Utc> {
        s.parse::<DateTime<Utc>>().unwrap()
    }

    fn simple_day() -> PrayerTimes {
        PrayerTimes {
            fajr: "2025-08-20T02:00:00Z".to_string(),
            sunrise: "2025-08-20T03:00:00Z".to_string(),
            dhuhr: "2025-08-20T06:00:00Z".to_string(),
            asr: "2025-08-20T09:00:00Z".to_string(),
            maghrib: "2025-08-20T12:00:00Z".to_string(),
            isha: "2025-08-20T13:00:00Z".to_string(),
        }
    }

    fn simple_tomorrow() -> PrayerTimes {
        PrayerTimes {
            fajr: "2025-08-21T02:00:00Z".to_string(),
            sunrise: "2025-08-21T03:00:00Z".to_string(),
            dhuhr: "2025-08-21T06:00:00Z".to_string(),
            asr: "2025-08-21T09:00:00Z".to_string(),
            maghrib: "2025-08-21T12:00:00Z".to_string(),
            isha: "2025-08-21T13:00:00Z".to_string(),
        }
    }

    /// A day with the same clock times on `date` (`YYYY-MM-DD`), for tests that
    /// need selection to cross midnight into tomorrow.
    fn day(date: &str) -> PrayerTimes {
        PrayerTimes {
            fajr: format!("{date}T02:00:00Z"),
            sunrise: format!("{date}T03:00:00Z"),
            dhuhr: format!("{date}T06:00:00Z"),
            asr: format!("{date}T09:00:00Z"),
            maghrib: format!("{date}T12:00:00Z"),
            isha: format!("{date}T13:00:00Z"),
        }
    }

    #[test]
    fn next_prayer_before_fajr_returns_fajr() {
        let times = simple_day();
        let now = dt("2025-08-20T01:00:00Z");
        let next = next_prayer(&times, now).expect("should be Fajr");
        assert_eq!(next.0, "fajr");
        assert_eq!(next.1, dt("2025-08-20T02:00:00Z"));
    }

    #[test]
    fn next_prayer_after_fajr_skips_sunrise_and_returns_dhuhr() {
        let times = simple_day();
        let now = dt("2025-08-20T02:30:00Z");
        let next = next_prayer(&times, now).expect("should be Dhuhr");
        assert_eq!(next.0, "dhuhr");
        assert_eq!(next.1, dt("2025-08-20T06:00:00Z"));
    }

    #[test]
    fn next_prayer_between_dhuhr_and_asr_returns_asr() {
        let times = simple_day();
        let now = dt("2025-08-20T07:00:00Z");
        let next = next_prayer(&times, now).expect("should be Asr");
        assert_eq!(next.0, "asr");
    }

    #[test]
    fn next_prayer_after_isha_returns_none() {
        let times = simple_day();
        let now = dt("2025-08-20T14:00:00Z");
        assert!(next_prayer(&times, now).is_none());
    }

    #[test]
    fn next_prayer_including_tomorrow_after_isha_returns_tomorrow_fajr() {
        let today = simple_day();
        let tomorrow = simple_tomorrow();
        let now = dt("2025-08-20T14:00:00Z");
        let next = next_prayer_including_tomorrow(&today, &tomorrow, now)
            .expect("should be tomorrow fajr");
        assert_eq!(next.0, "fajr");
        assert_eq!(next.1, dt("2025-08-21T02:00:00Z"));
    }

    #[test]
    fn should_fire_requires_either_toggle() {
        // Independent toggles per FR-4.3/FR-5.3 — fire when either is enabled.
        assert!(should_fire(true, true));
        assert!(should_fire(true, false));
        assert!(should_fire(false, true));
        assert!(!should_fire(false, false));
    }

    #[test]
    fn next_prayer_exact_time_advances_to_next() {
        let times = simple_day();
        // At exactly Fajr time, next should be Dhuhr (since we use > now, not >=)
        let now = dt("2025-08-20T02:00:00Z");
        let next = next_prayer(&times, now).expect("should advance");
        assert_eq!(next.0, "dhuhr");
    }

    // ── Notification body (FR-4 / AC-2 / NFR-4) ─────────────────────────────

    #[test]
    fn notification_body_uses_location_wall_time_for_jakarta() {
        // Fixed instant: host zone must never influence the clock.
        let body = notification_body("dhuhr", dt("2026-08-20T06:00:00Z"), "Asia/Jakarta");
        assert_eq!(body, "Dhuhr prayer time — 13:00 (Asia/Jakarta)");
        assert!(!body.contains("06:00 UTC"));
    }

    #[test]
    fn notification_body_labels_actual_utc_location_as_utc() {
        let body = notification_body("dhuhr", dt("2026-08-20T06:00:00Z"), "UTC");
        assert_eq!(body, "Dhuhr prayer time — 06:00 (UTC)");
    }

    #[test]
    fn notification_body_labels_manual_device_zone_exactly() {
        // Manual coordinates carry the device IANA zone (Phase 1); the label
        // is that exact zone, never the host zone read here.
        let body = notification_body("dhuhr", dt("2026-08-20T06:00:00Z"), "America/New_York");
        assert_eq!(body, "Dhuhr prayer time — 02:00 (America/New_York)");
    }

    #[test]
    fn notification_body_falls_back_to_utc_for_invalid_zone() {
        let body = notification_body("dhuhr", dt("2026-08-20T06:00:00Z"), "Mars/Olympus_Mons");
        assert_eq!(body, "Dhuhr prayer time — 06:00 (UTC)");
    }

    #[test]
    fn notification_body_tracks_new_york_spring_forward_clock() {
        // 02:00 EST → 03:00 EDT on 2025-03-09: the body must see the new
        // wall clock, not the host zone nor the pre-transition offset.
        let body = notification_body("fajr", dt("2025-03-09T07:30:00Z"), "America/New_York");
        assert_eq!(body, "Fajr prayer time — 03:30 (America/New_York)");
    }

    #[test]
    fn notification_body_tracks_new_york_fall_back_clock() {
        // 02:00 EDT → 01:00 EST on 2025-11-02: the repeated hour still
        // resolves to the correct location-local clock time.
        let body = notification_body("isha", dt("2025-11-02T06:30:00Z"), "America/New_York");
        assert_eq!(body, "Isha prayer time — 01:30 (America/New_York)");
    }

    // ── Runtime coordinator sequences (P2.T3) ───────────────────────────────

    fn core_with_target(prayer: &str, instant: &str) -> SchedulerCore {
        let mut core = SchedulerCore::default();
        core.set_target(prayer.to_string(), dt(instant));
        core
    }

    fn fired(prayer: &str, instant: &str) -> Tick {
        Tick::Fire {
            prayer: prayer.to_string(),
            instant: dt(instant),
        }
    }

    #[test]
    fn resume_five_minutes_late_fires_once_then_needs_a_target() {
        let mut core = core_with_target("dhuhr", "2026-12-01T12:00:00Z");
        let resumed = dt("2026-12-01T12:05:00Z");

        assert_eq!(
            core.on_tick(resumed),
            fired("dhuhr", "2026-12-01T12:00:00Z")
        );
        // The retained target was cleared, so a second tick cannot fire again.
        assert_eq!(core.on_tick(resumed), Tick::NeedTarget);
    }

    #[test]
    fn resume_at_exactly_ten_minutes_fires_once() {
        let mut core = core_with_target("dhuhr", "2026-12-01T12:00:00Z");
        let resumed = dt("2026-12-01T12:10:00Z");

        assert_eq!(
            core.on_tick(resumed),
            fired("dhuhr", "2026-12-01T12:00:00Z")
        );
        assert_eq!(core.on_tick(resumed), Tick::NeedTarget);
    }

    #[test]
    fn resume_thirty_minutes_or_two_hours_late_skips_without_firing() {
        for resumed in ["2026-12-01T12:30:00Z", "2026-12-01T14:00:00Z"] {
            let mut core = core_with_target("dhuhr", "2026-12-01T12:00:00Z");
            assert_eq!(core.on_tick(dt(resumed)), Tick::Skip, "{resumed}");
            assert_eq!(core.on_tick(dt(resumed)), Tick::NeedTarget, "{resumed}");
        }
    }

    #[test]
    fn forward_clock_jump_skips_the_stale_target_then_waits_capped() {
        let mut core = core_with_target("dhuhr", "2026-12-01T12:00:00Z");
        let jumped = dt("2026-12-01T15:30:00Z");

        assert_eq!(core.on_tick(jumped), Tick::Skip);
        assert_eq!(core.anchor(jumped), jumped);

        core.set_target("asr".to_string(), dt("2026-12-01T17:00:00Z"));
        assert_eq!(core.on_tick(jumped), Tick::Wait(MAX_WAIT));
    }

    #[test]
    fn backward_clock_after_a_fire_never_refires_or_fires_early() {
        let mut core = core_with_target("dhuhr", "2026-12-01T12:00:00Z");
        assert_eq!(
            core.on_tick(dt("2026-12-01T12:05:00Z")),
            fired("dhuhr", "2026-12-01T12:00:00Z")
        );

        // The watermark keeps the rewound clock from re-entering the fired target.
        let rewound = dt("2026-12-01T11:00:00Z");
        core.set_target("dhuhr".to_string(), dt("2026-12-01T12:00:00Z"));
        assert_eq!(core.on_tick(rewound), Tick::Skip);

        // An earlier target cannot fire early either.
        core.set_target("fajr".to_string(), dt("2026-12-01T05:00:00Z"));
        assert_eq!(core.on_tick(rewound), Tick::Skip);

        // A genuinely future target still just waits one heartbeat.
        core.set_target("asr".to_string(), dt("2026-12-01T17:00:00Z"));
        assert_eq!(core.on_tick(rewound), Tick::Wait(MAX_WAIT));
    }

    #[test]
    fn reschedule_during_a_wait_needs_a_target_instead_of_firing() {
        let mut core = core_with_target("asr", "2026-12-01T17:00:00Z");
        let now = dt("2026-12-01T14:00:00Z");
        assert_eq!(core.on_tick(now), Tick::Wait(MAX_WAIT));

        core.clear_target();
        assert_eq!(core.on_tick(now), Tick::NeedTarget);
    }

    #[test]
    fn reschedule_drops_an_overdue_in_grace_target_without_firing() {
        let target = dt("2026-12-01T12:00:00Z");
        let now = dt("2026-12-01T12:05:00Z");

        // Control: five minutes overdue is inside grace, so a retained target
        // would fire here — the reschedule is what prevents the reminder.
        let mut retained = core_with_target("dhuhr", "2026-12-01T12:00:00Z");
        assert_eq!(
            retained.on_tick(now),
            fired("dhuhr", "2026-12-01T12:00:00Z")
        );

        // A reschedule clears the target exactly as the loop's `Ok(_)` arm does.
        let mut core = core_with_target("dhuhr", "2026-12-01T12:00:00Z");
        core.clear_target();
        assert_eq!(core.on_tick(now), Tick::NeedTarget);

        // The recomputation is strictly after the watermark-aware anchor, so
        // the dropped instant can never be selected again.
        let next = next_prayer_including_tomorrow(
            &day("2026-12-01"),
            &day("2026-12-02"),
            core.anchor(now),
        )
        .expect("a later prayer exists");
        assert_eq!(next.0, "isha");
        assert_eq!(next.1, dt("2026-12-01T13:00:00Z"));
        core.set_target(next.0, next.1);
        assert_eq!(core.on_tick(now), Tick::Wait(MAX_WAIT));

        // Re-offering the dropped instant is not a duplicate reminder: once its
        // grace window has passed it is skipped like any other stale target.
        core.set_target("dhuhr".to_string(), target);
        assert_eq!(core.on_tick(dt("2026-12-01T12:11:00Z")), Tick::Skip);
    }

    #[test]
    fn reschedule_after_a_fire_waits_for_the_new_target() {
        let mut core = core_with_target("dhuhr", "2026-12-01T12:00:00Z");
        let now = dt("2026-12-01T12:01:00Z");
        assert_eq!(core.on_tick(now), fired("dhuhr", "2026-12-01T12:00:00Z"));

        core.clear_target();
        core.set_target("asr".to_string(), dt("2026-12-01T17:00:00Z"));
        assert_eq!(core.on_tick(now), Tick::Wait(MAX_WAIT));

        // A reschedule that re-offers the fired prayer is not a duplicate.
        core.clear_target();
        core.set_target("dhuhr".to_string(), dt("2026-12-01T12:00:00Z"));
        assert_eq!(core.on_tick(now), Tick::Skip);
    }

    #[test]
    fn next_day_target_waits_at_the_cap_after_a_stale_skip() {
        let mut core = core_with_target("isha", "2026-12-01T20:00:00Z");
        let now = dt("2026-12-01T20:30:00Z");
        assert_eq!(core.on_tick(now), Tick::Skip);

        // Tomorrow's Fajr comes from the selection path, not a hand-set target.
        // The anchor is the current wall clock (not a fixed +24 h addition).
        let anchor = core.anchor(now);
        assert_eq!(anchor, now);
        let (prayer, instant) =
            next_prayer_including_tomorrow(&day("2026-12-01"), &day("2026-12-02"), anchor)
                .expect("tomorrow has a Fajr");
        assert_eq!(prayer, "fajr");
        assert_eq!(instant, dt("2026-12-02T02:00:00Z"));

        core.set_target(prayer, instant);
        assert_eq!(core.on_tick(now), Tick::Wait(MAX_WAIT));
    }

    #[test]
    fn heartbeat_ticks_never_fire_a_far_target() {
        let mut core = core_with_target("fajr", "2026-12-02T02:00:00Z");
        let now = dt("2026-12-01T20:00:00Z");
        for _ in 0..120 {
            assert_eq!(core.on_tick(now), Tick::Wait(MAX_WAIT));
        }
    }

    #[test]
    fn heartbeat_progression_fires_exactly_once_at_the_target() {
        let mut core = core_with_target("dhuhr", "2026-12-01T12:00:00Z");

        // Below the cap the wait is the exact remainder...
        assert_eq!(
            core.on_tick(dt("2026-12-01T11:59:40Z")),
            Tick::Wait(Duration::from_secs(20))
        );
        // ...and the final second is not stretched to the 30-second heartbeat.
        assert_eq!(
            core.on_tick(dt("2026-12-01T11:59:59Z")),
            Tick::Wait(Duration::from_secs(1))
        );
        // The heartbeat that lands on the target fires it exactly once.
        assert_eq!(
            core.on_tick(dt("2026-12-01T12:00:00Z")),
            fired("dhuhr", "2026-12-01T12:00:00Z")
        );
        assert_eq!(core.on_tick(dt("2026-12-01T12:00:00Z")), Tick::NeedTarget);
    }
}
