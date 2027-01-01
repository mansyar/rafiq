# Rafiq Blood — parity matrix vs the Tauri app

Phase 11 (track `20270101-blood-experimental-rewrite`) records how the
Blood rewrite in this directory compares with the shipped Tauri app
(`src/`, `src-tauri/`, `crates/rafiq-core/`). Every existing product
feature is mapped to its Blood implementation and tests, or to an
explicit gap. "Live" below means exercised in the built
`build/rafiq.exe` during the Phase 11 automated smoke; "headless"
means proven by `blood test` (314 tests) and/or compiled live layers
but not interactively exercised.

Status key: **Parity** = same user-visible behaviour, tested.
**Partial** = works with a documented limitation. **Gap** = not
present in Blood yet (see G-number). **Out of scope** = deliberately
excluded by the track spec.

## Feature matrix

| # | Feature (Tauri source) | Blood implementation | Tests | Status |
| --- | --- | --- | --- | --- |
| F1 | Prayer times: 7 calculation methods, high-latitude rules (`crates/rafiq-core/src/prayer/`) | `domain/prayer.blood`, `domain/settings.blood`; driven by `ui/shell.blood today_inputs` | `domain/prayer_tests`, `domain/settings_tests`, `testdata/prayer.json` fixtures | Parity |
| F2 | Location: bundled city search (~3,800 cities), manual coordinates, IANA timezone + fixed-offset override (`crates/rafiq-core/src/city/`, `prayer/preferences.rs`) | `domain/location.blood`, `assets/cities.json` via `content/content.blood`; onboarding + settings pickers in `ui/shell.blood` | `domain/location_tests`, `content` tests | Partial (G8) |
| F3 | Today dashboard: next prayer, countdown, stop-prompt, loading/error states (`src/` Today view) | `ui/today.blood`, `ui/today_controller.blood`, shell Today screen | `ui/today_tests`, `phase10` shell tests | Parity (headless + live window) |
| F4 | Pre-prayer + prayer-due notifications, catch-up window, persisted watermark, per-prayer toggles and lead time (`src-tauri/src/scheduler*`) | `platform/scheduler.blood` + `recitation/lifecycle.blood scheduler_tick`, driven live from `main.blood` on a 30 s `Cmds.after` heartbeat; `Host.notify` balloons on Windows | `platform/scheduler_tests`, `recitation/lifecycle_tests` | Partial (G2, G3) |
| F5 | Adhan audio playback with volume (`crates/rafiq-core/src/recitation/`, `src/assets/audio/adhan.mp3`) | `recitation/playback.blood play_adhan` over `Host` audio (MCI `winmm`); main tries `assets/audio/adhan.mp3` under the content base | `recitation/playback_tests` (Host.Fake) | Gap (G2: asset not bundled in `blood/assets/`) |
| F6 | Quran reader: 114 surahs, Arabic text, translations (Sahih/Clear/Kemenag), parallel view, list + ayah search, jump-to-reference (`crates/rafiq-core/src/quran/`) | `domain/quran.blood`, `assets/quran/quran.json`, `ui/quran_list.blood`, `ui/quran_reader.blood`, `ui/quran_search.blood` | `domain/quran_tests`, `ui/quran_*_tests`, `testdata/quran.json` | Parity |
| F7 | Bookmarks (+notes), surah notes, reading progress, Continue Reading (`crates/rafiq-core/src/quran_notes` storage) | `domain/notes.blood`, `store/store.blood` bookmark/progress repos, reconciled from shell mirrors in `main.blood` | `domain/notes_tests`, `store/store_tests` | Parity (minor: G12) |
| F8 | Alafasy recitation: per-ayah MP3 download on demand, offline cache, playback with speed/repeat/auto-advance, cache management (`crates/rafiq-core/src/recitation/`) | `recitation/download.blood` (`RecitationFetch.Live` over `http.Client` → Islamic Network CDN), `recitation/playback.blood`, `ui/recitation.blood`, cache screens in `ui/backup.blood`; wired in `main.blood` | `recitation/download_tests`, `playback_tests`, `lifecycle_tests`, `ui/recitation_tests` | Partial (G14: live network/device not exercised in smoke) |
| F9 | Prayer log: mark on-time/qada, edit, remove, today mask, weekly summary, month analytics, streaks (`crates/rafiq-core/src/log/`) | `domain/log.blood`, `ui/log.blood` (build_vm/weekly_summary), `store` log repo; persisted from shell mirrors by `main.blood` | `domain/log_tests`, `ui/log_tests`, `store/store_tests` | Parity |
| F10 | Hijri calendar: month grid, observance days, upcoming events, estimated-day flag (`crates/rafiq-core/src/hijri/`, `hijri_events/`) | `domain/hijri.blood`, `domain/events.blood`, `ui/calendar.blood`, `assets/hijri-events/` | `domain/hijri_tests`, `ui/calendar_tests` | Parity |
| F11 | Daily ayah + hadith thematic rotation, observance-day override (`crates/rafiq-core/src/daily/`) | `domain/daily.blood daily_content_for_date`, `assets/daily/`, hydrated into shell state at startup and per tick in `main.blood` | `domain/daily_tests`, `content` tests | Parity |
| F12 | Onboarding wizard: city search / manual coordinates / method, skip, finish (`src/` onboarding) | `ui/onboarding.blood` + shell wizard state; completion persisted by `main.blood` | `ui/onboarding_tests`, shell tests | Parity |
| F13 | Settings: per-prayer toggles, reminder lead presets/custom, volume, method, high-latitude rule, timezone preference (location/fixed), language EN/ID, appearance, reduced motion, recitation speed/repeat/auto-advance (`prayer/preferences.rs`) | `domain/settings.blood AppSettings` (sanitize/clamp), `store` settings rows, `ui/settings.blood`, i18n catalogs `i18n/en.blood`/`id.blood` | `domain/settings_tests`, `ui/settings_tests`, `store/store_tests` | Parity (timezone offset: G8) |
| F14 | Backup export/preview/restore with SHA-256 checksum, pre-restore snapshot (`crates/rafiq-core/src/storage/backup.rs`, `restore.rs`) | `domain/backup.blood`, `ui/backup.blood` (preview VM + capability seams), `store` snapshot dir; export fills the shell text field, restore snapshots then applies transactionally (`main.blood`) | `domain/backup_tests`, `ui/backup_tests`, `testdata/backup.json` | Partial (G7: no native save dialog) |
| F15 | Tray: icon, next-prayer tooltip/countdown, Show/Hide, Stop adhan, Quit; close-to-tray with one-time explainer (`src-tauri/src/tray*`) | `platform/tray.blood` (pure menu/countdown text), `platform/win/notify_win.blood` (live icon/tip/balloon), shown at startup + tip refreshed per tick by `main.blood`; lifecycle command mapping in `recitation/lifecycle.blood` | `platform/tray_tests`, `notify_tests`, `win_tests`, `lifecycle_tests` | Partial (G3, G5, G11) |
| F16 | Background scheduling while window is open/closed (`src-tauri/src/scheduler*`) | Scheduler tick heartbeat inside the running shell (`main.blood`); pure scheduler + watermark in `platform/scheduler.blood` | `platform/scheduler_tests`, `lifecycle_tests` | Partial (G5: tied to open window) |
| F17 | Launch at login, off by default, idempotent (`src-tauri` autostart) | `platform/autostart.blood` over `Host.autostart_*` (HKCU `Run` on Windows); toggle intercepted in `main.blood` with typed Unsupported surfaced, never fake success; reconciled at startup | `platform/autostart_tests`, `lifecycle_tests` | Parity (Windows live layer; registry write not toggled in smoke — G14) |
| F18 | Single instance with focus hand-off (`src-tauri` single-instance) | `startup_prepare`/mutex in `recitation/lifecycle.blood` + `platform/win/win_live.blood`; main probes for an existing `Rafiq` window first, then acquires | `lifecycle_tests` (Fake) | Partial (G4: live focus defective, suppression works) |
| F19 | Self-update: manifest check on demand, consent, SHA-256 verify, staged apply-on-restart, abort without touching the exe (`src-tauri` updater) | `platform/updater.blood` core + `Fetcher.Live` (`platform/win/updater_win.blood`); check/download intercepted in `main.blood`; legacy `Host.updater_check` stays typed Unsupported | `platform/updater_tests`, `lifecycle_tests` | Partial (G6: placeholder manifest URL; G14 live fetch not exercised) |
| F20 | Content packs: signed `.rafiqpack` install/update/rollback for Quran/cities/daily-Hijri (`crates/rafiq-core/src/packs/`) | — (bundled `assets/` only; freshness checked at startup by `content/check_bundled_content`) | `content` tests | Out of scope (spec: no `.rafiqpack`, no migration compatibility) |
| F21 | Accessibility + keyboard: accessible names, focus order, shortcuts overlay, palette (`src/` a11y) | `ui/a11y.blood`, `ui/harness.blood` Scene inspection, palette/shortcuts in shell | `ui/a11y_tests`, phase harness-driven shell tests | Parity (headless) |
| F22 | EN/ID localisation of the whole UI (`src/` i18n) | `i18n/en.blood`, `i18n/id.blood` catalogs, `ui/i18n.blood` | `ui/i18n_tests`, catalog completeness in shell tests | Parity |
| F23 | Data isolation + privacy: own DB, no Tauri `rafiq.db` read/write, offline-first (no startup network) | `platform/paths.blood` (`%LOCALAPPDATA%\RafiqBlood`, `RAFIQ_BLOOD_DATA_DIR` override), `store` schema v1, guarded path checks; network only on explicit download/update actions | `platform/paths` tests, `store/store_tests` | Parity |

Intentional divergences (by spec, not defects): the Blood database is
a fresh schema-v1 store (`rafiq-blood.db`), never the Tauri `rafiq.db`;
backup files use the Blood `rafiq.backup` v1 envelope and are not
interchangeable with Tauri backups; no `.rafiqpack` support (F20).

## Platform capability matrix

| Capability | Windows (`Host.Live`) | macOS / Linux (`Host.Stub`) |
| --- | --- | --- |
| Native window, all 8 screens | Yes (`ui.WindowHost`, live in smoke) | Yes (same `ui` package; not smoke-tested here) |
| SQLite store (`sql.sqlite`) | Yes | Yes (portable pure-Blood SQLite) |
| Bundled content load | Yes (cwd/exe-relative resolution in `main`) | Yes |
| Scheduler tick + notifications | Tick yes; balloon via `Shell_NotifyIconW` (F4/G3 click limits) | Typed `Unsupported` on notify (tick logic itself is portable/pure) |
| Tray icon + tooltip | Yes (live) | Typed `Unsupported` |
| Audio (MCI/winmm) | Yes (live layer; G14) | Typed `Unsupported` |
| Autostart (HKCU Run) | Yes (live layer; G14) | Typed `Unsupported` |
| Single instance (named mutex) | Suppression yes; focus hand-off defective (G4) | Typed `Unsupported` (no suppression) |
| Updater fetch (`Fetcher.Live` over HTTPS) | Yes (layer; G6/G14) | Yes (layer is portable `http.Client`) |
| Recitation download (`RecitationFetch.Live`) | Yes (layer; G14) | Yes (layer) |
| External links/path reveal | `ShellExecuteW` | Typed `Unsupported` |

Non-Windows builds prune every `@target(os = "windows")` FFI binding
(AC-12): no Windows symbol is reachable, and every platform op fails
typed `Unsupported` instead of faking success.

## Gaps

- **G1 — Content packs (F20).** Out of scope by spec: no signed
  `.rafiqpack` install/update/rollback and no Tauri DB migration
  compatibility. Bundled assets are validated at startup instead.
- **G2 — Adhan asset missing, click delivery limited (F4/F5).**
  `blood/assets/` contains no `adhan.mp3` (assets copied were Quran,
  daily, Hijri events, cities, icons). The scheduler-due adhan tries
  `<content-base>/assets/audio/adhan.mp3` and the live open fails
  typed (currently swallowed quietly in the tick). Bundling or
  downloading the adhan file is required for audible adhan; the
  playback path itself is headless-tested.
- **G3 — Tray callback (F15).** Resolving the extern CFn for
  `rafiq_tray_wnd_proc` traps with `assertion_failed` in the built
  exe, so Phase 11 skips the `SetWindowLongPtrW` subclass step
  (`platform/win/notify_win.blood`, recorded deviation). Icon,
  tooltip and balloons work; tray click/double-click focus and
  notification click-to-focus do not reach Blood code yet. The
  pure activation mapping (`platform/notify.blood`,
  `lifecycle.tray_command_for_*`) is tested.
- **G4 — Single-instance focus on the live layer (F18).** The live
  mutex already-exists detection (GetLastError right after
  `CreateMutexW`) and `FindWindowW` focus do not behave as expected
  in the built exe (extern glue). Observed live: a second launch
  opens no window and exits `2` after ~5 s (database busy fallthrough);
  the first instance is unaffected. Suppression works; focus
  hand-off and the clean `0` exit do not. `main.blood` probes for an
  existing `Rafiq` window before acquiring, so a fixed live layer
  needs no main changes.
- **G5 — Close-to-tray (F15/F16).** `ui.run` at 0.0.26 exposes no
  window-close interception, so closing the window quits the app
  (tray hides, audio stops, exit `0`). The close-to-tray decision
  and explainer exist purely in `platform/tray.blood` but are not
  wired to a close event. Background scheduling therefore currently
  requires the window to stay open.
- **G6 — Updater endpoint (F19).** `UPDATER_DEFAULT_MANIFEST_URL` is
  still the placeholder `https://updates.example.invalid/rafiq/manifest.json`.
  Check/download work against any configured HTTPS manifest
  (headless-tested) but no production endpoint exists yet; against
  the placeholder the failure is a typed transport error, honestly
  surfaced in Settings.
- **G7 — Backup export target (F14).** Export fills the backup text
  field for the user to copy/save; there is no native save dialog
  (`ui.desktop` deferred — native emit refuses its C shim at 0.0.26,
  see README). Preview → snapshot → transactional restore is live.
- **G8 — City timezone offsets (F2/F13).** The shell clock offset
  comes from the OS local zone (`std.time.local` in `main.blood`),
  not from the selected city's IANA zone: the `time` package loader
  reads a Unix zoneinfo directory that stock Windows lacks. Fixed
  timezone overrides persist the zone name; deriving per-city/DST
  offsets on Windows (e.g. via the registry) remains open. Prayer
  instants themselves are offset-independent (date + coordinates).
- **G9 — Remote/signed content updates.** Bundled content is
  read-only and validated; there is no remote refresh channel
  (related to G1, out of scope).
- **G10 — Non-Windows platform live layers.** macOS/Linux have no
  tray/audio/autostart/single-instance implementations (typed
  `Unsupported`), by design for this track; window, store, content
  and pure scheduler/updater cores are portable.
- **G11 — Tray context menu (F15).** No live right-click menu
  (Show today / Stop adhan / Quit entries): the menu model and
  command mapping are pure-tested, but rendering a tray menu needs
  the G3 callback (and `ui.desktop`). Quit equivalent today: close
  the window.
- **G12 — Surah-note row hygiene (F7).** Clearing a surah note
  persists an empty note row (the store has no delete-surah-note);
  behaviour on reload is equivalent, rows just accumulate.
- **G13 — Autostart exe path (F17).** The registered Run value uses
  `argv[0]` as launched; launching via a relative path stores that
  relative path. Absolute-path resolution at startup is future work.
- **G14 — Live device/network smoke limits (F8/F17/F19).** The
  Phase 11 smoke was automated and headless-friendly: launch,
  window title/responsiveness, >5 s scheduler-tick survival, clean
  `WM_CLOSE` exit `0`, and second-instance suppression were verified
  in the built exe. Audible MP3 playback, a real recitation download
  from the CDN, tray-glyph visibility, balloon rendering, autostart
  registry toggling and a live updater fetch were **not** exercised
  interactively; their live layers compile and are wired, and the
  behaviour is covered headlessly against `Host.Fake`/`Fetcher.Fake`/
  `RecitationFetch.Fake`. Interactive-only checks must not be
  reported as done until a human runs them (checklist in README).

## Verification basis

- `blood check` clean; `blood lint` exit 0 with advice-only findings
  (pre-existing baseline; zero warnings in `blood/` sources).
- `blood test`: 314 passed, 0 failed.
- `blood build rafiq.main -o build/rafiq.exe`: native exe produced
  (~9.5 MB); automated launch/close/second-instance smoke recorded
  in `conductor/tracks/20270101-blood-experimental-rewrite/verification/phase-11.md`.
- Existing app untouched: `pnpm verify` 10/10 steps passed.
