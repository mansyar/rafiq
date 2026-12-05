# E2E Harness (Tauri + Playwright)

Runs the 10 critical-path specs (52 tests) against the real app shell without building Tauri.

- **Default (Vite):** `pnpm e2e` — boots `pnpm dev` (Vite at 1420) with `TAURI_E2E=1` and installs `e2e/helpers/mock-tauri.ts` via `page.addInitScript`. No Rust, no `tauri-driver`, fully offline (mocked recitation uses `fixtures/silence.mp3`, a decodable 0.5 s silent MP3).
- **Native (opt-in):** `TAURI_E2E_NATIVE=1 pnpm e2e` — boots `pnpm tauri:dev -- --port 1420` (the isolated development CSP). Requires `tauri-driver` (auto-probed at `~/.cargo/bin/tauri-driver[.exe]` or `TAURI_DRIVER_PATH`).

## Commands

```bash
pnpm e2e            # headless (Chromium, 1 worker, trace on retry, screenshot on failure)
pnpm e2e:ui         # UI mode
pnpm e2e:report     # open last HTML report
```

Artifacts: `playwright-report/`, `test-results/` (ignored).

## Mock

`installMockTauri(page)` (call at `test.beforeEach`) bails if real `window.__TAURI__` exists. It in-lines `src-tauri/assets/quran/quran.json` (114 surahs, 6 236 ayahs), `cities.json` (3 000), `daily/ayahs.json` (365) + `hadiths.json` (40) and persists `settings`/`location`/`prayerLog`/`quranTranslation`/`quranBookmarks`/`quranSurahNotes`/`quranProgress` in `localStorage` key `rafiq:e2e:mock` so `onboarding_complete` survives `reload()`/`goto()`. Deterministic prayer times (04:50/06:10/…), hijri anchors (2026-06-16 → 1448-01-01, 2026-05-27 → 1447-12-10). Tauri events are real: `plugin:event|listen`/`unlisten` register handlers and `trigger_test_prayer` emits `prayer-fired` (prompt) + `prayer-time` (adhan) to them. Recitation is fully playable: `get_recitation_state` returns a complete state (reciter, per-surah global offsets, cache), `fetch_ayah_audio` serves Al-Fatiha globals 1–7 from `/tmp/mock/recitation/N.mp3` paths with a cache-hit short-circuit, `report_played_position` tracks the last ayah. Quran notes are fully mocked too: all ten `quran_notes` commands (bookmarks, surah notes, progress, reading summary) read and write the persisted arrays, `db_status` reports schema v4, and note/ayah limits mirror the Rust repo.

## Specs (10 files)

- `onboarding.spec.ts` — guard → onboarding, wizard Welcome→Language→Location→Method→/, Skip, persisted complete.
- `today.spec.ts` — notSet → Jakarta prayer times (Asia/Jakarta), daily card `Open * Quran` → `/quran/<id>`, `trigger_test_prayer` → `#mock-prayer-prompt`.
- `hijri-events.spec.ts` — event-day Today pill and reflection override, chronological year-boundary walk, calendar gold markers/tooltips, estimated Laylat al-Qadr, EN/ID localization, `get_upcoming_hijri_events` limit/today flag.
- `quran.spec.ts` — list 114 via surah links (the Bookmarks entry excluded), search `Al-Faatiha`, reader Arabic/toggle/nav, persisted `kemenag`.
- `quran-notes.spec.ts` — bookmark persists across reload, ayah note add/edit/clear with the bookmark surviving, surah note roundtrip into `/quran/bookmarks`, bookmarks view grouping/jump/delete/editor states, reading progress → Continue pill (no auto-jump until clicked), and recitation follow-scroll writing no progress.
- `log.spec.ts` — Today rows + Prayed, `log_prayer` → status/grid, streak analytics.
- `calendar.spec.ts` — 7-col grid, prev/next/Today, hijri anchors via invoke + UI, ±1 footnote, converter.
- `settings.spec.ts` — EN↔ID switch re-render + persistence, calculation-method switch survives reload, notification/adhan toggles persist, city search → select → resolved location.
- `recitation.spec.ts` — play Al-Fatiha from fixture audio → all 7 ayahs cached in the audio index → replay with every route blocked except cached files (zero new downloads); idle needs-download hint.
- `adhan.spec.ts` — `trigger_test_prayer` → bundled adhan audio actually plays + prompt card; with toggles persisted `'0'` prompt still shows but audio stays silent.

## Isolation

Each suite uses a fresh `page`; `e2e/helpers/isolated-dir.ts` (`createIsolatedDir`/`withIsolatedDir`) + Rust `TAURI_E2E_APP_DATA_DIR` (see `storage::db::resolve_data_dir`) backs native isolation. `e2e/fixtures/ayah-1.mp3` (8 192 B ID3 header) + `TAURI_E2E=1 && global_ayah==1` proves `src-tauri/src/recitation::try_e2e_fixture_bytes` without CDN; browser-mode playback uses `e2e/fixtures/silence.mp3`.

## Real-CDN opt-in (manual gate)

```bash
E2E_REAL_CDN=1 pnpm exec playwright test e2e/recitation.spec.ts
```

`recitation.spec.ts` normally fulfills the mocked `/tmp/mock/recitation/N.mp3` routes with local fixture bytes (offline). With `E2E_REAL_CDN=1` those same routes proxy the production CDN (`https://cdn.islamic.network/quran/audio/128/ar.alafasy/<global>.mp3`), proving the download→cache→playback pipeline against genuine network audio. Slower (real surah runtime ≈45 s), so the cache assertion relaxes to ≥5 ayahs within 90 s. Requires internet; run once before a release as a manual gate.

## Windows native smoke

Separate from the Playwright matrix: `scripts/native-smoke.mjs` builds and drives
the real packaged Windows exe over CDP.

```bash
pnpm test:native-smoke   # harness self-tests (Node test runner)
pnpm native:smoke        # build + launch + assert
```

The run seeds a schema-v2 SQLite database (derived from tag `v1.2.0`) in a fresh
temporary app-data directory, generates a temporary Tauri config that appends
`--remote-debugging-port=<free port>` to the window's explicit
`additionalBrowserArgs`, builds the packaged exe with that config, and asserts:

- migration to schema v4 with the pre-existing row preserved and the three Quran
  tables (`quran_bookmarks`, `quran_surah_notes`, `quran_progress`) created;
- real Tauri IPC (location, prayer times, `log_prayer`, `get_prayer_log`,
  `add_quran_bookmark`, `get_quran_bookmarks_for_surah`) rather than the browser
  mock;
- Today renders the six prayer rows for the seeded location;
- a new prayer-log entry and a Quran bookmark are written and read back after an
  app restart (`db_status` reports 4 before and after);
- no console errors and no uncaught page errors (both fail the run, including
  errors emitted during the initial document load).

The launch is retried once with a separate log before the run fails. A first-run
retry first restores the post-seed v2 database (removing stale `-wal`/`-shm`
files) and asserts schema 2 before relaunching, so the second attempt still
proves the v2→v4 migration. The restart retry keeps the migrated database: the
entry written by the first run is what the restart read-back verifies.

Console and page errors are collected from the moment the app page is found, and
the page is reloaded with those listeners active so the initial document load is
replayed and counted once, covering errors that fired before CDP attached.
Screenshots (`today.png`, `restart-today.png`) are captured only once the UI
attaches over CDP. A failure before attach (startup or migration) keeps the
WebView2/app logs — `app.log`/`app-retry.log` for the first launch,
`app-restart.log`/`app-restart-retry.log` for the restart — and has no
screenshot. A failure after attach (IPC or validation) keeps those logs plus
the console errors in `result.json` and any screenshots already taken; the
harness does not write a failure screenshot after attach. Each run writes
`.conductor/evidence/native-smoke-<timestamp>/` (`result.json`, screenshots,
logs), kills only the process tree it launched, and deletes its temporary data
directory (unless `--keep-data`).

CI: the `native-smoke` job in `.github/workflows/ci.yml` (`windows-latest`,
30 min) runs both commands and uploads the evidence directory with
`if: always()`.

Tray close-to-tray, menu, and icon behaviour is not covered here; it stays a
manual per-OS check.

### Manual tray checklist (macOS and Linux)

The `native-smoke-macos` launch proof and the `native-smoke-linux` WebDriver
proof cover the packaged app boundary, but **they do not cover the tray**. These
four checks are **manual on both macOS and Linux** and must be done by a human
before a release:

- [ ] **Tray icon present** — the monochrome icon appears in the macOS menu bar / Linux status area after launch.
- [ ] **Menu labels correct** — the menu shows **Show**, **Next prayer countdown**, and **Quit** (localised for the active language).
- [ ] **Countdown text refreshes** — the next-prayer countdown text/tooltip updates within a minute without reopening the menu.
- [ ] **Quit exits cleanly** — choosing **Quit** closes the app window and leaves no orphan `rafiq` process.

CI cannot drive these checks: a WebDriver session can only interact with
elements inside the webview, not with a real notification-area / menu-bar icon
or its OS menu, and Tauri 2 has no macOS WebDriver at all. The packaged smokes
therefore stop at the app boundary and record this checklist as a manual gate.

## CI

`.github/workflows/e2e.yml` — blocking matrix `e2e` on
`[windows-latest, macos-15-intel, ubuntu-latest]` (Chromium, mocked Tauri) on
`main`/PR; per-OS artifacts on failure. `macos-15-intel` is pinned because the
arm64 `macos-latest` image has recurring runner-capacity failures. Native
`tauri-driver` runs stay opt-in locally (`TAURI_E2E_NATIVE=1`); the real-IPC
coverage in CI comes from the `native-smoke` job above.

## Helpers (TDD, vitest)

`tauri-driver.ts` (9 tests), `isolated-dir.ts` (7), `fixtures.ts` (4), `tauri.ts`/`prayer.ts` (13) — `pnpm test` covers them; `e2e/*.spec.ts` excluded from vitest via `vite.config.ts`.
