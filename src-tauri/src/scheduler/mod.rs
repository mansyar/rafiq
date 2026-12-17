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

/// Settings key for the pre-prayer reminder lead, in minutes (FR-1).
pub const REMINDER_LEAD_MINUTES_KEY: &str = "reminder_lead_minutes";

/// Largest lead the scheduler honours; larger stored values clamp to this.
pub const MAX_REMINDER_LEAD_MINUTES: i64 = 60;

/// Parses the persisted lead: absent, zero, negative, or unparseable is off
/// (`0`); `1..=60` is the lead; anything larger clamps to 60 (FR-1).
pub fn parse_reminder_lead_minutes(raw: Option<&str>) -> i64 {
    let Some(raw) = raw else { return 0 };
    match raw.trim().parse::<i64>() {
        Ok(value) if value > MAX_REMINDER_LEAD_MINUTES => MAX_REMINDER_LEAD_MINUTES,
        Ok(value) if value > 0 => value,
        _ => 0,
    }
}

/// Reads the persisted reminder lead in minutes (0 = off).
pub fn read_reminder_lead_minutes(conn: &rusqlite::Connection) -> i64 {
    parse_reminder_lead_minutes(
        crate::commands::get_setting_impl(conn, REMINDER_LEAD_MINUTES_KEY)
            .ok()
            .flatten()
            .as_deref(),
    )
}

/// Settings key for the persisted reminder watermark: the latest prayer
/// instant whose pre-prayer reminder was already handled, as an RFC3339 UTC
/// timestamp in the existing `settings` table (no schema change).
pub const REMINDER_REMINDED_THROUGH_KEY: &str = "reminder_reminded_through";

/// Loads the persisted reminder watermark. A missing row yields `None`; an
/// empty or unparseable value is logged and treated as absent (the row is
/// left in place) so a corrupt setting never stops the scheduler (FR-2).
pub fn load_reminded_through(conn: &rusqlite::Connection) -> Option<DateTime<Utc>> {
    let repo = rafiq_core::storage::SettingsRepo::new(conn);
    match repo.get(REMINDER_REMINDED_THROUGH_KEY) {
        Ok(Some(raw)) => {
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                eprintln!("[scheduler] ignoring empty persisted reminder watermark");
                return None;
            }
            match parse(trimmed) {
                Some(instant) => Some(instant),
                None => {
                    eprintln!(
                        "[scheduler] ignoring unparseable persisted reminder watermark: {raw}"
                    );
                    None
                }
            }
        }
        Ok(None) => None,
        Err(e) => {
            eprintln!("[scheduler] could not read persisted reminder watermark: {e}");
            None
        }
    }
}

/// Persists `instant` as the reminder watermark, monotonically: a later
/// stored value is never lowered by an older advance (FR-1). An unparseable
/// stored value counts as absent and is replaced by the new advance.
pub fn persist_reminded_through(
    conn: &rusqlite::Connection,
    instant: DateTime<Utc>,
) -> Result<(), rusqlite::Error> {
    let repo = rafiq_core::storage::SettingsRepo::new(conn);
    if let Some(raw) = repo.get(REMINDER_REMINDED_THROUGH_KEY)? {
        match parse(raw.trim()) {
            Some(existing) if existing >= instant => return Ok(()),
            Some(_) => {}
            None => {
                eprintln!("[scheduler] replacing unparseable persisted reminder watermark: {raw}");
            }
        }
    }
    repo.set(
        REMINDER_REMINDED_THROUGH_KEY,
        &instant.to_rfc3339_opts(chrono::SecondsFormat::AutoSi, true),
    )
}

/// Loads the persisted watermark for scheduler startup from the shared DB
/// connection (`AppState.conn`). A lock failure is logged and yields no
/// watermark, exactly as the inline startup load behaved: the scheduler
/// still starts unseeded.
fn load_startup_watermark(conn: &Mutex<rusqlite::Connection>) -> Option<DateTime<Utc>> {
    match conn.lock() {
        Ok(conn) => load_reminded_through(&conn),
        Err(e) => {
            eprintln!("[scheduler] could not lock DB at startup: {e}");
            None
        }
    }
}

/// Persists a watermark advance through the shared DB connection
/// (`AppState.conn`), mapping lock and storage errors to the `String` the
/// production tick closure propagates — unchanged from the inline closure.
fn persist_watermark(
    conn: &Mutex<rusqlite::Connection>,
    instant: DateTime<Utc>,
) -> Result<(), String> {
    let conn = conn.lock().map_err(|e| format!("could not lock DB: {e}"))?;
    persist_reminded_through(&conn, instant).map_err(|e| e.to_string())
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

/// Which firing of a prayer instant a retained scheduler target represents.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Stage {
    /// The pre-prayer reminder, `lead_minutes` before the prayer instant.
    Reminder { lead_minutes: i64 },
    /// The prayer itself at its instant.
    Prayer,
}

/// One retained scheduler target: a single stage of a single prayer instant.
#[derive(Debug, Clone, PartialEq, Eq)]
struct ScheduledTarget {
    prayer: String,
    instant: DateTime<Utc>,
    stage: Stage,
}

impl ScheduledTarget {
    /// When this stage fires: the lead before the instant, or the instant.
    fn scheduled(&self) -> DateTime<Utc> {
        match self.stage {
            Stage::Reminder { lead_minutes } => {
                self.instant - chrono::Duration::minutes(lead_minutes)
            }
            Stage::Prayer => self.instant,
        }
    }

    /// Tie-break rank for simultaneous events: the prayer itself wins over a
    /// reminder due at the same instant, so one instant never double-fires.
    fn tie_rank(&self) -> u8 {
        match self.stage {
            Stage::Prayer => 0,
            Stage::Reminder { .. } => 1,
        }
    }
}

/// Picks the earliest upcoming event (reminder or prayer) at or after `now`
/// among the enabled upcoming prayers (FR-2, FR-3). Pure: the caller supplies
/// the lookahead list and the reminder watermark (`reminded_through` is the
/// latest prayer instant whose reminder already fired). A reminder whose
/// instant is at or before `now` is stale and never offered — its prayer
/// stage still is. When the lead exceeds the gap to the previous prayer, the
/// next prayer's reminder can precede the previous prayer's instant; the
/// global earliest event wins.
fn select_next_target(
    now: DateTime<Utc>,
    upcoming: &[(String, DateTime<Utc>)],
    lead_minutes: i64,
    reminded_through: Option<DateTime<Utc>>,
) -> Option<ScheduledTarget> {
    let mut best: Option<ScheduledTarget> = None;
    let mut consider = |candidate: ScheduledTarget| {
        if candidate.scheduled() <= now {
            return;
        }
        let replace = match &best {
            None => true,
            Some(current) => {
                (candidate.scheduled(), candidate.tie_rank())
                    < (current.scheduled(), current.tie_rank())
            }
        };
        if replace {
            best = Some(candidate);
        }
    };

    for (prayer, instant) in upcoming {
        if lead_minutes > 0 && reminded_through.is_none_or(|through| *instant > through) {
            consider(ScheduledTarget {
                prayer: prayer.clone(),
                instant: *instant,
                stage: Stage::Reminder { lead_minutes },
            });
        }
        consider(ScheduledTarget {
            prayer: prayer.clone(),
            instant: *instant,
            stage: Stage::Prayer,
        });
    }
    best
}

/// How many upcoming enabled prayers the scheduler looks ahead over when it
/// picks the next event, so a lead larger than a prayer gap resolves
/// earliest-first (FR-3).
const UPCOMING_LOOKAHEAD: usize = 6;

/// Computes the next scheduler target (reminder or prayer stage) for the
/// persisted location/method/rule/lead, restricted to enabled prayers.
/// `reminded_through` is the core's reminder watermark: prayer instants at or
/// before it never receive a second reminder, even after a lead change.
fn compute_next_scheduled_target(
    conn: &rusqlite::Connection,
    now: DateTime<Utc>,
    reminded_through: Option<DateTime<Utc>>,
) -> Result<Option<ScheduledTarget>, String> {
    let preferences = load_prayer_preferences(conn)?;
    let lead_minutes = read_reminder_lead_minutes(conn);

    let mut upcoming: Vec<(String, DateTime<Utc>)> = Vec::new();
    let mut cursor = now;
    for _ in 0..UPCOMING_LOOKAHEAD {
        match compute_next_with(conn, cursor, &preferences, Some(&preferences.prayers))? {
            Some((prayer, instant)) if instant > cursor => {
                cursor = instant;
                upcoming.push((prayer, instant));
            }
            _ => break,
        }
    }

    Ok(select_next_target(
        now,
        &upcoming,
        lead_minutes,
        reminded_through,
    ))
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
    /// Fire the prayer at its instant (prompt/notification/adhan channels).
    Fire {
        prayer: String,
        instant: DateTime<Utc>,
    },
    /// Fire the pre-prayer reminder notification for this prayer and instant.
    FireReminder {
        prayer: String,
        instant: DateTime<Utc>,
        lead_minutes: i64,
    },
    /// A retained reminder landed past its tolerance and was dropped stale;
    /// the watermark already advanced to `instant`. The production tick
    /// persists that advance best-effort and degrades this to [`Tick::Skip`].
    DropStaleReminder { instant: DateTime<Utc> },
    /// The retained target is stale or already handled: drop it silently.
    Skip,
}

/// How long after its due instant a retained reminder target may still fire.
/// The loop wakes on an exact final wait, so a tick landing within one
/// heartbeat (the 30-second cap) after the due instant is the normal firing
/// path; a resume later than that is a missed reminder and is skipped, never
/// fired late (FR-3).
const REMINDER_TICK_TOLERANCE: Duration = Duration::from_secs(30);

/// Shared state transitions for the production loop and its tests.
///
/// The target is retained between ticks so a heartbeat only compares instants;
/// SQLite and prayer-time calculation stay on the `NeedTarget` path.
#[derive(Default)]
struct SchedulerCore {
    target: Option<ScheduledTarget>,
    state: ReconcileState,
    /// Reminder watermark: the latest prayer instant whose reminder already
    /// fired (or was dropped as stale while retained). Instants at or before
    /// it never receive another reminder, even if the lead later changes to
    /// a still-future reminder time for the same instant (FR-3).
    reminded_through: Option<DateTime<Utc>>,
}

impl SchedulerCore {
    #[cfg(test)]
    fn set_target(&mut self, prayer: String, instant: DateTime<Utc>) {
        self.target = Some(ScheduledTarget {
            prayer,
            instant,
            stage: Stage::Prayer,
        });
    }

    fn set_scheduled_target(&mut self, target: ScheduledTarget) {
        self.target = Some(target);
    }

    fn clear_target(&mut self) {
        self.target = None;
    }

    /// A core seeded with the persisted watermark, as loaded at startup.
    fn with_reminded_through(reminded_through: Option<DateTime<Utc>>) -> Self {
        Self {
            reminded_through,
            ..Default::default()
        }
    }

    fn reminded_through(&self) -> Option<DateTime<Utc>> {
        self.reminded_through
    }

    fn mark_reminded(&mut self, instant: DateTime<Utc>) {
        self.reminded_through = Some(match self.reminded_through {
            Some(through) if through > instant => through,
            _ => instant,
        });
    }

    /// Instant to compute the next target from: never behind the last fire, so
    /// a backward clock cannot re-enter an already handled prayer.
    fn anchor(&self, now: DateTime<Utc>) -> DateTime<Utc> {
        self.state.anchor(now)
    }

    /// Decide what the loop should do now. Pure: no clock, I/O, or SQLite.
    ///
    /// The reminder stage deliberately does not reuse the prayer's 10-minute
    /// grace: a reminder retained target fires only within
    /// [`REMINDER_TICK_TOLERANCE`] of its due instant; later it is dropped as
    /// stale (and watermarked, so a lead change cannot resurrect it) while
    /// the at-time prayer still fires through the unchanged reconcile path.
    fn on_tick(&mut self, now: DateTime<Utc>) -> Tick {
        let Some(target) = self.target.clone() else {
            return Tick::NeedTarget;
        };
        match target.stage {
            Stage::Prayer => match self.state.decide(now, target.instant) {
                Reconcile::Wait(wait) => Tick::Wait(wait),
                Reconcile::Fire => {
                    self.target = None;
                    Tick::Fire {
                        prayer: target.prayer,
                        instant: target.instant,
                    }
                }
                Reconcile::Skip => {
                    self.target = None;
                    Tick::Skip
                }
            },
            Stage::Reminder { lead_minutes } => {
                let already_reminded = self
                    .reminded_through
                    .is_some_and(|through| target.instant <= through);
                if already_reminded {
                    self.target = None;
                    return Tick::Skip;
                }
                let scheduled = target.scheduled();
                if now < scheduled {
                    // The reconcile decide is pure in this branch: it only
                    // caps the remaining wait to the heartbeat.
                    return match self.state.decide(now, scheduled) {
                        Reconcile::Wait(wait) => Tick::Wait(wait),
                        Reconcile::Fire | Reconcile::Skip => {
                            // Drop the stale target; retaining it would
                            // re-tick the same Skip forever with no sleep.
                            self.target = None;
                            Tick::Skip
                        }
                    };
                }
                self.target = None;
                let age = now - scheduled;
                if age
                    <= chrono::Duration::from_std(REMINDER_TICK_TOLERANCE)
                        .expect("a 30-second tolerance is representable")
                {
                    self.mark_reminded(target.instant);
                    Tick::FireReminder {
                        prayer: target.prayer,
                        instant: target.instant,
                        lead_minutes,
                    }
                } else {
                    self.mark_reminded(target.instant);
                    Tick::DropStaleReminder {
                        instant: target.instant,
                    }
                }
            }
        }
    }

    /// Production tick: [`SchedulerCore::on_tick`] plus durable watermark
    /// persistence. A due reminder is only returned as
    /// [`Tick::FireReminder`] after `persist` succeeds, so the notification
    /// can never show ahead of its durable record (FR-3). On failure the
    /// error is logged and the tick degrades to [`Tick::Skip`]: no
    /// notification fires, the in-memory watermark `on_tick` already
    /// advanced is retained so the instant is not re-offered, and the loop
    /// carries on without a retry burst (FR-4). A stale drop
    /// ([`Tick::DropStaleReminder`]) likewise attempts one persist,
    /// logs-and-continues on failure with the in-memory guard retained, and
    /// never notifies (FR-5). `persist` is invoked at most once per tick,
    /// only when the watermark advanced.
    fn on_tick_with_persistence<E, F>(&mut self, now: DateTime<Utc>, persist: F) -> Tick
    where
        E: std::fmt::Display,
        F: FnOnce(DateTime<Utc>) -> Result<(), E>,
    {
        match self.on_tick(now) {
            tick @ Tick::FireReminder { instant, .. } => match persist(instant) {
                Ok(()) => tick,
                Err(e) => {
                    eprintln!(
                        "[scheduler] failed to persist reminder watermark {instant}: {e}; skipping reminder"
                    );
                    Tick::Skip
                }
            },
            Tick::DropStaleReminder { instant } => {
                if let Err(e) = persist(instant) {
                    eprintln!(
                        "[scheduler] failed to persist reminder watermark {instant} on stale drop: {e}"
                    );
                }
                Tick::Skip
            }
            other => other,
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
        // Seed the watermark from SQLite so a restart (even followed by a
        // shortened lead) cannot re-remind an already handled instant.
        let loaded_watermark = {
            let state = app.state::<crate::commands::AppState>();
            load_startup_watermark(&state.conn)
        };
        let mut core = SchedulerCore::with_reminded_through(loaded_watermark);
        loop {
            let now = Utc::now();
            // A due reminder only reaches `fire_reminder` after its watermark
            // advance is persisted; a persistence failure degrades the tick
            // to `Skip` inside `on_tick_with_persistence`.
            match core.on_tick_with_persistence(now, |instant| -> Result<(), String> {
                let state = app.state::<crate::commands::AppState>();
                persist_watermark(&state.conn, instant)
            }) {
                Tick::NeedTarget => {
                    let next = {
                        // Short-lived lock on the DB — the compute reads settings.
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
                        match compute_next_scheduled_target(
                            &conn,
                            core.anchor(now),
                            core.reminded_through(),
                        ) {
                            Ok(v) => v,
                            Err(e) => {
                                eprintln!("[scheduler] compute_next_target failed: {e}");
                                if !wait_for_reschedule(&rx, RETRY_WAIT) {
                                    break;
                                }
                                continue;
                            }
                        }
                    };

                    match next {
                        Some(target) => core.set_scheduled_target(target),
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
                // Notification-only pre-prayer reminder (no prompt, no adhan);
                // its watermark advance is already persisted by the tick.
                Tick::FireReminder {
                    prayer,
                    instant,
                    lead_minutes,
                } => fire_reminder(&app, &prayer, instant, lead_minutes),
                // The production tick already persisted (or logged a failed
                // persist of) this stale drop and degraded it to `Skip`;
                // reaching this arm directly still means no notification.
                Tick::DropStaleReminder { .. } => {}
                // Stale target: no notification, adhan, or event.
                Tick::Skip => {}
            }
        }
    });
}

fn fire_prayer<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    prayer_name: &str,
    instant: DateTime<Utc>,
) {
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
        let timezone = stored_timezone(&conn);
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

/// The configured zone label for notification bodies, falling back to UTC
/// when no location is stored.
fn stored_timezone(conn: &rusqlite::Connection) -> String {
    crate::commands::resolve_stored_location(conn)
        .ok()
        .flatten()
        .map(|loc| loc.timezone)
        .unwrap_or_else(|| "UTC".to_string())
}

/// Fires the pre-prayer reminder: a desktop notification only — no in-app
/// prompt, no adhan — and independent of the `notification_enabled` master
/// (FR-2). The per-prayer switch is re-read under a fresh lock, so a prayer
/// disabled after the target was computed never sends a reminder.
fn fire_reminder<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    prayer_name: &str,
    instant: DateTime<Utc>,
    lead_minutes: i64,
) {
    let (enabled, timezone) = {
        let state = app.state::<crate::commands::AppState>();
        let conn = match state.conn.lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        let preferences = load_prayer_preferences(&conn).unwrap_or_default();
        (
            prayer_enabled(&preferences, prayer_name),
            stored_timezone(&conn),
        )
    };

    if !enabled {
        return;
    }

    let title = format!("{} coming up", capitalize(prayer_name));
    let body = reminder_body(prayer_name, instant, &timezone, lead_minutes);
    use tauri_plugin_notification::NotificationExt;
    let res = app.notification().builder().title(title).body(body).show();
    if let Err(e) = res {
        eprintln!("[scheduler] reminder notification failed: {e}");
    }
}

/// The prayer's wall-clock time and zone label for notification bodies. The
/// host zone is never consulted: an invalid or unknown zone falls back to UTC
/// (which is how `instant` is already expressed).
fn clock_and_zone(instant: DateTime<Utc>, timezone: &str) -> (String, String) {
    match jiff::tz::TimeZone::get(timezone) {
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
    }
}

/// Formats the at-time notification body as the prayer's wall-clock time in
/// `timezone` plus an explicit zone label.
fn notification_body(prayer_name: &str, instant: DateTime<Utc>, timezone: &str) -> String {
    let (clock, label) = clock_and_zone(instant, timezone);
    format!(
        "{} prayer time — {} ({})",
        capitalize(prayer_name),
        clock,
        label
    )
}

/// Formats the pre-prayer reminder body: `"<Prayer> in N minute(s) — HH:MM
/// (<zone>)"` in the same wall-clock/zone style as [`notification_body`].
fn reminder_body(
    prayer_name: &str,
    instant: DateTime<Utc>,
    timezone: &str,
    lead_minutes: i64,
) -> String {
    let (clock, label) = clock_and_zone(instant, timezone);
    let unit = if lead_minutes == 1 {
        "minute"
    } else {
        "minutes"
    };
    format!(
        "{} in {} {} — {} ({})",
        capitalize(prayer_name),
        lead_minutes,
        unit,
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

    // ── Pre-prayer reminder lead (FR-1, FR-2, FR-3) ─────────────────────────

    fn scheduled(prayer: &str, instant: &str, stage: Stage) -> ScheduledTarget {
        ScheduledTarget {
            prayer: prayer.to_string(),
            instant: dt(instant),
            stage,
        }
    }

    fn core_with_reminder(prayer: &str, instant: &str, lead_minutes: i64) -> SchedulerCore {
        let mut core = SchedulerCore::default();
        core.set_scheduled_target(scheduled(prayer, instant, Stage::Reminder { lead_minutes }));
        core
    }

    fn upcoming(pairs: &[(&str, &str)]) -> Vec<(String, DateTime<Utc>)> {
        pairs
            .iter()
            .map(|(prayer, instant)| (prayer.to_string(), dt(instant)))
            .collect()
    }

    #[test]
    fn reminder_lead_parsing_off_cases_and_clamp() {
        // FR-1: absent, zero, negative, and unparseable all mean off.
        assert_eq!(parse_reminder_lead_minutes(None), 0);
        assert_eq!(parse_reminder_lead_minutes(Some("")), 0);
        assert_eq!(parse_reminder_lead_minutes(Some("0")), 0);
        assert_eq!(parse_reminder_lead_minutes(Some("-5")), 0);
        assert_eq!(parse_reminder_lead_minutes(Some("abc")), 0);
        assert_eq!(parse_reminder_lead_minutes(Some("10.5")), 0);
        // Values in range pass through; anything above 60 clamps to 60.
        assert_eq!(parse_reminder_lead_minutes(Some("1")), 1);
        assert_eq!(parse_reminder_lead_minutes(Some(" 15 ")), 15);
        assert_eq!(parse_reminder_lead_minutes(Some("60")), 60);
        assert_eq!(parse_reminder_lead_minutes(Some("61")), 60);
        assert_eq!(parse_reminder_lead_minutes(Some("90")), 60);
    }

    #[test]
    fn reminder_body_matches_spec_pattern() {
        // AC-2: "<Prayer> in N minutes — HH:MM (<zone>)" in the existing
        // wall-clock/zone style; the at-time body above is unchanged.
        assert_eq!(
            reminder_body("dhuhr", dt("2026-08-20T06:00:00Z"), "Asia/Jakarta", 10),
            "Dhuhr in 10 minutes — 13:00 (Asia/Jakarta)"
        );
        assert_eq!(
            reminder_body("fajr", dt("2026-08-20T06:00:00Z"), "Mars/Olympus_Mons", 30),
            "Fajr in 30 minutes — 06:00 (UTC)"
        );
        assert_eq!(
            reminder_body("dhuhr", dt("2026-08-20T06:00:00Z"), "Asia/Jakarta", 1),
            "Dhuhr in 1 minute — 13:00 (Asia/Jakarta)"
        );
    }

    #[test]
    fn select_offers_reminder_stage_before_the_lead_window() {
        let list = upcoming(&[("dhuhr", "2026-12-01T12:00:00Z")]);
        assert_eq!(
            select_next_target(dt("2026-12-01T11:00:00Z"), &list, 10, None),
            Some(scheduled(
                "dhuhr",
                "2026-12-01T12:00:00Z",
                Stage::Reminder { lead_minutes: 10 }
            ))
        );
    }

    #[test]
    fn select_skips_a_stale_reminder_but_keeps_the_prayer() {
        // FR-3: inside the lead window the reminder instant has passed, so it
        // is never offered late; the at-time stage is the retained target.
        let list = upcoming(&[("dhuhr", "2026-12-01T12:00:00Z")]);
        assert_eq!(
            select_next_target(dt("2026-12-01T11:55:00Z"), &list, 10, None),
            Some(scheduled("dhuhr", "2026-12-01T12:00:00Z", Stage::Prayer))
        );
        // Lead off: only the prayer stage exists.
        assert_eq!(
            select_next_target(dt("2026-12-01T11:00:00Z"), &list, 0, None),
            Some(scheduled("dhuhr", "2026-12-01T12:00:00Z", Stage::Prayer))
        );
    }

    #[test]
    fn select_resolves_lead_larger_than_the_gap_earliest_first() {
        // Maghrib 12:00, Isha 12:10, lead 30: Isha's reminder (11:40) precedes
        // Maghrib's instant, so events must resolve in wall-clock order.
        let list = upcoming(&[
            ("maghrib", "2026-12-01T12:00:00Z"),
            ("isha", "2026-12-01T12:10:00Z"),
        ]);
        assert_eq!(
            select_next_target(dt("2026-12-01T11:00:00Z"), &list, 30, None),
            Some(scheduled(
                "maghrib",
                "2026-12-01T12:00:00Z",
                Stage::Reminder { lead_minutes: 30 }
            ))
        );
        // App starts after Maghrib's reminder instant but before Isha's: the
        // missed Maghrib reminder is stale, Isha's reminder is next.
        assert_eq!(
            select_next_target(dt("2026-12-01T11:35:00Z"), &list, 30, None),
            Some(scheduled(
                "isha",
                "2026-12-01T12:10:00Z",
                Stage::Reminder { lead_minutes: 30 }
            ))
        );
        // After Maghrib's reminder fired, the next fresh computation is
        // Isha's reminder, not Maghrib's instant.
        assert_eq!(
            select_next_target(
                dt("2026-12-01T11:30:00Z"),
                &list,
                30,
                Some(dt("2026-12-01T12:00:00Z"))
            ),
            Some(scheduled(
                "isha",
                "2026-12-01T12:10:00Z",
                Stage::Reminder { lead_minutes: 30 }
            ))
        );
    }

    #[test]
    fn select_prefers_the_prayer_on_an_exact_reminder_tie() {
        // Lead 10 with a 10-minute gap: Isha's reminder coincides with
        // Maghrib's instant. The prayer wins the tie and the coincident
        // reminder is then stale, so the instant never double-fires.
        let list = upcoming(&[
            ("maghrib", "2026-12-01T12:00:00Z"),
            ("isha", "2026-12-01T12:10:00Z"),
        ]);
        assert_eq!(
            select_next_target(
                dt("2026-12-01T11:00:00Z"),
                &list,
                10,
                Some(dt("2026-12-01T12:00:00Z")),
            ),
            Some(scheduled("maghrib", "2026-12-01T12:00:00Z", Stage::Prayer))
        );
    }

    #[test]
    fn select_never_reoffers_a_reminded_instant_after_a_lead_change() {
        // The reminder for 12:00 already fired; a shorter lead would put a
        // new reminder instant (11:55) in the future, but the watermark
        // suppresses it — the prayer stage follows instead.
        let list = upcoming(&[("dhuhr", "2026-12-01T12:00:00Z")]);
        assert_eq!(
            select_next_target(
                dt("2026-12-01T11:52:00Z"),
                &list,
                5,
                Some(dt("2026-12-01T12:00:00Z")),
            ),
            Some(scheduled("dhuhr", "2026-12-01T12:00:00Z", Stage::Prayer))
        );
    }

    #[test]
    fn reminder_target_waits_then_fires_exactly_once_at_due() {
        let mut core = core_with_reminder("dhuhr", "2026-12-01T12:00:00Z", 10);
        assert_eq!(
            core.on_tick(dt("2026-12-01T11:00:00Z")),
            Tick::Wait(MAX_WAIT)
        );
        assert_eq!(
            core.on_tick(dt("2026-12-01T11:49:40Z")),
            Tick::Wait(Duration::from_secs(20))
        );
        assert_eq!(
            core.on_tick(dt("2026-12-01T11:50:00Z")),
            Tick::FireReminder {
                prayer: "dhuhr".to_string(),
                instant: dt("2026-12-01T12:00:00Z"),
                lead_minutes: 10,
            }
        );
        assert_eq!(core.on_tick(dt("2026-12-01T11:50:00Z")), Tick::NeedTarget);
    }

    #[test]
    fn reminder_resumed_late_is_skipped_never_fired_late() {
        // A tick landing seconds after due is the normal firing path…
        let mut core = core_with_reminder("dhuhr", "2026-12-01T12:00:00Z", 10);
        assert_eq!(
            core.on_tick(dt("2026-12-01T11:50:10Z")),
            Tick::FireReminder {
                prayer: "dhuhr".to_string(),
                instant: dt("2026-12-01T12:00:00Z"),
                lead_minutes: 10,
            }
        );
        // …but a resume minutes after the reminder instant drops it stale;
        // the at-time stage is recomputed fresh and still fires at 12:00.
        let mut core = core_with_reminder("dhuhr", "2026-12-01T12:00:00Z", 10);
        assert_eq!(
            core.on_tick(dt("2026-12-01T11:55:00Z")),
            Tick::DropStaleReminder {
                instant: dt("2026-12-01T12:00:00Z"),
            }
        );
        assert_eq!(core.on_tick(dt("2026-12-01T11:55:00Z")), Tick::NeedTarget);
        core.set_target("dhuhr".to_string(), dt("2026-12-01T12:00:00Z"));
        assert_eq!(
            core.on_tick(dt("2026-12-01T11:55:00Z")),
            Tick::Wait(MAX_WAIT)
        );
        assert_eq!(
            core.on_tick(dt("2026-12-01T12:00:00Z")),
            fired("dhuhr", "2026-12-01T12:00:00Z")
        );
    }

    #[test]
    fn fired_reminder_does_not_refire_after_reschedule_and_lead_change() {
        let mut core = core_with_reminder("dhuhr", "2026-12-01T12:00:00Z", 10);
        assert_eq!(
            core.on_tick(dt("2026-12-01T11:50:00Z")),
            Tick::FireReminder {
                prayer: "dhuhr".to_string(),
                instant: dt("2026-12-01T12:00:00Z"),
                lead_minutes: 10,
            }
        );

        // A lead change reschedules: the loop drops any retained target and
        // recomputes with the watermark, so the fired instant's prayer stage
        // is next even though a 5-minute reminder (11:55) is still future.
        core.clear_target();
        let list = upcoming(&[("dhuhr", "2026-12-01T12:00:00Z")]);
        assert_eq!(
            select_next_target(
                dt("2026-12-01T11:52:00Z"),
                &list,
                5,
                core.reminded_through(),
            ),
            Some(scheduled("dhuhr", "2026-12-01T12:00:00Z", Stage::Prayer))
        );

        // Even if a stale reminder target is re-offered, the watermark drops it.
        core.set_scheduled_target(scheduled(
            "dhuhr",
            "2026-12-01T12:00:00Z",
            Stage::Reminder { lead_minutes: 5 },
        ));
        assert_eq!(core.on_tick(dt("2026-12-01T11:52:00Z")), Tick::Skip);
    }

    #[test]
    fn future_reminder_skipped_by_fired_watermark_clears_its_target() {
        // Fire the prayer once so the reconcile watermark holds 12:00.
        let mut core = core_with_target("dhuhr", "2026-12-01T12:00:00Z");
        assert_eq!(
            core.on_tick(dt("2026-12-01T12:00:00Z")),
            fired("dhuhr", "2026-12-01T12:00:00Z")
        );

        // Re-offer the same prayer's reminder (scheduled 11:50) before its
        // scheduled instant: decide() returns Skip (11:50 <= watermark), and
        // the target must be dropped so the next tick asks for a new target
        // instead of re-ticking the stale one forever.
        core.set_scheduled_target(scheduled(
            "dhuhr",
            "2026-12-01T12:00:00Z",
            Stage::Reminder { lead_minutes: 10 },
        ));
        assert_eq!(core.on_tick(dt("2026-12-01T11:00:00Z")), Tick::Skip);
        assert_eq!(core.on_tick(dt("2026-12-01T11:00:00Z")), Tick::NeedTarget);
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
    fn scheduled_target_applies_lead_clamp_gating_and_master_independence() {
        let conn = conn("sched-lead-target");
        store_city(&conn, "Accra", "Africa/Accra");
        let now = dt("2026-01-01T00:00:00Z");

        // Lead absent: the next stage is Fajr itself.
        let target = compute_next_scheduled_target(&conn, now, None)
            .unwrap()
            .unwrap();
        assert_eq!(target.prayer, "fajr");
        assert_eq!(target.stage, Stage::Prayer);

        // A stored lead above the cap clamps to 60 in the offered stage, and
        // the notification master being off does not suppress the reminder
        // stage (FR-2 independence).
        rafiq_core::storage::SettingsRepo::new(&conn)
            .set(super::REMINDER_LEAD_MINUTES_KEY, "90")
            .unwrap();
        rafiq_core::storage::SettingsRepo::new(&conn)
            .set("notification_enabled", "0")
            .unwrap();
        let target = compute_next_scheduled_target(&conn, now, None)
            .unwrap()
            .unwrap();
        assert_eq!(target.prayer, "fajr");
        assert_eq!(target.stage, Stage::Reminder { lead_minutes: 60 });

        // Per-prayer gating: with Fajr switched off, the reminder stage moves
        // to the next enabled prayer.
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
        let target = compute_next_scheduled_target(&conn, now, None)
            .unwrap()
            .unwrap();
        assert_eq!(target.prayer, "dhuhr");
        assert_eq!(target.stage, Stage::Reminder { lead_minutes: 60 });

        // Lead back to 0: only the prayer stage remains.
        rafiq_core::storage::SettingsRepo::new(&conn)
            .set(super::REMINDER_LEAD_MINUTES_KEY, "0")
            .unwrap();
        let target = compute_next_scheduled_target(&conn, now, None)
            .unwrap()
            .unwrap();
        assert_eq!(target.prayer, "dhuhr");
        assert_eq!(target.stage, Stage::Prayer);
        assert_eq!(read_reminder_lead_minutes(&conn), 0);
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

    // ── Fire-path glue and small branches (changed-line coverage) ──────────

    #[test]
    fn mark_reminded_never_moves_the_watermark_backward() {
        let mut core = SchedulerCore::default();
        core.mark_reminded(dt("2026-01-01T10:00:00Z"));
        core.mark_reminded(dt("2026-01-01T09:00:00Z"));
        assert_eq!(core.reminded_through(), Some(dt("2026-01-01T10:00:00Z")));
        core.mark_reminded(dt("2026-01-01T11:00:00Z"));
        assert_eq!(core.reminded_through(), Some(dt("2026-01-01T11:00:00Z")));
    }

    #[test]
    fn compute_next_scheduled_target_without_a_location_is_none() {
        let conn = conn("sched-no-location-target");
        let now = dt("2026-01-01T00:00:00Z");
        assert!(compute_next_scheduled_target(&conn, now, None)
            .unwrap()
            .is_none());
    }

    #[test]
    fn stored_timezone_falls_back_to_utc_without_a_location() {
        let conn = conn("sched-stored-timezone");
        assert_eq!(stored_timezone(&conn), "UTC");
        store_city(&conn, "Accra", "Africa/Accra");
        assert_eq!(stored_timezone(&conn), "Africa/Accra");
    }

    #[test]
    fn fire_paths_respect_the_per_prayer_switch_over_a_mock_app() {
        use tauri::test::{mock_builder, mock_context, noop_assets};

        let conn = conn("sched-fire-mock");
        store_city(&conn, "Accra", "Africa/Accra");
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
        let app = mock_builder()
            .plugin(tauri_plugin_notification::init())
            .manage(crate::commands::AppState {
                conn: std::sync::Mutex::new(conn),
                data_dir: crate::commands::test_support::test_dir("sched-fire-mock"),
            })
            .build(mock_context(noop_assets()))
            .expect("mock app builds");
        let handle = app.handle().clone();
        let instant = dt("2026-01-01T05:00:00Z");

        // Disabled prayer: both fire paths return before any signal.
        fire_reminder(&handle, "fajr", instant, 10);
        fire_prayer(&handle, "fajr", instant);

        // Enabled prayer: reminder and prayer signals are dispatched.
        fire_reminder(&handle, "dhuhr", instant, 10);
        fire_prayer(&handle, "dhuhr", instant);
    }

    // ── Persisted reminder watermark (FR-1, FR-2, FR-3, FR-6) ─────────────

    fn stored_watermark(conn: &rusqlite::Connection) -> Option<String> {
        rafiq_core::storage::SettingsRepo::new(conn)
            .get(REMINDER_REMINDED_THROUGH_KEY)
            .unwrap()
    }

    #[test]
    fn watermark_loads_valid_missing_malformed_and_empty_values() {
        let valid = dt("2026-12-01T12:00:00Z");
        let valid_conn = conn("sched-watermark-load-valid");
        rafiq_core::storage::SettingsRepo::new(&valid_conn)
            .set(REMINDER_REMINDED_THROUGH_KEY, "2026-12-01T12:00:00Z")
            .unwrap();
        assert_eq!(load_reminded_through(&valid_conn), Some(valid));
        assert_eq!(
            SchedulerCore::with_reminded_through(load_reminded_through(&valid_conn))
                .reminded_through(),
            Some(valid)
        );

        let missing_conn = conn("sched-watermark-load-missing");
        assert_eq!(load_reminded_through(&missing_conn), None);
        assert_eq!(
            SchedulerCore::with_reminded_through(None).reminded_through(),
            None
        );

        let malformed_conn = conn("sched-watermark-load-malformed");
        rafiq_core::storage::SettingsRepo::new(&malformed_conn)
            .set(REMINDER_REMINDED_THROUGH_KEY, "not-a-timestamp")
            .unwrap();
        assert_eq!(load_reminded_through(&malformed_conn), None);
        assert_eq!(
            stored_watermark(&malformed_conn).as_deref(),
            Some("not-a-timestamp"),
            "a malformed row is treated as absent, not deleted"
        );

        let empty_conn = conn("sched-watermark-load-empty");
        rafiq_core::storage::SettingsRepo::new(&empty_conn)
            .set(REMINDER_REMINDED_THROUGH_KEY, "")
            .unwrap();
        assert_eq!(load_reminded_through(&empty_conn), None);
    }

    #[test]
    fn due_reminder_persists_watermark_before_it_may_fire() {
        let conn = conn("sched-watermark-due");
        let instant = dt("2026-12-01T12:00:00Z");
        let mut core = core_with_reminder("dhuhr", "2026-12-01T12:00:00Z", 10);

        let tick = core.on_tick_with_persistence(dt("2026-12-01T11:50:00Z"), |advance| {
            persist_reminded_through(&conn, advance)
        });

        assert_eq!(
            tick,
            Tick::FireReminder {
                prayer: "dhuhr".to_string(),
                instant,
                lead_minutes: 10,
            }
        );
        assert_eq!(core.reminded_through(), Some(instant));
        let stored = stored_watermark(&conn).expect("watermark persisted on due fire");
        assert_eq!(parse(&stored), Some(instant));
        assert_eq!(load_reminded_through(&conn), Some(instant));
    }

    #[test]
    fn watermark_survives_restart_with_a_shortened_lead() {
        // Regression (AC-3): the reminder for 12:00 fires at 11:45 with a
        // 15-minute lead; after a restart at 11:50 the lead is shortened to
        // 5 minutes, whose 11:55 reminder instant is still future — the
        // persisted watermark must suppress a second reminder for 12:00.
        let conn = conn("sched-watermark-restart");
        let instant = dt("2026-12-01T12:00:00Z");
        let mut first = core_with_reminder("dhuhr", "2026-12-01T12:00:00Z", 15);
        assert_eq!(
            first.on_tick_with_persistence(dt("2026-12-01T11:45:00Z"), |advance| {
                persist_reminded_through(&conn, advance)
            }),
            Tick::FireReminder {
                prayer: "dhuhr".to_string(),
                instant,
                lead_minutes: 15,
            }
        );

        let fresh = SchedulerCore::with_reminded_through(load_reminded_through(&conn));
        assert_eq!(fresh.reminded_through(), Some(instant));
        let list = upcoming(&[("dhuhr", "2026-12-01T12:00:00Z")]);
        assert_eq!(
            select_next_target(
                dt("2026-12-01T11:50:00Z"),
                &list,
                5,
                fresh.reminded_through(),
            ),
            Some(scheduled("dhuhr", "2026-12-01T12:00:00Z", Stage::Prayer))
        );
    }

    #[test]
    fn watermark_persistence_is_monotonic() {
        let conn = conn("sched-watermark-monotonic");
        persist_reminded_through(&conn, dt("2026-12-01T12:00:00Z")).unwrap();
        assert_eq!(
            parse(&stored_watermark(&conn).unwrap()),
            Some(dt("2026-12-01T12:00:00Z"))
        );

        // An older advance never lowers the later stored value.
        persist_reminded_through(&conn, dt("2026-12-01T11:00:00Z")).unwrap();
        assert_eq!(
            parse(&stored_watermark(&conn).unwrap()),
            Some(dt("2026-12-01T12:00:00Z"))
        );

        persist_reminded_through(&conn, dt("2026-12-01T13:00:00Z")).unwrap();
        assert_eq!(
            parse(&stored_watermark(&conn).unwrap()),
            Some(dt("2026-12-01T13:00:00Z"))
        );

        // The in-memory guard agrees: an older in-memory advance over the
        // loaded later value keeps the later instant.
        let mut core = SchedulerCore::with_reminded_through(load_reminded_through(&conn));
        core.mark_reminded(dt("2026-12-01T11:00:00Z"));
        assert_eq!(core.reminded_through(), Some(dt("2026-12-01T13:00:00Z")));
    }

    // ── Stale-drop persistence and failure handling (FR-4, FR-5) ───────────

    #[test]
    fn stale_reminder_drop_persists_watermark() {
        let stale_conn = conn("sched-watermark-stale");
        let instant = dt("2026-12-01T12:00:00Z");
        // Due 11:50 (lead 10); a tick at 11:55 is past the 30s tolerance.
        let mut core = core_with_reminder("dhuhr", "2026-12-01T12:00:00Z", 10);
        let tick = core.on_tick_with_persistence(dt("2026-12-01T11:55:00Z"), |advance| {
            persist_reminded_through(&stale_conn, advance)
        });
        assert_eq!(tick, Tick::Skip, "no notification on a stale drop");
        assert_eq!(core.reminded_through(), Some(instant));
        assert_eq!(
            parse(&stored_watermark(&stale_conn).expect("stale drop persisted")),
            Some(instant)
        );
        assert_eq!(core.on_tick(dt("2026-12-01T11:55:00Z")), Tick::NeedTarget);

        // Retaining the maximum: a stale drop for 12:00 never lowers a later
        // persisted watermark.
        let later_conn = conn("sched-watermark-stale-max");
        persist_reminded_through(&later_conn, dt("2026-12-01T13:00:00Z")).unwrap();
        let mut core = core_with_reminder("dhuhr", "2026-12-01T12:00:00Z", 10);
        assert_eq!(
            core.on_tick_with_persistence(dt("2026-12-01T11:55:00Z"), |advance| {
                persist_reminded_through(&later_conn, advance)
            }),
            Tick::Skip
        );
        assert_eq!(
            parse(&stored_watermark(&later_conn).unwrap()),
            Some(dt("2026-12-01T13:00:00Z"))
        );
    }

    #[test]
    fn watermark_persistence_failure_skips_due_reminder_and_keeps_guard() {
        let instant = dt("2026-12-01T12:00:00Z");
        // Deterministic failing seam: a connection with no `settings` table,
        // so the real `persist_reminded_through` errors on every write.
        let broken = rusqlite::Connection::open_in_memory().unwrap();
        assert!(persist_reminded_through(&broken, instant).is_err());

        let mut core = core_with_reminder("dhuhr", "2026-12-01T12:00:00Z", 10);
        let tick = core.on_tick_with_persistence(dt("2026-12-01T11:50:00Z"), |advance| {
            persist_reminded_through(&broken, advance)
        });
        assert_eq!(
            tick,
            Tick::Skip,
            "failed persistence skips the notification"
        );
        assert_eq!(
            core.reminded_through(),
            Some(instant),
            "in-memory watermark stays advanced"
        );
        assert_eq!(
            core.on_tick(dt("2026-12-01T11:50:00Z")),
            Tick::NeedTarget,
            "target cleared: no re-fire and no tight loop"
        );
        // A later lead shortening cannot resurrect it as a fresh reminder.
        let list = upcoming(&[("dhuhr", "2026-12-01T12:00:00Z")]);
        assert_eq!(
            select_next_target(
                dt("2026-12-01T11:52:00Z"),
                &list,
                5,
                core.reminded_through(),
            ),
            Some(scheduled("dhuhr", "2026-12-01T12:00:00Z", Stage::Prayer))
        );

        // The same seam via a bare failing closure (no database at all).
        let mut core = core_with_reminder("dhuhr", "2026-12-01T12:00:00Z", 10);
        let tick = core.on_tick_with_persistence(dt("2026-12-01T11:50:00Z"), |_| {
            Err::<(), String>("storage unavailable".to_string())
        });
        assert_eq!(tick, Tick::Skip);
        assert_eq!(core.reminded_through(), Some(instant));
    }

    #[test]
    fn watermark_persistence_failure_on_stale_drop_keeps_guard_and_usable() {
        let instant = dt("2026-12-01T12:00:00Z");
        let broken = rusqlite::Connection::open_in_memory().unwrap();
        let mut core = core_with_reminder("dhuhr", "2026-12-01T12:00:00Z", 10);

        let tick = core.on_tick_with_persistence(dt("2026-12-01T11:55:00Z"), |advance| {
            persist_reminded_through(&broken, advance)
        });
        assert_eq!(tick, Tick::Skip, "stale drop never notifies");
        assert_eq!(core.reminded_through(), Some(instant));
        assert_eq!(core.on_tick(dt("2026-12-01T11:55:00Z")), Tick::NeedTarget);

        // The scheduler stays usable for later targets after the failure.
        core.set_target("asr".to_string(), dt("2026-12-01T15:00:00Z"));
        assert_eq!(
            core.on_tick(dt("2026-12-01T11:55:00Z")),
            Tick::Wait(MAX_WAIT)
        );
        assert_eq!(
            core.on_tick(dt("2026-12-01T15:00:00Z")),
            fired("asr", "2026-12-01T15:00:00Z")
        );
    }

    #[test]
    fn watermark_persist_replaces_malformed_stored_value_and_stays_monotonic() {
        let conn = conn("sched-watermark-malformed-replace");
        rafiq_core::storage::SettingsRepo::new(&conn)
            .set(REMINDER_REMINDED_THROUGH_KEY, "not-a-timestamp")
            .unwrap();

        // The malformed stored value is replaced, not retained.
        persist_reminded_through(&conn, dt("2026-12-01T12:00:00Z")).unwrap();
        assert_eq!(
            parse(&stored_watermark(&conn).unwrap()),
            Some(dt("2026-12-01T12:00:00Z"))
        );
        assert_eq!(
            load_reminded_through(&conn),
            Some(dt("2026-12-01T12:00:00Z"))
        );

        // Afterwards the replaced value is monotonic: an older advance does
        // not lower it, and a later advance is retained.
        persist_reminded_through(&conn, dt("2026-12-01T11:00:00Z")).unwrap();
        assert_eq!(
            parse(&stored_watermark(&conn).unwrap()),
            Some(dt("2026-12-01T12:00:00Z"))
        );
        persist_reminded_through(&conn, dt("2026-12-01T13:00:00Z")).unwrap();
        assert_eq!(
            parse(&stored_watermark(&conn).unwrap()),
            Some(dt("2026-12-01T13:00:00Z"))
        );
        assert_eq!(
            load_reminded_through(&conn),
            Some(dt("2026-12-01T13:00:00Z"))
        );
    }

    #[test]
    fn watermark_load_on_settings_less_connection_is_none_without_panic() {
        // Error branch of `load_reminded_through`: a connection with no
        // `settings` table fails the read; load yields `None` (scheduler
        // starts unseeded) instead of propagating or panicking.
        let broken = rusqlite::Connection::open_in_memory().unwrap();
        assert_eq!(load_reminded_through(&broken), None);
        assert_eq!(
            SchedulerCore::with_reminded_through(load_reminded_through(&broken)).reminded_through(),
            None
        );
    }

    #[test]
    fn watermark_locked_helpers_load_and_persist() {
        let locked = Mutex::new(conn("sched-watermark-locked-helpers"));
        let instant = dt("2026-12-01T12:00:00Z");

        assert_eq!(load_startup_watermark(&locked), None);
        assert_eq!(persist_watermark(&locked, instant), Ok(()));
        assert_eq!(load_startup_watermark(&locked), Some(instant));
        {
            let guard = locked.lock().unwrap();
            assert_eq!(
                parse(&stored_watermark(&guard).unwrap()),
                Some(instant),
                "persist helper upserts through the shared connection"
            );
        }

        // Monotonic through the helper too: an older advance does not lower
        // the stored value, a later one is retained.
        assert_eq!(
            persist_watermark(&locked, dt("2026-12-01T11:00:00Z")),
            Ok(())
        );
        assert_eq!(load_startup_watermark(&locked), Some(instant));
        assert_eq!(
            persist_watermark(&locked, dt("2026-12-01T13:00:00Z")),
            Ok(())
        );
        assert_eq!(
            load_startup_watermark(&locked),
            Some(dt("2026-12-01T13:00:00Z"))
        );

        // Storage errors surface as helper errors, not panics: a connection
        // with no `settings` table fails the persist.
        let broken = Mutex::new(rusqlite::Connection::open_in_memory().unwrap());
        assert!(persist_watermark(&broken, instant).is_err());
        assert_eq!(load_startup_watermark(&broken), None);
    }

    fn poisoned_watermark_conn(name: &str) -> Mutex<rusqlite::Connection> {
        let locked = Mutex::new(conn(name));
        let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            let _guard = locked.lock().unwrap();
            panic!("poison the watermark mutex for the test");
        }));
        assert!(result.is_err(), "the poisoning panic is caught");
        locked
    }

    #[test]
    fn watermark_locked_helpers_handle_poisoned_mutex() {
        let locked = poisoned_watermark_conn("sched-watermark-poisoned");

        // Startup load: poisoned lock logs and yields no watermark.
        assert_eq!(load_startup_watermark(&locked), None);

        // Persist: poisoned lock is the exact `could not lock DB: ` error the
        // production closure propagated before extraction.
        let err = persist_watermark(&locked, dt("2026-12-01T12:00:00Z")).unwrap_err();
        assert!(
            err.starts_with("could not lock DB: "),
            "persist error keeps the production lock message, got: {err}"
        );
        assert!(err.contains("poisoned"), "got: {err}");
    }
}
