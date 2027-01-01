# Changelog

All notable changes to Rafiq will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Experimental Blood rewrite (track `20270101-blood-experimental-rewrite`):** an experimental, self-contained rewrite of the app under [`blood/`](blood/README.md) using only Blood 0.0.26 and first-party Blood packages, with an isolated data directory/schema, bundled-content reuse (including copied adhan audio and public-domain IANA TZif zone data), and Win32 FFI platform glue. It builds to a native Windows executable, passes 350 Blood tests plus opt-in live Windows MP3/autostart checks and a real-window smoke test, and coexists with the existing `pnpm verify` gate, while the Tauri app remains untouched and is still the production app. See [`blood/PARITY.md`](blood/PARITY.md) for the parity matrix and documented gaps (experimental; not shipped).
- **Quran full-text search:** the Quran list now searches ayah text in Arabic and all three bundled translations alongside surah-name search. Results are grouped into labeled surah and ayah sections with highlighted, Unicode-safe excerpts, Arabic excerpts marked `lang="ar"` / `dir="rtl"`, and deep links to `/quran/{surah}?ayah={ayah}`. A 50-result cap shows a refine note, empty/loading/error states are localized in English and Indonesian, and installing or rolling back the Quran content pack invalidates cached search results. The Tauri contract gains `search_ayahs` (57 → 58 commands); SQLite stays schema v4.

### Fixed

- **Duplicate pre-prayer reminders after a restart:** the scheduler now persists its reminder watermark (`reminder_reminded_through`, RFC3339 UTC) in the existing `settings` table on every advance — when a reminder fires and when a stale retained reminder is dropped — and loads it at startup, so restarting the app and then shortening the reminder lead can no longer schedule a second reminder for an already-handled prayer. If the watermark cannot be written, the due reminder is skipped for that instant (the in-memory guard is kept, the error is logged, and the scheduler keeps running). SQLite stays schema v4 and the Tauri contract stays at 58 commands; no new setting is exposed.

## [1.8.0] - 2026-12-16

Pre-Prayer Reminder and Adhan Controls - optional pre-prayer reminder notifications with a customizable lead, adhan stop controls across the prayer prompt, in-window indicator, and tray, and faster, more deterministic unit and E2E suites.

### Added

- **Pre-prayer reminder notification (PR #59):** optional global `reminder_lead_minutes` lead (default off; `1-60` valid with presets 5/10/15/30 or a custom value; values above 60 clamp to 60). When enabled, the scheduler fires exactly one notification-only desktop reminder per per-prayer-enabled prayer at `instant - lead`, independent of the `notification_enabled` master and `adhan_enabled`; the at-time prompt, notification, and adhan are unchanged. There is no late fire if the app starts or resumes inside or after the lead window; changing the setting reschedules immediately, and enabling a lead uses the existing notification permission flow. Settings labels are localized in English and Indonesian.
- **Adhan stop controls (PR #61):** a Stop button on the prayer prompt while the adhan is playing; Dismiss or Esc also stops playback; a minimal in-window playing indicator with Stop when the prompt is not visible; and a tray "Stop adhan" menu item that is a safe no-op when idle. Stopping silences only the current playback: later prayers still fire and nothing is logged.

### Changed

- **Test-suite speed and determinism (PR #60, PR #65):** Vitest runs pure non-DOM suites in `node` and DOM suites in `jsdom` with the `vmThreads` pool and `maxWorkers: 4` (warm suite about 34s to about 20s). All fixed E2E `waitForTimeout` sleeps were removed, `waitForPrayerPrompt` now fails loudly, the Quran reload-timeout flake under `PW_WORKERS=2` was fixed, and one strictly duplicated onboarding E2E test was removed (80 E2E / 783 unit tests). Coverage thresholds remain unchanged at 90/84/91/93.

The SQLite schema stays v4 and the Tauri command contract is 57 commands (adding `request_notification_permission`). OS binaries remain unsigned (SmartScreen and Gatekeeper may warn on first run), while updater artifacts are signed with the existing release key.

## [1.7.1] - 2026-12-09

Installed-app startup fix - production builds no longer take the workspace fallback in the Quran load path, fixing the 1.7.0 installed-app startup panic.

### Fixed

- **Installed-app startup panic:** Production builds no longer take the `CARGO_MANIFEST_DIR` workspace fallback in the Quran load path. The installed 1.7.0 app could panic on startup with `committed quran.rafiqpack baseline must be readable: NotFound` because that fallback resolved the committed baseline pack through a path that exists only in the development workspace. Production now initializes the Quran store from the bundled resource pack and never performs a workspace filesystem read on the empty-store path. Regression coverage was added proving the store loads outside the workspace layout and that the fallback is test/dev-only.
- **1.7.0 withdrawn:** Version 1.7.0 was published on 2026-12-09 and withdrawn the same day after the installed-app startup panic was reproduced; its GitHub release is now drafted (unpublished) and the `v1.7.0` tag is retained as history. Install 1.7.1 instead.

The SQLite schema stays v4 and the Tauri command contract is unchanged at 56 commands. OS binaries remain unsigned (SmartScreen and Gatekeeper may warn on first run), while updater artifacts are signed with the existing release key.

## [1.7.0] - 2026-12-09

Signed Content Packs and Mihrab - minisign-signed Quran, city, and daily-Hijri content packs with fail-closed minimum-version enforcement, and the Mihrab shell and Today hero redesign.

### Added

- **Signed Content Packs (PR #35):** Moved bundled Quran (`quran.json`) and city (`cities.json`) datasets out of compiled binary `include_str!` embeds into minisign-signed `.rafiqpack` application resources with SHA-256 and domain-invariant verification, live in-memory reload, strict anti-downgrade protection, 1-step rollback, reset to bundled, and automatic startup corruption recovery. Added five content-pack IPC commands (bringing the Tauri contract to 56 commands; SQLite stays schema v4) and a **Content packs** management section in Settings with full English and Indonesian localization.
- **Daily-Hijri Signed Pack and Frontend Label (PR #36/#37):** Added a third signed content pack, `daily-hijri` (`PackId::DailyHijri` in Rust, `daily_hijri` in TypeScript), carrying the daily Hijri dataset through the same signed `.rafiqpack` pipeline as the Quran and cities packs, with `names.daily_hijri` English and Indonesian labels in the frontend so the pack is named correctly in the Content packs section.
- **Minimum App Version Enforcement (PR #38):** `min_app_version` is now enforced fail-closed in `verify_contents` for all three pack types (`quran`, `cities`, and `daily-hijri`): a pack whose manifest requires a newer app version than the running app is rejected during verification rather than loaded.

### Changed

- **Mihrab Redesign (PR #39):** The application shell is frozen while the Today page gains a hero with a live prayer countdown, and the Log, Calendar, and Quran pages are harmonized onto the same Mihrab visual language.

The SQLite schema stays v4 and the Tauri command contract is 56 commands. OS binaries remain unsigned (SmartScreen and Gatekeeper may warn on first run), while updater artifacts are signed with the existing release key.

## [1.6.1] - 2026-12-07

Freshness and Restore Sync - immediate tray and reminder refresh after location, preference, and restore changes, and fresh location resolution across Today, Log, Settings, and the command palette.

### Fixed

- **Freshness Gaps (PR #29):** Changing the city, calculation method, timezone override, or high-latitude rule now refreshes the system tray immediately once the SQLite lock is released, instead of waiting up to 30 seconds for the background tick. `resolved-location` is no longer cached for five minutes: Today, Log, Settings, the command palette, and the location picker refetch freshly on mount and window focus. `/log` and the command palette wait for `resolved-location` to settle before issuing date-keyed prayer-log and analytics requests, avoiding speculative device-date fetches while still falling back to the device date if location resolution fails.
- **Post-Restore Sync (PR #30):** Backup and snapshot restores now reschedule prayer reminders and refresh the system tray immediately after the SQLite connection and backup lock are released, instead of waiting up to 30 seconds for the background tick.

The SQLite schema stays v4 and the Tauri command contract is 51 commands. OS binaries remain unsigned (SmartScreen and Gatekeeper may warn on first run), while updater artifacts are signed with the existing release key.

## [1.6.0] - 2026-12-06

Resilience and Reach - backup and restore, a command palette and shortcut sheet, a blocking accessibility gate, and cross-platform packaged smoke coverage.

### Added

- **Backup & Restore (PR #24):** Export all local tables and settings to a plaintext `rafiq.backup` JSON file (format v1) with a SHA-256 payload checksum. An inspect-before-restore preview shows export time, versions, and row counts and requires a single explicit confirmation before restoring; the restore itself swaps an atomic staging database behind a process-wide backup mutex. Automatic `VACUUM INTO` snapshots are taken before every restore and every schema-changing migration, with the newest 5 retained and restorable from Settings. Five new backup commands (`export_backup`, `inspect_backup`, `restore_backup`, `list_snapshots`, `restore_snapshot`) bring the Tauri command contract to **51 commands**; the SQLite schema stays **v4**.
- **Command Palette & Shortcut Sheet (PR #26):** A global `Cmd/Ctrl+K` command palette with dependency-free fuzzy subsequence search across navigation, quick prayer logging, and direct Quran ayah jumps (`2:255`, `surah 2:255`, and similar), plus a `?` keyboard shortcut sheet. The palette is mounted in the authenticated layout only and respects open dialogs, input fields, and IME composition; no runtime dependency or IPC command was added.
- **Accessibility Audit & Gate (PR #25):** A WCAG 2.2 A/AA audit and a blocking `axe-core` CI gate (`pnpm test:a11y`) that scans every audited surface in both English (`en`) and Indonesian (`id`) and requires zero violations of any impact. Keyboard focus-traversal and Escape focus-restoration are also verified.

### Changed

- **Cross-Platform Packaged Smoke (PR #27):** A shared `scripts/native/` packaged-smoke harness now covers a macOS launch and migration smoke (`macos-15-intel`), a Linux WebDriver/Xvfb full UI, IPC, and restart smoke (`ubuntu-latest`), and the existing Windows CDP smoke. Tray behavior remains a manual per-OS check.

### Fixed

- Release-notes output for `tauri-action@v1` is hardened so tagged release bodies are extracted cleanly from the changelog (PR #22).

The SQLite schema stays v4 and the Tauri command contract is 51 commands. OS binaries remain unsigned (SmartScreen and Gatekeeper may warn on first run), while updater artifacts are signed with the existing release key.

## [1.5.0] - 2026-12-03

Quran and Prayer - Quran bookmarks, notes and reading progress, prayer reminders, adhan controls, timezone override, and high-latitude rules.

### Added

- Quran bookmarks: bookmark any ayah in the reader, optionally with a note, and browse saved ayahs grouped by surah at `/quran/bookmarks`, where you can jump back to the reader, edit notes, or delete bookmarks.
- Quran notes: one editable note per ayah bookmark and one note per surah, stored locally in the app database.
- Reading resume: the reader tracks the last ayah you reached and shows a **Continue reading** card plus an in-reader **Continue** pill; nothing jumps until you click it.
- Quran note storage: SQLite schema v4 with `quran_bookmarks`, `quran_surah_notes`, and `quran_progress`, migrated in place from v3 with prayer log and settings rows preserved. Ten Quran-note commands joined the Tauri contract.
- Prayer reminders: independent switches for Fajr, Dhuhr, Asr, Maghrib, and Isha. Disabled prayers stay visible in Today with a muted-bell marker while their notifications and adhan are suppressed.
- Adhan playback: a 0-100 volume control with in-Settings preview, and a replacement CC0 recording ("Beautiful adhan" by Adam-synagda, Wikimedia Commons). The previous Amman recording is retired.
- Prayer time precision: an optional validated IANA timezone override for display, reminders, tray, and prayer-log day boundaries, plus a selectable high-latitude rule (middle of the night, seventh of the night, twilight angle) defaulting to middle of the night.
- Prayer preference storage: one versioned settings row with no schema migration (SQLite stays v4). Typed `get_prayer_preferences` / `set_prayer_preferences` commands bring the Tauri contract to 46.

### Changed

- Upgraded to `react-i18next` 18.0.3 with `i18next` 27.2.10. The app uses only `useTranslation` and `initReactI18next`, so no `<Trans>` or removed-API migration was required.
- Release automation now uses `tauri-apps/tauri-action` v1 for tag-driven publishing.

### Fixed

- Prayer reminders now enumerate the current civil day in the selected timezone, so a negative-offset override no longer skips the remaining prayers of the local day.
- Prayer-log classification now honors the selected high-latitude rule instead of always using the default rule.
- The Prayer Reminders settings card now reports a preference load failure and keeps its controls and preview disabled until saved preferences are available.

The SQLite schema stays v4 and the Tauri command contract is 46 commands. OS binaries remain unsigned (SmartScreen and Gatekeeper may warn on first run), while updater artifacts are signed with the existing release key.

## [1.4.1] - 2026-12-03

Security Baseline — refreshed dependency baseline with no new user-facing features.

### Changed

- Refreshed the dependency baseline: `i18next` 27.2.10, `wait-on` 9.5.1, `jsdom` 31.0.1, `rusqlite` 0.43.0 (with `libsqlite3-sys` 0.40.0), and `actions/download-artifact@v8`.
- `jiff` remains 0.2.46 because `adhaan` 0.3.0 requires jiff 0.2 and jiff 1.x removed `jiff::Zoned`, which the app uses. Dependabot ignores jiff major updates.
- `tauri-apps/tauri-action` remains on `v0`; the v1 upgrade is deferred to the 1.5.0 release track because it changes release inputs and asset/`latest.json` naming that only a real tagged release can validate. Dependabot ignores tauri-action major updates.

The SQLite schema stays 3 and the Tauri command contract stays 34 commands. This release records internal dependency maintenance; it ships no new user-facing features.

## [1.4.0] - 2026-12-02

Foundation — dependency security, backend structure, and CI reliability work with no new user-facing features.

### Changed

- Dependency security refresh to the Tauri 2.13 and frontend baseline, clearing every high and critical advisory in the Cargo and npm graphs.
- Tauri commands are split into domain modules behind a single `commands::register()` list, preserving the exact command names and order.
- CI hardening: blocking Cargo and npm audit gates that fail closed on high, critical, or unknown severity, weekly Dependabot checks for npm, Cargo, and GitHub Actions, 80% changed-line coverage for TypeScript and Rust, and a Windows native smoke that proves schema-v2→v3 migration, real WebView2 IPC, and prayer-log persistence across restart. The same hardening adds read-only CI and E2E workflow permissions, cancels superseded pull-request runs, and gives every job a timeout. Tray close-to-tray behavior remains a manual check.

1.4.0 ships no new user-facing features; it is an internal, security, and foundation release.

## [1.3.0] - 2026-12-02

Trust release - prayer times and reminders now follow the selected location's timezone, reminders survive sleep and clock changes, and packaged builds ship with a strict Content Security Policy and reconciled attribution.

### Changed

- The packaged application now enforces a strict Content Security Policy from the base Tauri configuration, allowing only local assets, Tauri IPC, and cached recitation audio. Development uses a separate configuration through `pnpm tauri:dev`, which adds only the localhost Vite HMR origins and allowances.
- Attribution now lives in one canonical `ATTRIBUTION.md`, exposed in **Settings → Licensing and attribution**, with the bundled Quran translations reconciled to Rowwad Translation Center (version 1.0.19), The Clear Quran, and Indonesian Kemenag (version 1.0.1), all under explicit re-publication permissions. (The 1.0.0 entries below name the editions shipped then; the `sahih` slot now carries Rowwad.) Footnote reference markers remain in the stored source and are preserved verbatim in the reader; full footnotes are available at QuranEnc.com.
- Internal Rust developer-experience refactor: a root Cargo workspace with a Tauri-free `rafiq-core`, fast core-only check/test loops, reduced debug build artifacts, and a single Rust test/coverage compile in CI. No user-facing behavior change.

### Fixed

- The sidebar version now shows the installed application version from Tauri `getVersion()` instead of a hardcoded version literal.
- Prayer times, the next-prayer display, tray label, notifications, and prayer-log dates now follow the selected location's timezone, including across daylight-saving transitions and date boundaries. Manual coordinates use the device timezone.
- Prayer reminders now reconcile with the wall clock every 30 seconds, so a prayer crossed during sleep, resume, or a clock change fires once inside a 10-minute grace window, never fires when stale, and cannot double-fire after a backward clock change.

## [1.2.0] - 2026-08-25

Resilience polish — every screen can now recover from errors, silent failures surface feedback, and repeated clicks can no longer double-submit.

### Added

- Shared error state with a retry button across Today, the daily reflection, Log statistics, the Hijri calendar and the upcoming observances strip.

### Fixed

- A failed update install now keeps the banner visible with a "Try again" action instead of hiding the error.
- Adhan playback blocked by the platform now shows a dismissible notice instead of failing silently.
- Recitation media errors (decode or blocked playback) now pause into a retryable state instead of appearing to play silently.
- Settings toggles and the Quran translation switcher disable while pending and surface inline errors when they fail.
- The prayer prompt's "Prayed" button can no longer double-log; prayer log deletion gained a Cancel path (Escape or clicking away also resets the confirmation).
- City selection in the location picker can no longer double-save while a request is in flight; the invalid-coordinates message is now localized.

## [1.1.0] - 2026-08-23

Recitation upgrades — more control over how you listen to the Qur'an, and easier management of downloaded audio.

### Added

- Playback speed control in the Quran reader footer (0.75× to 2× presets), applied instantly and remembered across sessions.
- Repeat modes: loop a single ayah, or repeat a whole surah.
- Optional "continue to next surah" auto-advance that carries playback hands-free across surah boundaries and follows along in the reader.
- "Recitation downloads" card in Settings showing total and per-surah disk usage, with per-surah deletion and a confirmed clear-all; deleting audio that is currently playing stops playback gracefully.

## [1.0.0] - 2026-08-22

First stable release of Rafiq — a calm, offline-first Muslim companion for desktop.

### Added

- Prayer times for seven calculation methods, with city search (3,000+ cities) or manual coordinates; times are computed locally and work fully offline.
- Quran reader covering all 114 surahs with three translations (Saheeh International, The Clear Quran, Kemenag) and verse-by-verse recitation audio that downloads ahead of playback and is cached for offline replay.
- Adhan playback at each prayer time with an in-app prompt to log the prayer as performed.
- Daily reflection card pairing a Qur'an verse with a hadith from Nawawi's 40.
- Hijri calendar view with month navigation and today's date anchored to astronomical calculation.
- English and Indonesian interfaces throughout.
- Silent background update checks (at most once per day) with a one-click "restart to update" flow; updates are verified against a minisign signature.

### Notes

- Windows and macOS builds are not code-signed yet; SmartScreen (Windows) and Gatekeeper (macOS) may show a warning on first run. See the README for what to expect.

## [1.0.0-rc.1] - 2026-08-22

First public release candidate of Rafiq — a calm, offline-first Muslim companion for desktop.

### Added

- Prayer times for seven calculation methods, with city search (3,000+ cities) or manual coordinates; times are computed locally and work fully offline.
- Quran reader covering all 114 surahs with three translations (Saheeh International, The Clear Quran, Kemenag) and verse-by-verse recitation audio that downloads ahead of playback and is cached for offline replay.
- Adhan playback at each prayer time with an in-app prompt to log the prayer as performed.
- Daily reflection card pairing a Qur'an verse with a hadith from Nawawi's 40.
- Hijri calendar view with month navigation and today's date anchored to astronomical calculation.
- English and Indonesian interfaces throughout.
- Silent background update checks (at most once per day) with a one-click "restart to update" flow; updates are verified against a minisign signature.

### Notes

- Windows and macOS builds are not code-signed yet; SmartScreen (Windows) and Gatekeeper (macOS) may show a warning on first run. See the README for what to expect.
