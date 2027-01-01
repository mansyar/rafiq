# Phase 6 Verification — Quran Suite Screens

- Track: `20270101-blood-experimental-rewrite`
- Phase: 6 — Quran Suite Screens (P6.T1–P6.T5)
- Date: 2027-01-01
- Branch: `refactor/20270101-blood-experimental-rewrite`
- Base: `232cb64ada6f8c66e6289568488c24983e9af0a2`
- Head at verification: `5a6bfaf7f3fa71009fc96177ed892655e95b50d6` (evidence committed after; see commits below)
- Result: **verified** — `cd blood && blood check && blood lint && blood test` all exit 0; 205 tests pass, 0 fail.

## Commits

| SHA | Subject |
| --- | --- |
| `2a4d5dc` | feat(quran): add follow-scroll controller and Quran strings |
| `787b12b` | feat(quran): wire list, reader, search and bookmarks screens |
| `5a6bfaf` | test(quran): cover list reader search bookmarks and follow-scroll |

## Commands

| Command | Exit code | Output |
| --- | --- | --- |
| `cd blood && blood check` | 0 | `ok: check` |
| `cd blood && blood lint` | 0 | advice-level findings only (needless_clone on read-borrow params, unmarked_copy); no warnings in new Phase 6 files |
| `cd blood && blood test` | 0 | `ok listed=0 picked=205 executed=80 passed=205 failed=0 skipped=0 refused=0 cached=125` |

The chain was re-run at committed head `5a6bfaf` with identical results (run as the three component commands in `blood/`).

## Acceptance criteria

| AC | Requirement | Evidence |
| --- | --- | --- |
| AC-3 | 114 surahs / 6236 ayahs, 3 translations per ayah, token-AND Mushaf-ordered search with limit clamp 1–50, bookmark/note length and uniqueness rules, progress record/continue | `blood/ui/quran_list_tests.blood` bundled 114 rendering, `blood/ui/quran_search_tests.blood` clamp + domain `search_ayahs` spans + bundled "Merciful", `blood/ui/quran_reader_tests.blood` 500-char limit, `blood/ui/quran_bookmarks_tests.blood` temp-SQLite round-trips, `blood/ui/phase6_tests.blood` Continue-reading |
| AC-5 | Headless every screen EN/ID, palette/shortcut/Escape/typing suppression, RTL metadata, catalog parity | `blood/ui/phase6_tests.blood` EN/ID + catalog parity + shortcut suppression, `blood/ui/quran_reader_tests.blood` RTL direction/`ar` locale tag, `blood/ui/quran_search_tests.blood` typing suppression |
| AC-7 | Recitation follow-scroll controller transitions | `blood/ui/follow_scroll_tests.blood`, `blood/ui/quran_reader_tests.blood` follow-scroll flow (suspend → jump-back → stable stop) |

## Delivered

- **P6.T1 List + search** (`blood/ui/quran_list.blood`, `blood/ui/quran_search.blood`): one row per surah (localized name, subtitle, Arabic name via `rafiq.ui.text.draw`), domain `search_surahs` filtering, empty state; full-text search over Arabic + all translations via domain `search_ayahs`, UI limit clamped 1–50, highlighted excerpts built from domain spans (`«…»`), total count, empty/hint states, activation jumps to surah/ayah. Search fields set `text_editing` so global shortcuts suppress while typing.
- **P6.T2 Reader** (`blood/ui/quran_reader.blood`): Arabic Uthmani via `rafiq.ui.text.draw` (RTL + `ar` locale), translation switcher Rowwad (domain Sahih) / Clear Quran / Kemenag plus optional parallel view, surah header with prev/next, ayah jump field (clamped per-surah), current-ayah tracking. Renders a bounded window of 20 ayahs (`WINDOW_SIZE`); a headless test proves Al-Baqarah draws under 250 declarations and jumping brings the target into the window.
- **P6.T3 Bookmarks/surah notes** (`blood/ui/quran_bookmarks.blood`): bookmarks sorted Mushaf order with saved-note display, note edit (≤500 chars with localized too-long feedback), explicit-delete only via control, empty state; one surah note per surah (≤2000, blank clears); progress shortcuts. Capability helpers (`load_notes_state`, `save_bookmark`, …) are `needs { sql.Db }` and delegate to `rafiq.store`; tested round-trip through a temp SQLite database.
- **P6.T4 Progress + follow-scroll** (`blood/ui/follow_scroll.blood`, shell wiring): progress saved per surah on every reader jump (`apply_reader_jump`), Today Continue-reading resumes the latest progress entry (hidden until progress exists, via `TodayInputs.has_continue`); pure follow-scroll controller — recitation advances follow, manual scroll suspends with jump-back control, jump-back resumes at the active ayah, stopping leaves the window stable.
- **P6.T5 Integration tests** (`blood/ui/phase6_tests.blood` plus per-module `*_tests.blood`): list → reader → bookmark/note → search → jump → Continue-reading journey over real bundled content, EN/ID rendering, catalog parity for the 33 new keys, keyboard suppression.

## Deviations

| File | Reason |
| --- | --- |
| `blood/ui/shell.blood` | Authorized: wired real QuranList/QuranReader/QuranBookmarks builders, added Quran `Msg` variants and plain-value `AppState` fields (surahs, queries, notes state, follow state). `apply_msg` stays pure; persistence happens only through capability helpers at composition roots/tests. |
| `blood/ui/today.blood`, `blood/ui/today_controller.blood`, `blood/ui/today_controller_tests.blood`, `blood/ui/today_tests.blood` | Authorized (Today Continue-reading): `Msg.ContinueReading` resumes latest saved progress; new `has_continue` input gates the button on real progress instead of the reader fallback ref; existing Today test seeds progress via domain `set_progress`. |
| `blood/ui/i18n.blood`, `blood/i18n/en.blood`, `blood/i18n/id.blood` | Authorized: 33 new Catalog fields added in struct + keys + entries + lookup + both locales in lockstep (parity tested). |
| `blood/ui/*_tests.blood` (6 new files) | Authorized: headless UI/controller/integration tests using the existing `rafiq.ui.harness`, bundled content (`std.sys.Host`, base `"."`), and temp-SQLite pattern. |

No changes to `package.blood`, lockfiles, domain, store or content modules. No Tauri/React/Rust changes. No new lint allows.

## Notes — boundaries, fixtures, gaps

- Controllers are pure and take injected `now` strings derived from the simulated clock (`format_rfc3339_utc(s.sim_now_secs)`); nothing reads the real clock or network.
- Bundled content is injected into `AppState.quran_surahs` by composition roots/tests (`load_bundled_content(".")`); screens degrade to an empty list / Basmala header when no surahs are loaded, keeping prior shell tests green (existing `reader_arabic`/`reader_surah_label`/`reader_ayah_label` keys preserved).
- The reader window is a pure bounded slice (20 ayahs), not a native virtualized list; the headless `decl_count` bound is the contract proof for NFR-6 at this layer.
- Real audio recitation playback remains Phase 7/9 territory; Phase 6 models recitation advance as `Msg.RecitationAdvance` driving the follow-scroll controller.

## Primary verification

Date: 2027-01-01
Base: 232cb64ada6f8c66e6289568488c24983e9af0a2
Phase head: 5a6bfaf7f3fa71009fc96177ed892655e95b50d6 (evidence commit 1af53af)

| Layer | Command | Exit | Result |
| --- | --- | --- | --- |
| static | `cd blood && blood check` | 0 | ok: check |
| static | `cd blood && blood lint` | 0 | exit 0, advice-only findings |
| unit | `cd blood && blood test` | 0 | listed=0 picked=205 executed=80 passed=205 failed=0 skipped=0 refused=0 cached=125 |

Review notes: Guard reported clean tree, squash allowed over 2a4d5dc, 787b12b, 5a6bfaf, 1af53af, no unreported commits. Diff vs base is 20 files (2663 insertions, 17 deletions) under blood/ui/** and blood/i18n/** plus evidence. Outside-Touches files are authorized shell/today/i18n wiring and six new test files, recorded as deviations. No manifest/lock/domain/store/content changes. Phase 6 slice covers FR-6 and AC-3/AC-5 plus AC-7 follow-scroll controller states; real platform audio remains for the recitation phase.

