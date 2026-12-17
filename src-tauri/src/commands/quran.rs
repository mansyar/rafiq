//! Quran text, translation, and daily-content commands.

use crate::commands::AppState;
#[cfg(test)]
use chrono::NaiveDate;
use rafiq_core::storage::SettingsRepo;
use rusqlite::Connection;
use tauri::State;

/// Settings key for the persisted Quran translation.
pub const QURAN_TRANSLATION_SETTING_KEY: &str = "quran_translation";

/// Returns all bundled surahs in Mushaf order.
pub fn list_surahs_impl() -> Vec<rafiq_core::quran::Surah> {
    rafiq_core::quran::list_surahs()
}

/// Returns the surah with `id`, or an error when not found.
pub fn get_surah_impl(id: u8) -> Result<rafiq_core::quran::Surah, String> {
    rafiq_core::quran::get_surah(id).ok_or_else(|| format!("surah not found: {id}"))
}

/// Searches bundled surahs (case-insensitive, ranked).
pub fn search_surahs_impl(query: &str, limit: Option<usize>) -> Vec<rafiq_core::quran::Surah> {
    let capped = limit.unwrap_or(10).clamp(1, 20);
    rafiq_core::quran::search_surahs(query, capped)
}

/// Searches ayahs in Arabic and all bundled translations (normalized token-AND).
pub fn search_ayahs_impl(
    query: &str,
    limit: Option<usize>,
) -> rafiq_core::quran::AyahSearchResponse {
    rafiq_core::quran::search_ayahs(query, limit)
}

/// Returns the persisted Quran translation, defaulting to `Sahih` when unset.
pub fn get_quran_translation_impl(
    conn: &Connection,
) -> Result<rafiq_core::quran::QuranTranslation, String> {
    let value = SettingsRepo::new(conn)
        .get(QURAN_TRANSLATION_SETTING_KEY)
        .map_err(|e| e.to_string())?;
    value.map_or(Ok(rafiq_core::quran::QuranTranslation::default()), |v| {
        rafiq_core::quran::parse_quran_translation(&v)
            .map_err(|e| format!("invalid quran translation setting: {e}"))
    })
}

/// Persists the Quran translation choice.
pub fn set_quran_translation_impl(
    conn: &Connection,
    translation: rafiq_core::quran::QuranTranslation,
) -> Result<(), String> {
    let raw = match translation {
        rafiq_core::quran::QuranTranslation::Sahih => "sahih",
        rafiq_core::quran::QuranTranslation::Clear => "clear",
        rafiq_core::quran::QuranTranslation::Kemenag => "kemenag",
    };
    SettingsRepo::new(conn)
        .set(QURAN_TRANSLATION_SETTING_KEY, raw)
        .map_err(|e| e.to_string())
}

/// Returns today's daily ayah + hadith using the OS local date and the
/// persisted `quran_translation` setting (invalid → fallback to default).
/// On a bundled observance day the response carries a thematic `event`
/// override (spec FR-5); ordinary days keep the plain rotation.
pub fn get_daily_content_impl(
    conn: &Connection,
) -> Result<rafiq_core::daily::DailyContent, String> {
    let translation = get_quran_translation_impl(conn).unwrap_or_default();
    let date = chrono::Local::now().date_naive();
    rafiq_core::hijri_events::daily_content_with_event(date, translation)
}

/// Pure test helper: daily content for an explicit date (bypasses Local::now).
#[cfg(test)]
pub fn get_daily_content_for_date_impl(
    conn: &Connection,
    date: NaiveDate,
) -> Result<rafiq_core::daily::DailyContent, String> {
    let translation = get_quran_translation_impl(conn).unwrap_or_default();
    rafiq_core::hijri_events::daily_content_with_event(date, translation)
}

#[tauri::command]
pub fn list_surahs() -> Result<Vec<rafiq_core::quran::Surah>, String> {
    Ok(list_surahs_impl())
}

#[tauri::command]
pub fn get_surah(id: u8) -> Result<rafiq_core::quran::Surah, String> {
    get_surah_impl(id)
}

#[tauri::command]
pub fn search_surahs(
    query: String,
    limit: Option<usize>,
) -> Result<Vec<rafiq_core::quran::Surah>, String> {
    Ok(search_surahs_impl(&query, limit))
}

#[tauri::command]
pub fn search_ayahs(
    query: String,
    limit: Option<usize>,
) -> Result<rafiq_core::quran::AyahSearchResponse, String> {
    Ok(search_ayahs_impl(&query, limit))
}

#[tauri::command]
pub fn get_quran_translation(
    state: State<'_, AppState>,
) -> Result<rafiq_core::quran::QuranTranslation, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_quran_translation_impl(&conn)
}

#[tauri::command]
pub fn set_quran_translation(
    state: State<'_, AppState>,
    translation: rafiq_core::quran::QuranTranslation,
) -> Result<(), String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    set_quran_translation_impl(&conn, translation)
}

#[tauri::command]
pub fn get_daily_content(
    state: State<'_, AppState>,
) -> Result<rafiq_core::daily::DailyContent, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_daily_content_impl(&conn)
}

#[cfg(test)]
mod tests {
    use crate::commands::test_support::conn;
    use rafiq_core::storage::SettingsRepo;

    #[test]
    fn get_quran_translation_returns_default_sahih_initially() {
        let conn = conn("cmd-quran-trans-default");
        let tr = super::get_quran_translation_impl(&conn).unwrap();
        assert_eq!(tr, rafiq_core::quran::QuranTranslation::Sahih);
    }

    #[test]
    fn set_then_get_quran_translation_roundtrip() {
        let conn = conn("cmd-quran-trans-roundtrip");
        super::set_quran_translation_impl(&conn, rafiq_core::quran::QuranTranslation::Clear)
            .unwrap();
        assert_eq!(
            super::get_quran_translation_impl(&conn).unwrap(),
            rafiq_core::quran::QuranTranslation::Clear
        );
        super::set_quran_translation_impl(&conn, rafiq_core::quran::QuranTranslation::Kemenag)
            .unwrap();
        assert_eq!(
            super::get_quran_translation_impl(&conn).unwrap(),
            rafiq_core::quran::QuranTranslation::Kemenag
        );
        super::set_quran_translation_impl(&conn, rafiq_core::quran::QuranTranslation::Sahih)
            .unwrap();
        assert_eq!(
            super::get_quran_translation_impl(&conn).unwrap(),
            rafiq_core::quran::QuranTranslation::Sahih
        );
    }

    #[test]
    fn get_quran_translation_rejects_invalid_persisted_value() {
        let conn = conn("cmd-quran-trans-invalid");
        SettingsRepo::new(&conn)
            .set(super::QURAN_TRANSLATION_SETTING_KEY, "not-a-translation")
            .unwrap();
        let err = super::get_quran_translation_impl(&conn).unwrap_err();
        assert!(
            err.to_lowercase().contains("quran translation")
                || err.to_lowercase().contains("unknown"),
            "unexpected: {err}"
        );
    }

    #[test]
    fn list_surahs_returns_114() {
        let list = super::list_surahs_impl();
        assert_eq!(list.len(), 114);
        assert_eq!(list[0].id, 1);
        assert_eq!(list[113].id, 114);
    }

    #[test]
    fn get_surah_returns_valid_and_invalid() {
        let s = super::get_surah_impl(1).unwrap();
        assert_eq!(s.id, 1);
        assert_eq!(s.ayahs.len(), 7);
        assert!(s.ayahs[0].arabic.contains("بِسْمِ"));
        let s114 = super::get_surah_impl(114).unwrap();
        assert_eq!(s114.id, 114);
        assert!(super::get_surah_impl(0).is_err());
        assert!(super::get_surah_impl(115).is_err());
    }

    #[test]
    fn search_surahs_returns_ranked_and_respects_limit() {
        let r = super::search_surahs_impl("Al-Baqara", Some(5));
        assert!(!r.is_empty());
        assert!(r.iter().any(|s| s.id == 2));
        let r2 = super::search_surahs_impl("a", Some(3));
        assert!(r2.len() <= 3);
        assert!(super::search_surahs_impl("", Some(5)).is_empty());
        assert!(super::search_surahs_impl("xyznotfound999", Some(5)).is_empty());
    }

    // ── Ayah search command ────────────────────────────────────────────────

    #[test]
    fn search_ayahs_impl_handles_empty_and_normalization_empty_queries() {
        for query in ["", "   ", "\u{064E}\u{0650}"] {
            let response = super::search_ayahs_impl(query, None);
            assert!(response.matches.is_empty());
            assert_eq!(response.total_matches, 0);
        }
    }

    #[test]
    fn search_ayahs_impl_clamps_limit_to_1_through_50() {
        let default = super::search_ayahs_impl("the", None);
        assert_eq!(default.matches.len(), 50);
        assert!(default.total_matches > 50);

        let capped = super::search_ayahs_impl("the", Some(200));
        assert_eq!(capped.matches.len(), 50);
        assert_eq!(capped.total_matches, default.total_matches);

        assert_eq!(super::search_ayahs_impl("the", Some(0)).matches.len(), 1);
        assert_eq!(super::search_ayahs_impl("the", Some(1)).matches.len(), 1);
        assert_eq!(super::search_ayahs_impl("the", Some(5)).matches.len(), 5);
    }

    #[test]
    fn search_ayahs_impl_returns_serializable_response_shape() {
        let response = super::search_ayahs_impl("إياك نعبد", None);
        assert_eq!(response.total_matches, 1);
        assert_eq!(response.matches.len(), 1);

        let json = serde_json::to_value(&response).expect("serialize response");
        assert_eq!(json["total_matches"], 1);
        let matches = json["matches"].as_array().expect("matches array");
        assert_eq!(matches.len(), 1);
        let first = &matches[0];
        assert_eq!(first["surah_id"], 1);
        assert_eq!(first["ayah_number"], 5);
        for key in [
            "surah_name_ar",
            "surah_name_en",
            "surah_name_id",
            "surah_name_transliteration",
        ] {
            assert!(
                first[key].as_str().is_some_and(|value| !value.is_empty()),
                "missing or empty {key}"
            );
        }
        let fields = first["matched_fields"]
            .as_array()
            .expect("matched_fields array");
        assert_eq!(fields.len(), 1);
        assert_eq!(fields[0]["field"], "arabic");
        let original = &super::get_surah_impl(1).expect("surah 1").ayahs[4].arabic;
        assert_eq!(fields[0]["text"], original.as_str());
    }

    #[test]
    fn quran_translation_serializes_as_snake_case() {
        let tr = rafiq_core::quran::QuranTranslation::Clear;
        let raw = serde_json::to_value(tr).unwrap();
        assert_eq!(raw, "clear");
        assert_eq!(
            rafiq_core::quran::parse_quran_translation("clear").unwrap(),
            rafiq_core::quran::QuranTranslation::Clear
        );
    }

    // ── Daily content command ───────────────────────────────────────────────

    #[test]
    fn get_daily_content_response_shape_and_resolves_arabic() {
        let conn = conn("daily-shape");
        let today = chrono::Local::now().date_naive();
        let content = super::get_daily_content_for_date_impl(&conn, today).unwrap();
        assert_eq!(content.date, today.format("%Y-%m-%d").to_string());
        assert!(
            !content.ayah.arabic.trim().is_empty(),
            "ayah arabic must be resolved"
        );
        assert!(
            !content.ayah.translation.trim().is_empty(),
            "ayah translation must be resolved"
        );
        assert!(!content.ayah.surah_name_en.trim().is_empty());
        assert!(!content.ayah.surah_name_ar.trim().is_empty());
        assert!(content.ayah.surah_id >= 1 && content.ayah.surah_id <= 114);
        assert!(content.hadith.id.starts_with("nawawi40-"));
        assert!(!content.hadith.arabic.trim().is_empty());
        assert!(!content.hadith.en.trim().is_empty());
        assert!(!content.hadith.id_translation.trim().is_empty());
        assert!(content.hadith.source.contains("Nawawi"));
    }

    #[test]
    fn get_daily_content_uses_local_date_and_is_deterministic() {
        let conn = conn("daily-local-date");
        let today = chrono::Local::now().date_naive();
        let c1 = super::get_daily_content_impl(&conn).unwrap();
        let c2 = super::get_daily_content_for_date_impl(&conn, today).unwrap();
        assert_eq!(
            c1, c2,
            "get_daily_content should use Local::now().date_naive()"
        );
        assert_eq!(c1.date, today.format("%Y-%m-%d").to_string());
    }

    #[test]
    fn get_daily_content_translation_follows_setting_and_fallback() {
        let conn = conn("daily-translation");
        let date = chrono::NaiveDate::from_ymd_opt(2026, 6, 15).unwrap();
        // default → Sahih
        let sahih = super::get_daily_content_for_date_impl(&conn, date).unwrap();
        assert!(!sahih.ayah.translation.is_empty());
        // override to Clear
        super::set_quran_translation_impl(&conn, rafiq_core::quran::QuranTranslation::Clear)
            .unwrap();
        let clear = super::get_daily_content_for_date_impl(&conn, date).unwrap();
        // override to Kemenag
        super::set_quran_translation_impl(&conn, rafiq_core::quran::QuranTranslation::Kemenag)
            .unwrap();
        let kemenag = super::get_daily_content_for_date_impl(&conn, date).unwrap();
        // At least one translation differs across variants (most ayahs differ)
        let all_same = sahih.ayah.translation == clear.ayah.translation
            && clear.ayah.translation == kemenag.ayah.translation;
        assert!(!all_same, "translations should vary across settings");
        // Same hadith id across translations (hadith not affected by quran_translation)
        assert_eq!(sahih.hadith.id, clear.hadith.id);
        assert_eq!(clear.hadith.id, kemenag.hadith.id);
        // Invalid setting → fallback to Sahih
        SettingsRepo::new(&conn)
            .set(super::QURAN_TRANSLATION_SETTING_KEY, "not-a-translation")
            .unwrap();
        let fallback = super::get_daily_content_for_date_impl(&conn, date).unwrap();
        assert_eq!(
            fallback.ayah.translation, sahih.ayah.translation,
            "invalid translation should fallback to Sahih"
        );
    }

    #[test]
    fn get_daily_content_deterministic_same_date_same_content() {
        let conn = conn("daily-deterministic");
        let date = chrono::NaiveDate::from_ymd_opt(2026, 3, 15).unwrap();
        let a = super::get_daily_content_for_date_impl(&conn, date).unwrap();
        let b = super::get_daily_content_for_date_impl(&conn, date).unwrap();
        assert_eq!(a, b);
    }

    #[test]
    fn daily_content_command_includes_event_override_on_observance() {
        let conn = conn("daily-event");
        let event_day = chrono::NaiveDate::from_ymd_opt(2026, 6, 16).unwrap();
        let c = super::get_daily_content_for_date_impl(&conn, event_day).unwrap();
        let ev = c.event.expect("observance day must carry the override");
        assert_eq!(ev.event_id, "islamic_new_year");
        assert!(!ev.ayah.arabic.trim().is_empty());
        assert!(!ev.hadith.arabic.trim().is_empty());

        let adjacent = chrono::NaiveDate::from_ymd_opt(2026, 6, 17).unwrap();
        let adj = super::get_daily_content_for_date_impl(&conn, adjacent).unwrap();
        assert!(adj.event.is_none(), "ordinary days stay override-free");
    }
}
