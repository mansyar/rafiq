# Rafiq Blood — parity matrix vs the Tauri app

Phase 11 (track `20270101-blood-experimental-rewrite`) records how the
Blood rewrite in this directory compares with the shipped Tauri app
(`src/`, `src-tauri/`, `crates/rafiq-core/`). Every existing product
feature is mapped to its Blood implementation and tests, or to an
explicit gap. "Live" below means exercised in the built
`build/rafiq.exe` during the Phase 11 automated smoke; "headless"
means proven by `blood test` (347 tests) and/or compiled live layers
but not interactively exercised.

Status key: **Parity** = same user-visible behaviour, tested.
**Partial** = works with a documented limitation. **Gap** = not
present in Blood yet (see G-number). **Out of scope** = deliberately
excluded by the track spec.

## Feature matrix

| # | Feature (Tauri source) | Blood implementation | Tests | Status |
| --- | --- | --- | --- | --- |
| F1 | Prayer times: 7 calculation methods, high-latitude rules (`crates/rafiq-core/src/prayer/`) | `domain/prayer.blood`, `domain/settings.blood`; driven by `ui/shell.blood today_inputs` | `domain/prayer_tests`, `domain/settings_tests`, `testdata/prayer.json` fixtures | Parity |
| F2 | Location: bundled city search (~3,800 cities), manual coordinates, IANA timezone + fixed-offset override (`crates/rafiq-core/src/city/`, `prayer/preferences.rs`) | `domain/location.blood`, `assets/cities.json` via `content/content.blood`; onboarding + settings pickers in `ui/shell.blood`; effective-zone offset resolved in `main.blood` from bundled TZif data (`assets/tzdata`, R1.T11) | `domain/location_tests`, `content` tests, `main_tests` (F11) | Parity |
| F3 | Today dashboard: next prayer, countdown, stop-prompt, loading/error states (`src/` Today view) | `ui/today.blood`, `ui/today_controller.blood`, shell Today screen | `ui/today_tests`, `phase10` shell tests | Parity (headless + live window) |
| F4 | Pre-prayer + prayer-due notifications, catch-up window, persisted watermark, per-prayer toggles and lead time (`src-tauri/src/scheduler*`) | `platform/scheduler.blood` + `recitation/lifecycle.blood scheduler_tick`, driven live from `main.blood` by a single tokenized `InternalHeartbeat` chain (`Cmds.after`, 2 s playing / 30 s idle, generation bumped on play/stop) that refreshes `sim_now_secs` from the live wall clock each tick (R3/Q1); `Host.notify` balloons on Windows | `platform/scheduler_tests`, `recitation/lifecycle_tests` | Partial (G2, G3) |
| F5 | Adhan audio playback with volume (`crates/rafiq-core/src/recitation/`, `src/assets/audio/adhan.mp3`) | `recitation/playback.blood play_adhan` over `Host` audio (MCI `winmm`); asset bundled byte-exact at `assets/audio/adhan.mp3` (R1.T4) with startup self-check; scheduler applies configured volume after open (R1.T5) and surfaces start failures in Today | `recitation/playback_tests`, `platform/scheduler_tests` (volume), `main_tests` (asset check), `win_tests` (live MP3 open/play, opt-in behind `RAFIQ_LIVE_OS_TESTS=1` — see Verification basis) | Partial (G2: MF MCI rejects setaudio volume rc 284 — recorded, device default; G14 human-audible check pending) |
| F6 | Quran reader: 114 surahs, Arabic text, translations (Sahih/Clear/Kemenag), parallel view, list + ayah search, jump-to-reference (`crates/rafiq-core/src/quran/`) | `domain/quran.blood`, `assets/quran/quran.json`, `ui/quran_list.blood`, `ui/quran_reader.blood`, `ui/quran_search.blood` | `domain/quran_tests`, `ui/quran_*_tests`, `testdata/quran.json` | Parity |
| F7 | Bookmarks (+notes), surah notes, reading progress, Continue Reading (`crates/rafiq-core/src/quran_notes` storage) | `domain/notes.blood`, `store/store.blood` bookmark/progress repos, reconciled from shell mirrors in `main.blood` | `domain/notes_tests`, `store/store_tests` | Parity (minor: G12) |
| F8 | Alafasy recitation: per-ayah MP3 download on demand, offline cache, playback with speed/repeat/auto-advance, cache management (`crates/rafiq-core/src/recitation/`) | `recitation/download.blood` (`RecitationFetch.Live` over `http.Client` → Islamic Network CDN), `recitation/playback.blood`, `ui/recitation.blood`, cache screens in `ui/backup.blood`; wired in `main.blood`. Bounded limitation: the download performs its whole-body fetch on the UI thread, so no progress renders during transfer — only the downloading indicator shows and progress arrives after the fetch completes | `recitation/download_tests`, `playback_tests`, `lifecycle_tests`, `ui/recitation_tests` | Partial (G14: live network/device not exercised in smoke) |
| F9 | Prayer log: mark on-time/qada, edit, remove, today mask, weekly summary, month analytics, streaks (`crates/rafiq-core/src/log/`) | `domain/log.blood`, `ui/log.blood` (build_vm/weekly_summary), `store` log repo; persisted from shell mirrors by `main.blood` | `domain/log_tests`, `ui/log_tests`, `store/store_tests` | Parity |
| F10 | Hijri calendar: month grid, observance days, upcoming events, estimated-day flag (`crates/rafiq-core/src/hijri/`, `hijri_events/`) | `domain/hijri.blood`, `domain/events.blood`, `ui/calendar.blood`, `assets/hijri-events/` | `domain/hijri_tests`, `ui/calendar_tests` | Parity |
| F11 | Daily ayah + hadith thematic rotation, observance-day override (`crates/rafiq-core/src/daily/`) | `domain/daily.blood daily_content_for_date`, `assets/daily/`, hydrated into shell state at startup and per tick in `main.blood` | `domain/daily_tests`, `content` tests | Parity |
| F12 | Onboarding wizard: city search / manual coordinates / method, skip, finish (`src/` onboarding) | `ui/onboarding.blood` + shell wizard state; completion persisted by `main.blood` | `ui/onboarding_tests`, shell tests | Parity |
| F13 | Settings: per-prayer toggles, reminder lead presets/custom, volume, method, high-latitude rule, timezone preference (location/fixed), language EN/ID, appearance, reduced motion, recitation speed/repeat/auto-advance (`prayer/preferences.rs`) | `domain/settings.blood AppSettings` (sanitize/clamp; `dark_mode`/`reduced_motion` persisted R1.T6), `store` settings rows, `ui/settings.blood`, i18n catalogs `i18n/en.blood`/`id.blood` | `domain/settings_tests`, `ui/settings_tests`, `store/store_tests`, `ui/shell_tests` (appearance rehydrate) | Parity |
| F14 | Backup export/preview/restore with SHA-256 checksum, pre-restore snapshot (`crates/rafiq-core/src/storage/backup.rs`, `restore.rs`) | `domain/backup.blood`, `ui/backup.blood` (preview VM + capability seams), `store` snapshot dir; export writes `<data_dir>/backups/rafiq-backup-<timestamp>.json` and surfaces the path, checksum-verified on write (R1.T10); restore snapshots then applies transactionally (`main.blood`) | `domain/backup_tests`, `ui/backup_tests`, `testdata/backup.json`, `main_tests` (F10 file round-trip) | Parity (no native save dialog: G7) |
| F15 | Tray: icon, next-prayer tooltip/countdown, Show/Hide, Stop adhan, Quit; close-to-tray with one-time explainer (`src-tauri/src/tray*`) | `platform/tray.blood` (pure menu/countdown text), `platform/win/notify_win.blood` (live icon/tip/balloon), shown at startup + tip refreshed per tick by `main.blood`; lifecycle command mapping in `recitation/lifecycle.blood` | `platform/tray_tests`, `notify_tests`, `win_tests`, `lifecycle_tests` | Partial (G3, G5, G11) |
| F16 | Background scheduling while window is open/closed (`src-tauri/src/scheduler*`) | Scheduler tick heartbeat inside the running shell (`main.blood`); pure scheduler + watermark in `platform/scheduler.blood` | `platform/scheduler_tests`, `lifecycle_tests` | Partial (G5: tied to open window) |
| F17 | Launch at login, off by default, idempotent (`src-tauri` autostart) | `platform/autostart.blood` over `Host.autostart_*` (HKCU `Run` on Windows); toggle intercepted in `main.blood` with typed Unsupported surfaced, never fake success; reconciled at startup | `platform/autostart_tests`, `lifecycle_tests`, `win_tests` (live register/read/clear, opt-in behind `RAFIQ_LIVE_OS_TESTS=1` using the distinct `RafiqBloodTest` value — see Verification basis) | Parity (Windows live layer exercised in R1.T9) |
| F18 | Single instance with focus hand-off (`src-tauri` single-instance) | `startup_prepare`/mutex in `recitation/lifecycle.blood` + `platform/win/win_live.blood`; main probes for an existing `Rafiq` window first, then acquires (before SQLite open, R1.T8) | `lifecycle_tests` (Fake) | Parity (live: exit `0` ~280–350 ms, minimized window restored + foregrounded, R2 probe) |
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
| Single instance (named mutex) | Yes — suppression + focus hand-off (R1.T8) | Typed `Unsupported` (no suppression) |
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
- **G2 — Adhan asset (F4/F5), resolved in R1.T4/R1.T5.**
  `src/assets/audio/adhan.mp3` is now bundled byte-exact at
  `blood/assets/audio/adhan.mp3` (CC0 1.0; see
  `blood/assets/ATTRIBUTION.md`), validated at startup by
  `content.adhan_asset_ok`. Scheduled-adhan start failures are no
  longer swallowed: the tick records them in Today (`adhan_error`),
  and the configured volume is applied to the host player after
  open, before play. Live-verified in R1: `Host.Live` opens the
  bundled MP3 (absolutized path) and reports `Playing`. One platform
  limitation remains: the Media Foundation MCI provider rejects
  `setaudio volume` with rc 284 for MP3, so the requested volume is
  recorded in player state while the device keeps its default output
  volume (best-effort, never blocking playback).
- **G3 — Tray callback (F15).** Resolving the extern CFn for
  `rafiq_tray_wnd_proc` traps with `assertion_failed` in the built
  exe, so Phase 11 skips the `SetWindowLongPtrW` subclass step
  (`platform/win/notify_win.blood`, recorded deviation). Icon,
  tooltip and balloons work; tray click/double-click focus and
  notification click-to-focus do not reach Blood code yet. The
  pure activation mapping (`platform/notify.blood`,
  `lifecycle.tray_command_for_*`) is tested.
- **G4 — Single-instance focus on the live layer (F18), resolved in
  R1.T8.** Existence is now proven with an `OpenMutexW` probe plus a
  `CreateMutexW` initial-ownership check (no `GetLastError` read-back,
  which the extern glue clobbers), the window is found by class
  (`BloodUiWindowClass`) and title, and acquisition happens before
  SQLite is opened (opening a second handle on the holder's database
  blocked for ~5 s and fell through to exit `2`). Live-verified (R2
  probe, `GetForegroundWindow`/`IsIconic` via PowerShell P/Invoke): a
  second launch exits `0` in ~280–350 ms with no second window, and
  with the first window minimized the second launch restored it
  (`IsIconic` true→false) and it became the foreground window. Focus
  remains best-effort: Windows foreground rules can deny
  `SetForegroundWindow`, so a failed attempt still exits `0` (verified
  suppression) and is recorded in `single-instance-focus-failed.txt`
  under the data dir (R2 rework); a successful focus clears the note.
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
- **G7 — Backup export target (F14), mostly resolved in R1.T10.**
  Export now writes the checksum-verified envelope to
  `<data_dir>/backups/rafiq-backup-<timestamp>.json` and shows the
  saved path in the backup panel (the JSON text also remains in the
  shell field). There is still no native save dialog (`ui.desktop`
  deferred — native emit refuses its C shim at 0.0.26, see README).
  Preview → snapshot → transactional restore is live.
- **G8 — City timezone offsets (F2/F13), resolved in R1.T11.**
  Effective-zone offsets are derived in `main.blood` from bundled
  TZif data (`blood/assets/tzdata`, the 91 zones used by
  `cities.json` plus settings defaults) via `time.load_from_dir`,
  which is DST-correct; a deterministic no-DST fallback table
  (`fixed_zone_fallback_offset_secs`) and finally the OS offset
  cover load failures. The offset is recomputed whenever the
  effective zone changes (startup, city picks, fixed-preference
  changes), so a Fixed override is never reset by a city pick.
  Prayer instants themselves are offset-independent (date +
  coordinates).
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
- **G13 — Autostart exe path (F17), resolved in R1.T8.** The full
  module path is resolved via `GetModuleFileNameW`
  (`win_current_exe_path`) and preferred over `argv[0]`, which in a
  built exe carries only the module basename. The same absolute path
  feeds the updater pending-file location.
- **G14 — Live device/network smoke limits (F8/F17/F19), narrowed in
  R1.T9.** Exercised live in R1 (native `Host.Live` tests + built-exe
  smokes, see `verification/phase-R1.md`): bundled-MP3 open/play with
  `Playing` snapshot, HKCU Run autostart register/read/clear,
  second-instance focus exit `0` (~280–350 ms, minimized first window
  restored and foregrounded; re-verified with foreground evidence in
  R2), and the deferred updater
  apply end-to-end against a local `.pending` fixture (replaced +
  relaunched + helper self-deleted). Still **not** exercised
  interactively: a real recitation download from the CDN, tray-glyph
  visibility and balloon rendering, a live HTTPS updater fetch
  (placeholder URL, G6), and human-audible confirmation. Those must
  not be reported as done until a human runs them (checklist in
  README).

## Verification basis

- Default `blood test` is hermetic (fake hosts only: no audio device,
  no registry writes). The two live OS tests in
  `platform/win/win_tests.blood` are opt-in behind
  `RAFIQ_LIVE_OS_TESTS=1` and skip trivially without it:

  ```powershell
  $env:RAFIQ_LIVE_OS_TESTS="1"; blood test 'rafiq.platform.live host opens bundled adhan mp3 and reports playing' --engine native
  $env:RAFIQ_LIVE_OS_TESTS="1"; blood test 'rafiq.platform.live host autostart registers and clears HKCU Run value' --engine native
  ```

  The autostart live test uses the distinct HKCU `Run` value
  `RafiqBloodTest` (never production `RafiqBlood`), clears it before
  and after, and the MP3 test resolves the asset cwd/exe-relative.
  Post-run registry check (R2): both `RafiqBloodTest` and `RafiqBlood`
  absent from `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`.
- `blood check` clean; `blood lint` exit 0 with advice-only findings
  (pre-existing baseline; zero warnings in `blood/` sources).
- `blood test`: 347 passed, 0 failed (R2 rework gate).
- `blood build rafiq.main -o build/rafiq.exe`: native exe produced
  (~9.5 MB); automated launch/close/second-instance smoke recorded
  in `conductor/tracks/20270101-blood-experimental-rewrite/verification/phase-11.md`.
- Existing app untouched: `pnpm verify` 10/10 steps passed.
