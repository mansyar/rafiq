# Experimental Blood rewrite of Rafiq - Implementation Plan

> **Branch:** `refactor/20270101-blood-experimental-rewrite`
> **Base:** `main` @ `12005e0d1ce08e082eafdc1a5100fe13ebe1d137`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Blood Package Bootstrap, Dependency Lock, and Content/Fixture Import

- **Goal:** A `blood/` Blood package exists with official first-party packages locked, reused content/assets and parity fixtures imported, and the gate (`blood check`, `blood lint`, `blood test`, `blood build`) green on a minimal native entry.
- **Depends on:** none
- **Covers:** FR-3, FR-20, NFR-1, NFR-4, NFR-5, NFR-7, AC-3, AC-10, AC-13
- **Touches:** `blood/package.blood`, `blood/package.lock`, `blood/main.blood`, `blood/assets/**`, `blood/testdata/**`, `blood/.gitignore`, `blood/README.md`
- **Verification:** `cd blood && blood check && blood lint && blood test && blood build rafiq.main -o build/rafiq.exe`
- **Status:** verified

**Result:** verified
**Checkpoint:** 02c34a5
**Evidence:** conductor/tracks/20270101-blood-experimental-rewrite/verification/phase-1.md

- [x] **P1.T1: Scaffold Blood package and lock first-party dependencies** - covers: NFR-1, FR-20, AC-10
  - [x] **P1.T1.1:** Create `blood/package.blood` (package `rafiq`, entry `main`) with only Blood std and first-party `anomalyco/blood` dependencies needed by the track (`ui`, `ui.app`, `ui.desktop`, `sql`, `sql.sqlite`, `bsqlite`, `time`, `http`, `http.tls`, `image`, `svg`, `audio`, `motion`, `json`, `zip`, etc. as required), plus the minimal `main.blood` entry and `blood/.gitignore` for `build/`.
  - [x] **P1.T1.2:** Run `blood pkg add`/`blood pkg lock`/`blood pkg fetch` to pin official packages; record the exact resolved dependency list and confirm via `blood pkg why` that no third-party source exists.
  - [x] **P1.T1.3:** Verify the toolchain (installed Blood 0.0.26) can fetch/check/build the package; document any API/toolchain gotchas found (e.g., package manifest caps, FFI grants) in `blood/README.md`.
- [x] **P1.T2: Import reused content, icons, and attribution** - covers: FR-3, NFR-7
  - [x] **P1.T2.1:** Copy `src-tauri/assets/quran/quran.json`, `cities.json`, `daily/ayahs.json`, `daily/hadiths.json`, `hijri-events/content.json`, `hijri-events/events.json` into `blood/assets/` (keeping directory structure) and copy existing attribution files.
  - [x] **P1.T2.2:** Copy existing brand/tray icon assets needed by the UI/tray host from `src-tauri/icons/` into `blood/assets/icons/`.
  - [x] **P1.T2.3:** Add `blood/assets/ATTRIBUTION.md` (and Quran attribution) documenting provenance and licensing of all reused content; add `blood/README.md` explaining the experimental `blood/` tree.
- [x] **P1.T3: Establish parity fixtures in `blood/testdata/`** - covers: FR-1, AC-2, AC-3, AC-4, NFR-4
  - [x] **P1.T3.1:** Capture prayer-time fixture vectors (7 methods, high-latitude rules, city/manual coordinates, timezone override/DST) matching existing Rust test expectations into `blood/testdata/prayer.json`.
  - [x] **P1.T3.2:** Capture Hijri anchor/round-trip vectors, daily-content selection vectors, Quran counts/search expectations, log/analytics expectations, and backup checksum examples into `blood/testdata/*.json`.
  - [x] **P1.T3.3:** Add a small Blood test that loads and sanity-checks each fixture file (parseable, expected keys/counts) so fixture corruption fails early.
- [x] **P1.T4: Add package documentation and gate notes** - covers: NFR-4
  - [x] **P1.T4.1:** Document build/run/test commands, package layout, and the zero-external-dependency policy in `blood/README.md` (to be expanded in later phases).
  - [x] **P1.T4.2:** Ensure `blood check`, `blood lint`, `blood test`, and `blood build rafiq.main -o build/rafiq.exe` all pass on the minimal entry.

## Phase 2: Pure-Blood Domain Core

- **Goal:** All product domain rules are implemented as pure-Blood modules with no UI/OS dependencies and covered by fixture-driven Blood tests.
- **Depends on:** Phase 1
- **Covers:** FR-1, FR-5, FR-8, FR-9, FR-10, FR-12, AC-2, AC-3, AC-4, AC-8
- **Touches:** `blood/domain/**`
- **Verification:** `cd blood && blood check && blood lint && blood test`
- **Status:** verified

**Result:** verified
**Checkpoint:** 9457747
**Evidence:** conductor/tracks/20270101-blood-experimental-rewrite/verification/phase-2.md

- [x] **P2.T1: Prayer-time calculator** - covers: FR-1, AC-2
  - [x] **P2.T1.1:** Implement the 7 calculation methods (MWL default, ISNA, Egypt, Umm al-Qura, Karachi, Tehran, Jafari) with their Fajr/Isha angles and Maghrib/Asr parameters.
  - [x] **P2.T1.2:** Implement high-latitude rules (middle of night default, seventh of night, twilight angle) and Asr juristic method (standard/earlier baseline).
  - [x] **P2.T1.3:** Implement date calculation, Qibla/direction helpers if present in the baseline, and timezone-aware prayer times for a local date and coordinates.
  - [x] **P2.T1.4:** Add fixture tests covering all methods, latitude rules, polar edge cases, and timezone/DST day boundaries.
- [x] **P2.T2: Location, city search, and timezone resolution** - covers: FR-1, AC-2
  - [x] **P2.T2.1:** Model location (city id/name/country/lat/lng/timezone) and implement case/diacritic-insensitive city search over fixture/embedded cities.
  - [x] **P2.T2.2:** Implement manual coordinate validation and IANA timezone override using Blood `time` package TZif data, with fixed offset fallback.
  - [x] **P2.T2.3:** Add tests for search ranking/no-match, invalid coordinates/timezone, DST transitions, and day-boundary effects on reminders and logs.
- [x] **P2.T3: Hijri Umm al-Qura calendar and observances** - covers: FR-1, FR-9, AC-2
  - [x] **P2.T3.1:** Implement Gregorian <-> Umm al-Qura Hijri conversion and month-length/month-grid generation.
  - [x] **P2.T3.2:** Implement observance lookup/upcoming list from the Hijri events catalog (fixed + computed events per baseline).
  - [x] **P2.T3.3:** Add anchor/round-trip/month-grid tests.
- [x] **P2.T4: Daily content selector** - covers: FR-1, FR-10, AC-2
  - [x] **P2.T4.1:** Implement deterministic daily ayah/hadith selection keyed by local date and content catalog.
  - [x] **P2.T4.2:** Implement thematic selection on observance days using the bundled daily-hijri catalog behavior.
  - [x] **P2.T4.3:** Add determinism and observance-day tests.
- [x] **P2.T5: Quran model and full-text search index** - covers: FR-1, FR-6, AC-3
  - [x] **P2.T5.1:** Model surahs (114), ayahs (6236), Arabic Uthmani text, and Rowwad/Clear Quran/Kemenag translations; parse/validate `quran.json` fixture.
  - [x] **P2.T5.2:** Build the search index supporting token-AND matching across Arabic and the three translations, Mushaf ordering, excerpt/highlight spans, and result clamp 1-50.
  - [x] **P2.T5.3:** Model bookmarks/notes/progress/recitation state and validation rules (bookmark note <=500 chars, one surah note <=2000 chars); add tests for Quran counts, search cases, and rule limits.
- [x] **P2.T6: Prayer log analytics and settings validation** - covers: FR-1, FR-8, AC-8
  - [x] **P2.T6.1:** Implement prayer status logging model, streak calculation, and daily/weekly/monthly aggregates respecting the effective timezone day boundary.
  - [x] **P2.T6.2:** Implement settings/preferences model and validation (methods, high-latitude rule, timezone, per-prayer reminder switches default on, pre-prayer lead default off with 5/10/15/30 presets + 1-60 custom, volume 0-100, recitation speed/repeat/auto-advance, autostart default off, language en/id).
  - [x] **P2.T6.3:** Add tests for streaks, aggregates, day boundaries, defaults, and invalid setting values.
- [x] **P2.T7: Backup envelope domain logic** - covers: FR-1, FR-12, AC-4
  - [x] **P2.T7.1:** Define backup JSON envelope types, schema/version fields, payload summary/counts, and canonical payload hashing using `std.crypto.sha256`.
  - [x] **P2.T7.2:** Implement checksum verify/tamper detection and compatibility-version checks with tests.

## Phase 3: Content Loader, SQLite Storage, and Atomic Backup/Restore

- **Goal:** The app can load and validate bundled content, persist all user data in an isolated fresh Blood SQLite database, and export/restore backups atomically, all with tests on temporary paths.
- **Depends on:** Phase 1, Phase 2
- **Covers:** FR-2, FR-3, FR-12, NFR-2, NFR-5, AC-3, AC-4
- **Touches:** `blood/content/**`, `blood/store/**`, `blood/platform/paths.blood`
- **Verification:** `cd blood && blood check && blood lint && blood test`
- **Status:** verified

**Result:** verified
**Checkpoint:** 5754b4e
**Evidence:** conductor/tracks/20270101-blood-experimental-rewrite/verification/phase-3.md

- [x] **P3.T1: Content loader and validation** - covers: FR-3, AC-3
  - [x] **P3.T1.1:** Implement JSON decoding into domain types for quran, cities, daily, and hijri-events content from `blood/assets/`.
  - [x] **P3.T1.2:** Implement graceful errors for missing/corrupt assets (typed errors, no panic) and a content integrity/self-check entry usable by UI.
  - [x] **P3.T1.3:** Add tests loading the real bundled assets and verifying counts (114 surahs/6236 ayahs, 3 translations) and failure paths.
- [x] **P3.T2: Isolated storage bootstrap and fresh schema** - covers: FR-2, NFR-2
  - [x] **P3.T2.1:** Define a Blood-specific app data directory path resolution (e.g. under the user's local app data) with an override for tests; ensure no read/write of the Tauri app's database path.
  - [x] **P3.T2.2:** Create fresh SQLite schema using Blood `sql`/`sql.sqlite`/`bsqlite`: settings, prayer_log, quran_bookmarks, quran_surah_notes, quran_progress, recitation_state, recitation_cache, meta.
  - [x] **P3.T2.3:** Add schema open/create/migration-version and read/write smoke tests on temp databases.
- [x] **P3.T3: Repositories for all persistence** - covers: FR-2, AC-4
  - [x] **P3.T3.1:** Implement settings/location repository, prayer-log repository (with analytics queries/boundaries), bookmarks/notes/progress repositories, recitation state/cache-index repository.
  - [x] **P3.T3.2:** Add CRUD round-trip and edge-case tests (limits, missing rows, transactional writes, special characters/Arabic text).
- [x] **P3.T4: Backup export, snapshots, and atomic restore** - covers: FR-12, AC-4
  - [x] **P3.T4.1:** Implement backup JSON export (all tables + settings) with SHA-256 payload checksum and summary metadata.
  - [x] **P3.T4.2:** Implement restore preview, validation, snapshot-before-restore, and atomic restore so failures leave the live database unchanged; handle newer schema/tampered checksum.
  - [x] **P3.T4.3:** Add tests for export/import round-trip, tamper rejection, failed-restore rollback, and snapshot retention; document storage-dir/privacy behavior in `blood/README.md`.

## Phase 4: UI Foundation - Shell, Theme, i18n, Navigation, Command Palette, Accessibility

- **Goal:** A headless-testable native UI shell using `ui`/`ui.app` renders navigation/theme/i18n/command palette/shortcut sheet with accessibility and key policy tests in EN and ID.
- **Depends on:** Phase 3
- **Covers:** FR-4, FR-13, FR-14, NFR-6, AC-5
- **Touches:** `blood/ui/shell.blood`, `blood/ui/theme.blood`, `blood/ui/text.blood`, `blood/ui/i18n.blood`, `blood/i18n/**`, `blood/ui/palette.blood`, `blood/ui/a11y.blood`, `blood/ui/harness.blood`
- **Verification:** `cd blood && blood check && blood lint && blood test`
- **Status:** verified

**Result:** verified
**Checkpoint:** bbf84b7
**Evidence:** conductor/tracks/20270101-blood-experimental-rewrite/verification/phase-4.md

- [x] **P4.T1: App state, screen router, and layout shell** - covers: FR-4, NFR-6
  - [x] **P4.T1.1:** Define top-level App state (settings, content, store handles, route, transient prompts) and the screen enum for Onboarding/Today/QuranList/QuranReader/QuranBookmarks/Log/Calendar/Settings.
  - [x] **P4.T1.2:** Implement responsive shell with sidebar/header navigation, active route styling, content container, and placeholder screen builders ready for later phases.
  - [x] **P4.T1.3:** Add headless `ui.Scene`/`FakeShell` harness helpers and a first render/navigation test in `blood/ui/harness.blood`.
- [x] **P4.T2: Theme tokens, typography, Arabic RTL component, reduced motion** - covers: FR-13, NFR-6, AC-5
  - [x] **P4.T2.1:** Implement dark/light theme tokens aligned with Rafiq's visual identity (gold/emerald/ink palette, readable type scale) using `ui.Style`/`ui.kit`.
  - [x] **P4.T2.2:** Implement a text component that marks Arabic runs RTL and uses appropriate font sizing; validate Arabic rendering approach on the installed `ui` version and document any platform text-stack limitation.
  - [x] **P4.T2.3:** Respect reduced-motion preference in animations/transitions; add headless tests for theme switching, RTL metadata, and motion policy.
- [x] **P4.T3: EN/ID localization catalogs with parity enforcement** - covers: FR-14, AC-5
  - [x] **P4.T3.1:** Create typed locale catalogs (`blood/i18n/en.blood`, `id.blood` or JSON-backed catalogs) for shared/shell strings and locale switching/formatting helpers.
  - [x] **P4.T3.2:** Add a parity test proving identical key sets and non-empty values in both locales; expose a lookup API used by all screens.
- [x] **P4.T4: Command palette, shortcut sheet, and key-binding policy** - covers: FR-13, AC-5
  - [x] **P4.T4.1:** Implement command palette (`Ctrl/Cmd+K`): filterable command list, keyboard navigation, screen jumps (Today, Quran list/reader/bookmarks, Log, Calendar, Settings, Onboarding), "log today's prayer" actions with required selection, surah/ayah jump, and no silent destructive actions.
  - [x] **P4.T4.2:** Implement `?` shortcut sheet, Escape close/return-focus behavior, and shortcut suppression while editable fields/IME are focused.
  - [x] **P4.T4.3:** Add headless tests for palette reachability of every screen, shortcut sheet toggle, Escape semantics, and typing suppression.
- [x] **P4.T5: Accessibility semantics and focus traversal** - covers: FR-13, AC-5
  - [x] **P4.T5.1:** Ensure interactive controls carry accessible names from visible text, visible focus styling, logical tab order, keyboard activation, and dialog/palette focus trap/restore.
  - [x] **P4.T5.2:** Add headless tests asserting accessible names/labels and keyboard traversal for the shell and palette.

## Phase 5: Today, Onboarding, Calendar, and Daily Content Screens

- **Goal:** The Today, Onboarding, Calendar, and Daily content experiences work end-to-end on top of domain/storage/host seams with simulated-time state transitions and EN/ID headless UI tests.
- **Depends on:** Phase 4
- **Covers:** FR-5, FR-9, FR-10, FR-11, AC-2, AC-5, AC-6, AC-8, AC-9
- **Touches:** `blood/ui/today.blood`, `blood/ui/onboarding.blood`, `blood/ui/calendar.blood`, `blood/ui/today_controller.blood`
- **Verification:** `cd blood && blood check && blood lint && blood test`
- **Status:** verified

**Result:** verified
**Checkpoint:** 5a3f987
**Evidence:** conductor/tracks/20270101-blood-experimental-rewrite/verification/phase-5.md

- [x] **P5.T1: Today screen** - covers: FR-5, FR-10, AC-6
  - [x] **P5.T1.1:** Render location/timezone header, next-prayer hero with countdown, full daily schedule with active/next/past states, and calculation-method summary.
  - [x] **P5.T1.2:** Render daily ayah/hadith card, upcoming observances strip, and Continue-reading card linking to the reader (placeholder until Phase 6).
  - [x] **P5.T1.3:** Add headless UI tests for content states, EN/ID rendering, and empty/loading/error states.
- [x] **P5.T2: Prayer prompt and pre-prayer/adhan state controller** - covers: FR-5, FR-16, AC-6
  - [x] **P5.T2.1:** Implement a pure time-driven controller computing next prayer, reminder eligibility (per-prayer switch, pre-prayer lead 1-60), pre-prayer prompt state, adhan-playing indicator state, and Stop/dismiss behavior that only affects current playback and never logs prayers or cancels future reminders.
  - [x] **P5.T2.2:** Wire the in-window adhan banner/indicator with a Stop control and simulated clock tests across prayer, pre-prayer, and midnight boundaries.
- [x] **P5.T3: Calendar screen** - covers: FR-9, AC-8, AC-5
  - [x] **P5.T3.1:** Render month grid with Gregorian and Hijri dates, today marker, observance markers, prev/next/today navigation, and selected-day details.
  - [x] **P5.T3.2:** Add headless tests for month navigation, conversion consistency, and observance markers.
- [x] **P5.T4: Onboarding flow** - covers: FR-11, AC-9, AC-5
  - [x] **P5.T4.1:** Implement first-run onboarding steps (language, location search/manual coordinates, calculation method with explanations, summary/start) with skip using trustworthy defaults (MWL, Umm al-Qura, language from setting/fallback).
  - [x] **P5.T4.2:** Persist choices, expose re-run from Settings entry point, and add headless tests for full flow, skip flow, validation errors, and persistence.
- [x] **P5.T5: Screen integration tests** - covers: AC-5, AC-6
  - [x] **P5.T5.1:** Add integrated headless tests covering Today -> Calendar -> Onboarding/Settings navigation, EN/ID strings, and keyboard/accessibility checks for these screens.

## Phase 6: Quran Reader, Search, Bookmarks, Notes, and Progress UI

- **Goal:** The full Quran suite renders and behaves correctly in headless UI tests: surah list, reader with 3 translations, search, bookmarks/notes, progress, and follow-scroll controller.
- **Depends on:** Phase 4
- **Covers:** FR-6, AC-3, AC-5
- **Touches:** `blood/ui/quran_list.blood`, `blood/ui/quran_reader.blood`, `blood/ui/quran_bookmarks.blood`, `blood/ui/quran_search.blood`, `blood/ui/follow_scroll.blood`
- **Verification:** `cd blood && blood check && blood lint && blood test`
- **Status:** verified

**Result:** verified
**Checkpoint:** 4a6e6f9
**Evidence:** conductor/tracks/20270101-blood-experimental-rewrite/verification/phase-6.md

- [x] **P6.T1: Quran list and search UI** - covers: FR-6, AC-3
  - [x] **P6.T1.1:** Implement surah list (number, names, revelation place, ayah count, progress indicator) with Continue-reading entry.
  - [x] **P6.T1.2:** Implement search input, Arabic/translation result list with highlighted excerpts, result count/clamp messaging, and jump-to-ayah activation.
  - [x] **P6.T1.3:** Add headless tests for list rendering, search cases, highlighting, and navigation.
- [x] **P6.T2: Quran reader** - covers: FR-6, AC-5
  - [x] **P6.T2.1:** Implement reader layout with surah header/navigation, ayah rows (Arabic Uthmani + selected translation; Rowwad/Clear Quran/Kemenag switcher; optional parallel view), and bookmark/note actions.
  - [x] **P6.T2.2:** Implement ayah-level scroll/jump targeting, current-ayah tracking, long-list virtualization/performance behavior, and RTL metadata for Arabic.
  - [x] **P6.T2.3:** Add headless tests for translation switching, parallel view, surah/ayah navigation, RTL labeling, and EN/ID strings.
- [x] **P6.T3: Bookmarks and surah notes** - covers: FR-6, AC-3
  - [x] **P6.T3.1:** Implement bookmark create/remove with optional note editing (<=500 chars, validation feedback) and bookmark list screen with jump-to-ayah and delete.
  - [x] **P6.T3.2:** Implement one surah note per surah (<=2000 chars) editing/empty/removal with persistence.
  - [x] **P6.T3.3:** Add headless/controller tests for limits, uniqueness, persistence round-trip, and empty states.
- [x] **P6.T4: Reading progress and follow-scroll controller** - covers: FR-6, AC-7
  - [x] **P6.T4.1:** Persist reading progress per surah (last ayah/scroll position) and wire explicit Continue reading to resume.
  - [x] **P6.T4.2:** Implement pure follow-scroll controller: follow active ayah during recitation, suspend on manual scroll, show jump-back-to-current control, resume on jump-back.
  - [x] **P6.T4.3:** Add unit/headless tests for progress persistence, follow/suspend/jump-back state transitions, and reader integration points.
- [x] **P6.T5: Quran suite integration tests** - covers: AC-5
  - [x] **P6.T5.1:** Add integrated headless tests covering list -> reader -> bookmark/note -> search -> jump flows in EN and ID with keyboard and accessibility checks.

## Phase 7: Log, Settings, Backup/Restore UI, and Cache Management

- **Goal:** Prayer log/analytics, full Settings, backup/restore preview-confirm flow, and cache management UI are implemented and tested headlessly (with platform toggles showing typed Unsupported where not yet wired).
- **Depends on:** Phase 4
- **Covers:** FR-8, FR-11, FR-12, FR-13, FR-18, AC-5, AC-8, AC-9
- **Touches:** `blood/ui/log.blood`, `blood/ui/settings.blood`, `blood/ui/backup.blood`
- **Verification:** `cd blood && blood check && blood lint && blood test`
- **Status:** verified

**Result:** verified
**Checkpoint:** 5b46bad
**Evidence:** conductor/tracks/20270101-blood-experimental-rewrite/verification/phase-7.md

- [x] **P7.T1: Log screen and analytics view** - covers: FR-8, AC-8
  - [x] **P7.T1.1:** Render today's five prayers with log status controls (on-time/qada/missed per baseline), streak summary, and daily/weekly/monthly progress views.
  - [x] **P7.T1.2:** Add headless tests for logging, status changes, streak/analytics rendering, empty state, and timezone boundary display.
- [x] **P7.T2: Settings screen** - covers: FR-11, FR-18, AC-9
  - [x] **P7.T2.1:** Render sections for language (en/id), location/city search/manual coordinates, timezone override, calculation method, high-latitude rule, per-prayer reminder switches, pre-prayer lead (off; 5/10/15/30/custom 1-60), volume (0-100), recitation prefs (speed/repeat/auto-advance), and launch-at-login toggle (UI state; host wiring in Phase 9/10).
  - [x] **P7.T2.2:** Wire validation/persistence via store and add headless tests for every setting, defaults, invalid input, and re-run onboarding entry.
- [x] **P7.T3: Backup/restore and cache management UI** - covers: FR-12, AC-9
  - [x] **P7.T3.1:** Implement backup export action (file save via `ui.desktop` where available), restore preview dialog (export time, versions, row counts), single explicit confirmation, success/error states, and failure rollback messaging.
  - [x] **P7.T3.2:** Implement recitation cache management UI (usage summary, per-surah delete, clear-all confirmation) with host/controller wiring points.
  - [x] **P7.T3.3:** Add headless tests for preview/confirm/cancel, tampered/invalid backup error, successful restore, cache delete/clear confirmation states.
- [x] **P7.T4: Settings/log/backup integration tests** - covers: AC-5
  - [x] **P7.T4.1:** Add integrated headless tests in EN and ID with keyboard/accessibility checks for log, settings, backup dialog, and cache management.

## Phase 8: Platform Host Seams and Core Windows Glue - Tray, Single-Instance, Links, Audio

- **Goal:** A pure-Blood platform host interface with fake/unavailable implementations and a Windows FFI implementation for tray/menu/close-to-tray, single-instance, external links, and MP3 audio playback compiles and links to a runnable Windows binary with fake-host state tests.
- **Depends on:** Phase 1
- **Covers:** FR-15, FR-17, FR-19, FR-20, NFR-5, NFR-8, AC-10, AC-11, AC-12
- **Touches:** `blood/platform/host.blood`, `blood/platform/win/**`, `blood/platform/stub.blood`, `blood/platform/fake.blood`, `blood/platform/tray.blood`, `blood/platform/audio_host.blood`, `blood/package.blood`
- **Verification:** `cd blood && blood check && blood lint && blood test && blood build rafiq.main -o build/rafiq.exe`
- **Status:** verified

**Result:** verified (P8.T4 interactive Live tray deferred as typed Unsupported; bindings/menu/close logic tested)
**Checkpoint:** 60943f5
**Evidence:** conductor/tracks/20270101-blood-experimental-rewrite/verification/phase-8.md

- [x] **P8.T1: Host interface, typed Unsupported, fake host** - covers: FR-20, AC-11, AC-12
  - [x] **P8.T1.1:** Define platform host services for tray, notifications, audio playback, autostart, single-instance, links, updater, and app paths, with typed `Unsupported` error results and no Windows symbols in portable code.
  - [x] **P8.T1.2:** Implement `blood/platform/fake.blood` recording host for tests and `stub.blood` behavior returning `Unsupported`.
  - [x] **P8.T1.3:** Add tests proving every host operation returns typed results and stubs never panic.
- [x] **P8.T2: Windows FFI bindings and manifest links** - covers: FR-20, NFR-5, AC-10
  - [x] **P8.T2.1:** Declare `extern service` bindings to the minimal Win32 system APIs (shell/tray, notification, audio/media, registry autostart, single-instance/mutex or window messaging, ShellExecute, process/media) inside an isolated `blood/platform/win/**` boundary; confine any `std.Unsafe` to that boundary.
  - [x] **P8.T2.2:** Configure `package.blood` FFI symbols and Windows system-library links only (no third-party libs); verify Windows build links and launches.
  - [x] **P8.T2.3:** Write header/ABI notes and compile-safety isolation check so non-Windows builds don't reference Windows-only symbols.
- [x] **P8.T3: Windows MP3 audio playback service** - covers: FR-17, AC-11
  - [x] **P8.T3.1:** Add a feasibility spike in Blood FFI choosing the OS media API (e.g., MCI or Media Foundation) for local MP3 playback with play/pause/stop/volume/seek/rate support; record capabilities/limitations.
  - [x] **P8.T3.2:** Implement the Windows audio host (open file/URL, play, pause/resume, stop, set volume 0-100, set speed, position/duration/state polling) with graceful errors for no device/unsupported codec.
  - [x] **P8.T3.3:** Use Blood `audio` package for buffer/level/WAV helper tests where applicable; add fake-host state tests for volume/rate/stop transitions and document manual smoke steps.
- [x] **P8.T4: Windows tray, close-to-tray, single-instance, and external links** - covers: FR-15, FR-19, AC-11
  - [x] **P8.T4.1:** Implement system tray icon using the reused tray icon asset, with menu actions (next-prayer countdown placeholder/label, Show, Stop adhan placeholder, Quit) and action dispatch into the app.
  - [x] **P8.T4.2:** Implement close-to-tray with one-time explainer, single-instance enforcement that focuses/restores the existing window, and `open_url`/reveal via OS integration.
  - [x] **P8.T4.3:** Add fake-host/tray-menu formatting tests (countdown, labels, action routing) and document manual Windows smoke checks.

## Phase 9: Windows Reminder Scheduler, Notifications, Autostart, and Updater

- **Goal:** Windows OS notifications with prayer/pre-prayer scheduling/activation, reversible autostart registration, and an HTTPS SHA-256-verified updater with abort-on-failure are implemented behind the host seams with fake-host tests.
- **Depends on:** Phase 8
- **Covers:** FR-16, FR-18, FR-19, AC-11
- **Touches:** `blood/platform/notify.blood`, `blood/platform/scheduler.blood`, `blood/platform/autostart.blood`, `blood/platform/updater.blood`, `blood/platform/win/notify_win.blood`, `blood/platform/win/autostart_win.blood`, `blood/platform/win/updater_win.blood`
- **Verification:** `cd blood && blood check && blood lint && blood test && blood build rafiq.main -o build/rafiq.exe`
- **Status:** verified

**Result:** verified (live tray/balloon implemented; icon path and shell updater/scheduler composition residuals recorded in evidence)
**Checkpoint:** e516865
**Evidence:** conductor/tracks/20270101-blood-experimental-rewrite/verification/phase-9.md

- [x] **P9.T1: Windows notification service and activation** - covers: FR-16, AC-11
  - [x] **P9.T1.1:** Implement OS notification host on Windows using the supported tray/notification API in pure Blood FFI (or fallback to tray balloon if toast API is unreachable), with title/body and activation click focusing the app.
  - [x] **P9.T1.2:** Add a notification queue/coalescing policy and error handling when notifications are unavailable/disabled.
- [x] **P9.T2: Reminder scheduler and pre-prayer/adhan orchestration** - covers: FR-16, AC-11
  - [x] **P9.T2.1:** Compute upcoming prayer/pre-prayer events from settings/location/clock, deduplicate reminder watermarks across restarts (baseline-style persist), and dispatch notifications/audio through host services.
  - [x] **P9.T2.2:** Ensure Stop/Dismiss/Escape/tray stop only current playback, never cancel future reminders or mutate logs; handle clock changes/sleep-resume defensively.
  - [x] **P9.T2.3:** Add fake-host scheduler tests across prayer/pre-prayer/midnight boundaries, per-prayer switches, lead options, and stop behavior.
- [x] **P9.T3: Launch-at-login (autostart)** - covers: FR-18, AC-11
  - [x] **P9.T3.1:** Implement Windows registration/unregistration in the per-user Run key (or equivalent) for the current executable, idempotent enable/disable/status query, default off.
  - [x] **P9.T3.2:** Add fake-host/registry-adapter tests for enable/disable/idempotence and Settings state reflection.
- [x] **P9.T4: HTTPS updater with SHA-256 verification** - covers: FR-19, AC-11
  - [x] **P9.T4.1:** Implement manifest fetch over `http`/`http.tls` to a configurable URL, version comparison, download/staging, SHA-256 verification, and apply-on-restart via safe executable replacement; abort without replacement on any failure.
  - [x] **P9.T4.2:** Implement explicit user-consent update UI state model (check, available, download progress, verify, stage, error, up-to-date) and version manifest parsing tests; add local fake-host tests for checksum mismatch/HTTP error/read-only target/offline.
- [x] **P9.T5: Platform glue tests and documentation** - covers: AC-11
  - [x] **P9.T5.1:** Add fake-host end-to-end tests for scheduler + notifications + autostart + updater flows.
  - [x] **P9.T5.2:** Document Windows glue capabilities, limitations, FFI system libraries, and manual smoke checklist in `blood/README.md` and platform docs.

## Phase 10: Recitation Controller and App/Platform Integration

- **Goal:** Recitation download/cache/playback and all platform actions are wired into the UI and app lifecycle end-to-end, with fake-host/headless tests covering download, playback state, volume preview, follow-scroll, notifications/tray actions, autostart/update controls, and stop semantics.
- **Depends on:** Phase 5, Phase 6, Phase 7, Phase 9
- **Covers:** FR-5, FR-6, FR-7, FR-11, FR-15, FR-16, FR-17, FR-18, FR-19, AC-6, AC-7, AC-9, AC-11
- **Touches:** `blood/recitation/**`, `blood/ui/recitation.blood`, `blood/ui/quran_reader.blood`, `blood/ui/today.blood`, `blood/ui/settings.blood`, `blood/ui/today_controller.blood`, `blood/main.blood`
- **Verification:** `cd blood && blood check && blood lint && blood test && blood build rafiq.main -o build/rafiq.exe`
- **Status:** verified

**Result:** verified (controllers, lifecycle helpers, and pure-state UI wiring headlessly tested; live composition root and manual device/network smoke deferred to Phase 11)
**Checkpoint:** 8540a8a
**Evidence:** conductor/tracks/20270101-blood-experimental-rewrite/verification/phase-10.md

- [x] **P10.T1: Recitation download/cache controller** - covers: FR-7, AC-7
  - [x] **P10.T1.1:** Implement Alafasy per-ayah download-on-demand over `http`/`http.tls` to the local cache directory with progress reporting, retry/error states, partial-file safety, and permanent offline reuse.
  - [x] **P10.T1.2:** Implement cache index/usage computation, per-surah delete, clear-all (with confirmation), and safe behavior if deleting while playing.
  - [x] **P10.T1.3:** Add tests with fake HTTP/cache paths for hits/misses/progress/interruption/offline/deletion.
- [x] **P10.T2: Playback controller/state machine and audio integration** - covers: FR-7, FR-17, AC-7
  - [x] **P10.T2.1:** Implement recitation playback controller (play ayah, per-surah last position, speed 0.75x-2x presets, repeat ayah/surah, auto-advance to next surah, stop) and adhan playback controller (volume 0-100, preview, stop) on the host audio service.
  - [x] **P10.T2.2:** Use `audio` package helpers where meaningful (WAV/buffer/level tests) and add fake-host unit tests for all playback transitions.
- [x] **P10.T3: Reader recitation controls and follow-scroll integration** - covers: FR-6, FR-7, AC-7
  - [x] **P10.T3.1:** Wire recitation controls into the reader (play/pause, ayah highlight, speed, repeat, auto-advance, follow-scroll suspend/jump-back) and persist last-played per surah.
  - [x] **P10.T3.2:** Add integrated headless tests for recitation UI with a fake audio host.
- [x] **P10.T4: Today prompts, tray/notification actions, and global stop wiring** - covers: FR-5, FR-15, FR-16, AC-6
  - [x] **P10.T4.1:** Connect scheduler/notifications at app startup, wire tray Show/Stop/Quit and notification activation to App state/focus, and ensure pre-prayer/prayer prompts and adhan stop update both Today UI and tray.
  - [x] **P10.T4.2:** Add integrated tests with fake clock/host for prayer time arrival -> notification/adhan -> Stop; ensure later prayers continue and log unchanged.
- [x] **P10.T5: Settings wiring for autostart, updater, cache, volume** - covers: FR-11, FR-18, FR-19, AC-9
  - [x] **P10.T5.1:** Wire launch-at-login toggle, updater check/consent/status UI, cache management, and volume preview to platform host/controller services with Unsupported states on non-Windows.
  - [x] **P10.T5.2:** Add tests for toggle persistence/status, unsupported state rendering, updater states, and cache deletion confirmations.
- [x] **P10.T6: Integrated headless/fake-host scenario tests** - covers: AC-6, AC-7, AC-9, AC-11
  - [x] **P10.T6.1:** Add end-to-end headless scenarios combining onboarding/settings, Today countdown/reminders, Quran reading/recitation/bookmark, backup/restore, and platform fake-host actions in EN/ID.

## Phase 11: Final Assembly, Windows Build, Manual Smoke Evidence, and Parity Documentation

- **Goal:** The full Blood app builds and runs as a native Windows executable, dependency audit and existing-app gates pass, manual Windows smoke checks are recorded, and the parity matrix/docs capture every feature and gap.
- **Depends on:** Phase 10
- **Covers:** NFR-1, NFR-2, NFR-3, NFR-4, NFR-6, NFR-7, NFR-8, AC-1, AC-10, AC-11, AC-12, AC-13, AC-14
- **Touches:** `blood/main.blood`, `blood/README.md`, `blood/PARITY.md`, `blood/.gitignore`
- **Verification:** `cd blood && blood check && blood lint && blood test && blood build rafiq.main -o build/rafiq.exe && cd .. && pnpm verify`
- **Status:** verified

**Result:** verified with documented gaps G1-G14 in blood/PARITY.md (native exe opens Rafiq window; 314 tests; pnpm verify 10/10; interactive-only checks labelled not exercised)
**Checkpoint:** 3dc26a7
**Evidence:** conductor/tracks/20270101-blood-experimental-rewrite/verification/phase-11.md

- [x] **P11.T1: Wire final app entry and lifecycle** - covers: FR-4, AC-1
  - [x] **P11.T1.1:** Wire `rafiq.main` to `ui.app.run`/window setup, store/content startup, scheduler and platform host initialization, tray/notification/single-instance handling, and clean shutdown; ensure no blocking network call at startup.
  - [x] **P11.T1.2:** Confirm every screen is reachable and wired with real controllers (no placeholder screens); add/verify smoke integration tests.
- [x] **P11.T2: Build, dependency audit, and performance evidence** - covers: AC-10, NFR-1, NFR-2, NFR-6
  - [x] **P11.T2.1:** Build the Windows binary with `blood build rafiq.main -o build/rafiq.exe` from a clean state after `blood pkg fetch`; record binary path and launch instructions.
  - [x] **P11.T2.2:** Run dependency audit (`blood pkg why`/manifest+lock review, grep for non-Blood sources/manifests/third-party libraries in `blood/`), confirm only official Blood packages and system links; record results in `conductor/tracks/<track-id>/verification/`.
  - [x] **P11.T2.3:** Record startup/interaction timing observations and confirm offline content load with network disabled or fake hosts.
- [x] **P11.T3: Manual Windows smoke checklist with recorded results** - covers: AC-11, FR-15, FR-16, FR-17, FR-18, FR-19
  - [x] **P11.T3.1:** Execute and record real-window checks: launch and navigation, tray menu/countdown/close-to-tray, prayer + pre-prayer notification delivery/click-to-focus, MP3 recitation/adhan playback with volume/speed/stop, autostart enable/disable, single-instance focus, updater consent/checksum/abort (or documented Unsupported where an OS API cannot be reached in pure Blood FFI with evidence).
  - [x] **P11.T3.2:** Execute and record existing-app parity sanity checks and `pnpm verify` pass; confirm no existing-app files were touched (`git diff --stat` scope check).
- [x] **P11.T4: Parity matrix and documentation** - covers: AC-13, NFR-7, NFR-8
  - [x] **P11.T4.1:** Write `blood/PARITY.md` mapping every existing product feature (from `conductor/product.md`, pages, commands, core modules) to Blood implementation/tests or an explicit documented gap; include platform capability matrix (Windows/macOS/Linux stubs).
  - [x] **P11.T4.2:** Finalize `blood/README.md` (build/run/test, architecture, storage/privacy, updater format, attribution/provenance, experimental status, known gaps) and update evidence artifacts referenced by the plan.

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1-F11 (palette prayer persistence; updater apply-on-restart; live recitation repeat/auto-advance; adhan asset + failure surfacing; scheduled adhan volume; persisted appearance/reduced-motion; async download progress; live glue/README/single-instance; manual smoke evidence; backup export to file; fixed timezone override).
- **Depends on:** Phase 11
- **Covers:** F1, F2, F3, F4, F5, F6, F7, F8, F9, F10, F11
- **Touches:** blood/main.blood, blood/platform/scheduler.blood, blood/platform/updater.blood, blood/platform/win/**, blood/domain/settings.blood, blood/store/**, blood/ui/shell.blood, blood/ui/settings.blood, blood/ui/recitation.blood, blood/ui/backup.blood, blood/ui/i18n.blood, blood/i18n/en.blood, blood/i18n/id.blood, blood/assets/audio/**, blood/assets/ATTRIBUTION.md, blood/content/**, blood/PARITY.md, blood/README.md, blood/main_tests.blood, blood/**/*_tests.blood
- **Verification:** cd blood && blood check && blood lint && blood test && blood build rafiq.main -o build/rafiq.exe
- **Status:** verified

**Result:** verified - F1-F11 resolved; gate check/lint/test (334 passed, cohort=0 env)/build green; live smoke for second-instance, updater apply, MP3, autostart; limitations documented (G3/G5/G6/G11/G14)
**Checkpoint:** a2a283a
**Evidence:** conductor/tracks/20270101-blood-experimental-rewrite/verification/phase-R1.md

- [x] **R1.T1: Persist palette-logged prayers end to end** - covers: F1
- [x] **R1.T2: Apply staged updater update safely on restart and invoke from startup** - covers: F2
- [x] **R1.T3: Trigger live recitation repeat and auto-advance from host audio end-of-ayah** - covers: F3
- [x] **R1.T4: Bundle attributed adhan audio, validate it, surface start failures** - covers: F4
- [x] **R1.T5: Apply persisted adhan volume in scheduler and test it** - covers: F5
- [x] **R1.T6: Persist appearance and reduced-motion settings with backup hydration and tests** - covers: F6
- [x] **R1.T7: Make recitation download show downloading/progress without blocking UI dispatch, with tests** - covers: F7
- [x] **R1.T8: Fix single-instance live detection/focus, correct README/Unsupported glue gaps** - covers: F8
- [x] **R1.T9: Execute and record manual/live smoke evidence addendum for interactive items** - covers: F9
- [x] **R1.T10: Export backup to checksum-verified file under isolated data dir with test** - covers: F10
- [x] **R1.T11: Apply persisted fixed IANA timezone offset to live clock/reminders/log boundaries with tests** - covers: F11

## Phase R2: Review Fixes (Delta Round 2)

- **Goal:** Resolve delta-review findings N1-N10 (N1 High: failed deferred updater apply must not brick startup; N2 natural end-of-playback stop state; N3 single bounded heartbeat chain; N4 cheap per-message timezone refresh; N5 opt-in live OS tests; N6 honest/observable download progress; N7 verified focus/suppression claims; N8 backup filename uniqueness; N9 localized status strings; N10 evidence/test gaps) and align metadata bookkeeping for review phases (N11).
- **Depends on:** Phase R1
- **Covers:** N1, N2, N3, N4, N5, N6, N7, N8, N9, N10
- **Touches:** blood/main.blood, blood/main_tests.blood, blood/platform/updater.blood, blood/platform/updater_tests.blood, blood/platform/scheduler.blood, blood/platform/win/**, blood/domain/**, blood/ui/**, blood/i18n/**, blood/PARITY.md, blood/README.md, blood/package.blood (only if a minimal FFI symbol is genuinely required, no new deps/caps/libs), blood/**/*_tests.blood
- **Verification:** cd blood && blood check && blood lint && blood test && blood build rafiq.main -o build/rafiq.exe
- **Status:** verified

- [x] **R2.T1: Safe deferred updater apply failure handling (N1)** - covers: N1
- [x] **R2.T2: Stop recitation cleanly at natural end of playback/surah 114 (N2)** - covers: N2
- [x] **R2.T3: Single tokenized heartbeat chain with 2s playing / 30s idle cadence (N3)** - covers: N3
- [x] **R2.T4: Cache known zones/location/effective zone so per-message timezone refresh is cheap (N4)** - covers: N4
- [x] **R2.T5: Gate live OS tests behind opt-in env and use a distinct test registry value (N5)** - covers: N5
- [x] **R2.T6: Make recitation download progress observable or document bounded synchronous limit accurately (N6)** - covers: N6
- [x] **R2.T7: Verify single-instance focus live and correct README/PARITY claims (N7)** - covers: N7
- [x] **R2.T8: Make backup export filenames unique within a second (N8)** - covers: N8
- [x] **R2.T9: Localize new backup/adhan status messages with EN/ID parity (N9)** - covers: N9
- [x] **R2.T10: Close evidence/test gaps for updater failure, adhan tick failure, tzdata coverage, and asset root (N10)** - covers: N10

**Result:** verified - N1-N10 resolved (N11 metadata aligned); gate check/lint/test 347 passed/build green; opt-in live tests + focus probe recorded; documented platform/download limitations remain honest (Q1 live-clock regression introduced by R2.T3 fixed in Phase R3)
**Checkpoint:** df740cd
**Evidence:** conductor/tracks/20270101-blood-experimental-rewrite/verification/phase-R2.md

## Phase R3: Review Fixes (Final Delta Round 3)

- **Goal:** Fix the final delta review findings Q1 (live heartbeat wall-clock regression) and Q2-Q6 (docs, strict tzdata test, opt-in registry test safety, hydrated-locale ordering test), re-verify the native build and live smoke, and leave a clean gate.
- **Depends on:** Phase R2
- **Covers:** Q1, Q2, Q3, Q4, Q5, Q6
- **Touches:** blood/main.blood, blood/main_tests.blood, blood/README.md, blood/PARITY.md, blood/platform/win/win_tests.blood
- **Verification:** `cd blood && blood check && blood lint && blood test && blood build rafiq.main -o build/rafiq.exe`
- **Status:** verified

- [x] **R3.T1: Restore live wall-clock refresh in the tokenized heartbeat and add a regression test (Q1)** - covers: Q1
- [x] **R3.T2: Update README/PARITY/main header for the tokenized heartbeat and bounded synchronous download limitation (Q2, Q3)** - covers: Q2, Q3
- [x] **R3.T3: Make the tzdata coverage test strictly require every city/default TZif zone (Q4)** - covers: Q4
- [x] **R3.T4: Make the opt-in autostart live test preserve/compare the production RafiqBlood value instead of requiring it off (Q5)** - covers: Q5
- [x] **R3.T5: Make the hydrated-locale notice test exercise the post-hydrate ordering helper (Q6)** - covers: Q6
- [x] **R3.T6: Re-run the full gate and a live heartbeat/exe smoke, record honest evidence in verification/phase-R3.md** - covers: Q1, Q2, Q3, Q4, Q5, Q6

**Result:** verified - Q1-Q6 resolved; gate check/lint/test 350 passed/build green; strict 91-zone tzdata test; production-safe opt-in autostart test; live exe smoke 6s/38s responsive + clean exit; residual limitations documented
**Checkpoint:** 7c5826e
**Evidence:** conductor/tracks/20270101-blood-experimental-rewrite/verification/phase-R3.md
