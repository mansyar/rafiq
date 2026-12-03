//! Quran bookmarks, surah study notes, and per-surah reading progress.
//!
//! Only positions, note text, and timestamps are persisted — scripture and
//! translation text stay in the bundled Quran asset (FR-11).

use std::error::Error;
use std::fmt;

use chrono::{SecondsFormat, Utc};
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::Serialize;

use crate::quran::get_surah;

/// Maximum bookmark-note length in characters, measured after trimming.
pub const BOOKMARK_NOTE_MAX_CHARS: usize = 500;
/// Maximum surah-note length in characters, measured after trimming.
pub const SURAH_NOTE_MAX_CHARS: usize = 2000;

/// A bookmarked ayah with its optional study note.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct QuranBookmark {
    pub surah_id: u8,
    pub ayah_number: u16,
    pub note: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

/// The single study note attached to a surah.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct QuranSurahNote {
    pub surah_id: u8,
    pub note: String,
    pub updated_at: String,
}

/// Last-read position for one surah.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct QuranProgress {
    pub surah_id: u8,
    pub last_ayah: u16,
    pub updated_at: String,
}

/// One row of the reading summary, most recently read first.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct QuranReadingSummaryEntry {
    pub surah_id: u8,
    pub last_ayah: u16,
    pub updated_at: String,
}

/// Validation or storage failure from [`QuranNotesRepo`].
#[derive(Debug)]
pub enum QuranNotesError {
    /// The surah ID is outside the bundled Quran (1..=114).
    InvalidSurah(u8),
    /// The ayah number is outside the selected surah's range.
    InvalidAyah { surah_id: u8, ayah_number: u16 },
    /// A note update targeted an ayah that is not bookmarked.
    BookmarkNotFound { surah_id: u8, ayah_number: u16 },
    /// A note exceeded its character limit after trimming.
    NoteTooLong { limit: usize, actual: usize },
    /// The underlying SQLite operation failed.
    Storage(rusqlite::Error),
}

impl fmt::Display for QuranNotesError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidSurah(surah_id) => {
                write!(f, "surah must be between 1 and 114 (got {surah_id})")
            }
            Self::InvalidAyah {
                surah_id,
                ayah_number,
            } => write!(f, "ayah {ayah_number} is out of range for surah {surah_id}"),
            Self::BookmarkNotFound {
                surah_id,
                ayah_number,
            } => write!(f, "no bookmark for surah {surah_id} ayah {ayah_number}"),
            Self::NoteTooLong { limit, actual } => {
                write!(f, "note is {actual} characters; the limit is {limit}")
            }
            Self::Storage(err) => write!(f, "storage error: {err}"),
        }
    }
}

impl Error for QuranNotesError {
    fn source(&self) -> Option<&(dyn Error + 'static)> {
        match self {
            Self::Storage(err) => Some(err),
            _ => None,
        }
    }
}

impl From<rusqlite::Error> for QuranNotesError {
    fn from(err: rusqlite::Error) -> Self {
        Self::Storage(err)
    }
}

/// Single owner of the Quran notes tables.
pub struct QuranNotesRepo<'a> {
    conn: &'a Connection,
}

impl<'a> QuranNotesRepo<'a> {
    pub fn new(conn: &'a Connection) -> Self {
        Self { conn }
    }

    /// Bookmarks in Mushaf order (`surah_id`, then `ayah_number`).
    pub fn list_bookmarks(&self) -> Result<Vec<QuranBookmark>, QuranNotesError> {
        let mut stmt = self.conn.prepare(
            "SELECT surah_id, ayah_number, note, created_at, updated_at
             FROM quran_bookmarks
             ORDER BY surah_id ASC, ayah_number ASC",
        )?;
        let rows = stmt.query_map([], row_to_bookmark)?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    }

    /// All surah study notes, ordered by ascending surah ID.
    pub fn list_surah_notes(&self) -> Result<Vec<QuranSurahNote>, QuranNotesError> {
        let mut stmt = self.conn.prepare(
            "SELECT surah_id, note, updated_at
             FROM quran_surah_notes
             ORDER BY surah_id ASC",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(QuranSurahNote {
                surah_id: row.get::<_, i64>(0)? as u8,
                note: row.get(1)?,
                updated_at: row.get(2)?,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    }

    /// Bookmarks for one surah, in ayah order.
    pub fn bookmarks_for_surah(&self, surah_id: u8) -> Result<Vec<QuranBookmark>, QuranNotesError> {
        ensure_surah(surah_id)?;
        let mut stmt = self.conn.prepare(
            "SELECT surah_id, ayah_number, note, created_at, updated_at
             FROM quran_bookmarks
             WHERE surah_id = ?1
             ORDER BY ayah_number ASC",
        )?;
        let rows = stmt.query_map([i64::from(surah_id)], row_to_bookmark)?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    }

    /// One bookmark, if the ayah is bookmarked.
    pub fn get_bookmark(
        &self,
        surah_id: u8,
        ayah_number: u16,
    ) -> Result<Option<QuranBookmark>, QuranNotesError> {
        Ok(self
            .conn
            .query_row(
                "SELECT surah_id, ayah_number, note, created_at, updated_at
                 FROM quran_bookmarks
                 WHERE surah_id = ?1 AND ayah_number = ?2",
                params![i64::from(surah_id), i64::from(ayah_number)],
                row_to_bookmark,
            )
            .optional()?)
    }

    /// Creates or updates a bookmark. Re-adding keeps `created_at`, refreshes
    /// `updated_at`, and only replaces the note when one is supplied.
    pub fn add_bookmark(
        &self,
        surah_id: u8,
        ayah_number: u16,
        note: Option<&str>,
    ) -> Result<QuranBookmark, QuranNotesError> {
        ensure_ayah(surah_id, ayah_number)?;
        let note = match note {
            Some(note) => normalize_note(note, BOOKMARK_NOTE_MAX_CHARS)?,
            None => None,
        };
        let now = now_iso8601();
        self.conn.execute(
            "INSERT INTO quran_bookmarks (surah_id, ayah_number, note, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?4)
             ON CONFLICT(surah_id, ayah_number) DO UPDATE SET
                 note = COALESCE(excluded.note, quran_bookmarks.note),
                 updated_at = excluded.updated_at",
            params![i64::from(surah_id), i64::from(ayah_number), note, now],
        )?;
        self.get_bookmark(surah_id, ayah_number)?
            .ok_or(QuranNotesError::BookmarkNotFound {
                surah_id,
                ayah_number,
            })
    }

    /// Removes a bookmark. Returns `true` when a row was deleted.
    pub fn remove_bookmark(&self, surah_id: u8, ayah_number: u16) -> Result<bool, QuranNotesError> {
        ensure_ayah(surah_id, ayah_number)?;
        let deleted = self.conn.execute(
            "DELETE FROM quran_bookmarks WHERE surah_id = ?1 AND ayah_number = ?2",
            params![i64::from(surah_id), i64::from(ayah_number)],
        )?;
        Ok(deleted > 0)
    }

    /// Replaces a bookmark's note. Whitespace-only notes clear it to `NULL`.
    /// Requires an existing bookmark.
    pub fn set_bookmark_note(
        &self,
        surah_id: u8,
        ayah_number: u16,
        note: &str,
    ) -> Result<QuranBookmark, QuranNotesError> {
        ensure_ayah(surah_id, ayah_number)?;
        let note = normalize_note(note, BOOKMARK_NOTE_MAX_CHARS)?;
        let updated = self.conn.execute(
            "UPDATE quran_bookmarks
             SET note = ?3, updated_at = ?4
             WHERE surah_id = ?1 AND ayah_number = ?2",
            params![
                i64::from(surah_id),
                i64::from(ayah_number),
                note,
                now_iso8601()
            ],
        )?;
        if updated == 0 {
            return Err(QuranNotesError::BookmarkNotFound {
                surah_id,
                ayah_number,
            });
        }
        self.get_bookmark(surah_id, ayah_number)?
            .ok_or(QuranNotesError::BookmarkNotFound {
                surah_id,
                ayah_number,
            })
    }

    /// The surah's study note, if one is saved.
    pub fn get_surah_note(&self, surah_id: u8) -> Result<Option<QuranSurahNote>, QuranNotesError> {
        ensure_surah(surah_id)?;
        Ok(self
            .conn
            .query_row(
                "SELECT surah_id, note, updated_at
                 FROM quran_surah_notes
                 WHERE surah_id = ?1",
                [i64::from(surah_id)],
                |row| {
                    Ok(QuranSurahNote {
                        surah_id: row.get::<_, i64>(0)? as u8,
                        note: row.get(1)?,
                        updated_at: row.get(2)?,
                    })
                },
            )
            .optional()?)
    }

    /// Sets or updates a surah's note. A whitespace-only note deletes the row
    /// and returns `None`.
    pub fn set_surah_note(
        &self,
        surah_id: u8,
        note: &str,
    ) -> Result<Option<QuranSurahNote>, QuranNotesError> {
        ensure_surah(surah_id)?;
        let Some(note) = normalize_note(note, SURAH_NOTE_MAX_CHARS)? else {
            self.conn.execute(
                "DELETE FROM quran_surah_notes WHERE surah_id = ?1",
                [i64::from(surah_id)],
            )?;
            return Ok(None);
        };
        let now = now_iso8601();
        self.conn.execute(
            "INSERT INTO quran_surah_notes (surah_id, note, updated_at)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(surah_id) DO UPDATE SET
                 note = excluded.note,
                 updated_at = excluded.updated_at",
            params![i64::from(surah_id), note, now],
        )?;
        Ok(Some(QuranSurahNote {
            surah_id,
            note,
            updated_at: now,
        }))
    }

    /// Records the last ayah read in a surah, replacing any earlier position.
    pub fn report_progress(
        &self,
        surah_id: u8,
        last_ayah: u16,
    ) -> Result<QuranProgress, QuranNotesError> {
        ensure_ayah(surah_id, last_ayah)?;
        let now = now_iso8601();
        self.conn.execute(
            "INSERT INTO quran_progress (surah_id, last_ayah, updated_at)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(surah_id) DO UPDATE SET
                 last_ayah = excluded.last_ayah,
                 updated_at = excluded.updated_at",
            params![i64::from(surah_id), i64::from(last_ayah), now],
        )?;
        Ok(QuranProgress {
            surah_id,
            last_ayah,
            updated_at: now,
        })
    }

    /// The recorded position for one surah, if any.
    pub fn get_progress(&self, surah_id: u8) -> Result<Option<QuranProgress>, QuranNotesError> {
        ensure_surah(surah_id)?;
        Ok(self
            .conn
            .query_row(
                "SELECT surah_id, last_ayah, updated_at
                 FROM quran_progress
                 WHERE surah_id = ?1",
                [i64::from(surah_id)],
                |row| {
                    Ok(QuranProgress {
                        surah_id: row.get::<_, i64>(0)? as u8,
                        last_ayah: row.get::<_, i64>(1)? as u16,
                        updated_at: row.get(2)?,
                    })
                },
            )
            .optional()?)
    }

    /// All recorded positions, most recently read first; ties break by
    /// ascending surah ID so the order is deterministic.
    pub fn reading_summary(&self) -> Result<Vec<QuranReadingSummaryEntry>, QuranNotesError> {
        let mut stmt = self.conn.prepare(
            "SELECT surah_id, last_ayah, updated_at
             FROM quran_progress
             ORDER BY updated_at DESC, surah_id ASC",
        )?;
        let rows = stmt.query_map([], |row| {
            Ok(QuranReadingSummaryEntry {
                surah_id: row.get::<_, i64>(0)? as u8,
                last_ayah: row.get::<_, i64>(1)? as u16,
                updated_at: row.get(2)?,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    }
}

fn row_to_bookmark(row: &Row<'_>) -> rusqlite::Result<QuranBookmark> {
    Ok(QuranBookmark {
        surah_id: row.get::<_, i64>(0)? as u8,
        ayah_number: row.get::<_, i64>(1)? as u16,
        note: row.get(2)?,
        created_at: row.get(3)?,
        updated_at: row.get(4)?,
    })
}

fn now_iso8601() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}

fn ensure_surah(surah_id: u8) -> Result<(), QuranNotesError> {
    get_surah(surah_id)
        .map(|_| ())
        .ok_or(QuranNotesError::InvalidSurah(surah_id))
}

fn ensure_ayah(surah_id: u8, ayah_number: u16) -> Result<(), QuranNotesError> {
    let surah = get_surah(surah_id).ok_or(QuranNotesError::InvalidSurah(surah_id))?;
    if ayah_number == 0 || usize::from(ayah_number) > surah.ayah_count {
        return Err(QuranNotesError::InvalidAyah {
            surah_id,
            ayah_number,
        });
    }
    Ok(())
}

/// Trims surrounding whitespace, treating a blank note as absent. Limits count
/// Unicode characters, matching SQLite's `length()` on text.
fn normalize_note(note: &str, limit: usize) -> Result<Option<String>, QuranNotesError> {
    let trimmed = note.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    let actual = trimmed.chars().count();
    if actual > limit {
        return Err(QuranNotesError::NoteTooLong { limit, actual });
    }
    Ok(Some(trimmed.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::storage::test_memory_db;

    #[test]
    fn add_upsert_list_and_remove_bookmarks() {
        let conn = test_memory_db();
        let repo = QuranNotesRepo::new(&conn);

        let first = repo
            .add_bookmark(2, 255, Some("  Ayat al-Kursi  "))
            .unwrap();
        assert_eq!((first.surah_id, first.ayah_number), (2, 255));
        assert_eq!(first.note.as_deref(), Some("Ayat al-Kursi"));
        assert_eq!(first.created_at, first.updated_at);

        repo.add_bookmark(1, 1, None).unwrap();
        repo.add_bookmark(1, 7, None).unwrap();

        conn.execute(
            "UPDATE quran_bookmarks
             SET created_at = '2020-01-01T00:00:00Z'
             WHERE surah_id = 2 AND ayah_number = 255",
            [],
        )
        .unwrap();
        let again = repo.add_bookmark(2, 255, None).unwrap();
        assert_eq!(again.created_at, "2020-01-01T00:00:00Z");
        assert_ne!(again.updated_at, "2020-01-01T00:00:00Z");
        assert_eq!(
            again.note.as_deref(),
            Some("Ayat al-Kursi"),
            "re-adding without a note keeps the existing note"
        );

        let bookmarks = repo.list_bookmarks().unwrap();
        let order: Vec<(u8, u16)> = bookmarks
            .iter()
            .map(|bookmark| (bookmark.surah_id, bookmark.ayah_number))
            .collect();
        assert_eq!(order, vec![(1, 1), (1, 7), (2, 255)]);
        assert_eq!(repo.bookmarks_for_surah(1).unwrap().len(), 2);

        assert!(repo.remove_bookmark(1, 7).unwrap());
        assert!(!repo.remove_bookmark(1, 7).unwrap());
        assert_eq!(repo.list_bookmarks().unwrap().len(), 2);
    }

    #[test]
    fn set_bookmark_note_updates_and_clears_without_moving_created_at() {
        let conn = test_memory_db();
        let repo = QuranNotesRepo::new(&conn);

        let created = repo.add_bookmark(36, 1, Some("initial")).unwrap();
        let updated = repo.set_bookmark_note(36, 1, "  revised  ").unwrap();
        assert_eq!(updated.note.as_deref(), Some("revised"));
        assert_eq!(updated.created_at, created.created_at);

        let cleared = repo.set_bookmark_note(36, 1, " \t\n ").unwrap();
        assert_eq!(cleared.note, None);
        assert!(
            repo.get_bookmark(36, 1).unwrap().is_some(),
            "clearing the note keeps the bookmark"
        );
    }

    #[test]
    fn set_bookmark_note_requires_an_existing_bookmark() {
        let conn = test_memory_db();
        let repo = QuranNotesRepo::new(&conn);

        let err = repo.set_bookmark_note(1, 1, "note").unwrap_err();
        assert!(matches!(
            err,
            QuranNotesError::BookmarkNotFound {
                surah_id: 1,
                ayah_number: 1
            }
        ));
        assert_eq!(repo.list_bookmarks().unwrap().len(), 0);
    }

    #[test]
    fn bookmark_notes_are_trimmed_and_limited_to_500_characters() {
        let conn = test_memory_db();
        let repo = QuranNotesRepo::new(&conn);

        let at_limit = "a".repeat(BOOKMARK_NOTE_MAX_CHARS);
        let saved = repo
            .add_bookmark(1, 1, Some(&format!("  {at_limit}  ")))
            .unwrap();
        assert_eq!(saved.note.as_deref(), Some(at_limit.as_str()));

        let too_long = "a".repeat(BOOKMARK_NOTE_MAX_CHARS + 1);
        let err = repo.add_bookmark(1, 2, Some(&too_long)).unwrap_err();
        assert!(matches!(
            err,
            QuranNotesError::NoteTooLong {
                limit: 500,
                actual: 501
            }
        ));
        assert!(
            repo.get_bookmark(1, 2).unwrap().is_none(),
            "rejected note must not create a row"
        );

        let blank = repo.add_bookmark(1, 2, Some(" \t\n ")).unwrap();
        assert_eq!(blank.note, None);
        assert!(repo.get_bookmark(1, 2).unwrap().is_some());

        let multibyte = "ب".repeat(BOOKMARK_NOTE_MAX_CHARS);
        assert!(repo.add_bookmark(1, 3, Some(&multibyte)).is_ok());
    }

    #[test]
    fn bookmark_note_limits_count_astral_characters_as_single_code_points() {
        let conn = test_memory_db();
        let repo = QuranNotesRepo::new(&conn);

        let at_limit = "🌙".repeat(BOOKMARK_NOTE_MAX_CHARS);
        let saved = repo.add_bookmark(1, 1, Some(&at_limit)).unwrap();
        assert_eq!(saved.note.as_deref(), Some(at_limit.as_str()));

        let too_long = "🌙".repeat(BOOKMARK_NOTE_MAX_CHARS + 1);
        let err = repo.add_bookmark(1, 2, Some(&too_long)).unwrap_err();
        assert!(matches!(
            err,
            QuranNotesError::NoteTooLong {
                limit: 500,
                actual: 501
            }
        ));
        assert!(
            repo.get_bookmark(1, 2).unwrap().is_none(),
            "rejected astral note must not create a row"
        );
    }

    #[test]
    fn surah_notes_set_update_and_clear_by_deleting_the_row() {
        let conn = test_memory_db();
        let repo = QuranNotesRepo::new(&conn);

        assert!(repo.get_surah_note(18).unwrap().is_none());

        let saved = repo
            .set_surah_note(18, "  Themes of mercy  ")
            .unwrap()
            .unwrap();
        assert_eq!(saved.note, "Themes of mercy");
        assert_eq!(
            repo.get_surah_note(18).unwrap().unwrap().note,
            "Themes of mercy"
        );

        let updated = repo.set_surah_note(18, "Updated").unwrap().unwrap();
        assert_eq!(updated.note, "Updated");
        assert_eq!(repo.get_surah_note(18).unwrap().unwrap().note, "Updated");

        assert!(repo.set_surah_note(18, "   ").unwrap().is_none());
        assert!(repo.get_surah_note(18).unwrap().is_none());
        let rows: i64 = conn
            .query_row("SELECT COUNT(*) FROM quran_surah_notes", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(rows, 0, "clearing a surah note deletes the row");
    }

    #[test]
    fn surah_notes_are_limited_to_2000_characters() {
        let conn = test_memory_db();
        let repo = QuranNotesRepo::new(&conn);

        let at_limit = "b".repeat(SURAH_NOTE_MAX_CHARS);
        let saved = repo.set_surah_note(1, &at_limit).unwrap().unwrap();
        assert_eq!(saved.note.chars().count(), SURAH_NOTE_MAX_CHARS);

        let too_long = "b".repeat(SURAH_NOTE_MAX_CHARS + 1);
        let err = repo.set_surah_note(2, &too_long).unwrap_err();
        assert!(matches!(
            err,
            QuranNotesError::NoteTooLong {
                limit: 2000,
                actual: 2001
            }
        ));
        assert!(repo.get_surah_note(2).unwrap().is_none());
    }

    #[test]
    fn surah_notes_list_in_ascending_surah_order() {
        let conn = test_memory_db();
        let repo = QuranNotesRepo::new(&conn);

        repo.set_surah_note(36, "Ya Sin").unwrap();
        repo.set_surah_note(2, "The Cow").unwrap();
        repo.set_surah_note(18, "The Cave").unwrap();

        let notes = repo.list_surah_notes().unwrap();
        let order: Vec<u8> = notes.iter().map(|note| note.surah_id).collect();
        assert_eq!(order, vec![2, 18, 36]);
        assert_eq!(notes[1].note, "The Cave");
    }

    #[test]
    fn progress_is_upserted_and_read_back() {
        let conn = test_memory_db();
        let repo = QuranNotesRepo::new(&conn);

        assert!(repo.get_progress(2).unwrap().is_none());

        let first = repo.report_progress(2, 5).unwrap();
        assert_eq!((first.surah_id, first.last_ayah), (2, 5));
        assert_eq!(repo.get_progress(2).unwrap().unwrap().last_ayah, 5);

        let second = repo.report_progress(2, 255).unwrap();
        assert_eq!(second.last_ayah, 255);
        assert!(
            second.updated_at.contains('.'),
            "timestamps keep millisecond precision: {}",
            second.updated_at
        );
        assert_eq!(repo.get_progress(2).unwrap().unwrap().last_ayah, 255);
        assert_eq!(repo.reading_summary().unwrap().len(), 1);
    }

    #[test]
    fn reading_summary_orders_same_second_writes_by_milliseconds() {
        let conn = test_memory_db();
        conn.execute_batch(
            "INSERT INTO quran_progress (surah_id, last_ayah, updated_at) VALUES
                 (2, 5, '2026-01-01T00:00:00.100Z'),
                 (1, 7, '2026-01-01T00:00:00.900Z');",
        )
        .unwrap();

        let repo = QuranNotesRepo::new(&conn);
        let summary = repo.reading_summary().unwrap();
        assert_eq!(summary[0].surah_id, 1, "the later write sorts first");
        assert_eq!(summary[1].surah_id, 2);
    }

    #[test]
    fn reading_summary_orders_by_updated_at_then_surah() {
        let conn = test_memory_db();
        conn.execute_batch(
            "INSERT INTO quran_progress (surah_id, last_ayah, updated_at) VALUES
                 (2, 5, '2026-01-01T00:00:00Z'),
                 (3, 10, '2026-01-02T00:00:00Z'),
                 (1, 7, '2026-01-02T00:00:00Z'),
                 (4, 1, '2025-12-31T23:59:59Z');",
        )
        .unwrap();

        let repo = QuranNotesRepo::new(&conn);
        let order: Vec<u8> = repo
            .reading_summary()
            .unwrap()
            .iter()
            .map(|entry| entry.surah_id)
            .collect();
        assert_eq!(order, vec![1, 3, 2, 4]);
    }

    #[test]
    fn invalid_surahs_and_ayahs_are_rejected_before_writing() {
        let conn = test_memory_db();
        let repo = QuranNotesRepo::new(&conn);

        for surah_id in [0u8, 115u8] {
            let err = repo.add_bookmark(surah_id, 1, None).unwrap_err();
            assert!(matches!(err, QuranNotesError::InvalidSurah(id) if id == surah_id));
            let err = repo.set_surah_note(surah_id, "note").unwrap_err();
            assert!(matches!(err, QuranNotesError::InvalidSurah(id) if id == surah_id));
            let err = repo.report_progress(surah_id, 1).unwrap_err();
            assert!(matches!(err, QuranNotesError::InvalidSurah(id) if id == surah_id));
            assert!(repo.get_surah_note(surah_id).is_err());
            assert!(repo.bookmarks_for_surah(surah_id).is_err());
            assert!(repo.get_progress(surah_id).is_err());
        }

        // Al-Fatiha has 7 ayahs; Al-Baqarah has 286.
        let err = repo.add_bookmark(1, 8, None).unwrap_err();
        assert!(matches!(
            err,
            QuranNotesError::InvalidAyah {
                surah_id: 1,
                ayah_number: 8
            }
        ));
        let err = repo.report_progress(2, 287).unwrap_err();
        assert!(matches!(
            err,
            QuranNotesError::InvalidAyah {
                surah_id: 2,
                ayah_number: 287
            }
        ));
        let err = repo.report_progress(2, 0).unwrap_err();
        assert!(matches!(
            err,
            QuranNotesError::InvalidAyah { ayah_number: 0, .. }
        ));

        assert_eq!(repo.list_bookmarks().unwrap().len(), 0);
        assert_eq!(repo.reading_summary().unwrap().len(), 0);
        let surah_notes: i64 = conn
            .query_row("SELECT COUNT(*) FROM quran_surah_notes", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(surah_notes, 0);
    }

    #[test]
    fn boundary_ayahs_are_accepted() {
        let conn = test_memory_db();
        let repo = QuranNotesRepo::new(&conn);

        assert!(repo.add_bookmark(1, 7, None).is_ok());
        assert!(repo.add_bookmark(2, 286, None).is_ok());
        assert!(repo.report_progress(114, 6).is_ok());
    }
}
