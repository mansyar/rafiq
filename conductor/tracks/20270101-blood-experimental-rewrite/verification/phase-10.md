# Phase 10 Verification — Recitation Controller and App/Platform Integration

- Track: `20270101-blood-experimental-rewrite`
- Branch: `refactor/20270101-blood-experimental-rewrite`
- Base: `a651d938aac29da7c5cd608fb6339f190b7eef0e`
- Date: 2027-01-01
- Status: **verified**

## Commands

Brief chain (run from `D:\Projects\muslim-companion\blood`, each step
individually; equivalent to the chained form):

| Command | Result |
| --- | --- |
| `blood check` | exit 0 — `ok: check` |
| `blood lint` | exit 0 — advice only (pre-existing baseline across content/domain/platform/store/ui); zero warning-level findings (`warning lint` grep on saved output: no matches) |
| `blood test` | exit 0 — `ok listed=0 picked=314 executed=139 passed=314 failed=0 skipped=0 refused=0 cached=175` (Phase 9 baseline 281 tests; +33 new) |
| `blood build rafiq.main -o build/rafiq.exe` | exit 0 — `ok: built rafiq.main -> build/rafiq.exe` |
| `build\rafiq.exe` (smoke) | exit 0 — prints `hello from rafiq` |

## Requirement coverage

| Req | Coverage |
| --- | --- |
| FR-5 (Quran reader surfaces) | Reader recitation panel drawn additively in the existing `Screen.QuranReader` branch; existing `ReaderInputs`/reader tests unchanged and passing |
| FR-6 (follow-scroll / reading state) | `RecitationAdvance` updates follow state, re-windows inside the window logic, and persists per-surah progress; suspended follow-scroll + jump-back behavior exercised in `blood/ui/phase10_tests.blood` |
| FR-7 (recitation audio) | Alafasy per-ayah download-on-demand with `.part` atomic rename, permanent cache index (`put_recitation_cache`), offline hit without network, retry with progress reports, interrupted-download cleanup, delete-while-playing blocked (`FileInUse`), per-surah + usage + clear-all with confirmation, speed presets 0.75x–2x (`rate_x1000` 750..2000), repeat ayah/surah, auto-advance (stops at surah end, incl. 114), per-surah last position (`put_recitation_state`) |
| FR-11 (settings) | Autostart toggle/reconcile with honest `Unsupported` reporting, volume apply + preview action, recitation speed/repeat/auto-advance persistence helpers, cache management status, updater check/download actions wired in Settings draw/`apply_msg` |
| FR-15 (tray) | Tray actions/activations mapped to `TrayCommand`; Stop silences only current playback; Show/Hide/Quit pass through without side effects |
| FR-16 (notifications/scheduler) | `scheduler_tick` loads watermark, runs `scheduler_run_once`, saves watermark; stop-current-only does not touch watermark/queue; later prayers still fire after a stop (fake clock/host tests) |
| FR-17 (OS media playback) | Playback controller over `Host` audio ops; adhan volume 0–100 validated, preview/stop; audio-package level/WAV helpers verified in tests (`level_db`, `encode_wav_mono_f32`, `decode_wav_mono`) |
| FR-18 (autostart/single-instance) | `toggle_autostart`/`reconcile_autostart` over platform autostart with typed `Unsupported` note key; `startup_prepare` initializes schema and acquires the single-instance slot once |
| FR-19 (updater) | Check/download/stage/prepare wrappers over the existing `Fetcher` core: HTTPS + SHA-256 verified, consent required (refusal message asserted), checksum mismatch reported; default manifest URL remains the Phase 9 placeholder |
| AC-6 | Integrated headless scenarios in `blood/ui/phase10_tests.blood` (EN + ID): onboarding/settings state, Today, Quran/recitation/bookmark flow, cache blocking, locale switch mid-flow without state loss |
| AC-7 | Fake-host/fake-fetch recitation tests: hit/miss/progress/interruption/offline/deletion, playback state machine, audio-package buffer/level/WAV verification |
| AC-9 | EN/ID catalog parity: 16 new keys appended in lockstep (`Catalog` fields, `catalog_keys`, `catalog_entries`, `lookup`, `blood/i18n/en.blood`, `blood/i18n/id.blood`); duplicate `today_adhan_playing` removed (already existed) |
| AC-11 | No new external dependencies; only locked first-party packages used (`http`, `sql.sqlite`, `audio`, `time`, `ui`); `AppState`/`apply_msg` remain pure plain values |

## Design summary

- `blood/recitation/download.blood` — `RecitationFetch` seam with `Fake`
  (route-programmable, fail-times for interruptions) and `Live` (thin
  `http.Client` adapter mirroring `Fetcher.Live` error mapping) layers;
  `ensure_cached` writes `<global>.part`, renames atomically, indexes via
  `store.put_recitation_cache`; cache hits require index row + non-empty
  file; usage/delete/clear-all guarded by active-playing global and an
  explicit confirmation flag.
- `blood/recitation/playback.blood` — pure playback state machine plus
  `Host` runners (`play_recitation`, pause/resume/stop,
  `advance_after_ayah`, `play_adhan`); uncached ayahs refuse with
  `NotCached` instead of touching the network; last position persisted
  per surah.
- `blood/recitation/lifecycle.blood` — scheduler tick composition, tray
  command mapping, autostart outcomes, updater step outcomes, startup
  schema/single-instance preparation. No platform-core behavior is
  bypassed (consent, HTTPS, checksum, volume gating stay in `blood/platform`).
- `blood/ui/recitation.blood` + additive `blood/ui/shell.blood` wiring —
  reader recitation panel (download/delete/speed/repeat), Settings
  volume-preview/updater/autostart-note additions. `ReaderInputs` and
  `TodayInputs` were deliberately not changed (many existing test
  literals construct them).

## Deviations

- `blood/ui/shell.blood` — additive `Msg` variants, `AppState` fields,
  draw/`apply_msg` arms. Required to surface the recitation panel and
  settings actions; kept minimal and pure (no service handles in state).
- `blood/ui/i18n.blood`, `blood/i18n/en.blood`, `blood/i18n/id.blood` —
  16 new catalog keys in lockstep per P10.T3 (EN/ID labels). Not in the
  original `Touches` list; unavoidable for localized recitation/settings UI.

## Blockers

None.

## Residuals (Phase 11)

- `blood/main.blood` remains the minimal greeter so the built exe stays
  smokeable; real window wiring is Phase 11 scope.
- `RecitationFetch.Live` and real audio playback are compiled but not
  exercised offline; manual smoke on a real device/network is deferred
  to Phase 11.
- Updater default manifest URL is still the Phase 9 placeholder
  (`https://updates.example.invalid/rafiq/manifest.json`).
- Scheduler host loop driver in the real shell (calling
  `scheduler_tick` on a timer) belongs to Phase 11 final assembly.

## Primary verification

Date: 2027-01-01
Base: a651d938aac29da7c5cd608fb6339f190b7eef0e
Code head: 0969e10 (evidence commit 9d32121)

| Layer | Command | Exit | Result |
| --- | --- | --- | --- |
| static | `cd blood && blood check` | 0 | ok: check |
| static | `cd blood && blood lint` | 0 | exit 0, advice-only; no warnings/errors |
| unit | `cd blood && blood test` | 0 | listed=0 picked=314 executed=139 passed=314 failed=0 skipped=0 refused=0 cached=175 |
| build | `cd blood && blood build rafiq.main -o build/rafiq.exe` | 0 | ok: built rafiq.main -> build/rafiq.exe |
| smoke | `cd blood && .\build\rafiq.exe` | 0 | hello from rafiq |

Review notes: Diff vs base is 14 files (2473 insertions, 3 deletions): new `blood/recitation/{download,playback,lifecycle}.blood` + tests, new `blood/ui/recitation.blood` and `phase10_tests.blood`, allowed catalog additions in `blood/ui/i18n.blood` and `blood/i18n/{en,id}.blood`, additive pure-state wiring in `blood/ui/shell.blood`. Squash guard allowed over bbe0dd8, 3067636, 0969e10, 9d32121. Implemented controllers/capability helpers are tested with fake fetch/host and temp SQLite; UI keeps pure plain-value state with effect intents, real composition root (main.blood ui.app wiring, live timers/tray/updater settings actions) remains Phase 11 as documented in evidence residuals. Accepted Phase 10 slice; AC-6/7/9/11 slice verified headlessly, manual device/network smoke deferred to Phase 11.
