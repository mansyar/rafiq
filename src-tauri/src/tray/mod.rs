//! Tray & background-presence support: pure formatting/policy logic plus the
//! OS tray runtime wiring. Pure functions are unit-tested here; the runtime
//! integration lives in [`runtime`].

pub mod runtime;

use chrono::{DateTime, FixedOffset, Utc};

/// Capitalized display name for a lowercase prayer key (e.g. "asr" → "Asr").
fn capitalize(s: &str) -> String {
    let mut chars = s.chars();
    match chars.next() {
        None => String::new(),
        Some(f) => f.to_uppercase().collect::<String>() + chars.as_str(),
    }
}

/// Format the disabled info-row text for the next upcoming prayer,
/// e.g. prefix="Next:", prayer="asr" → `"Next: Asr · 16:12"` rendered in the
/// supplied display `offset` (the resolved location's zone when available,
/// otherwise the device offset). FR-3 / AC-3.
pub fn countdown_row(
    prefix: &str,
    prayer: &str,
    instant: DateTime<Utc>,
    offset: FixedOffset,
) -> String {
    let local = instant.with_timezone(&offset);
    format!(
        "{} {} \u{b7} {}",
        prefix.trim_end(),
        capitalize(prayer),
        local.format("%H:%M")
    )
}

/// Fixed offset for an IANA zone at `instant` (FR-2 / AC-1).
///
/// The stored location's zone decides how the tray shows the next prayer, so a
/// Jakarta city on a Los Angeles host still reads Jakarta time. Unknown or
/// invalid zones fall back to UTC (offset 0) — the host zone is never used.
pub fn zone_offset_at(zone: &str, instant: DateTime<Utc>) -> FixedOffset {
    let utc = FixedOffset::east_opt(0).expect("zero offset is valid");
    let Ok(timestamp) = jiff::Timestamp::from_second(instant.timestamp()) else {
        return utc;
    };
    match jiff::tz::TimeZone::get(zone) {
        Ok(timezone) => {
            FixedOffset::east_opt(timezone.to_offset(timestamp).seconds()).unwrap_or(utc)
        }
        Err(_) => utc,
    }
}

/// Offset used for the tray row/tooltip given the stored-location lookup.
///
/// A resolved location uses its IANA zone, no location uses the device offset,
/// and a lookup error (an unresolvable stored location) uses explicit UTC —
/// never the host zone (FR-2 / FR-7).
fn tray_offset(
    resolved: Result<Option<rafiq_core::city::ResolvedLocation>, String>,
    device_offset: FixedOffset,
    instant: DateTime<Utc>,
) -> FixedOffset {
    match resolved {
        Ok(Some(location)) => zone_offset_at(&location.timezone, instant),
        Ok(None) => device_offset,
        Err(_) => zone_offset_at("UTC", instant),
    }
}

/// Localized strings handed over from the frontend i18n catalog (NFR-1).
#[derive(Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrayLabels {
    /// Countdown prefix, e.g. `"Next:"` / `"Berikutnya:"`.
    pub next_prefix: String,
    /// Placeholder shown before location/method setup completes.
    pub complete_setup: String,
    /// Menu action label for restoring the window.
    pub show: String,
    /// Menu action label for stopping the playing adhan (FR-4).
    pub stop_adhan: String,
    /// Menu action label for exiting the app.
    pub quit: String,
    /// Body of the one-time hide-to-tray explainer notification (FR-2).
    pub hint_body: String,
}

/// Identifies a clickable tray menu entry.
#[derive(Debug, PartialEq, Eq)]
pub enum TrayAction {
    Show,
    StopAdhan,
    Quit,
}

/// Tauri event emitted to the frontend when the tray "Stop adhan" item is
/// clicked (FR-4). Mirrors `ADHAN_STOP_EVENT` in `src/lib/adhan-playback.ts`.
pub const ADHAN_STOP_EVENT: &str = "adhan-stop-requested";

/// One row of the tray context menu (FR-3).
#[derive(Debug, PartialEq, Eq)]
pub enum TrayMenuItem {
    /// Disabled informational row (next-prayer countdown or placeholder).
    Info { text: String },
    /// Clickable action row.
    Action { action: TrayAction, text: String },
}

/// Build the ordered tray menu model: disabled info row, then Show, then
/// Stop adhan, then Quit. `None` renders the setup placeholder instead of a
/// countdown. The stop item is always present (FR-4: always-enabled is
/// acceptable; clicking it while idle is a safe no-op in the frontend).
pub fn build_tray_menu(
    labels: &TrayLabels,
    next: Option<(&str, DateTime<Utc>)>,
    offset: FixedOffset,
) -> Vec<TrayMenuItem> {
    let info = match next {
        Some((prayer, instant)) => TrayMenuItem::Info {
            text: countdown_row(&labels.next_prefix, prayer, instant, offset),
        },
        None => TrayMenuItem::Info {
            text: labels.complete_setup.clone(),
        },
    };
    vec![
        info,
        TrayMenuItem::Action {
            action: TrayAction::Show,
            text: labels.show.clone(),
        },
        TrayMenuItem::Action {
            action: TrayAction::StopAdhan,
            text: labels.stop_adhan.clone(),
        },
        TrayMenuItem::Action {
            action: TrayAction::Quit,
            text: labels.quit.clone(),
        },
    ]
}

/// Disabled info-row text and tooltip for the next prayer (FR-3 / FR-5).
///
/// The display offset is resolved at the **prayer instant**, not at "now":
/// when a DST transition falls between them, applying the current offset to
/// the prayer time renders it an hour wrong. `device_offset` is only used when
/// no location is configured, and without a next prayer no time is rendered.
pub fn tray_texts(
    labels: &TrayLabels,
    next: Option<(&str, DateTime<Utc>)>,
    resolved: Result<Option<rafiq_core::city::ResolvedLocation>, String>,
    device_offset: FixedOffset,
) -> (String, String) {
    match next {
        Some((prayer, instant)) => {
            let offset = tray_offset(resolved, device_offset, instant);
            let row = countdown_row(&labels.next_prefix, prayer, instant, offset);
            // Tooltip uses a plain space before the time (spec FR-5):
            // "Rafiq — Next: Asr 16:12".
            let short = format!(
                "{} {} {}",
                labels.next_prefix.trim_end(),
                capitalize(prayer),
                instant.with_timezone(&offset).format("%H:%M")
            );
            (row, format!("Rafiq — {short}"))
        }
        None => (labels.complete_setup.clone(), "Rafiq".to_string()),
    }
}

/// Settings key persisting whether the one-time hide-to-tray explainer has
/// been shown (FR-2 / AC-2). Value "1" once shown.
pub const TRAY_HINT_SHOWN_KEY: &str = "tray_hint_shown";

/// Decide whether the one-time hide-to-tray explainer notification should be
/// shown, based on the persisted setting value. Only an affirmative stored
/// value ("1"/"true"/"enabled") suppresses it — anything else (missing,
/// empty, falsy, corrupt) shows the hint exactly once more.
pub fn should_show_tray_hint(stored: Option<&str>) -> bool {
    !matches!(stored, Some(v) if matches!(v.trim(), "1" | "true" | "enabled"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn utc(s: &str) -> DateTime<Utc> {
        s.parse::<DateTime<Utc>>().unwrap()
    }

    fn offset_hours(h: i32) -> FixedOffset {
        FixedOffset::east_opt(h * 3600).unwrap()
    }

    // ── countdown_row ───────────────────────────────────────────────────────

    #[test]
    fn countdown_formats_capitalized_name_and_utc_time_at_gmt() {
        let got = countdown_row("Next:", "asr", utc("2025-08-20T09:30:00Z"), offset_hours(0));
        assert_eq!(got, "Next: Asr \u{b7} 09:30");
    }

    #[test]
    fn countdown_converts_instant_to_local_offset() {
        let got = countdown_row(
            "Next:",
            "isha",
            utc("2025-08-20T09:30:00Z"),
            offset_hours(7),
        );
        assert_eq!(got, "Next: Isha \u{b7} 16:30");
    }

    #[test]
    fn countdown_survives_midnight_rollover_across_day_boundary() {
        // Tomorrow's Fajr seen from late evening local time — date must not leak
        // into the label, only HH:MM of the (next-day) local time.
        let got = countdown_row(
            "Next:",
            "fajr",
            utc("2025-08-21T02:00:00Z"),
            offset_hours(3),
        );
        assert_eq!(got, "Next: Fajr \u{b7} 05:00");
    }

    #[test]
    fn countdown_uses_localized_prefix_verbatim() {
        let got = countdown_row(
            "Berikutnya:",
            "maghrib",
            utc("2025-08-20T12:10:00Z"),
            offset_hours(0),
        );
        assert_eq!(got, "Berikutnya: Maghrib \u{b7} 12:10");
    }

    // ── zone_offset_at ─────────────────────────────────────────────────────

    #[test]
    fn zone_offset_renders_location_time_not_host_time() {
        let instant = utc("2025-08-20T09:30:00Z");
        let jakarta = zone_offset_at("Asia/Jakarta", instant);
        assert_eq!(
            countdown_row("Next:", "asr", instant, jakarta),
            "Next: Asr \u{b7} 16:30"
        );

        let los_angeles = zone_offset_at("America/Los_Angeles", instant);
        assert_eq!(
            countdown_row("Next:", "asr", instant, los_angeles),
            "Next: Asr \u{b7} 02:30"
        );
    }

    #[test]
    fn zone_offset_invalid_zone_falls_back_to_utc() {
        let instant = utc("2025-08-20T09:30:00Z");
        let offset = zone_offset_at("Mars/Olympus_Mons", instant);
        assert_eq!(offset, offset_hours(0));
        assert_eq!(
            countdown_row("Next:", "asr", instant, offset),
            "Next: Asr \u{b7} 09:30"
        );
    }

    fn resolved(zone: &str) -> rafiq_core::city::ResolvedLocation {
        rafiq_core::city::ResolvedLocation {
            city: None,
            latitude: 0.0,
            longitude: 0.0,
            timezone: zone.into(),
            location_timezone: zone.into(),
            timezone_source: rafiq_core::city::TimezoneSource::City,
            location_timezone_source: rafiq_core::city::TimezoneSource::City,
            timezone_fallback: false,
        }
    }

    #[test]
    fn tray_offset_uses_location_zone_device_offset_or_utc_never_host() {
        let instant = utc("2025-08-20T09:30:00Z");
        let host = offset_hours(7);

        let city = tray_offset(Ok(Some(resolved("Asia/Jakarta"))), host, instant);
        assert_eq!(
            countdown_row("Next:", "asr", instant, city),
            "Next: Asr \u{b7} 16:30"
        );

        let no_location = tray_offset(Ok(None), host, instant);
        assert_eq!(no_location, host);

        let invalid = tray_offset(
            Err("invalid stored location: city not found".into()),
            host,
            instant,
        );
        assert_eq!(invalid, offset_hours(0));
        assert_eq!(
            countdown_row("Next:", "asr", instant, invalid),
            "Next: Asr \u{b7} 09:30"
        );
    }

    // ── tray_texts ─────────────────────────────────────────────────────────

    #[test]
    fn tray_texts_takes_offset_at_prayer_instant_across_spring_forward() {
        // New York springs forward on 2026-03-08 at 07:00Z (02:00 EST -> 03:00
        // EDT), so the offset at "now" differs from the offset at the prayer.
        let now = utc("2026-03-08T05:00:00Z");
        let prayer = utc("2026-03-08T10:30:00Z");
        assert_eq!(zone_offset_at("America/New_York", now), offset_hours(-5));
        assert_eq!(zone_offset_at("America/New_York", prayer), offset_hours(-4));

        let (row, tooltip) = tray_texts(
            &labels(),
            Some(("fajr", prayer)),
            Ok(Some(resolved("America/New_York"))),
            offset_hours(0),
        );
        assert_eq!(row, "Next: Fajr \u{b7} 06:30");
        assert_eq!(tooltip, "Rafiq \u{2014} Next: Fajr 06:30");

        // Guard: resolving the offset at "now" (the pre-fix behaviour) would
        // render the same prayer an hour early.
        assert_eq!(
            countdown_row(
                "Next:",
                "fajr",
                prayer,
                zone_offset_at("America/New_York", now)
            ),
            "Next: Fajr \u{b7} 05:30"
        );
    }

    #[test]
    fn tray_texts_renders_the_overridden_zone_wall_clock() {
        use crate::commands::test_support::{conn, store_city, store_preferences};

        let conn = conn("tray-override-zone");
        store_city(&conn, "Accra", "Africa/Accra");
        store_preferences(
            &conn,
            &rafiq_core::prayer::PrayerPreferences {
                timezone: rafiq_core::prayer::TimezonePreference::Fixed {
                    zone: "Pacific/Kiritimati".to_string(),
                },
                ..Default::default()
            },
        );

        let (row, tooltip) = tray_texts(
            &labels(),
            Some(("asr", utc("2026-01-01T23:30:00Z"))),
            crate::commands::resolve_stored_location(&conn),
            offset_hours(0),
        );
        assert_eq!(row, "Next: Asr \u{b7} 13:30");
        assert_eq!(tooltip, "Rafiq \u{2014} Next: Asr 13:30");
    }

    // ── build_tray_menu ─────────────────────────────────────────────────────

    fn labels() -> TrayLabels {
        TrayLabels {
            next_prefix: "Next:".into(),
            complete_setup: "Complete setup in Rafiq".into(),
            show: "Show Rafiq".into(),
            stop_adhan: "Stop adhan".into(),
            quit: "Quit Rafiq".into(),
            hint_body: "Rafiq is still running in the system tray.".into(),
        }
    }

    #[test]
    fn menu_with_next_prayer_is_info_then_show_then_stop_then_quit() {
        let got = build_tray_menu(
            &labels(),
            Some(("asr", utc("2025-08-20T09:30:00Z"))),
            offset_hours(0),
        );
        assert_eq!(
            got,
            vec![
                TrayMenuItem::Info {
                    text: "Next: Asr \u{b7} 09:30".into()
                },
                TrayMenuItem::Action {
                    action: TrayAction::Show,
                    text: "Show Rafiq".into()
                },
                TrayMenuItem::Action {
                    action: TrayAction::StopAdhan,
                    text: "Stop adhan".into()
                },
                TrayMenuItem::Action {
                    action: TrayAction::Quit,
                    text: "Quit Rafiq".into()
                },
            ]
        );
    }

    #[test]
    fn menu_without_location_shows_complete_setup_placeholder() {
        let got = build_tray_menu(&labels(), None, offset_hours(0));
        assert_eq!(
            got[0],
            TrayMenuItem::Info {
                text: "Complete setup in Rafiq".into()
            }
        );
    }

    #[test]
    fn menu_always_keeps_show_stop_and_quit_after_the_info_row() {
        for next in [None, Some(("isha", utc("2025-08-20T09:30:00Z")))] {
            let got = build_tray_menu(&labels(), next, offset_hours(0));
            assert_eq!(got.len(), 4);
            assert!(matches!(&got[0], TrayMenuItem::Info { .. }));
            assert_eq!(
                got[1],
                TrayMenuItem::Action {
                    action: TrayAction::Show,
                    text: "Show Rafiq".into()
                }
            );
            assert_eq!(
                got[2],
                TrayMenuItem::Action {
                    action: TrayAction::StopAdhan,
                    text: "Stop adhan".into()
                }
            );
            assert_eq!(
                got[3],
                TrayMenuItem::Action {
                    action: TrayAction::Quit,
                    text: "Quit Rafiq".into()
                }
            );
        }
    }

    // ── should_show_tray_hint ───────────────────────────────────────────────

    #[test]
    fn hint_shows_when_setting_is_missing() {
        assert!(should_show_tray_hint(None));
    }

    #[test]
    fn hint_shows_for_empty_or_falsy_values() {
        assert!(should_show_tray_hint(Some("")));
        assert!(should_show_tray_hint(Some("0")));
        assert!(should_show_tray_hint(Some("false")));
        assert!(should_show_tray_hint(Some("garbage")));
    }

    #[test]
    fn hint_suppressed_only_after_affirmative_stored_value() {
        assert!(!should_show_tray_hint(Some("1")));
        assert!(!should_show_tray_hint(Some("true")));
        assert!(!should_show_tray_hint(Some("enabled")));
    }
}
