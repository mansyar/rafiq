pub mod reconcile;

use chrono::{DateTime, Utc};
use tauri::{Emitter, Manager};

use rafiq_core::log::Prayer;
use rafiq_core::prayer::{PrayerPreferences, PrayerTimes, PrayerToggles};
use rafiq_core::storage::load_prayer_preferences;

use reconcile::{Reconcile, ReconcileState};

fn parse(s: &str) -> Option<DateTime<Utc>> {
    s.parse::<DateTime<Utc>>().ok()
}

/// Returns the next upcoming prayer (among the 5 daily prayers, sunrise excluded)
/// after `now` for the given `times`, excluding prayers the filter rejects.
/// Returns `None` if all remaining prayers for the day have passed. The caller
/// may then compute tomorrow's times to find the next Fajr.
fn next_prayer_where(
    times: &PrayerTimes,
    now: DateTime<Utc>,
    enabled: &dyn Fn(Prayer) -> bool,
) -> Option<(String, DateTime<Utc>)> {
    let candidates = [
        (Prayer::Fajr, &times.fajr),
        (Prayer::Dhuhr, &times.dhuhr),
        (Prayer::Asr, &times.asr),
        (Prayer::Maghrib, &times.maghrib),
        (Prayer::Isha, &times.isha),
    ];
    let mut best: Option<(String, DateTime<Utc>)> = None;
    for (prayer, s) in candidates {
        if !enabled(prayer) {
            continue;
        }
        if let Some(dt) = parse(s) {
            if dt > now {
                match &best {
                    None => best = Some((prayer.as_str().to_string(), dt)),
                    Some((_, best_dt)) if dt < *best_dt => {
                        best = Some((prayer.as_str().to_string(), dt));
                    }
                    _ => {}
                }
            }
        }
    }
    best
}

/// Display target: the next prayer regardless of preference switches.
pub fn next_prayer(times: &PrayerTimes, now: DateTime<Utc>) -> Option<(String, DateTime<Utc>)> {
    next_prayer_where(times, now, &|_| true)
}

/// Whether the scheduler should emit *any* signal (notification or adhan).
/// Per spec FR-4.3 / FR-5.3 toggles are independent: a trigger should fire
/// when *either* notification or adhan is enabled (fire_prayer checks each
/// toggle independently to decide which channel to emit).
pub fn should_fire(notification_enabled: bool, adhan_enabled: bool) -> bool {
    notification_enabled || adhan_enabled
}

/// Given today's and tomorrow's prayer times, returns the next prayer instant
/// that the filter accepts. If today's next is Some, returns it; otherwise
/// returns tomorrow's earliest accepted prayer (Fajr in practice).
fn next_prayer_including_tomorrow_where(
    today: &PrayerTimes,
    tomorrow: &PrayerTimes,
    now: DateTime<Utc>,
    enabled: &dyn Fn(Prayer) -> bool,
) -> Option<(String, DateTime<Utc>)> {
    if let Some(next) = next_prayer_where(today, now, enabled) {
        return Some(next);
    }
    // All accepted prayers today have passed — next is tomorrow's earliest
    // upcoming (which for the spec is Fajr, but we reuse the helper for
    // robustness).
    if let Some(next) = next_prayer_where(tomorrow, now, enabled) {
        return Some(next);
    }
    // Fallback: if parsing failed or tomorrow's times are also in the past
    // (unlikely), try tomorrow's Fajr directly unless it is switched off.
    if enabled(Prayer::Fajr) {
        parse(&tomorrow.fajr).map(|dt| (Prayer::Fajr.as_str().to_string(), dt))
    } else {
        None
    }
}

/// Display target: the next prayer instant regardless of preference switches.
pub fn next_prayer_including_tomorrow(
    today: &PrayerTimes,
    tomorrow: &PrayerTimes,
    now: DateTime<Utc>,
) -> Option<(String, DateTime<Utc>)> {
    next_prayer_including_tomorrow_where(today, tomorrow, now, &|_| true)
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

/// Compute the next prayer (name + instant) for the persisted
/// location/method/rule, optionally restricted to enabled prayers.
fn compute_next_with(
    conn: &rusqlite::Connection,
    now: DateTime<Utc>,
    preferences: &PrayerPreferences,
    filter: Option<&PrayerToggles>,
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

    // Enumerate the civil dates at the resolved location, not in UTC: a
    // negative-offset override after UTC midnight is still on the previous
    // local day, whose Isha is ahead. The calculated instants stay UTC.
    let timestamp = jiff::Timestamp::from_second(now.timestamp())
        .expect("chrono instants are representable as jiff timestamps");
    let today_naive = crate::commands::date_in_zone(timestamp, &loc.timezone)?;
    let tomorrow_naive = today_naive + chrono::Duration::days(1);
    let rule = preferences.high_latitude_rule;

    let today_times =
        rafiq_core::prayer::calculate_prayer_times_with_rule(today_naive, coords, method, rule)?;
    let tomorrow_times =
        rafiq_core::prayer::calculate_prayer_times_with_rule(tomorrow_naive, coords, method, rule)?;

    let enabled = |prayer: Prayer| match filter {
        None => true,
        Some(toggles) => toggles.get(prayer),
    };

    Ok(next_prayer_including_tomorrow_where(
        &today_times,
        &tomorrow_times,
        now,
        &enabled,
    ))
}

/// Display target for `get_next_prayer`, the tray, and Today: the next prayer
/// regardless of which prayer switches are on.
pub fn compute_next_prayer(
    conn: &rusqlite::Connection,
    now: DateTime<Utc>,
) -> Result<Option<(String, DateTime<Utc>)>, String> {
    let preferences = load_prayer_preferences(conn)?;
    compute_next_with(conn, now, &preferences, None)
}

/// Reminder target for the scheduler: only prayers whose switch is on.
pub fn compute_next_reminder(
    conn: &rusqlite::Connection,
    now: DateTime<Utc>,
) -> Result<Option<(String, DateTime<Utc>)>, String> {
    let preferences = load_prayer_preferences(conn)?;
    compute_next_with(conn, now, &preferences, Some(&preferences.prayers))
}

/// Channels a firing prayer is allowed to use. The in-app prompt follows the
/// per-prayer switch only; the global toggles are masters over their channel.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FireChannels {
    pub prompt: bool,
    pub notification: bool,
    pub adhan: bool,
}

/// Whether the per-prayer switch allows this prayer to fire at all.
pub fn prayer_enabled(preferences: &PrayerPreferences, prayer_name: &str) -> bool {
    match Prayer::parse(prayer_name) {
        Some(prayer) => preferences.prayers.get(prayer),
        // Unknown names are not user-switchable; do not silently suppress them.
        None => true,
    }
}

/// Pure fire guard shared by production and tests (FR-1, FR-2, FR-10, FR-11).
pub fn fire_channels(
    preferences: &PrayerPreferences,
    prayer_name: &str,
    notification_enabled: bool,
    adhan_enabled: bool,
) -> FireChannels {
    let prompt = prayer_enabled(preferences, prayer_name);
    FireChannels {
        prompt,
        notification: prompt && notification_enabled,
        adhan: prompt && adhan_enabled,
    }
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
                        // Short-lived lock on the DB — compute_next_reminder reads settings.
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
                        match compute_next_reminder(&conn, core.anchor(now)) {
                            Ok(v) => v,
                            Err(e) => {
                                eprintln!("[scheduler] compute_next_reminder failed: {e}");
                                if !wait_for_reschedule(&rx, RETRY_WAIT) {
                                    break;
                                }
                                continue;
                            }
                        }
                    };

                    match next {
                        Some((prayer, instant)) => core.set_target(prayer, instant),
                        // No location configured or every prayer switch is off.
                        // One idle wait per minute (never a tight loop); a
                        // settings change wakes the channel and recomputes.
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
    // Re-read the per-prayer switch and both channel masters under a fresh
    // lock. A schedule-then-disable race must end here, before any signal.
    let (channels, timezone) = {
        let state = app.state::<crate::commands::AppState>();
        let conn = match state.conn.lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        let preferences = load_prayer_preferences(&conn).unwrap_or_default();
        let channels = fire_channels(
            &preferences,
            prayer_name,
            read_toggle(&conn, "notification_enabled"),
            read_toggle(&conn, "adhan_enabled"),
        );
        let timezone = crate::commands::resolve_stored_location(&conn)
            .ok()
            .flatten()
            .map(|loc| loc.timezone)
            .unwrap_or_else(|| "UTC".to_string());
        (channels, timezone)
    };

    if !channels.prompt {
        // The prayer was switched off after this target was computed.
        return;
    }

    let title = format!("Time for {}", capitalize(prayer_name));
    let body = notification_body(prayer_name, instant, &timezone);

    if channels.notification {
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

    // In-app prayer-time prompt: emitted for every enabled prayer, independent
    // of the notification/adhan masters — PrayerPrompt listens for
    // "prayer-fired" and offers the one-tap "Prayed" action on any screen.
    if let Err(e) = app.emit("prayer-fired", payload.clone()) {
        eprintln!("[scheduler] emit prayer-fired failed: {e}");
    }

    if channels.adhan {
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

    // ── Preferences, reminder/display split, and the fire guard ─────────────

    use crate::commands::test_support::{
        conn, store_city, store_manual_location, store_preferences,
    };
    use rafiq_core::prayer::{
        calculate_prayer_times_with_rule, CalculationMethod, Coordinates, HighLatitudeRule,
        PrayerPreferences, TimezonePreference,
    };

    fn all_off() -> PrayerToggles {
        PrayerToggles {
            fajr: false,
            dhuhr: false,
            asr: false,
            maghrib: false,
            isha: false,
        }
    }

    #[test]
    fn reminder_skips_a_disabled_prayer_but_display_keeps_it() {
        let conn = conn("sched-reminder-disabled");
        store_city(&conn, "Accra", "Africa/Accra");
        let now = dt("2026-01-01T00:00:00Z");

        assert_eq!(
            compute_next_prayer(&conn, now).unwrap().unwrap().0,
            "fajr",
            "display target is unfiltered"
        );

        store_preferences(
            &conn,
            &PrayerPreferences {
                prayers: PrayerToggles {
                    fajr: false,
                    ..Default::default()
                },
                ..Default::default()
            },
        );

        assert_eq!(
            compute_next_prayer(&conn, now).unwrap().unwrap().0,
            "fajr",
            "display target still shows Fajr"
        );
        let reminder = compute_next_reminder(&conn, now).unwrap().unwrap();
        assert_eq!(reminder.0, "dhuhr", "reminder skips disabled Fajr");
    }

    #[test]
    fn all_prayers_off_yield_no_reminder_and_re_enabling_resumes() {
        let conn = conn("sched-reminder-all-off");
        store_city(&conn, "Accra", "Africa/Accra");
        let now = dt("2026-01-01T00:00:00Z");

        store_preferences(
            &conn,
            &PrayerPreferences {
                prayers: all_off(),
                ..Default::default()
            },
        );
        assert!(compute_next_reminder(&conn, now).unwrap().is_none());
        // Display still has a target while reminders are off.
        assert_eq!(compute_next_prayer(&conn, now).unwrap().unwrap().0, "fajr");

        store_preferences(&conn, &PrayerPreferences::default());
        assert_eq!(
            compute_next_reminder(&conn, now).unwrap().unwrap().0,
            "fajr"
        );
    }

    #[test]
    fn fire_guard_blocks_a_disabled_prayer_and_allows_an_enabled_one() {
        let preferences = PrayerPreferences {
            prayers: PrayerToggles {
                fajr: false,
                ..Default::default()
            },
            ..Default::default()
        };

        assert!(!prayer_enabled(&preferences, "fajr"));
        assert!(prayer_enabled(&preferences, "dhuhr"));
        assert!(!fire_channels(&preferences, "fajr", true, true).prompt);

        let enabled = fire_channels(&preferences, "dhuhr", true, true);
        assert!(enabled.prompt);
        assert!(enabled.notification);
        assert!(enabled.adhan);
    }

    #[test]
    fn global_masters_do_not_change_the_prompt_or_display_target() {
        let conn = conn("sched-global-masters");
        store_city(&conn, "Accra", "Africa/Accra");
        let now = dt("2026-01-01T00:00:00Z");
        let before = compute_next_prayer(&conn, now).unwrap();

        let preferences = PrayerPreferences::default();
        for (notification, adhan) in [(false, false), (true, false), (false, true), (true, true)] {
            let channels = fire_channels(&preferences, "dhuhr", notification, adhan);
            assert!(
                channels.prompt,
                "enabled prayer prompt is master-independent"
            );
            assert_eq!(channels.notification, notification);
            assert_eq!(channels.adhan, adhan);
        }

        rafiq_core::storage::SettingsRepo::new(&conn)
            .set("notification_enabled", "0")
            .unwrap();
        rafiq_core::storage::SettingsRepo::new(&conn)
            .set("adhan_enabled", "0")
            .unwrap();
        assert_eq!(compute_next_prayer(&conn, now).unwrap(), before);
    }

    #[test]
    fn notification_body_uses_timezone_override() {
        let conn = conn("sched-override-body");
        store_city(&conn, "Accra", "Africa/Accra");
        store_preferences(
            &conn,
            &PrayerPreferences {
                timezone: TimezonePreference::Fixed {
                    zone: "Pacific/Kiritimati".to_string(),
                },
                ..Default::default()
            },
        );

        let resolved = crate::commands::resolve_stored_location(&conn)
            .unwrap()
            .unwrap();
        let body = notification_body("dhuhr", dt("2026-01-01T22:00:00Z"), &resolved.timezone);
        assert_eq!(body, "Dhuhr prayer time — 12:00 (Pacific/Kiritimati)");
    }

    #[test]
    fn scheduler_enumerates_dates_in_the_effective_timezone_after_utc_midnight() {
        let conn = conn("sched-negative-offset-dates");
        store_manual_location(&conn, 47.6062, -122.3321);
        store_preferences(
            &conn,
            &PrayerPreferences {
                timezone: TimezonePreference::Fixed {
                    zone: "America/Los_Angeles".to_string(),
                },
                ..Default::default()
            },
        );

        let coordinates = Coordinates {
            latitude: 47.6062,
            longitude: -122.3321,
        };
        let date = chrono::NaiveDate::from_ymd_opt(2026, 12, 2).unwrap();
        let times = calculate_prayer_times_with_rule(
            date,
            coordinates,
            CalculationMethod::MuslimWorldLeague,
            HighLatitudeRule::default(),
        )
        .unwrap();
        let isha = dt(&times.isha);
        // One minute after Maghrib in Seattle is already 3 December in UTC,
        // while the effective local date is still 2 December.
        let now = dt(&times.maghrib) + chrono::Duration::minutes(1);

        assert_eq!(
            now.date_naive(),
            chrono::NaiveDate::from_ymd_opt(2026, 12, 3).unwrap()
        );
        assert_eq!(
            crate::commands::date_in_zone(
                jiff::Timestamp::from_second(now.timestamp()).unwrap(),
                "America/Los_Angeles"
            )
            .unwrap(),
            date
        );

        // Both targets must pick the remaining prayer of the local day, not
        // tomorrow's Fajr.
        assert_eq!(
            compute_next_prayer(&conn, now).unwrap(),
            Some(("isha".to_string(), isha))
        );
        assert_eq!(
            compute_next_reminder(&conn, now).unwrap(),
            Some(("isha".to_string(), isha))
        );

        // A disabled Isha skips the reminder to the next enabled prayer (local
        // tomorrow's Fajr) without changing the display target.
        store_preferences(
            &conn,
            &PrayerPreferences {
                prayers: PrayerToggles {
                    isha: false,
                    ..Default::default()
                },
                timezone: TimezonePreference::Fixed {
                    zone: "America/Los_Angeles".to_string(),
                },
                ..Default::default()
            },
        );
        let tomorrow = calculate_prayer_times_with_rule(
            date.succ_opt().unwrap(),
            coordinates,
            CalculationMethod::MuslimWorldLeague,
            HighLatitudeRule::default(),
        )
        .unwrap();
        assert_eq!(
            compute_next_prayer(&conn, now).unwrap(),
            Some(("isha".to_string(), isha))
        );
        assert_eq!(
            compute_next_reminder(&conn, now).unwrap(),
            Some(("fajr".to_string(), dt(&tomorrow.fajr)))
        );
    }

    #[test]
    fn scheduler_calculations_use_the_persisted_high_latitude_rule() {
        let conn = conn("sched-high-latitude-rule");
        store_manual_location(&conn, 69.6492, 18.9553);
        let coordinates = Coordinates {
            latitude: 69.6492,
            longitude: 18.9553,
        };
        let date = chrono::NaiveDate::from_ymd_opt(2024, 6, 21).unwrap();
        let seventh = calculate_prayer_times_with_rule(
            date,
            coordinates,
            CalculationMethod::MuslimWorldLeague,
            HighLatitudeRule::SeventhOfTheNight,
        )
        .unwrap();
        let fajr = dt(&seventh.fajr);
        let now = fajr - chrono::Duration::seconds(1);

        store_preferences(
            &conn,
            &PrayerPreferences {
                high_latitude_rule: HighLatitudeRule::SeventhOfTheNight,
                ..Default::default()
            },
        );

        assert_eq!(
            compute_next_reminder(&conn, now).unwrap(),
            Some(("fajr".to_string(), fajr))
        );
        assert_eq!(
            compute_next_prayer(&conn, now).unwrap(),
            Some(("fajr".to_string(), fajr))
        );
    }
}
