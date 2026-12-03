//! Quran bookmark, surah-note, and reading-progress commands.
//!
//! Validation, trimming, note limits, and error wording stay in
//! `rafiq_core::storage::QuranNotesRepo`; these commands only lock the shared
//! connection and map the repo's error through its `Display`.

use crate::commands::AppState;
use rafiq_core::storage::{
    QuranBookmark, QuranNotesRepo, QuranProgress, QuranReadingSummaryEntry, QuranSurahNote,
};
use rusqlite::Connection;
use serde::Serialize;
use tauri::State;

/// The bookmark and surah-note library in one snapshot.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct QuranLibrarySnapshot {
    pub bookmarks: Vec<QuranBookmark>,
    pub surah_notes: Vec<QuranSurahNote>,
}

/// All bookmarks in Mushaf order and all surah notes in ascending order.
pub fn list_quran_bookmarks_impl(conn: &Connection) -> Result<QuranLibrarySnapshot, String> {
    let repo = QuranNotesRepo::new(conn);
    Ok(QuranLibrarySnapshot {
        bookmarks: repo.list_bookmarks().map_err(|err| err.to_string())?,
        surah_notes: repo.list_surah_notes().map_err(|err| err.to_string())?,
    })
}

/// Bookmarks for one surah in ayah order.
pub fn get_quran_bookmarks_for_surah_impl(
    conn: &Connection,
    surah_id: u8,
) -> Result<Vec<QuranBookmark>, String> {
    QuranNotesRepo::new(conn)
        .bookmarks_for_surah(surah_id)
        .map_err(|err| err.to_string())
}

/// Creates or updates a bookmark, optionally attaching a note.
pub fn add_quran_bookmark_impl(
    conn: &Connection,
    surah_id: u8,
    ayah_number: u16,
    note: Option<String>,
) -> Result<QuranBookmark, String> {
    QuranNotesRepo::new(conn)
        .add_bookmark(surah_id, ayah_number, note.as_deref())
        .map_err(|err| err.to_string())
}

/// Removes a bookmark; `true` when a row was deleted.
pub fn remove_quran_bookmark_impl(
    conn: &Connection,
    surah_id: u8,
    ayah_number: u16,
) -> Result<bool, String> {
    QuranNotesRepo::new(conn)
        .remove_bookmark(surah_id, ayah_number)
        .map_err(|err| err.to_string())
}

/// Replaces a bookmark's note without creating a bookmark.
pub fn set_quran_bookmark_note_impl(
    conn: &Connection,
    surah_id: u8,
    ayah_number: u16,
    note: String,
) -> Result<QuranBookmark, String> {
    QuranNotesRepo::new(conn)
        .set_bookmark_note(surah_id, ayah_number, &note)
        .map_err(|err| err.to_string())
}

/// The surah's study note, if one is saved.
pub fn get_quran_surah_note_impl(
    conn: &Connection,
    surah_id: u8,
) -> Result<Option<QuranSurahNote>, String> {
    QuranNotesRepo::new(conn)
        .get_surah_note(surah_id)
        .map_err(|err| err.to_string())
}

/// Saves or updates a surah note; `None` when a blank note cleared it.
pub fn set_quran_surah_note_impl(
    conn: &Connection,
    surah_id: u8,
    note: String,
) -> Result<Option<QuranSurahNote>, String> {
    QuranNotesRepo::new(conn)
        .set_surah_note(surah_id, &note)
        .map_err(|err| err.to_string())
}

/// Records the last ayah read in a surah.
pub fn report_quran_progress_impl(
    conn: &Connection,
    surah_id: u8,
    last_ayah: u16,
) -> Result<QuranProgress, String> {
    QuranNotesRepo::new(conn)
        .report_progress(surah_id, last_ayah)
        .map_err(|err| err.to_string())
}

/// The recorded position for one surah, if any.
pub fn get_quran_progress_impl(
    conn: &Connection,
    surah_id: u8,
) -> Result<Option<QuranProgress>, String> {
    QuranNotesRepo::new(conn)
        .get_progress(surah_id)
        .map_err(|err| err.to_string())
}

/// All recorded positions, most recently read first.
pub fn get_quran_reading_summary_impl(
    conn: &Connection,
) -> Result<Vec<QuranReadingSummaryEntry>, String> {
    QuranNotesRepo::new(conn)
        .reading_summary()
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn list_quran_bookmarks(state: State<'_, AppState>) -> Result<QuranLibrarySnapshot, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    list_quran_bookmarks_impl(&conn)
}

#[tauri::command]
pub fn get_quran_bookmarks_for_surah(
    state: State<'_, AppState>,
    surah_id: u8,
) -> Result<Vec<QuranBookmark>, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_quran_bookmarks_for_surah_impl(&conn, surah_id)
}

#[tauri::command]
pub fn add_quran_bookmark(
    state: State<'_, AppState>,
    surah_id: u8,
    ayah_number: u16,
    note: Option<String>,
) -> Result<QuranBookmark, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    add_quran_bookmark_impl(&conn, surah_id, ayah_number, note)
}

#[tauri::command]
pub fn remove_quran_bookmark(
    state: State<'_, AppState>,
    surah_id: u8,
    ayah_number: u16,
) -> Result<bool, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    remove_quran_bookmark_impl(&conn, surah_id, ayah_number)
}

#[tauri::command]
pub fn set_quran_bookmark_note(
    state: State<'_, AppState>,
    surah_id: u8,
    ayah_number: u16,
    note: String,
) -> Result<QuranBookmark, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    set_quran_bookmark_note_impl(&conn, surah_id, ayah_number, note)
}

#[tauri::command]
pub fn get_quran_surah_note(
    state: State<'_, AppState>,
    surah_id: u8,
) -> Result<Option<QuranSurahNote>, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_quran_surah_note_impl(&conn, surah_id)
}

#[tauri::command]
pub fn set_quran_surah_note(
    state: State<'_, AppState>,
    surah_id: u8,
    note: String,
) -> Result<Option<QuranSurahNote>, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    set_quran_surah_note_impl(&conn, surah_id, note)
}

#[tauri::command]
pub fn report_quran_progress(
    state: State<'_, AppState>,
    surah_id: u8,
    last_ayah: u16,
) -> Result<QuranProgress, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    report_quran_progress_impl(&conn, surah_id, last_ayah)
}

#[tauri::command]
pub fn get_quran_progress(
    state: State<'_, AppState>,
    surah_id: u8,
) -> Result<Option<QuranProgress>, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_quran_progress_impl(&conn, surah_id)
}

#[tauri::command]
pub fn get_quran_reading_summary(
    state: State<'_, AppState>,
) -> Result<Vec<QuranReadingSummaryEntry>, String> {
    let conn = state
        .conn
        .lock()
        .map_err(|_| "app state lock poisoned".to_string())?;
    get_quran_reading_summary_impl(&conn)
}

#[cfg(test)]
mod tests {
    use crate::commands::test_support::conn;

    #[test]
    fn untouched_database_returns_empty_lists_and_none() {
        let conn = conn("cmd-quran-notes-empty");

        assert!(super::list_quran_bookmarks_impl(&conn)
            .unwrap()
            .bookmarks
            .is_empty());
        assert!(super::get_quran_bookmarks_for_surah_impl(&conn, 1)
            .unwrap()
            .is_empty());
        assert!(super::get_quran_surah_note_impl(&conn, 1)
            .unwrap()
            .is_none());
        assert!(super::get_quran_progress_impl(&conn, 1).unwrap().is_none());
        assert!(super::get_quran_reading_summary_impl(&conn)
            .unwrap()
            .is_empty());
    }

    #[test]
    fn add_list_and_remove_bookmark_roundtrip() {
        let conn = conn("cmd-quran-notes-roundtrip");

        let added = super::add_quran_bookmark_impl(&conn, 2, 255, None).unwrap();
        assert_eq!((added.surah_id, added.ayah_number), (2, 255));
        assert!(added.note.is_none());

        assert_eq!(
            super::list_quran_bookmarks_impl(&conn)
                .unwrap()
                .bookmarks
                .len(),
            1
        );
        let for_surah = super::get_quran_bookmarks_for_surah_impl(&conn, 2).unwrap();
        assert_eq!(for_surah.len(), 1);
        assert_eq!(for_surah[0].ayah_number, 255);
        assert!(super::get_quran_bookmarks_for_surah_impl(&conn, 1)
            .unwrap()
            .is_empty());

        assert!(super::remove_quran_bookmark_impl(&conn, 2, 255).unwrap());
        assert!(!super::remove_quran_bookmark_impl(&conn, 2, 255).unwrap());
        assert!(super::list_quran_bookmarks_impl(&conn)
            .unwrap()
            .bookmarks
            .is_empty());
    }

    #[test]
    fn library_snapshot_returns_bookmarks_and_ordered_surah_notes() {
        let conn = conn("cmd-quran-notes-library");

        super::add_quran_bookmark_impl(&conn, 2, 255, None).unwrap();
        super::set_quran_surah_note_impl(&conn, 36, "Ya Sin".into()).unwrap();
        super::set_quran_surah_note_impl(&conn, 2, "The Cow".into()).unwrap();

        let snapshot = super::list_quran_bookmarks_impl(&conn).unwrap();
        assert_eq!(snapshot.bookmarks.len(), 1);
        let order: Vec<u8> = snapshot
            .surah_notes
            .iter()
            .map(|note| note.surah_id)
            .collect();
        assert_eq!(order, vec![2, 36]);
    }

    #[test]
    fn library_snapshot_serializes_only_snake_case_top_level_fields() {
        let snapshot = super::QuranLibrarySnapshot {
            bookmarks: vec![super::QuranBookmark {
                surah_id: 2,
                ayah_number: 255,
                note: Some("Throne verse".into()),
                created_at: "2026-01-01T00:00:00Z".into(),
                updated_at: "2026-01-02T00:00:00Z".into(),
            }],
            surah_notes: vec![super::QuranSurahNote {
                surah_id: 36,
                note: "Ya Sin".into(),
                updated_at: "2026-01-03T00:00:00Z".into(),
            }],
        };

        let value = serde_json::to_value(&snapshot).unwrap();
        let object = value.as_object().expect("snapshot serializes to an object");
        let mut top_level: Vec<&str> = object.keys().map(String::as_str).collect();
        top_level.sort_unstable();
        assert_eq!(top_level, vec!["bookmarks", "surah_notes"]);

        let bookmark = object["bookmarks"][0]
            .as_object()
            .expect("bookmark serializes to an object");
        let mut bookmark_keys: Vec<&str> = bookmark.keys().map(String::as_str).collect();
        bookmark_keys.sort_unstable();
        assert_eq!(
            bookmark_keys,
            vec![
                "ayah_number",
                "created_at",
                "note",
                "surah_id",
                "updated_at"
            ]
        );
        assert_eq!(bookmark["surah_id"].as_u64(), Some(2));
        assert_eq!(bookmark["ayah_number"].as_u64(), Some(255));

        let note = object["surah_notes"][0]
            .as_object()
            .expect("surah note serializes to an object");
        let mut note_keys: Vec<&str> = note.keys().map(String::as_str).collect();
        note_keys.sort_unstable();
        assert_eq!(note_keys, vec!["note", "surah_id", "updated_at"]);
        assert_eq!(note["surah_id"].as_u64(), Some(36));
    }

    #[test]
    fn repeated_add_does_not_duplicate_and_keeps_created_at() {
        let conn = conn("cmd-quran-notes-idempotent");
        super::add_quran_bookmark_impl(&conn, 36, 1, None).unwrap();
        conn.execute(
            "UPDATE quran_bookmarks
             SET created_at = '2020-01-01T00:00:00Z'
             WHERE surah_id = 36 AND ayah_number = 1",
            [],
        )
        .unwrap();

        let again = super::add_quran_bookmark_impl(&conn, 36, 1, None).unwrap();
        assert_eq!(again.created_at, "2020-01-01T00:00:00Z");
        assert_ne!(again.updated_at, "2020-01-01T00:00:00Z");
        assert_eq!(
            super::list_quran_bookmarks_impl(&conn)
                .unwrap()
                .bookmarks
                .len(),
            1
        );
    }

    #[test]
    fn add_with_note_and_clear_keep_the_bookmark() {
        let conn = conn("cmd-quran-notes-note-clear");

        let added = super::add_quran_bookmark_impl(&conn, 1, 1, Some("  first  ".into())).unwrap();
        assert_eq!(added.note.as_deref(), Some("first"));

        let cleared = super::set_quran_bookmark_note_impl(&conn, 1, 1, "   ".into()).unwrap();
        assert!(cleared.note.is_none());
        assert_eq!(cleared.created_at, added.created_at);
        assert_eq!(
            super::list_quran_bookmarks_impl(&conn)
                .unwrap()
                .bookmarks
                .len(),
            1
        );
    }

    #[test]
    fn set_note_on_unbookmarked_ayah_returns_friendly_error() {
        let conn = conn("cmd-quran-notes-missing");

        let err = super::set_quran_bookmark_note_impl(&conn, 1, 1, "note".into()).unwrap_err();
        assert!(
            err.contains("no bookmark for surah 1 ayah 1"),
            "unexpected error: {err}"
        );
        assert!(super::list_quran_bookmarks_impl(&conn)
            .unwrap()
            .bookmarks
            .is_empty());
    }

    #[test]
    fn surah_note_save_update_and_clear() {
        let conn = conn("cmd-quran-notes-surah-note");

        assert!(super::get_quran_surah_note_impl(&conn, 18)
            .unwrap()
            .is_none());

        let saved = super::set_quran_surah_note_impl(&conn, 18, "  Themes of mercy  ".into())
            .unwrap()
            .expect("saving a note returns it");
        assert_eq!(saved.note, "Themes of mercy");

        let updated = super::set_quran_surah_note_impl(&conn, 18, "Updated".into())
            .unwrap()
            .unwrap();
        assert_eq!(updated.note, "Updated");
        assert_eq!(
            super::get_quran_surah_note_impl(&conn, 18)
                .unwrap()
                .unwrap()
                .note,
            "Updated"
        );

        assert!(super::set_quran_surah_note_impl(&conn, 18, "  \t ".into())
            .unwrap()
            .is_none());
        assert!(super::get_quran_surah_note_impl(&conn, 18)
            .unwrap()
            .is_none());
        let rows: i64 = conn
            .query_row("SELECT COUNT(*) FROM quran_surah_notes", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(rows, 0, "clearing a surah note deletes the row");
    }

    #[test]
    fn progress_report_update_get_and_summary_ordering() {
        let conn = conn("cmd-quran-notes-progress");

        assert!(super::get_quran_progress_impl(&conn, 2).unwrap().is_none());
        let first = super::report_quran_progress_impl(&conn, 2, 5).unwrap();
        assert_eq!(first.last_ayah, 5);

        let second = super::report_quran_progress_impl(&conn, 2, 255).unwrap();
        assert_eq!(second.last_ayah, 255);
        assert_eq!(
            super::get_quran_progress_impl(&conn, 2)
                .unwrap()
                .unwrap()
                .last_ayah,
            255
        );

        conn.execute("DELETE FROM quran_progress", []).unwrap();
        conn.execute_batch(
            "INSERT INTO quran_progress (surah_id, last_ayah, updated_at) VALUES
                 (2, 255, '2026-01-01T00:00:00Z'),
                 (3, 10, '2026-01-02T00:00:00Z'),
                 (1, 7, '2026-01-02T00:00:00Z'),
                 (4, 1, '2025-12-31T23:59:59Z');",
        )
        .unwrap();

        let summary = super::get_quran_reading_summary_impl(&conn).unwrap();
        let order: Vec<u8> = summary.iter().map(|entry| entry.surah_id).collect();
        assert_eq!(order, vec![1, 3, 2, 4]);
    }

    #[test]
    fn tauri_wrappers_roundtrip_over_mock_ipc() {
        use tauri::test::{get_ipc_response, mock_builder, mock_context, noop_assets};
        use tauri::webview::InvokeRequest;
        use tauri::{ipc::CallbackFn, ipc::InvokeBody, WebviewWindow};

        let app = mock_builder()
            .manage(crate::commands::AppState {
                conn: std::sync::Mutex::new(conn("cmd-quran-notes-ipc")),
                data_dir: crate::commands::test_support::test_dir("cmd-quran-notes-ipc"),
            })
            .invoke_handler(tauri::generate_handler![
                super::list_quran_bookmarks,
                super::get_quran_bookmarks_for_surah,
                super::add_quran_bookmark,
                super::remove_quran_bookmark,
                super::set_quran_bookmark_note,
                super::get_quran_surah_note,
                super::set_quran_surah_note,
                super::report_quran_progress,
                super::get_quran_progress,
                super::get_quran_reading_summary
            ])
            .build(mock_context(noop_assets()))
            .expect("build mock app");

        let webview = WebviewWindow::builder(&app, "main", Default::default())
            .build()
            .expect("build mock webview");

        let invoke = |cmd: &str, body: serde_json::Value| -> serde_json::Value {
            let response = get_ipc_response(
                &webview,
                InvokeRequest {
                    cmd: cmd.into(),
                    callback: CallbackFn(0),
                    error: CallbackFn(1),
                    url: if cfg!(any(windows, target_os = "android")) {
                        "http://tauri.localhost"
                    } else {
                        "tauri://localhost"
                    }
                    .parse()
                    .unwrap(),
                    body: InvokeBody::Json(body),
                    headers: Default::default(),
                    invoke_key: tauri::test::INVOKE_KEY.to_string(),
                },
            )
            .unwrap_or_else(|err| panic!("{cmd} failed over mock IPC: {err}"));
            response
                .deserialize::<serde_json::Value>()
                .unwrap_or_else(|err| panic!("{cmd} returned non-JSON body: {err}"))
        };

        assert_eq!(
            invoke("list_quran_bookmarks", serde_json::json!({})),
            serde_json::json!({ "bookmarks": [], "surah_notes": [] })
        );

        let added = invoke(
            "add_quran_bookmark",
            serde_json::json!({ "surahId": 1, "ayahNumber": 1, "note": "first" }),
        );
        assert_eq!(added["surah_id"], 1);
        assert_eq!(added["ayah_number"], 1);
        assert_eq!(added["note"], "first");

        let for_surah = invoke(
            "get_quran_bookmarks_for_surah",
            serde_json::json!({ "surahId": 1 }),
        );
        assert_eq!(for_surah.as_array().map(Vec::len), Some(1));
        assert_eq!(for_surah[0]["ayah_number"], 1);

        let noted = invoke(
            "set_quran_bookmark_note",
            serde_json::json!({ "surahId": 1, "ayahNumber": 1, "note": "updated" }),
        );
        assert_eq!(noted["note"], "updated");

        assert_eq!(
            invoke("get_quran_surah_note", serde_json::json!({ "surahId": 1 })),
            serde_json::Value::Null
        );

        let saved = invoke(
            "set_quran_surah_note",
            serde_json::json!({ "surahId": 1, "note": "The Opening" }),
        );
        assert_eq!(saved["surah_id"], 1);
        assert_eq!(saved["note"], "The Opening");

        let loaded = invoke("get_quran_surah_note", serde_json::json!({ "surahId": 1 }));
        assert_eq!(loaded["note"], "The Opening");

        let reported = invoke(
            "report_quran_progress",
            serde_json::json!({ "surahId": 2, "lastAyah": 5 }),
        );
        assert_eq!(reported["surah_id"], 2);
        assert_eq!(reported["last_ayah"], 5);

        let progress = invoke("get_quran_progress", serde_json::json!({ "surahId": 2 }));
        assert_eq!(progress["last_ayah"], 5);

        let summary = invoke("get_quran_reading_summary", serde_json::json!({}));
        assert_eq!(summary.as_array().map(Vec::len), Some(1));
        assert_eq!(summary[0]["surah_id"], 2);

        assert_eq!(
            invoke(
                "remove_quran_bookmark",
                serde_json::json!({ "surahId": 1, "ayahNumber": 1 })
            ),
            serde_json::json!(true)
        );
    }

    #[test]
    fn invalid_ids_and_over_limit_notes_return_friendly_errors() {
        let conn = conn("cmd-quran-notes-invalid");

        for surah_id in [0u8, 115u8] {
            let err = super::add_quran_bookmark_impl(&conn, surah_id, 1, None).unwrap_err();
            assert!(
                err.contains("surah must be between 1 and 114")
                    && err.contains(&surah_id.to_string()),
                "unexpected error: {err}"
            );
        }

        let err = super::add_quran_bookmark_impl(&conn, 1, 8, None).unwrap_err();
        assert!(
            err.contains("ayah 8 is out of range for surah 1"),
            "unexpected error: {err}"
        );

        let long_bookmark_note = "a".repeat(501);
        let err =
            super::add_quran_bookmark_impl(&conn, 1, 1, Some(long_bookmark_note)).unwrap_err();
        assert!(
            err.contains("501") && err.contains("500"),
            "unexpected error: {err}"
        );

        let long_surah_note = "b".repeat(2001);
        let err = super::set_quran_surah_note_impl(&conn, 1, long_surah_note).unwrap_err();
        assert!(
            err.contains("2001") && err.contains("2000"),
            "unexpected error: {err}"
        );

        assert!(super::list_quran_bookmarks_impl(&conn)
            .unwrap()
            .bookmarks
            .is_empty());
        assert!(super::get_quran_surah_note_impl(&conn, 1)
            .unwrap()
            .is_none());
    }
}
