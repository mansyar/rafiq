# Phase 2 Verification — Tauri Command Family and Contract

- **Status:** verified
- **Branch:** `feat/20261203-quran-bookmarks-notes-progress`
- **Base:** `55f65a65b486386391f23884e755d6917f7e46a6`
- **Head:** `6f4be2453e32d9a391be9960c48b2f82e7574038`
- **Gate:** `pnpm verify` → exit 0

## Tasks

| Task | Status | Notes |
| --- | --- | --- |
| P2.T1.1 | done | Ten `*_impl` functions plus thin `#[tauri::command]` wrappers in `src-tauri/src/commands/quran_notes.rs`; each wrapper takes `state: State<'_, AppState>` and locks the shared connection. |
| P2.T1.2 | done | `QuranNotesError` mapped through `Display` into `String`; no validation duplicated in the command layer. |
| P2.T2.1 | done | `mod quran_notes;` added; ten handlers inserted after `quran::get_daily_content` and before `log::log_prayer`. |
| P2.T2.2 | done | `EXPECTED_COMMANDS` grown from `[&str; 34]` to `[&str; 44]` at the same insertion point; size-test `SOURCES` grown to 10 entries. |
| P2.T3.1 | done | Eight colocated tests cover empty state, roundtrip, idempotent repeats, note create/clear, missing bookmark, surah-note save/update/clear, progress + summary ordering, and friendly validation errors. |
| P2.T4 | done | Gate run and evidence recorded. |

## Files

- `src-tauri/src/commands/quran_notes.rs` (new, 239 production lines; budget 400)
- `src-tauri/src/commands.rs` (module declaration, handler registration, contract array, size sources)

## Command contract (44 names, exact order)

```text
get_setting
set_setting
db_status
get_prayer_times
get_location
set_location
search_cities
get_city_by_id
get_resolved_location
get_next_prayer
reschedule_prayer_notifications
trigger_test_prayer
list_surahs
get_surah
search_surahs
get_quran_translation
set_quran_translation
get_daily_content
list_quran_bookmarks
get_quran_bookmarks_for_surah
add_quran_bookmark
remove_quran_bookmark
set_quran_bookmark_note
get_quran_surah_note
set_quran_surah_note
report_quran_progress
get_quran_progress
get_quran_reading_summary
log_prayer
delete_log_entry
get_prayer_log
get_log_month
get_log_analytics
hijri_from_gregorian
hijri_to_gregorian
hijri_month_grid
today_hijri
get_upcoming_hijri_events
fetch_ayah_audio
get_recitation_state
report_played_position
get_recitation_cache_summary
delete_recitation_cache
set_tray_labels
```

## Command error mapping

| Command | Repo call | Error → `String` |
| --- | --- | --- |
| `list_quran_bookmarks` | `list_bookmarks` | `QuranNotesError::Display` |
| `get_quran_bookmarks_for_surah` | `bookmarks_for_surah` | `QuranNotesError::Display` (invalid surah) |
| `add_quran_bookmark` | `add_bookmark` | `QuranNotesError::Display` (surah/ayah/limit) |
| `remove_quran_bookmark` | `remove_bookmark` | `QuranNotesError::Display` (surah/ayah) |
| `set_quran_bookmark_note` | `set_bookmark_note` | `QuranNotesError::Display` (missing bookmark/limit) |
| `get_quran_surah_note` | `get_surah_note` | `QuranNotesError::Display` (invalid surah) |
| `set_quran_surah_note` | `set_surah_note` | `QuranNotesError::Display` (surah/limit) |
| `report_quran_progress` | `report_progress` | `QuranNotesError::Display` (surah/ayah) |
| `get_quran_progress` | `get_progress` | `QuranNotesError::Display` (invalid surah) |
| `get_quran_reading_summary` | `reading_summary` | `QuranNotesError::Display` |

Friendly strings observed in tests: `surah must be between 1 and 114 (got N)`,
`ayah N is out of range for surah M`, `no bookmark for surah N ayah M`,
`note is N characters; the limit is L`.

## Commands and results

| Command | Result |
| --- | --- |
| `pnpm verify` | exit 0 |
| `pnpm check:versions` | ok (`1.4.1` across package/tauri/app/core/lock) |
| `pnpm check:ui` (biome + tsc) | 162 files checked, no findings |
| `pnpm test` (vitest) | 36 files, 293 tests passed |
| `pnpm test:audit` | 25 tests passed |
| `pnpm test:diff-coverage` | 21 tests passed |
| `pnpm test:native-smoke` | 18 tests passed |
| `pnpm test:schema-compat` | 10 tests passed |
| `pnpm check:rust` (fmt + clippy `-D warnings`) | clean |
| `cargo test --workspace` | 323 tests passed, 0 failed |

Totals: 293 Vitest + 74 Node script tests + 323 Rust tests = 690 tests passing.

New tests (8): `untouched_database_returns_empty_lists_and_none`,
`add_list_and_remove_bookmark_roundtrip`,
`repeated_add_does_not_duplicate_and_keeps_created_at`,
`add_with_note_and_clear_keep_the_bookmark`,
`set_note_on_unbookmarked_ayah_returns_friendly_error`,
`surah_note_save_update_and_clear`,
`progress_report_update_get_and_summary_ordering`,
`invalid_ids_and_over_limit_notes_return_friendly_errors`.

## Deviations

- One formatting-only gate failure was fixed with `cargo fmt --all` before the
  passing gate run.
- Two initially written test expectations were corrected before the final gate:
  the idempotency test compares `updated_at` against the pinned old timestamp
  rather than the first call (timestamps are second-precision), and the summary
  test deletes the live progress row before seeding explicit ordering fixtures.
  No production code changed for either.

## Primary verification

- **Independent gate:** `pnpm verify` at `6f4be2453e32d9a391be9960c48b2f82e7574038`,
  exit 0; log `.conductor/evidence/phase-2-quran-notes-primary.log`.
- Biome checked 162 files; tsc clean; Vitest 36 files / 293 tests.
- Rust 323 tests passed: 132 app + 6 integration + 185 core; rustfmt and
  Clippy `-D warnings` clean.
- Contract tests independently rerun:
  `cargo test -p rafiq --lib commands::contract_tests` -> 2 passed,
  130 filtered; `[&str; 44]` matches registered order.
- Diff scope checked: only `src-tauri/src/commands.rs` and
  `src-tauri/src/commands/quran_notes.rs` changed; ten handlers follow
  `quran::get_daily_content`; size test includes the new module.
- `git diff --check 55f65a6..HEAD` is clean.
