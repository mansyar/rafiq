//! Umm al-Qura Hijri calendar commands.

use chrono::NaiveDate;

/// Converts a Gregorian (ISO) date to the Umm al-Qura Hijri calendar.
pub fn hijri_from_gregorian_impl(
    year: i32,
    month: u8,
    day: u8,
) -> Result<rafiq_core::hijri::HijriDate, String> {
    rafiq_core::hijri::gregorian_to_hijri(year, month, day)
}

/// Converts an Umm al-Qura Hijri date to a Gregorian (ISO) date.
pub fn hijri_to_gregorian_impl(
    year: i32,
    month: u8,
    day: u8,
) -> Result<rafiq_core::hijri::GregorianDate, String> {
    rafiq_core::hijri::hijri_to_gregorian(year, month, day)
}

/// Grid of all days in the given Hijri month, with the local "today" day
/// flagged and bundled observances attached (spec FR-2).
pub fn hijri_month_grid_impl(year: i32, month: u8) -> Result<rafiq_core::hijri::MonthGrid, String> {
    let mut grid = rafiq_core::hijri::month_grid(year, month, rafiq_core::hijri::today())?;
    for day in &mut grid.days {
        let date = NaiveDate::from_ymd_opt(
            day.gregorian_year,
            day.gregorian_month as u32,
            day.gregorian_day as u32,
        )
        .ok_or("grid produced an invalid civil date")?;
        if let Some(def) = rafiq_core::hijri_events::event_def_for_date(date) {
            day.event_id = Some(def.id.to_string());
            day.event_estimated = def.estimated;
        }
    }
    Ok(grid)
}

/// Today's local date expressed in the Umm al-Qura Hijri calendar.
pub fn today_hijri_impl() -> Result<rafiq_core::hijri::HijriDate, String> {
    rafiq_core::hijri::today_hijri()
}

/// Upcoming Hijri observances starting today, chronological. `limit` defaults
/// to 3 when omitted (spec FR-2/FR-3).
pub fn get_upcoming_hijri_events_impl(
    limit: Option<usize>,
) -> Result<Vec<rafiq_core::hijri_events::UpcomingEvent>, String> {
    get_upcoming_hijri_events_on(rafiq_core::hijri::today(), limit)
}

/// Pure test helper: upcoming observances for an explicit date.
pub fn get_upcoming_hijri_events_on(
    today: NaiveDate,
    limit: Option<usize>,
) -> Result<Vec<rafiq_core::hijri_events::UpcomingEvent>, String> {
    Ok(rafiq_core::hijri_events::upcoming_events(
        today,
        limit.unwrap_or(3),
    ))
}

#[tauri::command]
pub fn hijri_from_gregorian(
    year: i32,
    month: u8,
    day: u8,
) -> Result<rafiq_core::hijri::HijriDate, String> {
    hijri_from_gregorian_impl(year, month, day)
}

#[tauri::command]
pub fn hijri_to_gregorian(
    year: i32,
    month: u8,
    day: u8,
) -> Result<rafiq_core::hijri::GregorianDate, String> {
    hijri_to_gregorian_impl(year, month, day)
}

#[tauri::command]
pub fn hijri_month_grid(year: i32, month: u8) -> Result<rafiq_core::hijri::MonthGrid, String> {
    hijri_month_grid_impl(year, month)
}

#[tauri::command]
pub fn today_hijri() -> Result<rafiq_core::hijri::HijriDate, String> {
    today_hijri_impl()
}

#[tauri::command]
pub fn get_upcoming_hijri_events(
    limit: Option<usize>,
) -> Result<Vec<rafiq_core::hijri_events::UpcomingEvent>, String> {
    get_upcoming_hijri_events_impl(limit)
}

#[cfg(test)]
mod tests {
    #[test]
    fn upcoming_hijri_events_on_leads_with_today_event() {
        let today = chrono::NaiveDate::from_ymd_opt(2026, 6, 16).unwrap();
        let up = super::get_upcoming_hijri_events_on(today, None).unwrap();
        assert_eq!(up.len(), 3, "default limit is 3");
        assert_eq!(up[0].id, "islamic_new_year");
        assert!(up[0].is_today);
        assert_eq!(up[0].gregorian_date, "2026-06-16");
        assert_eq!(up[0].hijri_year, 1448);
    }

    #[test]
    fn upcoming_hijri_events_impl_honors_limit() {
        let two = super::get_upcoming_hijri_events_impl(Some(2)).unwrap();
        assert_eq!(two.len(), 2);
        let none = super::get_upcoming_hijri_events_impl(Some(0)).unwrap();
        assert!(none.is_empty());
    }

    #[test]
    fn hijri_month_grid_flags_observance_days() {
        // Muharram 1448 hosts Islamic New Year (day 1) and Ashura (day 10).
        let grid = super::hijri_month_grid_impl(1448, 1).unwrap();
        let d1 = grid.days.iter().find(|d| d.hijri_day == 1).unwrap();
        assert_eq!(d1.event_id.as_deref(), Some("islamic_new_year"));
        let d10 = grid.days.iter().find(|d| d.hijri_day == 10).unwrap();
        assert_eq!(d10.event_id.as_deref(), Some("ashura"));
        let ordinary = grid.days.iter().find(|d| d.hijri_day == 5).unwrap();
        assert!(ordinary.event_id.is_none());
    }

    #[test]
    fn hijri_month_grid_ordinary_month_has_no_events() {
        // Safar has no bundled observances.
        let grid = super::hijri_month_grid_impl(1448, 2).unwrap();
        assert!(grid.days.iter().all(|d| d.event_id.is_none()));
    }

    #[test]
    fn hijri_month_grid_marks_qadr_estimated() {
        // Ramadan 1448: day 27 is Laylat al-Qadr (estimated), day 1 ordinary.
        let grid = super::hijri_month_grid_impl(1448, 9).unwrap();
        let d27 = grid.days.iter().find(|d| d.hijri_day == 27).unwrap();
        assert_eq!(d27.event_id.as_deref(), Some("laylat_al_qadr"));
        assert!(d27.event_estimated, "Qadr grid cell must be estimated");
        // Day 1 of Ramadan is itself the ramadan_begins observance.
        let d1 = grid.days.iter().find(|d| d.hijri_day == 1).unwrap();
        assert_eq!(d1.event_id.as_deref(), Some("ramadan_begins"));
        assert!(!d1.event_estimated);
        let d5 = grid.days.iter().find(|d| d.hijri_day == 5).unwrap();
        assert!(d5.event_id.is_none());
        assert!(!d5.event_estimated);
    }
}
