//! Quran recitation player state, position, and cache commands.

use crate::commands::AppState;
use rafiq_core::storage::{CachedAudio, SettingsRepo};
use rusqlite::Connection;
use serde::Serialize;
use std::path::Path;
use tauri::State;

/// Reciter identity shown beside the player (FR-1.3).
#[derive(Debug, Serialize)]
pub struct ReciterInfo {
    pub name: String,
    pub edition: String,
}

/// A cached audio file inside one surah's global-ayah range.
#[derive(Debug, Serialize)]
pub struct CachedFile {
    pub global_ayah: u32,
    pub file_path: String,
}

/// Snapshot of recitation player state for one surah.
#[derive(Debug, Serialize)]
pub struct RecitationState {
    pub surah_id: u8,
    pub ayah_count: usize,
    pub first_global_ayah: u32,
    pub cached: Vec<CachedFile>,
    pub last_played_ayah: Option<u16>,
    pub reciter: ReciterInfo,
}

/// Returns the player state for a surah: cached ayahs, last played ayah,
/// and reciter identity.
pub fn get_recitation_state_impl(
    conn: &Connection,
    surah_id: u8,
) -> Result<RecitationState, String> {
    let surah = rafiq_core::quran::get_surah(surah_id)
        .ok_or_else(|| format!("unknown surah: {surah_id}"))?;
    let first_global = rafiq_core::quran::global_ayah(surah_id, 1)
        .ok_or_else(|| format!("unknown surah: {surah_id}"))?;
    let last_global = first_global + surah.ayah_count as u32 - 1;
    let repo = rafiq_core::storage::RecitationRepo::new(conn);
    let cached_globals = repo
        .cached_in_range(first_global, last_global)
        .map_err(|e| e.to_string())?;
    let cached = cached_globals
        .into_iter()
        .filter_map(|g| repo.get(g).ok().flatten())
        .map(|a| CachedFile {
            global_ayah: a.global_ayah,
            file_path: a.file_path,
        })
        .collect();
    let max_ayah = surah.ayah_count as u16;
    let last_played = SettingsRepo::new(conn)
        .get(&format!("recitation_position_{surah_id}"))
        .map_err(|e| e.to_string())?
        .and_then(|v| v.parse::<u16>().ok())
        .filter(|&a| (1..=max_ayah).contains(&a));
    Ok(RecitationState {
        surah_id,
        ayah_count: surah.ayah_count,
        first_global_ayah: first_global,
        cached,
        last_played_ayah: last_played,
        reciter: ReciterInfo {
            name: rafiq_core::recitation::RECITER_NAME.to_string(),
            edition: rafiq_core::recitation::EDITION.to_string(),
        },
    })
}

/// Persists the last played ayah for a surah (FR-4.1).
pub fn report_played_position_impl(
    conn: &Connection,
    surah_id: u8,
    ayah: u16,
) -> Result<(), String> {
    let count = rafiq_core::quran::get_surah(surah_id)
        .map(|s| s.ayah_count as u16)
        .ok_or_else(|| format!("unknown surah: {surah_id}"))?;
    if ayah == 0 || ayah > count {
        return Err(format!("invalid ayah number: {ayah}"));
    }
    SettingsRepo::new(conn)
        .set(
            &format!("recitation_position_{surah_id}"),
            &ayah.to_string(),
        )
        .map_err(|e| e.to_string())
}

/// Fetches audio for one global ayah. A valid cache is returned without any
/// network access (FR-2.3, FR-5.1); otherwise the file is downloaded and
/// installed atomically, then recorded in the index.
#[tauri::command]
pub async fn fetch_ayah_audio(
    state: State<'_, AppState>,
    global_ayah: u32,
) -> Result<CachedAudio, String> {
    // Stage 1: cache check. The lock is released before any await.
    {
        let conn = state
            .conn
            .lock()
            .map_err(|_| "app state lock poisoned".to_string())?;
        if rafiq_core::recitation::cache_state(&state.data_dir, &conn, global_ayah)
            == rafiq_core::recitation::CacheState::Cached
        {
            return rafiq_core::storage::RecitationRepo::new(&conn)
                .get(global_ayah)
                .ok()
                .flatten()
                .ok_or_else(|| "recitation index row missing".to_string());
        }
    }
    // Stage 2: network fetch (no lock held while awaiting).
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .build()
        .map_err(|e| format!("recitation client error: {e}"))?;
    let bytes = rafiq_core::recitation::download(&client, global_ayah).await?;
    // Stage 3: install atomically and record in the index.
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    rafiq_core::recitation::complete_fetch(&state.data_dir, &conn, global_ayah, &bytes)
}

#[tauri::command]
pub fn get_recitation_state(
    state: State<'_, AppState>,
    surah_id: u8,
) -> Result<RecitationState, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_recitation_state_impl(&conn, surah_id)
}

// ── FR-5: recitation cache management ──────────────────────────────────────

pub fn get_recitation_cache_summary_impl(
    conn: &Connection,
) -> Result<rafiq_core::storage::RecitationCacheSummary, String> {
    rafiq_core::storage::cache_summary(conn).map_err(|e| e.to_string())
}

/// `surah_id: None` deletes the whole cache; `Some(id)` deletes one surah.
/// Returns the freed byte count reported by the index.
pub fn delete_recitation_cache_impl(
    data_dir: &Path,
    conn: &Connection,
    surah_id: Option<u8>,
) -> Result<u64, String> {
    match surah_id {
        Some(id) => rafiq_core::recitation::delete_surah_cache(data_dir, conn, id),
        None => rafiq_core::recitation::delete_all_cache(data_dir, conn),
    }
}

#[tauri::command]
pub fn get_recitation_cache_summary(
    state: State<'_, AppState>,
) -> Result<rafiq_core::storage::RecitationCacheSummary, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_recitation_cache_summary_impl(&conn)
}

#[tauri::command]
pub fn delete_recitation_cache(
    state: State<'_, AppState>,
    surah_id: Option<u8>,
) -> Result<u64, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    delete_recitation_cache_impl(state.data_dir.as_path(), &conn, surah_id)
}

#[tauri::command]
pub fn report_played_position(
    state: State<'_, AppState>,
    surah_id: u8,
    ayah: u16,
) -> Result<(), String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    report_played_position_impl(&conn, surah_id, ayah)
}

#[cfg(test)]
mod tests {
    use crate::commands::settings::set_setting_impl;
    use crate::commands::test_support::conn;
    use rusqlite::Connection;
    use std::path::Path;

    fn mark_audio(conn: &Connection, global_ayah: u32) {
        rafiq_core::storage::RecitationRepo::new(conn)
            .mark_cached(
                global_ayah,
                &format!("recitation/{global_ayah}.mp3"),
                100,
                "2026-08-20T00:00:00Z",
            )
            .unwrap();
    }

    #[test]
    fn get_recitation_state_unknown_surah_errors() {
        let conn = conn("rec-unknown");
        assert!(super::get_recitation_state_impl(&conn, 115).is_err());
        assert!(super::get_recitation_state_impl(&conn, 0).is_err());
    }

    #[test]
    fn get_recitation_state_empty_cache_no_position() {
        let conn = conn("rec-empty");
        let state = super::get_recitation_state_impl(&conn, 1).unwrap();
        assert_eq!(state.surah_id, 1);
        assert_eq!(state.ayah_count, 7);
        assert_eq!(state.first_global_ayah, 1);
        assert!(state.cached.is_empty());
        assert_eq!(state.last_played_ayah, None);
        assert_eq!(state.reciter.name, "Mishary Rashid Alafasy");
        assert_eq!(state.reciter.edition, "ar.alafasy");
    }

    #[test]
    fn get_recitation_state_maps_surah_range_and_cached_files() {
        let conn = conn("rec-range");
        // Surah 2 (Al-Baqarah, 286 ayahs) spans globals 8..=293.
        mark_audio(&conn, 8);
        mark_audio(&conn, 10);
        mark_audio(&conn, 300); // outside surah 2 — must not leak into its state
        set_setting_impl(&conn, "recitation_position_2", "5").unwrap();
        let state = super::get_recitation_state_impl(&conn, 2).unwrap();
        assert_eq!(state.first_global_ayah, 8);
        assert_eq!(state.ayah_count, 286);
        let cached_globals: Vec<u32> = state.cached.iter().map(|c| c.global_ayah).collect();
        assert_eq!(cached_globals, vec![8, 10]);
        assert_eq!(state.last_played_ayah, Some(5));
    }

    #[test]
    fn get_recitation_state_ignores_invalid_last_played() {
        let conn = conn("rec-invalid-pos");
        set_setting_impl(&conn, "recitation_position_1", "99").unwrap(); // > 7 ayahs
        assert_eq!(
            super::get_recitation_state_impl(&conn, 1)
                .unwrap()
                .last_played_ayah,
            None
        );
        set_setting_impl(&conn, "recitation_position_1", "garbage").unwrap();
        assert_eq!(
            super::get_recitation_state_impl(&conn, 1)
                .unwrap()
                .last_played_ayah,
            None
        );
        set_setting_impl(&conn, "recitation_position_1", "0").unwrap();
        assert_eq!(
            super::get_recitation_state_impl(&conn, 1)
                .unwrap()
                .last_played_ayah,
            None
        );
    }

    #[test]
    fn report_played_position_rejects_invalid_ayah() {
        let conn = conn("rec-report-invalid");
        assert!(super::report_played_position_impl(&conn, 1, 0).is_err());
        assert!(super::report_played_position_impl(&conn, 1, 8).is_err()); // surah 1 has 7
        assert!(super::report_played_position_impl(&conn, 115, 1).is_err());
    }

    // ── FR-5: cache summary & deletion (recitation-upgrades track) ──

    #[test]
    fn get_recitation_cache_summary_empty_on_fresh_db() {
        let conn = conn("rec-cache-summary-empty");
        let summary = super::get_recitation_cache_summary_impl(&conn).unwrap();
        assert_eq!(summary.total_bytes, 0);
        assert!(summary.surahs.is_empty());
    }

    #[test]
    fn delete_recitation_cache_none_clears_every_row_and_reports_freed_bytes() {
        let conn = conn("rec-cache-delete-all");
        mark_audio(&conn, 1);
        mark_audio(&conn, 9);
        // Indexed files do not exist on disk here; deletion must tolerate
        // missing files and still clear the rows.
        let freed = super::delete_recitation_cache_impl(Path::new("unused"), &conn, None).unwrap();
        assert_eq!(freed, 200, "freed bytes come from the index");
        let remaining: i64 = conn
            .query_row("SELECT COUNT(*) FROM recitation", [], |r| r.get(0))
            .unwrap();
        assert_eq!(remaining, 0);
    }

    #[test]
    fn delete_recitation_cache_some_only_clears_that_surah() {
        let conn = conn("rec-cache-delete-surah");
        mark_audio(&conn, 1); // surah 1
        mark_audio(&conn, 9); // surah 2
        let freed =
            super::delete_recitation_cache_impl(Path::new("unused"), &conn, Some(1)).unwrap();
        assert_eq!(freed, 100);
        assert!(
            super::get_recitation_state_impl(&conn, 2)
                .unwrap()
                .cached
                .len()
                == 1,
            "surah 2 cache must survive"
        );
        assert!(
            super::get_recitation_state_impl(&conn, 1)
                .unwrap()
                .cached
                .is_empty(),
            "surah 1 cache cleared"
        );
    }

    #[test]
    fn delete_recitation_cache_rejects_unknown_surah() {
        let conn = conn("rec-cache-delete-unknown");
        assert!(
            super::delete_recitation_cache_impl(Path::new("unused"), &conn, Some(115)).is_err()
        );
    }

    #[test]
    fn report_played_position_roundtrip() {
        let conn = conn("rec-report");
        super::report_played_position_impl(&conn, 1, 3).unwrap();
        assert_eq!(
            super::get_recitation_state_impl(&conn, 1)
                .unwrap()
                .last_played_ayah,
            Some(3)
        );
    }
}
