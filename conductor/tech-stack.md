# Technology Stack — Rafiq

## Architecture
Desktop application built with **Tauri 2**: Rust backend core + OS-native
webview frontend (WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux).

Cargo uses a root workspace. The Tauri-free domain crate `crates/rafiq-core`
owns `city`, `daily`, `hijri`, `hijri_events`, `log`, `prayer`, `quran`,
`recitation`, and `storage`; `src-tauri` keeps Tauri commands, the tray,
the scheduler, and OS glue. Build artifacts go to `src-tauri/target` (pinned by
`.cargo/config.toml`), which keeps local tooling, the 20 GiB target budget, and
the coverage/target layout aligned.

> **Note (2026-12-01):** Track
> `20261130-rust-dx-build-performance` split the crate without changing
> behavior: command names, SQLite schema, and data paths are unchanged.
> `cargo check -p rafiq-core` / `cargo test -p rafiq-core` now provide a fast
> domain loop that never builds Tauri, while `cargo test --workspace` and
> `pnpm verify` cover the full boundary.

> **Note (2026-12-02):** Track `20261202-split-tauri-commands` split the
> 34 Tauri commands into an `src-tauri/src/commands.rs` root plus eight family
> modules (`settings`, `location`, `prayer`, `quran`, `hijri`, `log`,
> `recitation`, `tray`). One `commands::register()` list preserves the exact
> command names and order; no module exceeds 400 production lines.
>
> **Note (2026-12-18):** Track `20261218-quran-full-text-search` adds normalized
> token-AND ayah search in `rafiq-core::quran` (Arabic plus all three bundled
> translations, Mushaf ordering, 1–50 limit clamp) and exposes it as the
> registered `search_ayahs` Tauri command, growing the contract from **57 to 58
> commands**. The frontend `/quran` list drives surah and ayah results from the
> same debounced search input, highlights excerpts safely, validates Arabic RTL
> attributes, and invalidates `['quran-ayah-search']` on Quran pack changes.
> SQLite stays schema v4 and no dependency is added.

> **Note (2027-01-01):** Track `20270101-blood-experimental-rewrite` adds an
> experimental rewrite of the whole app in the **Blood** language under
> `blood/` (Blood 0.0.26, fallback-targeted experimental). It is a separate
> top-level package using only Blood's standard library and locked first-party
> packages (`ui`, `ui.app`, `sql`, `sql.sqlite`, `bsqlite`, `time`, `http`,
> `http.tls`, `image`, `svg`, `audio`, `motion`, `zip` - all from
> `anomalyco/blood` v0.0.26), with zero npm/Cargo/third-party dependencies and
> Win32 system-library FFI only for platform glue. The Blood tree has its own
> isolated data directory (`RafiqBlood/rafiq-blood.db`, schema v1), its own UI
> shell/i18n catalogs/domain core/store/platform/recitation modules, and its own
> gate (`cd blood && blood check && blood lint && blood test && blood build
> rafiq.main -o build/rafiq.exe`), currently green with 350 Blood tests plus
> opt-in live Windows checks; bundled copies of the CC0 adhan audio and 91
> public-domain IANA TZif files support playback and fixed-zone/DST offsets with
> no extra dependencies. The existing Tauri/Rust/React app is
> untouched and remains the production app; parity, known gaps (G1-G14), and
> platform capability matrix are documented in `blood/PARITY.md` and
> `blood/README.md`. No production stack or existing-app dependency changes.

## Frontend
- **Framework:** React + TypeScript (strict mode)
- **Package manager:** **pnpm**
- **Build tooling:** Vite + @tauri-apps/cli
- **Styling:** Tailwind CSS with design tokens (gold / emerald / ink palette) +
  shadcn/ui component primitives
- **i18n:** Catalog-based system (e.g., i18next) — English + Indonesian
- **State:** Lightweight state management (e.g., Zustand) + TanStack Query for
  async backend commands
- **Audio:** HTML5 `<audio>` for recitation and adhan playback
- **Arabic:** Native webview RTL/bidi rendering; bundled Arabic fonts
  (e.g., Amiri) for Quranic text

## Backend (Rust core)
- **Framework:** Tauri 2 (typed commands + events)
- **Prayer times:** the crates.io `adhaan` package (imported as `adhan`) — all
  7 standard methods, MWL default
- **Date handling:** `chrono` for command-facing calendar dates and serialization;
  `jiff` for `adhaan` calculation instants and UTC formatting
- **Hijri calendar:** Umm al-Qura conversion via ICU4X `icu_calendar`
  (`Hijri::new_umm_al_qura()`; civil dates, proleptic/unbounded range)
  > **Note (2026-08-20):** Adopted `icu_calendar` 2.x (ICU4X) for the
  > hijri-calendar track. The crates.io `hijri` crate is a CLI binary, not an
  > embedding library; its engine is ICU4X's Umm al-Qura rules, which are the
  > same implementation used here. Anchors verified against Umm al-Qura data:
  > 2026-06-16 = 1 Muharram 1448 AH; 1447-12-10 = 2026-05-27.
- **Storage:** SQLite via `rusqlite` behind Rust commands (prayer logs, streaks,
  settings, audio index)
  > **Note (2026-12-03):** Track `20261203-quran-bookmarks-notes-progress` moves
  > the SQLite schema to **v4** with three Quran tables: `quran_bookmarks`
  > (`(surah_id, ayah_number)` key, optional ≤500-char note, timestamps),
  > `quran_surah_notes` (one ≤2000-char note per surah), and `quran_progress`
  > (one resumable ayah per surah). Migrations stay inline and additive
  > (`MIGRATION_004`), so v3 installs upgrade in place with prayer log and
  > settings rows preserved. The Tauri command contract is now **44 commands**
  > (ten `quran_notes` commands added). The Windows native smoke and the
  > schema-compat proof both expect v4: `native-smoke` migrates the seeded v2
  > database to v4 and proves `add_quran_bookmark` /
  > `get_quran_bookmarks_for_surah` over real IPC plus restart survival;
  > `native:compat` copies a real v3 data directory, launches the packaged app,
  > and requires v3 → v4 with unchanged `prayer_log`/`settings` counts and empty
  > Quran tables on the legacy database.
  > **Note (2026-12-03):** Track `20261203-prayer-preferences` adds
  > `crates/rafiq-core/src/prayer/preferences.rs` and
  > `crates/rafiq-core/src/storage/prayer_preferences.rs`. Preferences persist
  > as one versioned `prayer_preferences` settings row (tolerant per-field
  > fallback), **without a schema migration** - SQLite stays **v4**. The Tauri
  > contract grows to **46 commands** with `get_prayer_preferences` and
  > `set_prayer_preferences`; both are covered by MockRuntime IPC tests. The
  > scheduler keeps `compute_next_prayer` unfiltered for Today/tray display and
  > adds `compute_next_reminder`, which filters the persisted per-prayer
  > switches; `fire_prayer` applies the same guard before emitting any channel.
  > `resolve_stored_location` is the single effective-timezone boundary: it
  > applies `TimezonePreference::{Location, Fixed}` and returns
  > `location_timezone`, `location_timezone_source`, `timezone_fallback`, and
  > `TimezoneSource::Override`, so notifications, tray, Today, and prayer-log
  > day boundaries share one zone without rewriting historical rows. Invalid
  > fixed zones fall back to the location zone. `calculate_prayer_times` now
  > delegates to `calculate_prayer_times_with_rule`; the persisted
  > `HighLatitudeRule` (default `MiddleOfTheNight`) reaches the command,
  > scheduler, and prayer-log classification while default-rule output is
  > byte-for-byte unchanged. The scheduler enumerates its today/tomorrow dates
  > in the effective timezone, so negative-offset overrides keep the current
  > local day; the R1 review fix is covered by a Seattle
  > `America/Los_Angeles` regression test. The bundled
  > adhan is the CC0 "Beautiful adhan" recording by Adam-synagda (Wikimedia
  > Commons, 2,465,167-byte 128 kbps MP3, SHA-256 `8A81E876…08C5`), gated by the
  > global adhan master only; playback applies the persisted 0-100 volume, and
  > Settings previews the same recording.
  > **Note (2026-12-04):** Track `20261204-backup-restore` adds local backup and
  > restore and grows the Tauri contract to **51 commands** (five in a new
  > `src-tauri/src/commands/backup.rs`: `export_backup`, `inspect_backup`,
  > `restore_backup`, `list_snapshots`, `restore_snapshot`). The backup file is
  > the `rafiq.backup` **format v1** envelope: `format`, `format_version`,
  > `app_version`, `schema_version`, `exported_at`, per-table `counts`,
  > `payload_sha256` (lowercase-hex SHA-256 over the canonical serialized
  > `data`), and `data`. It is **plaintext JSON by decision** — the file is the
  > user's own copy of private worship data, held under the OS save dialog, so
  > no passphrase or key management is introduced. Snapshots live in
  > `<app_data_dir>/snapshots` as `rafiq-<UTC timestamp>-<reason>.db` created
  > with `VACUUM INTO`, retained to the **newest five**, and taken before every
  > restore and before every schema-changing migration. Import accepts a
  > `schema_version` at or below the current one (migrated forward through the
  > same staging path) and refuses newer. Restore validates format, checksum,
  > counts, and `PRAGMA integrity_check`, builds a staging database, then swaps
  > it in atomically behind a process-wide backup mutex, reopening the
  > connection on both success and failure. The 10,000-row export budget
  > (NFR-3) is a real timing test and measured ~108 ms.
- **Networking:** `reqwest` for on-demand audio downloads; local cache directory
- **System integration:** `tauri-plugin-notification` (prayer/adhan alerts);
  `tauri-plugin-autostart`, `tauri-plugin-single-instance`,
  `tauri-plugin-updater` (auto-updates via GitHub Releases)
  > **Note (2026-08-20):** `tauri-plugin-notification` 2.3.3's desktop path is
  > a plain `notify_rust` wrapper — no action-button API and no click/action
  > events (all action APIs are mobile-only; verified in the plugin source). OS
  > notifications stay informational on desktop; prayer-time one-tap logging is
  > delivered as an in-app prompt driven by the scheduler's `prayer-fired`
  > event (prayer-log-analytics track spec, amendment 2026-08-20).
  > **Note (2026-08-24):** Tray-background track — `tauri` dependency gains
  > the `tray-icon` Cargo feature (alongside `protocol-asset`) and the
  > frontend adds `@tauri-apps/plugin-autostart 2.5.1`. New Rust module
  > `src-tauri/src/tray/`: `mod.rs` holds pure, unit-tested logic
  > (countdown formatting, menu model, hint-once policy over the
  > `tray_hint_shown` setting key); `runtime.rs` is OS glue (monochrome
  > template icon via `include_image!`, close-to-tray intercept on
  > `CloseRequested`, one-time explainer through the existing notification
  > plugin, ~30 s countdown/tooltip refresh tick, single-instance callback
  > upgraded to restore + focus a hidden window). Localized labels flow from
  > the i18n catalog to Rust via the `set_tray_labels` command on mount and
  > every `languageChanged` event.
  > **Note (2026-12-12):** Track `20261212-adhan-stop-control` adds explicit
  > stop for scheduled adhan playback: the shared zustand store
  > `src/lib/adhan-playback.ts` tracks playing/prompt visibility and holds the
  > registered pause+rewind handler used by the prompt Stop button, Dismiss/Esc,
  > the in-window playing indicator, and the tray's always-enabled "Stop adhan"
  > item, which emits the `adhan-stop-requested` event (mirrored as
  > `tray::ADHAN_STOP_EVENT` in Rust; safe no-op when idle). Stop never logs a
  > prayer and does not change scheduler firing; prompt auto-fade still only
  > hides the prompt while playback (and the indicator) continues.

## Data & Content
- **City DB:** bundled ~3,000 cities (signed `.rafiqpack` resource, shipped with
  installer) + manual lat/long fallback
- **Quran text + translations:** bundled local assets (Tanzil Uthmani Quran text,
  JSON translations: Rowwad Translation Center, The Clear Quran, Indonesian
  Kemenag) packaged as a signed `.rafiqpack` resource. Terms are recorded in the
  root `ATTRIBUTION.md`.
  > **Note (2026-12-07):** Track `20261207-content-packs` moved `quran.json`
  > (~4.9 MB) and `cities.json` (~644 KB) out of Rust `include_str!` binary
  > embeds into versioned, minisign-signed `.rafiqpack` (zip) archives shipped
  > via Tauri `bundle.resources` (`assets/packs/*.rafiqpack`). `rafiq-core`
  > adds pure-Rust `minisign-verify` 0.3.0 and `zip` 9.9.0 (deflate-only,
  > Tauri-free, zero new advisories) and a new `packs` module: dedicated
  > content-pack minisign public key (`crates/rafiq-core/src/packs/public_key.pub`;
  > private key stays outside git), SHA-256 + byte-length + zip-slip + 32 MB
  > size-cap + domain-invariant verification (114 surahs / 6,236 ayahs in Mushaf
  > order; valid unique cities & coordinates), strict anti-downgrade version
  > checks, atomic staged install under `<app_data_dir>/content-packs/<pack_id>/`
  > retaining active + previous + bundled baseline, 1-step rollback, reset to
  > bundled, and startup corruption fallback (`active` → `previous` → `bundled`)
  > with a structured recovery notice. `quran` and `city` stores now use
  > `RwLock<Option<Arc<[T]>>>` for immediate live reload without restarting.
  > `scripts/pack-content.mjs` (zero-dependency Node.js) builds and signs packs
  > (`pnpm test:packs` chained into `pnpm verify`). Five new Tauri IPC commands
  > in `src-tauri/src/commands/packs.rs` (`list_content_packs`,
  > `inspect_content_pack`, `install_content_pack`, `rollback_content_pack`,
  > `reset_content_pack`) grow the contract from **51 to 56 commands** while
  > SQLite remains **schema v4** and `rafiq.backup` stays independent of packs.
  > Settings adds a **Content packs** section with native file picking,
  > inspect-before-confirm modal, rollback/reset confirmations, EN/ID parity,
  > 6 new E2E tests (`e2e/content-packs.spec.ts`, 68 total), and zero-impact
  > WCAG 2.2 A/AA axe + keyboard coverage (`e2e/a11y/settings.a11y.spec.ts`, 15
  > total).
> **Note (2026-12-09):** Track `20261209-daily-hijri-packs` adds a third
> signed pack, `daily-hijri` (`PackId::DailyHijri`, payload
> `daily-hijri.json`), aggregating the daily ayahs/hadiths and
> hijri-events events/content JSONs (built/signed by
> `scripts/pack-content.mjs`; baseline
> `src-tauri/assets/packs/daily-hijri.rafiqpack`). The `daily::` and
> `hijri_events::` loaders now read the verified pack payload first
> (mirroring quran/cities access) with the embedded `include_str!`
> copies as fallback on missing/invalid/unparseable packs; public APIs,
> IPC (still 56 commands), and SQLite schema v4 are unchanged. A
> **Note (2026-12-09):** Track `20261209-daily-hijri-frontend-label`
> (RM-20) completes the frontend contract: the TS `PackId` union in
> `src/lib/packs.ts` includes `daily_hijri`, both catalogs carry
> `names.daily_hijri` (EN "Daily & Hijri events", ID "Peristiwa harian
> & Hijri"), every Settings label flows through `packName`, and the
> hint copy mentions Quran, city, and daily/Hijri-event data; pack
> mutations invalidate each pack's own query keys through the exhaustive
> `PACK_QUERY_KEYS` Record in `packs.ts` (`daily_hijri` → daily-content,
> hijri-grid, upcoming-hijri-events), unit-tested in
> `src/lib/packs.test.ts`. Frontend only — no Rust/IPC change.
> **Note (2026-12-09):** Track `20261209-enforce-min-app-version` (RM-21)
> hoists `min_app_version` enforcement in `PackVerifier::verify_contents`
> above the `manifest.pack_id` match as one shared, fail-closed gate for
> quran, cities, and daily-hijri: a manifest whose `min_app_version` is
> greater than the running app version is rejected with
> `PackError::Domain` (`"<pack-id> pack requires app version >= <min>
> (running <app>)"`); equal/lower proceed to payload validation. The gate
> sits after signature, checksum, and byte-length checks and before
> payload validation; `compare_versions` semantics are unchanged (reject
> only on `Greater`), and there is no manifest-schema, IPC, or frontend
> change.
- **Recitation:** Mishary Alafasy, download-on-demand, cached forever locally
  > **Note (2026-08-20, amended 2026-12-02):** Recitation source confirmed for the
  > audio-recitation track: Islamic Network CDN, per-ayah MP3 at
  > `https://cdn.islamic.network/quran/audio/128/ar.alafasy/{global_ayah}.mp3`
  > (edition `ar.alafasy` — Mishary Rashid Alafasy Murattal, 128 kbps, global
  > ayah 1–6236 mapped from bundled Quran metadata). Terms re-verified
  > 2026-12-02 against the alquran.cloud Terms & Conditions (last updated
  > 2026-11-13, Section "Translations and recitations"): copyright stays with the
  > reciter; personal and educational streaming/download are permitted; in a
  > commercial product the reciter may ask for removal. Files are downloaded on
  > demand and never bundled. Reciter name is shown in the
  > player. Cache: `recitation/` subdirectory of the Tauri app-data
  > directory, files named by global ayah number, tracked in the SQLite audio
  > index.
  > **Note (2026-08-21):** `<audio src>` for cached files goes through the
  > Tauri asset protocol (`convertFileSrc` → `http://asset.localhost/…`),
  > which requires the `protocol-asset` Cargo feature on the `tauri`
  > dependency plus an `app.security.assetProtocol` scope of
  > `$APPDATA/recitation/**`. Without the feature the webview gets
  > `ERR_CONNECTION_REFUSED` on every asset URL.
  > **Note (2026-08-22):** Recitation-upgrades track: playback preferences
  > (`recitation_speed`, `recitation_repeat_mode`, `recitation_auto_advance`)
  > persist through the generic settings key/value store with corrupt-value
  > fallbacks. Cache management adds the `get_recitation_cache_summary`
  > (single-pass per-surah aggregation) and `delete_recitation_cache`
  > (per-surah or whole-cache; deletes rows **and** files, tolerates missing
  > files) commands. E2E mock now serves recitation globals 1–10.
  > **Note (2026-08-24):** Track `hijri-events_20260824`: bundled observance
  > assets live at `src-tauri/assets/hijri-events/` (`events.json` — 8 Umm
  > al-Qura date definitions `{id, hijri_month, hijri_day, estimated}`;
  > `content.json` — thematic ayah-reference + hadith overrides per event;
  > licensing recorded in `ATTRIBUTION.md`). New Rust module
  > `src-tauri/src/hijri_events/` mirrors the `daily/` loader pattern
  > (`include_str!` + `OnceLock`) and exposes pure resolution helpers:
  > `event_def_for_date` (civil-date matcher), `upcoming_events` (bounded
  > ~370-day forward walk, deduped, chronological), `daily_content_with_event`
  > (additive override on observance days only — rotation untouched).
  > Command surface additions: `get_upcoming_hijri_events(limit)` (default 3);
  > `hijri_month_grid` cells gain `event_id`/`event_estimated`;
  > `get_daily_content` responses gain an optional `event` field.
  > Frontend: Today "Upcoming observances" strip, calendar gold-dot markers
  > with accessible tooltips ("(estimated)" suffix is data-driven), and a
  > reflection-card event badge; all strings under the `hijriEvents.*` i18n
  > namespace (en/id). By design there are no OS notifications and no
  > settings toggle — observances are ambient in-app info.
- **Licensing:** per `product.md` Content Licensing Notes

## Dev Tools
- **Bootstrap:** create-tauri-app scaffold + shadcn/ui CLI (via pnpm)
- **Lint & format:** Rust — `cargo fmt` + `clippy` (warnings denied in CI);
  Frontend — **Biome** (lint + format + import organization)
- **Git hooks:** **lefthook** running staged checks (format, lint, typecheck) +
  **Conventional Commits**
- **CI/CD:** GitHub Actions — PR gate (workspace `cargo fmt --all --check` +
  workspace Clippy, Biome, typecheck, one `cargo llvm-cov` workspace
  test/coverage compile) + release workflow via `tauri-action` on version tags
  producing Win/macOS/Linux artifacts on GitHub Releases
  > **Note (2026-12-01):** Track `20261130-rust-dx-build-performance`
  > consolidated the Rust CI job. It runs from the repository root, checks
  > formatting with `cargo fmt --all --check` and lint with workspace Clippy
  > (`-D warnings`), then executes exactly one
  > `cargo llvm-cov --workspace --all-features --cobertura` step that both
  > runs the tests and produces coverage. Tarpaulin and the separate
  > `cargo test` step were removed. CI sets `CARGO_INCREMENTAL=0` and
  > dev/test `debug=1`, and no longer caches the full `src-tauri/target`
  > (`cache-targets: "false"`, main-only saves), because that target exceeds
  > the repository's GitHub Actions cache budget.
  > **Note (2026-12-02):** Track `20261202-ci-hardening` refreshed the
  > dependency baseline (Tauri 2.13.0, tauri-plugin-updater 2.14.1, zip 9.9.0,
  > quinn-proto 0.11.19, rustls 0.23.46; React 19.3.1, Vite 8.4.0,
  > Vitest 4.1.12) to zero high/critical advisories in both graphs. At that
  > time the remaining Rust advisory was the medium `libsqlite3-sys`
  > RUSTSEC-2026-0459 (cleared by the 2026-12-03 rusqlite/libsqlite3-sys bump).
  > CI now installs `cargo-audit` and runs repository-owned severity wrappers
  > (`scripts/audit-cargo.mjs`, `scripts/audit-pnpm.mjs` via `pnpm audit:ci`)
  > that block high/critical and unknown severity; Dependabot covers npm,
  > Cargo, and GitHub Actions weekly. Coverage is Vitest v8 lcov plus
  > llvm-cov Cobertura, enforced at 80% of changed executable lines by
  > `scripts/diff-coverage.mjs` against the PR base. A Playwright/CDP Windows
  > native smoke (`scripts/native-smoke.mjs`) drives the packaged exe: seeded
  > schema-v2 database, migration to v3, real Tauri IPC, Today/prayer rows, and
  > a prayer-log entry read back after restart. CI and E2E workflows are
  > read-only (`contents: read`), cancel superseded pull-request runs, and give
  > every job a timeout; only the release workflow keeps `contents: write`.
  > Tray close-to-tray, menu, and icon behaviour remains a manual per-OS check,
  > and `src-tauri/src/tray/runtime.rs` is the matching changed-line coverage
  > exclusion. Schema stays v3 and the app stayed 1.3.0 through CI
  > hardening; release track `20261202-release-140` bumps it to 1.4.0. No runtime
  > dependency was added (`node:sqlite` is built-in and dev-only, Playwright was
  > already present).
  > **Note (2026-12-03):** Track `20261203-dependency-baseline` refreshed the
  > dependency baseline without changing behavior: i18next 27.2.10, wait-on
  > 9.5.1, jsdom 31.0.1, rusqlite 0.43.0 (libsqlite3-sys 0.40.0), and
  > `actions/download-artifact@v8` in `ci.yml`. `jiff` stays 0.2.46 because
  > `adhaan` 0.3.0 requires jiff 0.2 and jiff 1.x removed `jiff::Zoned`, which
  > the app uses; `tauri-apps/tauri-action` stayed on `v0` through that track.
  > Release track `20261203-release-150` moves to `v1`, whose first tag validates
  > the changed inputs and asset/`latest.json` naming. Dependabot
  > ignores major updates for both (added in Phase 2). At the time of that
  > track the app stayed 1.4.0; release track `20261203-release-141` bumps it to
  > 1.4.1. The SQLite schema stays 3, and the command contract stays 34
  > commands; the libsqlite3-sys 0.38.2 -> 0.40.0 bump clears the medium
  > RUSTSEC-2026-0459 advisory, so `pnpm audit:ci` now reports zero Cargo and
  > npm advisories. The full chain (`verify`, `build`, `e2e`, `audit:ci`,
  > unsigned Tauri build, Windows native smoke) passes.
  > **Note (2026-12-03):** Release `20261203-release-150` (1.5.0) records the
  > shipped baseline: `react-i18next` 18.0.3 with `i18next` 27.2.10,
  > `tauri-apps/tauri-action@v1`, SQLite schema v4, and 46 Tauri commands. The
  > release workflow exports the extracted changelog notes and passes them as
  > `releaseBody`, guarded by `scripts/release-workflow.test.mjs` in
  > `pnpm test:audit`. OS binaries remain unsigned while updater artifacts are
  > signed with the existing release key.
  > **Note (2026-12-06):** Release `20261206-release-160` (1.6.0 "Resilience
  > and Reach") records the shipped baseline: SQLite schema v4, 51 Tauri
  > commands (adding the 5 backup/restore commands), plaintext `rafiq.backup`
  > format v1 with SHA-256 checksums and automatic `VACUUM INTO` snapshots
  > (newest 5 retained), the blocking WCAG 2.2 A/AA `axe-core` CI gate
  > (`pnpm test:a11y` in `en` and `id` at zero violations of any impact), the
  > global `Cmd/Ctrl+K` command palette and `?` shortcut sheet, and 3-OS
  > packaged smoke (`native-smoke` Windows CDP, `native-smoke-macos` launch +
  > migration, `native-smoke-linux` WebDriver/Xvfb). OS binaries remain
  > unsigned while updater artifacts remain signed with the existing release
  > key via `tauri-apps/tauri-action@v1`.
  > **Note (2026-12-07):** Release `20261206-release-161` (1.6.1 "Freshness
  > and Restore Sync") records the shipped baseline delivering two bug-fix
  > tracks on top of `1.6.0`: `20261206-freshness-gaps` (PR #29: immediate
  > tray refresh on location, method, timezone, and high-latitude changes
  > after lock release; removing the 5-minute `resolved-location` cache so
  > screens refetch on mount and window focus; waiting for `resolved-location`
  > before date-keyed `/log` and command-palette fetches with device-date
  > fallback) and `20261206-backup-restore-sync` (PR #30: immediate prayer
  > reminder reschedule and tray refresh after backup and snapshot restores
  > once SQLite and backup locks are released). SQLite stays schema v4, the
  > Tauri contract stays 51 commands, no dependencies changed, and OS binaries
  > remain unsigned while updater artifacts remain signed with the existing
  > release key via `tauri-apps/tauri-action@v1`.
  > **Note (2026-12-09):** Release `20261209-release-170` (1.7.0 "Signed
  > Content Packs and Mihrab") records the shipped baseline: version 1.7.0,
  > SQLite schema v4, and 56 Tauri commands. Signed content packs now cover
  > `quran`, `cities`, and `daily-hijri` (PR #35–#37), with fail-closed
  > `min_app_version` enforcement in `verify_contents` across all three pack
  > types (PR #38). The Mihrab redesign (PR #39) freezes the application
  > shell, adds a Today hero with a live prayer countdown, and harmonizes the
  > Log, Calendar, and Quran pages. OS binaries remain unsigned while updater
  > artifacts remain signed with the existing release key via
  > `tauri-apps/tauri-action@v1`.
  > **Note (2026-12-09):** Track `20261209-fix-installed-baseline` (1.7.1)
  > records the shipped baseline fixing the installed-app startup panic that
  > withdrew 1.7.0 (its GitHub release remains drafted): the Quran loader's
  > `CARGO_MANIFEST_DIR` workspace fallback is `cfg(any(test, debug_assertions))`-only
  > (production `all_surahs()` on an empty store returns an uncached empty
  > snapshot, never a workspace read), `src-tauri`'s `resolve_bundled_packs_dir`
  > fallback is gated the same way, and `PackManager::new` seeds the live Quran
  > store from the active Quran payload immediately after loading it, before
  > cities/daily-hijri — daily-hijri ayahs are validated via `global_ayah`
  > against that seeded store. SQLite stays schema v4, the Tauri contract stays
  > 56 commands, and no dependencies changed.
  > **Note (2026-12-09):** Track `20261209-dependency-sweep` (RM-16) landed the
  > Dependabot pile-up on one branch behind green gates: the 12 npm minor/patch
  > updates from PR #44 (incl. vite 8.4.1, `@biomejs/biome` 2.6.10, lucide-react
  > 1.88.0), `actions/cache` v6 in `ci.yml` from PR #32, and PR #33's Cargo
  > companions (rfd 0.18.0, pollster 1.0.3, tauri-plugin-fs 2.8.0,
  > objc2-uniform-type-identifiers 0.3.2). **Cadence rule:** never land one side
  > of a Tauri plugin pair alone — the Tauri CLI aborts before building when an
  > `@tauri-apps/plugin-*` JS package and its Rust crate differ in minor, which
  > is exactly how PRs #44 and #33 each failed only native-smoke. Bump both
  > ecosystems to the same minor in one sweep and let native-smoke prove the
  > pair; Dependabot groups are per-ecosystem by design, so no grouping config
  > can pair them (the pin comment in `src-tauri/Cargo.toml` records this).
  > **Trigger:** sweep monthly, or sooner when open Dependabot PRs exceed five
  > or any Dependabot PR goes red; red dependency PRs are bisected within that
  > sweep cycle, never landed red.
  > `tauri-plugin-dialog` 2.9.0 (JS `~2.9.0` + Rust `=2.9.0`) requires Rust 1.94;
  > CI's `dtolnay/rust-toolchain@stable` and the local stable override satisfy
  > it, so the old 2.8.4/1.92 pin is gone. The deferred dev majors then on the
  > list — `vitest` 5.1.2 + `@vitest/coverage-v8` 5.1.2 and
  > `@testing-library/jest-dom` 8.0.0 — landed in track
  > `20261209-dev-majors-upgrade` (see note below). `biome.json` `$schema` moved to 2.6.10
  > alongside the CLI bump (review fix F1).
  > App version stays 1.7.1, SQLite schema v4, 56 Tauri commands.
  > **Note (2026-12-16):** Release `20261216-release-180` (1.8.0 "Pre-Prayer
  > Reminder and Adhan Controls") records the shipped baseline: version 1.8.0,
  > SQLite schema v4, and 57 Tauri commands (adding
  > `request_notification_permission`). The optional pre-prayer reminder lead
  > (PR #59) notifies once per reminder-enabled prayer ahead of the prayer
  > instant, independent of the at-time notification and adhan masters, and
  > adhan stop controls (PR #61) cover the prayer prompt, Dismiss/Esc, the
  > in-window playing indicator, and the tray. Test-suite speed and determinism
  > (PR #60, PR #65) split Vitest into `node` and `jsdom` suites with the
  > `vmThreads` pool and `maxWorkers: 4`, remove fixed E2E sleeps, fix the
  > `PW_WORKERS=2` Quran reload-timeout flake, and leave 783 unit / 80 E2E tests
  > with coverage thresholds unchanged at 90/84/91/93 and no CI workflow or
  > threshold change. OS binaries remain unsigned while updater artifacts remain
  > signed with the existing release key via `tauri-apps/tauri-action@v1`.
- **Updates:** tauri-plugin-updater, GitHub Releases endpoint, signed artifacts
  > **Note (2026-08-22):** Updater wiring for track `v1-release_20260821`:
  > `bundle.createUpdaterArtifacts: true` produces minisign-signed artifacts +
  > `latest.json`; release builds use the strict CSP in the tracked base
  > `tauri.conf.json` (no release overlay), while development uses
  > `tauri.dev.json` through `pnpm tauri:dev`, and bundle NSIS on Windows (WiX/MSI rejects semver
  > pre-release identifiers). The webview side requires ACL grants in
  > `src-tauri/capabilities/default.json`: `updater:default` +
  > `process:allow-restart` (missing grants surface as "not allowed" errors
  > only in real builds — invisible to fakes/mocks). The silent launch check
  > runs at most once per 24 h, persisted via the `updater_last_check_at`
  > setting.

## Target Platforms
- Windows 10/11 (WebView2)
- macOS (WKWebView)
- Linux (WebKitGTK) — AppImage / deb / rpm

## Testing
- **Rust:** `cargo test` — unit tests for calculation engines and storage (236 lib tests as of 2026-08-24, includes `TAURI_E2E_APP_DATA_DIR` isolation; +6 integration tests)
- **Frontend:** Vitest + React Testing Library (249 tests as of 2026-08-25, helpers `tauri-driver`/`isolated-dir`/`fixtures`/`tauri`/`prayer`)
  > **Note (2026-08-25):** Track `ux-resilience_20260825` added the component-testing stack (`@testing-library/react` + `@testing-library/jest-dom` + jsdom, registered via `src/test/setup.ts` with `afterEach(cleanup)`; component tests opt in with `// @vitest-environment jsdom`), a shared `QueryError` retry component (`src/components/query-error.tsx`, used across Today, daily card, Log analytics, Calendar and the upcoming-events strip), and a structural EN/ID catalog parity test in `locale.test.ts` (identical key paths + matching `{{placeholder}}` tokens).
- **E2E:** Playwright + `@playwright/test` harness — blocking 3-OS matrix (`windows-latest`, `macos-15-intel`, `ubuntu-latest`) in CI, Vite + mocked Tauri by default (no `tauri-driver` needed). Suite is 46 tests / 9 specs (adds `hijri-events` as of 2026-08-24, driven by the deterministic clock fixture `window.__RAFIQ_MOCK_TODAY__`). See `e2e/README.md`.
  > **Note (2026-08-22):** E2E hardened for track `v1-release_20260821`: `.github/workflows/e2e.yml` now runs a **blocking matrix** on windows/macos/ubuntu with per-OS failure artifacts. Suite is 26 tests / 8 specs (`onboarding`, `today`, `quran`, `log`, `calendar`, `settings`, `recitation`, `adhan`). The browser mock delivers real Tauri events (`plugin:event|listen`/`unlisten` registry + `emitTauriEvent`; `trigger_test_prayer` emits `prayer-fired`/`prayer-time`) and serves a fully playable recitation state — complete `get_recitation_state` with reciter/per-surah global offsets/cache, `fetch_ayah_audio` for Al-Fatiha globals 1–7 from `/tmp/mock/recitation/N.mp3` (fulfilled in-spec by the decodable silent fixture `e2e/fixtures/silence.mp3`), and a `convertFileSrc` identity stub. `E2E_REAL_CDN=1` opts the recitation spec into proxying the production CDN (`cdn.islamic.network/…/128/ar.alafasy/<global>.mp3`) as a pre-release manual gate.

  > **Note (2026-08-23):** Track `recitation-follow-scroll_20260823`: pure follow-state machine in `src/lib/follow-scroll.ts` (following⇄suspended; suspend on viewport exit, auto-resume on any overlap, button resume, reset on stop/new-play/surah-change) + `scrollBehaviorFor` honoring `prefers-reduced-motion`. Reader wires a passive scroll/resize observer and centers the active card via `scrollIntoView`; fixed jump-back pill appears only while playback is active and suspended. E2E: recitation mock also serves Baqarah globals 8–10; new describe covers AC-1..AC-4.

  > **Note (2026-12-01):** Track `20261130-rust-dx-build-performance` totals
  > after the workspace split: **251 Rust tests** = 167 `rafiq-core` + 78 app
  > unit + 6 integration; **259 Vitest tests in 29 files**; Playwright suite
  > **45 tests**. The earlier counts above are retained as historical figures.

  > **Note (2026-12-02):** Track `20261202-ci-hardening` kept the mocked
  > Playwright matrix and added a separate `native-smoke` CI job on
  > `windows-latest` that builds the unsigned packaged exe and runs
  > `pnpm native:smoke` (seeded schema-v2 database → v3, real WebView2 IPC,
  > restart persistence).

  > **Note (2026-12-03):** Track `20261203-quran-bookmarks-notes-progress` adds
  > `e2e/quran-notes.spec.ts` (bookmark persistence, ayah/surah note roundtrips,
  > `/quran/bookmarks` navigation/delete/editor states, Continue/resume, and a
  > no-progress-write assertion during recitation follow-scroll). The mock now
  > implements all ten `quran_notes` commands, persists bookmarks, surah notes,
  > and reading progress in `rafiq:e2e:mock`, and reports `db_status` v4. The
  > browser suite is **52 tests / 10 specs**; `native:smoke` seeds v2 and proves
  > v2 → v4 plus bookmark IPC/restart persistence, and `native:compat` proves
  > v3 → v4 against a real legacy data directory.

  > **Note (2026-12-03):** Track `20261203-prayer-preferences` adds
  > `e2e/prayer-preferences.spec.ts` (persistence across reload, disabled prayer
  > still visible in Today, volume/timezone/high-latitude edits, and the
  > Settings preview) and extends the browser mock with the preference commands
  > and effective-timezone fields. The browser suite is **58 tests / 11 specs**;
  > Vitest is **429 tests**. The R1 review fix adds an adhan-master-off E2E
  > assertion and mirrors the Rust preference validation in the mock.

  > **Note (2026-12-05):** Track `20261205-accessibility-audit` adds a blocking
  > **axe gate**: `pnpm test:a11y` runs the `a11y` Playwright project (isolated -
  > the default `chromium` project ignores `e2e/a11y/**`, so the 3-OS E2E suite
  > keeps its existing specs) on `axe-core` 4.14.1 via `@axe-core/playwright`
  > 4.14.1 with the default rule set and the WCAG 2.2 A/AA tag filter (no
  > `disableRules` anywhere). Threshold: **zero violations of any impact** on an
  > audited surface - `expectNoViolationsOfAnyImpact` asserts the whole result
  > list, not only the blocking severities; `expectNoBlockingViolations` exists
  > so `guard.spec.ts` can still prove that `serious`/`critical` stop a build
  > while `moderate`/`minor` are attached for triage. Every audited surface is
  > scanned in **both locales** (`en` + `id`) through `runLocaleMatrix`, which
  > asserts the locale list against a hand-written literal so coverage cannot be
  > shrunk by editing the list. CI job `accessibility` /
  > **Accessibility (axe, Chromium)** on `ubuntu-latest` runs `pnpm test:a11y`
  > (10-minute budget, artifacts on failure). Helpers in `e2e/helpers/a11y.ts`:
  > `scanPage`, `expectNoViolationsOfAnyImpact`, `expectNoBlockingViolations`,
  > `waitForSettled` (emulates reduced motion - including before first
  > navigation via `runLocaleMatrix` - and disables transitions before
  > scanning), `auditFocusTraversal`, `tabToNamedControl`,
  > `expectEscapeRestoresFocus`. **To add a new screen:** create
  > `e2e/a11y/<screen>.a11y.spec.ts` using `installMockTauri` +
  > `waitForSettled` + `scanPage`, attach each scan's JSON, and assert the
  > aggregate with `expectNoViolationsOfAnyImpact(allViolations, step)`; if the
  > screen has interactive controls add a keyboard case to
  > `e2e/a11y/keyboard.spec.ts`. `e2e/a11y/guard.spec.ts` proves the gate still
  > fails on injected violations and that the any-impact assertion rejects a
  > moderate finding.

> **Note (2026-12-05):** Track `20261205-command-palette` adds a **global
> command palette** (`Cmd/Ctrl+K`) and a **shortcut sheet** (`?`), both mounted in
> the authenticated `Layout` (`src/components/layout.tsx`) and never on
> onboarding. Commands come from one dependency-free registry,
> `src/lib/commands.ts`: `buildCommands({ translate, loggedPrayers })` returns the
> seven navigation commands (Today, Quran, Bookmarks, Reader, Log, Calendar,
> Settings), one `help-shortcuts` command, and one `log <prayer>` command per
> prayer not already logged today; `filterCommands` is a case-insensitive fuzzy
> **subsequence** match over label + keywords, ordered by
> `COMMAND_GROUP_ORDER` then an explicit-locale `localeCompare`.
> `parseQuranAyah` / `resolveQuranTarget` turn `2:255` (also `2 255`, `2.255`,
> `surah 2:255`) into `/quran/2?ayah=255`, collapsing a missing or out-of-range
> ayah to the surah top. Prayer commands call the existing `logPrayer(today)` and
> invalidate the log query keys; nothing is persisted by opening the palette
> (NFR-7). The listbox is `listbox > group[aria-label] > option` with the visual
> group caption `aria-hidden` - an earlier `<h3>` inside each group failed axe's
> `aria-required-children`. Global keys are handled by
> `use-global-shortcuts.ts`: a `[role="dialog"][aria-modal="true"]` blocks
> `Cmd/Ctrl+K`, `?` is ignored in inputs/textareas/selects/contenteditable, and
> `event.isComposing` is always ignored. **No runtime dependency and no IPC
> command were added** - the contract stays at 51 commands. Coverage:
> `e2e/a11y/command-palette.a11y.spec.ts` scans the closed page, palette default,
> filtered and empty states, and the sheet in `en` and `id` at zero violations of
> any impact; `e2e/a11y/keyboard.spec.ts` owns the keyboard model, including a
> retry around the first `Cmd/Ctrl+K` because the window listener attaches in an
> effect after first paint.

> **Note (2026-12-05):** Track `20261205-packaged-smoke-macos-linux` adds two packaged-smoke layers alongside the existing Windows one. CI job `native-smoke-macos` / **macOS native smoke (launch + migration)** on `macos-15-intel` builds the `.app`, seeds a schema-v2 database and proves migration to v4, seeded-row survival and a clean SIGTERM exit; it is **launch-only** because Tauri 2 has no macOS WebDriver and WKWebView exposes no CDP, so there is no way to drive or observe the real UI there. CI job `native-smoke-linux` / **Linux native smoke (WebDriver, Xvfb)** on `ubuntu-latest` builds the release binary and drives the real UI and IPC through `tauri-driver` + `WebKitWebDriver` under `xvfb-run`, proving the logged prayer and the 2:255 bookmark survive a restart. `tauri-driver` is a cached cargo-installed CI tool, never a project dependency. The platform-neutral harness (flags, seeding, SQLite assertions, artifacts, process control, WebDriver client) lives in `scripts/native/`, imported by all three OS entries so no seed/assert/artifact logic is duplicated; `pnpm native:smoke` dispatches to the host entry and forwards its arguments. The Windows smoke still runs on every pull request. Tray icon/menu/countdown/Quit remain a **manual** per-OS checklist (see `e2e/README.md`) because a real notification-area interaction cannot be driven from WebDriver. No runtime dependency, IPC command or `src-tauri` behaviour changed; the contract stays at 51 commands.

> **Note (2026-12-09):** Track `20261209-ci-walltime-macos-smoke` cuts the
> `native-smoke-macos` job from 16.1 min to 214s warm (PR #47, run
> 48265529912 attempt 2; the cold first run took 628s). The job sets
> job-scoped `CARGO_PROFILE_RELEASE_OPT_LEVEL=1`,
> `CARGO_PROFILE_RELEASE_CODEGEN_UNITS=256` and `CARGO_PROFILE_RELEASE_LTO=false`
> and caches the dependency compile with sccache (`RUSTC_WRAPPER=sccache`,
> `actions/cache` keyed by the lockfile hash plus run id, ~0.3 GiB entry); the
> shipped release profile is untouched and the proof (packaged `.app`, seeded
> v2→v4 migration, clean SIGTERM, evidence artifact) is unchanged. Cargo
> compile/link was 97% of the old 13.87-min build step (13m30s); warm sccache
> hits (428 Rust crates at 100%) reduce the build step to 114s. The first
> post-merge main run is sccache-cold and expected near the cold 628s before
> warming.

> **Note (2026-12-09):** Track `20261209-fast-test-loop` tiers the inner loop
> without removing anything from `pnpm verify` or CI. Vitest now runs on the
> **threads pool** (isolation stays on; measured ~2.8× vs the default forks
> pool on Windows, where fork-per-file spawn + jsdom churn dominated), and
> `src/test/setup.ts` loads Testing Library + jest-dom **lazily, only in DOM
> environments**, so pure-node suites skip that import (aggregate setup CPU
> 143s → ~53s). Lanes: `pnpm test:fast` (`vitest run --changed origin/main`,
> requires a fetched `origin/main`) while editing — tests related to branch
> changes, committed or not; bare `--changed` without a ref only sees
> uncommitted files and exits 0 running nothing on a clean tree, so never use
> it as a gate; widens to the full suite when config/setup files change.
> Targeted
> `pnpm exec vitest run <path>` / `pnpm test:watch` for single suites,
> `pnpm test` before committing, `pnpm test:coverage` +
> `pnpm test:diff-coverage` before pushing product-code changes, `pnpm e2e`
> when UI/e2e-relevant, and full `pnpm verify` (13 steps incl. Rust
> fmt/clippy + `cargo test --workspace`) before a PR. Playwright is parallel
> (`fullyParallel: true`, CI workers 4 on Windows/Ubuntu and 2×2 shards on
> the macOS Intel leg — workers=4 timed out heavy specs there; retries/trace
> unchanged; measured serial 348.8s →
> parallel 62–99s for 76 tests) — safe because every test gets a fresh
> page/context with its own mocked-Tauri localStorage behind a read-only
> shared Vite server. The E2E workflow caches the headless-shell browser
> download (`actions/cache`, keyed by OS + arch + lockfile) and installs
> `--only-shell` on a miss, since CI is headless-only — local headed/`e2e:ui`
> installs are unaffected. CI workflows and every required check are otherwise
> unchanged; coverage semantics (`all: true`) unchanged.

> **Note (2026-12-10):** Track `20261209-dev-majors-upgrade` landed the two
> deferred dev-only majors with proven parity: `vitest` ^5.1.2 +
> `@vitest/coverage-v8` ^5.1.2 (lockstep) and `@testing-library/jest-dom` ^8.0.0.
> Baseline was recorded before the bump (FR-1): 733 tests, coverage
> 93.61/86.57/94.33/95.77 vs thresholds 90/84/91/93. After the bump the numbers
> are identical (0.00pt delta, 733 tests), no compat edits were needed (pool
> `threads` and the jest-dom `/vitest` entry are both still valid in the new
> majors; `vite.config.ts` and `src/test/setup.ts` untouched), jsdom stayed at
> ^31.0.1 because vitest 5.1.2 declares peer `jsdom: *`, and thresholds +
> entry-shell exclusions (`src/App.tsx`/`src/main.tsx`) are unchanged. Diff was
> `package.json` + `pnpm-lock.yaml` only.

> **Note (2026-12-12):** Track `20261212-fix-flaky-vitest` stabilized the
> parallel-lane gate without changing the gate set, pool (`threads`, isolation
> on), or lane semantics: `vite.config.ts` now sets explicit `testTimeout`
> 15000 / `hookTimeout` 30000 (vs implicit 5s/10s defaults sized for an
> unloaded machine; slowest observed test under concurrent cargo was 1.3s,
> ~80% of suite wall time is per-file environment+import+setup), and the
> command-palette test helper waits for both async result groups (Prayers,
> Quran) to settle instead of any first option, eliminating an
> `aria-activedescendant` capture race. No skips or assertion changes;
> 763 tests unchanged.

> **Note (2026-12-16):** Track `20261216-test-suite-speed-determinism` Phase 3
> completed the unit/e2e overlap audit and removed one strictly duplicated Playwright
> test (`Skip immediately completes onboarding` in `e2e/onboarding.spec.ts`): the
> surviving `persisted complete survives reload` test already clicks Skip, asserts
> URL `/` + guard exclusion, and additionally proves persistence via reload and
> `get_setting('onboarding_complete') === 'true'`. The chromium E2E suite went from
> 81 to **80 tests**; Vitest stays at 66 files / 783 tests and coverage thresholds
> remain unchanged at 90/84/91/93 (measured 93.79/86.76/94.73/95.88). No `.skip`,
> weakened assertion, production `src/` or workflow change. Full audit matrix and
> evidence: `conductor/tracks/20261216-test-suite-speed-determinism/verification/phase-3.md`.

## Distribution
- GitHub Releases via `tauri-action` — Windows (NSIS .exe), macOS (.dmg),
  Linux (AppImage/.deb/.rpm)
- License: MIT / Apache-2.0
