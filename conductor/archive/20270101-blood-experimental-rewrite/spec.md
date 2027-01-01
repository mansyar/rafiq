# Experimental Blood rewrite of Rafiq - Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Build an experimental, complete native desktop rewrite of Rafiq in the Blood
language under a new top-level `blood/` tree on its own branch. The rewrite uses
only the Blood standard library and first-party packages shipped in the
`anomalyco/blood` repository (`ui`, `ui.app`, `ui.desktop`, `sql`, `sql.sqlite`
/ `bsqlite`, `time`, `http`/`http.tls`, `image`, `svg`, `audio`, etc.), with no
third-party libraries, npm/crates packages, or non-Blood application code. It
reimplements every user-facing Rafiq feature (prayer times/adhan scheduling,
Quran reader/search/bookmarks/notes/progress, recitation, prayer log/analytics,
Hijri calendar/events, daily content, onboarding, settings, i18n EN/ID, command
palette) and writes the Windows platform glue in Blood FFI to OS system
libraries (tray, notifications, MP3 audio playback, autostart, single-instance,
links, updater), behind cross-platform seams with graceful unsupported stubs on
macOS/Linux. The existing Tauri/React/Rust application stays untouched and its
gates stay green.

## Problem / Motivation

Rafiq currently depends on a Tauri 2 + React 19 + Rust stack and a large set of
npm and Cargo dependencies (including platform webview and audio/notification
plugins). Evaluating Blood as a replacement needs a real, end-to-end prototype:
native UI, on-device storage, content packs/assets, audio, scheduling, and OS
integration, all in one memory-safe language with a built-in package set. The
experiment measures whether Blood's internal packages can replace the whole
stack without third-party dependencies, and identifies concrete capability gaps
before any production migration decision.

## Goals & Success Metrics

- **Goal:** A runnable native Windows Blood desktop app in `blood/` that
  implements all Rafiq product areas and platform glue, built and tested with
  Blood's own toolchain and first-party packages only.
- **Metric:** Every phase's Blood gate (`blood check`, `blood lint`,
  `blood test`, and for integration `blood build`) passes; every acceptance
  criterion has a test or recorded evidence artifact; the dependency audit
  shows only Blood std/first-party packages; existing `pnpm verify` remains
  green; a parity matrix maps every existing feature to its Blood implementation
  or a documented gap.

## Scope

### In Scope

- New top-level `blood/` package tree (single Blood package with modular
  namespaces, or a Blood workspace if needed) containing all rewrite code,
  copied/attributed content assets, tests, and docs.
- Pure-Blood domain core: prayer time calculation for all 7 methods and
  high-latitude rules, bundled city search + manual coordinates + IANA timezone
  override, Umm al-Qura Hijri conversion and observance events, daily
  ayah/hadith selection, Quran model and full-text search across Arabic + 3
  translations, bookmarks/surah notes/reading progress, prayer log with
  streak/on-time/qada analytics, settings/preferences, backup envelope with
  SHA-256 payload checksum.
- Isolated on-device SQLite storage using Blood `sql`/`sql.sqlite`/`bsqlite`
  under a Blood-specific app data directory, with a fresh schema and atomic
  backup/restore snapshots. No migration from or compatibility with the
  existing Tauri database or signed `.rafiqpack` archives.
- Reused bundled content copied from `src-tauri/assets` (Quran text and
  translations, cities, daily ayah/hadith, Hijri events) with attribution
  preserved; existing brand/tray icon assets reused.
- Native desktop UI via `ui` + `ui.app`: Onboarding, Today, Quran
  list/reader/bookmarks, Log, Calendar, Settings, command palette (`Ctrl/Cmd+K`),
  shortcut sheet (`?`), i18n EN/ID, accessibility semantics, keyboard focus and
  Escape rules, reduced motion, Arabic RTL marking.
- Recitation: Alafasy per-ayah download-on-demand, permanent local cache,
  offline playback, per-surah last position, 0.75x-2x speed, repeat ayah/surah,
  auto-advance, cache management, adhan volume/preview and stop control.
- Windows-first platform glue written in Blood FFI (`extern service` to OS
  system libraries only): tray icon + menu (next prayer, Show, Stop adhan,
  Quit), close-to-tray, OS notifications with prayer/pre-prayer scheduling and
  click-to-focus, MP3 playback via OS media APIs, launch-at-login, single
  instance, external links, and an HTTPS SHA-256-verified updater with explicit
  consent.
- Cross-platform platform-host seams: Windows implementation; macOS/Linux
  implementations return a typed `Unsupported` result without crashing.
- Blood unit/property/headless UI tests, phase verification gates, manual
  Windows smoke evidence for OS-level behaviors, parity matrix and
  documentation updates (README/ATTRIBUTION/tech-stack at doc sync).

### Out of Scope

- Changing, replacing, or removing the existing Tauri/React/Rust application,
  its tests, build pipeline, or release flow.
- Migrating existing `rafiq.db` data, reading/writing `rafiq.backup` v1 files
  from the old app, or verifying/using signed `.rafiqpack` archives.
- Native platform glue implementations for macOS/Linux (only compile-safe
  unsupported seams), mobile/web targets, installers, code signing, and store
  distribution.
- Compatibility with Tauri updater signing keys/minisign manifests; the
  experimental updater uses its own configurable HTTPS manifest with SHA-256
  checksums.
- Live-network tests as a blocking gate (recitation CDN, update endpoint);
  these are represented by local fixtures/fake hosts plus manual smoke.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Pure-Blood domain core computes prayer times for the 7 supported methods (MWL default, ISNA, Egypt, Umm al-Qura, Karachi, Tehran, Jafari), high-latitude rules (middle of night default, seventh of night, twilight angle), city search over the bundled city list, manual coordinates, and an optional IANA timezone override affecting display, reminders, and log day boundaries; computes Umm al-Qura Hijri conversion, month grids and observance events; selects deterministic daily ayah/hadith with thematic observance-day content; models Quran surahs/ayahs, translations, bookmarks, notes, progress, recitation state and token-AND full-text search (Arabic + Rowwad + Clear Quran + Kemenag, Mushaf ordering, 1-50 result clamp); computes prayer-log streaks and daily/weekly/monthly analytics; validates settings and backup envelopes with SHA-256 payload checksum. | must |
| FR-2 | Storage layer persists all user data in a fresh SQLite database under a Blood-specific on-device data directory using Blood's sql/bsqlite packages: settings, prayer log, Quran bookmarks, surah notes, reading progress, recitation positions/cache index; supports atomic backup export/restore with snapshots so a failed restore leaves the live database untouched. | must |
| FR-3 | Content loader reads the reused bundled content (Quran Arabic + translations, cities, daily ayah/hadith, Hijri events) from `blood/assets`, fails gracefully on missing/corrupt content, and preserves attribution/licensing notes for all reused content. | must |
| FR-4 | Native Blood desktop shell provides the full screen set (Onboarding, Today, Quran list, Quran reader, Quran bookmarks, Log, Calendar, Settings), navigation/sidebar, command palette, shortcut sheet, and an app entry runnable as a native window via `ui`/`ui.app`. | must |
| FR-5 | Today screen shows the next prayer and countdown, current location/timezone, complete daily prayer schedule, pre-prayer reminder state, in-window adhan playing indicator with Stop, daily ayah/hadith card, upcoming observances strip, and Continue-reading card; prayer/pre-prayer prompts transition correctly as simulated time advances. | must |
| FR-6 | Quran suite supports per-surah navigation, Arabic Uthmani text with Rowwad, Clear Quran, and Kemenag translations, parallel translation view, full-text search over Arabic + translations with highlighted excerpts, bookmarks with optional notes (<=500 chars), one note per surah (<=2000 chars), per-surah reading progress with explicit Continue reading, and follow-scroll during recitation that suspends on manual scroll with a jump-back control. | must |
| FR-7 | Recitation downloads Alafasy per-ayah audio on demand with visible progress, caches it permanently for offline playback, remembers last-played position per surah, supports speed 0.75x-2x, repeat ayah/surah, optional continue-to-next-surah auto-advance, cache management (per-surah delete, clear all), and adhan volume 0-100 with preview; audio output uses the platform host audio service while Blood's `audio` package handles buffer/DSP/level/WAV concerns. | must |
| FR-8 | Log screen records each prayer's status (on-time/qada/missed as supported by the product baseline), shows streaks and daily/weekly/monthly progress analytics, and respects the effective timezone day boundary. | must |
| FR-9 | Calendar screen renders month grids with today's Hijri date, Umm al-Qura conversion displayed alongside Gregorian dates, observance markers, and navigation between months, consistent with domain conversion. | must |
| FR-10 | Daily content card is deterministic per local date and switches to thematic ayah/hadith content on observance days (e.g., Ramadan start, Laylat al-Qadr, both Eids) per the bundled catalog. | must |
| FR-11 | First-run onboarding guides language, location, and calculation method, is skippable with trustworthy defaults (MWL, Umm al-Qura), and is re-runnable from Settings; Settings exposes language, location/coordinates, timezone override, calculation method/high-latitude rule, per-prayer reminder switches, pre-prayer lead (off default; 5/10/15/30 or custom 1-60), volume, recitation preferences, launch-at-login toggle (off default), cache management, backup/restore, and update controls. | must |
| FR-12 | Backup/restore exports all local tables + settings to one plaintext JSON file with SHA-256 payload checksum; restore shows an at-a-glance summary (export time, versions, row counts), requires one explicit confirmation, and applies atomically or leaves the database untouched on failure. | must |
| FR-13 | Accessibility and keyboard model: every screen reachable via the command palette; palette logs today's prayers and jumps to surah/ayah without silently performing destructive actions; `?` opens the shortcut sheet; shortcuts are ignored while typing/IME composition; Escape closes transients and returns focus; interactive controls have visible focus and names from visible text; Arabic text is marked RTL; reduced-motion preference is respected. | must |
| FR-14 | All user-visible strings are localized in English and Indonesian catalogs with key parity and no missing translations in either locale. | must |
| FR-15 | Windows platform glue provides a system tray icon with menu (next-prayer countdown, Show, Stop adhan, Quit), close-to-tray plus one-time explainer, and keeps the scheduler running while hidden. | must |
| FR-16 | Windows platform glue delivers OS notifications for prayer times and pre-prayer reminders honoring per-prayer switches and lead; notification activation focuses the app; when enabled, adhan audio plays at prayer time; Stop/Dismiss/Escape/tray stop only current playback and never cancel future reminders or alter logs. | must |
| FR-17 | Windows platform glue plays MP3 recitation and adhan audio through OS media APIs called from Blood FFI, supporting volume 0-100, speed presets, repeat modes, auto-advance, stop, and preview, with playback state observable by the UI and controlled by a pure-Blood state machine. | must |
| FR-18 | Windows platform glue implements launch-at-login toggle (off by default) via reversible OS autostart registration, with its state reflected in Settings. | must |
| FR-19 | Windows platform glue enforces single-instance behavior (second launch focuses the existing window), opens external links via the OS, and provides an updater that checks a configurable HTTPS manifest only on explicit user action, verifies SHA-256 checksums, stages the update, and applies it safely on restart; checksum/verification failures abort without replacing the executable. | must |
| FR-20 | Platform glue lives behind a pure-Blood host interface: Windows FFI implementation compiles and links using system libraries only; macOS/Linux implementations satisfy the same interface with typed `Unsupported` results that the UI presents without crashing; no `std.Unsafe` outside the isolated platform FFI boundary. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Zero third-party dependencies: only Blood std and first-party packages sourced from `anomalyco/blood` plus local `blood/` code; no npm/Cargo packages, no third-party Git deps, no bundled C sources or third-party DLLs; all application code is `.blood`; the reproduction/build path uses only `blood` commands and existing repo content assets. |
| NFR-2 | Offline-first and privacy-first: all user data stays in the isolated on-device data directory; no telemetry, accounts, ads, analytics, or cloud sync; network access occurs only for explicit recitation downloads and explicit updater checks using Blood's `http`/`http.tls`; bundled content renders without network. |
| NFR-3 | Existing application preserved: no modifications under `src/`, `src-tauri/`, `crates/`, `package.json`, pnpm/Cargo lockfiles or existing tests; existing `pnpm verify` remains green at track integration. |
| NFR-4 | Testability: pure domain/storage/controller logic has Blood unit/property tests; every screen has headless `ui.Scene`/`FakeShell` tests; platform glue is testable through a fake Host; gates run non-interactively (`blood check`, `blood lint`, `blood test`, `blood build`); manual-only OS smoke checks are executed and recorded as evidence. |
| NFR-5 | Safety and code quality: memory safety by Blood ownership; `std.Unsafe` and FFI only in the isolated platform layer; no `blood lint` warnings; ownership/capability declarations kept minimal (`caps` scoped to what each module needs). |
| NFR-6 | Performance and responsiveness: local content is loaded from bundled assets without network; no blocking network call on startup; screen navigation and typing remain responsive; long lists use virtualized/list views where appropriate; startup and interaction timings are recorded in evidence. |
| NFR-7 | Licensing and attribution: reused Quran/translation/daily/city/Hijri content retains ATTRIBUTION entries; the Blood rewrite documentation states its experimental status and source asset provenance; app licensing remains consistent with the repo (MIT/Apache-2.0). |
| NFR-8 | Cross-platform seams compile: shared interfaces and non-Windows stubs compile without Windows-only symbols leaking into portable modules; on this Windows host the complete Windows target builds; macOS/Linux native implementations are documented follow-ups. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | From `blood/`, `blood check`, `blood lint`, and `blood test` exit 0 for the full package, and every FR has at least one automated Blood test covering its pure logic, controller, storage, or headless UI behavior. | FR-1 to FR-20, NFR-4 |
| AC-2 | Prayer tests match fixture vectors for all 7 methods, all high-latitude rules, manual coordinates, city search, and IANA/fixed timezone overrides including DST and day-boundary cases; Hijri tests match known anchors (e.g., 2026-06-16 = 1 Muharram 1448 AH, 1447-12-10 = 2026-05-27) and month round-trips; daily content is deterministic and thematic on observance days. | FR-1, FR-9, FR-10 |
| AC-3 | Quran tests prove 114 surahs and 6236 ayahs load from bundled content, all 3 translations resolve per ayah, token-AND search returns Mushaf-ordered results for Arabic and translations with limit clamp 1-50, bookmark/note length and uniqueness rules hold, and progress records/continues correctly. | FR-1, FR-3, FR-6 |
| AC-4 | Storage tests on a temp/isolated database prove fresh schema creation, CRUD round-trips for settings/log/bookmarks/notes/progress/recitation, backup export checksum verification and tamper rejection, restore preview summary, atomic failure rollback, and snapshot behavior. | FR-2, FR-12 |
| AC-5 | Headless UI tests render every screen in both `en` and `id` with `ui.Scene`/`FakeShell`, activate controls to navigate between all screens, open the command palette and reach every screen from it, open the shortcut sheet with `?`, verify Escape closes transients and returns focus, verify shortcuts are ignored during text entry/IME, verify Arabic runs carry RTL metadata, and verify `en`/`id` catalogs have identical key sets. | FR-4, FR-6, FR-11, FR-13, FR-14 |
| AC-6 | Today/prayer tests simulate clock advance across prayer and pre-prayer times, verify next-prayer countdown, per-prayer reminder gating, pre-prayer lead options, adhan playing indicator, Stop behavior (later prayers still fire, nothing logged), and Continue-reading/daily/observance cards. | FR-5, FR-16 |
| AC-7 | Recitation controller tests with a fake platform host cover download-on-demand progress, cache hit/miss and offline playback, per-surah last position, speed presets, repeat modes, auto-advance, cache deletion/clear-all, volume preview, and a stop that affects only current playback; `audio` package is used for buffer/level/WAV verification in at least one test. | FR-7, FR-17 |
| AC-8 | Log/analytics tests cover prayer status recording, streaks, daily/weekly/monthly reports, and timezone-override day boundaries; Calendar tests cover month grid rendering/navigation and observance markers. | FR-8, FR-9 |
| AC-9 | Settings/onboarding tests cover skippable first-run defaults, re-running onboarding, persistence and validation of every setting (method, high-latitude rule, timezone, reminder switches, lead 1-60, volume 0-100, recitation prefs, autostart toggle state), and backup/restore UI confirmation flow. | FR-11, FR-12, FR-18 |
| AC-10 | The Blood package dependency audit (`blood pkg why` / manifest + lockfile) lists only Blood std and first-party `anomalyco/blood` packages (plus this package's own code); `blood/` contains no `.c`/`.m`/`.js`/`.ts`/`.rs` app sources, no npm/Cargo manifests, and no third-party libraries; `blood build` of the app entry links only allowed OS system libraries and produces a runnable Windows binary. | FR-20, NFR-1, NFR-5, NFR-8 |
| AC-11 | Windows platform glue compiles and links through `blood build`; fake-host unit tests prove tray menu actions/countdown formatting, notification scheduling/activation/click-to-focus, autostart register/unregister idempotence, single-instance forwarding, updater manifest/checksum/abort behavior, and audio commands; a recorded manual Windows smoke checklist with observed results exists for real tray, notification, MP3 playback, autostart, single-instance, and updater checks (or explicitly documents any OS API that could not be implemented via pure Blood FFI with a typed `Unsupported` result). | FR-15 to FR-20 |
| AC-12 | macOS/Linux branches compile via their stubbed host implementation to the extent testable on Windows (no Windows-only symbol reachable from portable code); every unsupported operation returns typed `Unsupported` and corresponding UI states render without panic. | FR-20, NFR-8 |
| AC-13 | `blood build` produces the Windows app binary from a clean checkout after `blood pkg fetch` with only Blood commands; `README`/parity matrix in `blood/` maps every existing product feature to implementation/tests or explicit documented gap; `ATTRIBUTION.md` and `conductor/tech-stack.md` document reused assets and the experimental stack decision at doc sync. | FR-3, FR-14, NFR-1, NFR-2, NFR-7 |
| AC-14 | At track integration, existing `pnpm verify` passes unchanged on the branch, and no files outside `blood/`, conductor track artifacts, and post-review doc-sync files (`README.md`, `ATTRIBUTION.md`, `conductor/tech-stack.md`, `CHANGELOG.md`) were modified. | NFR-3 |

## Edge Cases

- Offline startup and missing/corrupt/hash-mismatched bundled content asset or local database.
- Invalid/unknown timezone override, extreme latitudes (polar day/night), DST gaps/overlaps, midnight day-boundary shifts, pre-prayer lead crossing midnight, system clock changes/sleep-resume.
- Empty log/history, first-run before location is chosen, city search with no matches, Arabic diacritics/orthographic search variants, notes at length limits.
- Recitation download failure/partial cache/interrupted download, cache deletion while something is playing, no audio output device, CDN unavailable, unsupported/encoded MP3 edge case.
- Database write failure or corrupt backup during restore (live DB untouched), backup with newer schema version, tampered checksum.
- Tray/notification/autostart unavailable or OS restrictions, second app launch while hidden, updater offline/HTTP failure/checksum mismatch/read-only install path, unsupported platform operation.
- Keyboard-only operation, very small/large window sizes, Arabic RTL + mixed Latin text layout, reduced-motion setting, IME composition.

## Dependencies

- **Tracks:** none
- **External:** Blood CLI 0.0.26 installed locally (`C:\Users\Ansyar\AppData\Local\Programs\Blood\bin\blood.exe`), Clang/lld-link available; first fetch of official Blood packages from `anomalyco/blood` (standard `blood pkg add` flow, pinned by lockfile) requires network on first build; existing repo content assets in `src-tauri/assets` and icons in `src-tauri/icons`; recitation CDN `cdn.islamic.network` for manual live smoke; a configurable update manifest endpoint for updater smoke.

## Open Questions & Assumptions

- **Assumption:** No separate external PRD/design document was provided; `conductor/product.md`, `product-guidelines.md`, `tech-stack.md`, the existing Tauri app behavior, and the project's current assets/tests are the functional baseline.
- **Assumption:** Implementation targets the locally installed Blood 0.0.26 toolchain and the first-party package versions visible to it (`blood pkg search` / `blood map` at that version), not unreleased HEAD APIs documented in the upstream dev branch; any API only available in a later Blood version is a documented gap.
- **Assumption:** Blood `ui` on Windows can render and lay out Arabic text (DirectWrite) adequately for the Quran reader at the experimental level; if shaping/RTL has defects, the parity matrix records them and the plan isolates Arabic rendering behind a text component for future fix.
- **Assumption:** Windows media playback of downloaded MP3 audio is achievable using OS media APIs (e.g., MCI/media foundation) called via pure-Blood `extern service` FFI; if a specific capability is not achievable without non-Blood code or third-party codecs, it is shipped as a typed `Unsupported` gap with evidence rather than adding a dependency.
- **Assumption:** "Write everything in blood" means all application/platform/UI code in `.blood` files; bundled content assets, icons, and fonts already present in the repo remain assets, and OS system DLLs used through FFI are allowed platform services, not external package dependencies.
- **Question:** Should the experimental updater eventually target the production release feed/format? Deferred: this track uses a configurable manifest with SHA-256 checksums and documents the incompatibility.

## References

- `conductor/product.md`, `conductor/product-guidelines.md`, `conductor/tech-stack.md`, `conductor/workflow.md`
- Existing app: `crates/rafiq-core/src/**`, `src-tauri/src/**`, `src/**`, `src-tauri/assets/**`, `ATTRIBUTION.md`
- Blood source (research clone): `C:\Users\Ansyar\AppData\Local\Temp\opencode\blood-src` - `skills/blood/SKILL.md`, `pkg/ui/README.md`, `pkg/ui/desktop/README.md`, `pkg/sql/README.md`, `pkg/bsqlite/README.md`, `pkg/audio/README.md`, `pkg/time/package.blood`, `std/crypto/sha256.blood`, `docs/windows-bootstrap.md`
- Blood Web (evaluated, not used): `C:\Users\Ansyar\AppData\Local\Temp\opencode\blood-web`
- Local Blood guides: `blood guide ui`, `blood guide std`, `blood guide packages`, `blood guide ffi`, `blood guide testing`, `blood guide language`
