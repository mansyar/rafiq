# Phase 11 — Final Assembly, Dependency Audit, and Manual Smoke

- Track: `20270101-blood-experimental-rewrite`
- Phase: 11 (Final Assembly, Dependency Audit, and Manual Smoke)
- Date: 2027-01-01
- Branch: `refactor/20270101-blood-experimental-rewrite`
- Base (merge-base with `main`): `12005e0d1ce08e082eafdc1a5100fe13ebe1d137`
- Head at phase start: `cec500fbfbbb35a49eb278170ed6edac206d3613` (Phase 10 plan checkpoint)
- Phase commits: `17610fe` (composition root), `7d2092f` (parity docs)
- Result: **verified with recorded gaps** — the full Blood app builds and runs as a native Windows executable; dependency audit clean; existing-app gates green; smoke checks automated where possible and honestly labelled where interactive-only (see G14). No fabricated manual results.

## Commands

| Command | Exit | Result |
| --- | --- | --- |
| `blood check` (in `blood/`) | 0 | `ok: check` |
| `blood lint` (in `blood/`) | 0 desc | Advice-only findings (pre-existing baseline across content/domain/platform/store/ui plus a few `needless_clone` advice in `main.blood`); **zero warning-level findings** (grep of raw output for `warning`: no matches). Note: under the RTK-filtered shell the same invocation reported exit 1 despite zero warnings; the raw checker (`rtk proxy blood lint`) exits 0, consistent with `blood lint --help` (0 = clean or advice-only, 1 = warnings). Scoped `blood lint main.blood` also exits 0. |
| `blood test` (in `blood/`) | 0 | `ok listed=0 picked=314 executed=139 passed=314 failed=0 skipped=0 refused=0 cached=175` |
| `blood build rafiq.main -o build/rafiq.exe` (in `blood/`) | 0 | `ok: built rafiq.main -> build/rafiq.exe`; exe size 9,470,976 bytes |
| `pnpm verify` (repo root) | 0 | `[verify] summary: 10/10 steps passed in 18.78s` (final rerun; 49.99s cold run also passed) |

Full gate chain run: `blood check && blood lint && blood test && blood build rafiq.main -o build/rafiq.exe && pnpm verify` — all green (lint leg via raw proxy for the exit-code reason above).

## What was wired (P11.T1)

`blood/main.blood` is now the composition root over the locked
`ui`/`ui.app` 0.0.26 API (`ui.run` + `ui.WindowHost`, `Cmds.after`):

- Startup: resolve data dir (`platform.paths`, `RAFIQ_BLOOD_DATA_DIR`
  override honored), open isolated SQLite (`sql.sqlite.Open` on
  `rafiq-blood.db`), initialize schema, single-instance probe +
  acquire, load bundled content (`content.load_bundled_content` with
  cwd/exe-relative base resolution; typed `content_error` state on
  mismatch), hydrate AppState (settings, saved city/manual location,
  notes/bookmarks/progress, log entries, recitation cache rows, daily
  ayah/hadith/observance via `domain.events.daily_content_for_date`).
  No network at startup.
- Message interception around the pure shell (`wrap_on` → `on_app`):
  persistence reconciliation for log/settings/notes/progress/location,
  recitation download (ensure + play), stop/advance playback, cache
  delete/clear (Db + Fs), backup export (text field) / preview-confirm
  restore (snapshot + transactional apply, then rehydrate), autostart
  toggle (typed Unsupported surfaced, never fake success), updater
  check/download (consent + SHA-256 staging via `Fetcher.Live`),
  volume preview, Today stop.
- Scheduler: 30 s `Cmds.after` heartbeat intercepted on
  `Msg.SetSimNow` → `lifecycle.scheduler_tick` (watermark persisted in
  Db, notifications via `Host.notify`, due adhan started), tray tip
  refreshed with the next-prayer countdown each tick.
- Platform host: `Host.Live` (Win32 FFI confined to `platform/win/**`)
  when `std.os.target_os() == 2` (Windows), `Host.Stub` otherwise.
  `Fetcher.Live` + `RecitationFetch.Live` over `http.Client.Host` in
  both branches; `ui.WindowHost` provided at the root.
- Shutdown: audio stop + tray hide; exit `u8` 0 on clean close (and on
  second-instance focus hand-off), 2 on startup/window-open/sqlite
  open failure.

## Acceptance criteria

| Criterion | Status | Evidence |
| --- | --- | --- |
| NFR-1 Offline-first / no startup network | Met | Startup path loads store + bundled content only; network layers provided but fetches occur solely in intercepted download/update actions. |
| NFR-2 Privacy / data isolation | Met | Isolated `RafiqBlood` data dir + `rafiq-blood.db`; Tauri `rafiq.db` never read/written (`platform/paths.blood` guards, paths tests). |
| NFR-3 Existing Tauri app untouched, gates green | Met | `pnpm verify` 10/10 (18.78s final, 49.99s cold); `git status` showed only `blood/**` changes. |
| NFR-4 First-party deps only | Met | Dependency audit below: every package resolves to `anomalyco/blood` at v0.0.26 rev `5e39bf1df33b`. |
| NFR-5 (FFI confined to Win32 system libs under `platform/win/**`) | Met | FFI audit below. |
| NFR-6 macOS/Linux typed Unsupported seams | Met | Non-Windows branch provides `Host.Stub`; all platform ops fail typed `Unsupported`; checker prunes Windows-only externs (build is Windows-targeted here; pruning is by `@target` + branch, verified by check). |
| NFR-7 Deterministic/reproducible build from clean state | Met | `blood pkg fetch` state from lockfile; build reproduced across gate reruns with identical size (9,470,976 bytes); exe is gitignored. |
| NFR-8 Honest reporting (no fabricated manual results) | Met | Smoke matrix below labels interactive-only items not-exercised; gaps G1–G14 in `blood/PARITY.md`. |
| AC-1 Full app builds/runs as native Windows exe | Met | `build/rafiq.exe` launches a responsive `Rafiq` window; all 8 screens are the real shell screens (headless harness tests per screen in `blood test`). |
| AC-10 Existing-app gates pass | Met | `pnpm verify` 10/10 twice. |
| AC-11 Dependency audit recorded | Met | Audit section below + `blood pkg why/info` outputs. |
| AC-12 Non-Windows builds prune Windows FFI | Met (by construction) | Every extern op is `@target(os = "windows")`; non-Windows composition never provides `WinSys`/`Host.Live`. Not cross-compiled in this phase (no non-Windows toolchain run) — stated honestly. |
| AC-13 Manual Windows smoke recorded honestly | Met with gaps | Automated matrix below; interactive-only items listed as not exercised (G14), live-layer defects G3/G4 found by the smoke itself. |
| AC-14 Parity matrix + docs complete | Met | `blood/PARITY.md` (23 features F1–F23, capability matrix, G1–G14), `blood/README.md` finalized. |

## Dependency audit (P11.T2)

`blood pkg why` / `blood pkg info` (all sources
`https://github.com/anomalyco/blood.git`, tag `v0.0.26`, rev
`5e39bf1df33b`):

- `ui` — path `pkg/ui`, blake3 `c7e70351…`, `allow_ffi true`,
  callback `blood_ui_live_relayout_cb`. Chain: `rafiq -> ui`.
- `ui.app` — path `pkg/ui/app`, blake3 `ec85a5fe…`, deps `[ui, ui.tokens]`,
  `allow_ffi true`. Chain: `rafiq -> ui.app -> ui`.
- `sql` — blake3 `50749264…`, caps `[Clock]`, no FFI.
- `sql.sqlite` — blake3 `2bbdfe04…`, deps `[bsqlite, sql]`, caps
  `[Clock, Fs, Stdio]`, no FFI.
- `bsqlite` — blake3 `bfa154fc…`, caps `[Clock, Fs, Stdio]`.
- `http` — blake3 `4132cdf3…`, caps `[Clock, Fs, Net, Process, Random, Scheduler]`.
- `http.tls` — blake3 `cef2a8ba…`, deps `[http, tls, tls.io]`, same caps.
- `time` — blake3 `ddcb619d…`, caps `[Fs]`.
- `image` `6761a7d9…`, `svg` `59464252…` (deps color, xml), `audio`
  `29300753…`, `motion` `ae0fdf7f…`, `zip` `da21d178…` — no caps/FFI.

FFI audit: `grep` for `extern`/`@c_fn`/`@ffi` across `blood/**/*.blood`
finds exactly one extern surface — `platform/win/win_sys.blood`
(`pub extern service WinSys`, every op `@target(os = "windows")`:
Win32 W-suffixed APIs only — `mciSendStringW`, `ShellExecuteW`,
mutex/registry/tray/message-window functions) plus the single
`@c_fn("rafiq_tray_wnd_proc")` in `platform/win/notify_win.blood`.
`package.blood` ffi symbols match that set; Windows libs are the
standard system libs (`winmm`, `shell32`, `user32`, `kernel32`,
`advapi32`). No other FFI, no C sources, no non-Blood code
dependencies. Runtime URLs in sources are only: the Islamic Network
audio CDN template (`cdn.islamic.network`, on-demand download by
design), `example.com` test fixtures, and the updater placeholder
(`updates.example.invalid`, gap G6).

## Timings (automated smoke, this machine)

- Process start → responsive (window exists): **0.6 s**.
- Start → window title `Rafiq`: **0.9 s** (2.6 s in an earlier run).
- Clean close via posted `WM_CLOSE` → process exit **0** in 0.3 s.
- Second instance while first runs → exits 2 after ~5.2 s (see G4),
  first instance remains alive/responsive.
- `pnpm verify`: 18.78 s (warm), 49.99 s (cold).
- Binary: `blood/build/rafiq.exe`, 9,470,976 bytes.

Launch instructions: run `build/rafiq.exe` from `blood/` or from
`build/` (bundled `assets/` resolved relative to cwd, exe dir, and
parent). Set `RAFIQ_BLOOD_DATA_DIR` to isolate user data. Exit codes:
0 = clean close / focus hand-off, 2 = startup/open failure.

## Smoke matrix (P11.T3) — automated, timeout-bounded

All launches used short timeouts with terminate-afterwards; the exe
was never left waiting for a human. Results are from the built exe
on Windows with an isolated `RAFIQ_BLOOD_DATA_DIR`.

| Check | Method | Result |
| --- | --- | --- |
| First launch opens `Rafiq` window, responsive | Start-Process + poll `Responding`/`MainWindowTitle` | **Pass** — responsive at 0.6 s, title `Rafiq` (hwnd valid) |
| Survives scheduler heartbeat period | Kept running across ticks | **Partial** — survived >5 s continuously; the 30 s tick itself is proven by code + headless `scheduler_tick` tests, not by waiting 30 s in smoke |
| Clean shutdown exit code | Posted `WM_CLOSE` to the window | **Pass** — exited in 0.3 s, exit code 0 |
| Second instance | Launched a second exe with the first running | **Partial (G4)** — no second window opened (suppression works), first instance unaffected; but focus hand-off failed: second exited 2 after ~5.2 s instead of 0 quickly |
| Startup with isolated data dir, no network | Env override + fresh dir | **Pass** — window opened; no fetch occurs at startup by construction |
| Navigation across all 8 screens (live window) | Interactive clicking | **Not exercised** — screens are proven headlessly via the Scene harness in `blood test` (314 tests); live clicking is interactive-only |
| Tray icon/tooltip/balloon visible to a human | Interactive inspection | **Not exercised** interactively (G14); icon add + tip update code paths ran live without trapping after the deviation fix |
| Tray click / double-click focus, notification click-to-focus | Interactive | **Gap (G3)** — live callback disabled by deviation; mapping proven headlessly |
| Close-to-tray behaviour | Close window, expect tray residence | **Gap (G5)** — closing quits (exit 0 verified); `ui.run` has no close interception at 0.0.26 |
| Audible recitation/adhan (MP3 via MCI), volume/speed/stop | Interactive listening | **Not exercised** (G14); live layer compiled/wired, behaviour headless-tested against `Host.Fake`. Adhan also lacks a bundled asset (G2) |
| Real recitation download from CDN | Network fetch + playback | **Not exercised** (G14); `RecitationFetch.Live` compiled, download logic headless-tested with `RecitationFetch.Fake` |
| Autostart enable/disable (registry) | Toggle in Settings | **Not exercised** (G14); HKCU Run live layer compiled, toggle logic headless-tested; never fakes success on Unsupported |
| Updater check/download/abort + SHA-256 | Live HTTPS fetch | **Not exercised** (G14) and endpoint is a placeholder (G6); consent/checksum/abort logic headless-tested |
| Single-instance focus of existing window | Second launch | **Fail (G4)** — see above; first window not raised by the second process |

Interactive-only items above were **not** performed and are not
claimed. The README smoke checklist remains the human-run list.

## Scope diff

```
blood/README.md                     |  50 ++-
blood/main.blood                    | 851 +++++++++++++++++++++++++++++++++++-
blood/platform/win/notify_win.blood |  13 +-
blood/PARITY.md                     |  new (196 lines with README commit)
```

`git status` before commits: only `blood/main.blood`,
`blood/README.md`, `blood/platform/win/notify_win.blood` modified and
`blood/PARITY.md` untracked. `blood/.gitignore` already covered
`build/`, `*.exe` and the sqlite/native artifacts — no change needed.
No Tauri (`src/`, `src-tauri/`, `crates/`), plan, spec, or conductor
metadata files were touched by code; this evidence file is the only
conductor change.

## Deviations

- `blood/platform/win/notify_win.blood` (outside `Touches`): the
  `SetWindowLongPtrW` subclass step in `win_tray_ensure_window` is
  skipped, with an explanatory comment. Reason: in the built exe the
  extern CFn lookup for `rafiq_tray_wnd_proc` traps with
  `assertion_failed` (notify_win.blood:127) at first launch — found
  by the Phase 11 smoke. Without this, the app cannot start at all.
  Consequence recorded as gap G3. This is the smallest change that
  unblocks assembly; the pure mapping and window creation are
  untouched.

## Blockers

None blocking. Known live-layer defects are recorded as gaps, not
blockers: G3 (tray WndProc CFn trap), G4 (single-instance mutex
already-exists detection + `FindWindowW` focus glue on the live
layer), G5 (no close interception in `ui.run` 0.0.26).

## Notes

- Lint exit-code artifact: the RTK-filtered `blood lint` invocation
  in this shell reported exit 1 with zero warning lines; the raw
  checker exits 0 (advice-only), matching `blood lint --help`.
  Recorded here so the primary can reproduce either way.
- The first-instance `startup_prepare` schema-first ordering was
  replaced in `main.blood` by probe-then-acquire-then-schema so a
  second instance is not blocked ~5 s on the SQLite busy timeout
  before exiting; the remaining ~5.2 s second-instance exit comes
  from the live mutex defect (G4), not from ordering.
- `greet()` and its inline test in `main.blood` were kept for
  compatibility; `blood test` total remains 314.
- Phase 10 residuals are discharged: live composition root exists
  (this phase), `RecitationFetch.Live`/`Fetcher.Live` are composed
  (network/device exercise remains interactive-only, G14), and the
  scheduler host loop now runs on the `Cmds.after` heartbeat inside
  the real shell.

## Primary verification

Date: 2027-01-01
Base: cec500fbfbbb35a49eb278170ed6edac206d3613
Code head: 53aa1f8 (plus this verification section)

| Layer | Command | Exit | Result |
| --- | --- | --- | --- |
| static | `cd blood && blood check` (raw solver) | 0 | ok: check |
| static | `cd blood && blood lint` (raw solver) | 0 | exit 0, advice-only; no warning/error lines |
| unit | `cd blood && blood test` | 0 | listed=0 picked=314 executed=139 passed=314 failed=0 skipped=0 refused=0 cached=175 |
| build | `cd blood && blood build rafiq.main -o build/rafiq.exe` | 0 | ok: built rafiq.main -> build/rafiq.exe (9,470,976 bytes) |
| native smoke | Start-Process `blood/build/rafiq.exe`, wait 3s, inspect window, CloseMainWindow | 0 | alive=True title='Rafiq' hwnd=11471002; exited=True cleanly after close |
| existing app gate | `pnpm verify` (repo root) | 0 | [verify] summary: 10/10 steps passed in 18.53s; git status clean after |

Review notes: Accepted with documented gaps G1-G14 in blood/PARITY.md. Scope diff vs base is 5 files: blood/main.blood, blood/PARITY.md, blood/README.md, blood/platform/win/notify_win.blood (documented deviation: disable tray WndProc subclass that trapped at live launch so the app starts), and evidence phase-11.md. No existing-app files touched. Squash guard allowed over 17610fe, 7d2092f, 53aa1f8. Interactive-only smoke items (live clicking, audible MP3, CDN download, registry toggle, live updater fetch) remain honestly unexercised; recorded live-layer defects G3/G4/G5 and prereq gaps G2/G6 are in PARITY.md. AC-12 non-Windows target construction is verified by @target/os branch only; no non-Windows cross-compile was run. Phase 11 slice accepted; full track state enters integrated verification.
