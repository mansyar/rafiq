# Phase 9 verification — Scheduler, Notifications, Autostart, Updater

- Track: `20270101-blood-experimental-rewrite`
- Phase: 9 — Scheduler, Notifications, Autostart, Updater
- Date: 2027-01-01
- Branch: `refactor/20270101-blood-experimental-rewrite`
- Base: `baea0e8bde5f4bfffaab265345afd28aec4253f8`
- Head (code): `8af1902bf1f796986eb863bdbf8095c01c7fe038` (this evidence file is committed on top)
- Result: **verified** — `blood check`, `blood lint`, `blood test` (281 passed, 0 failed) and `blood build rafiq.main -o build/rafiq.exe` all green.

## Commands

| Command (run from repo root unless noted) | Exit | Result |
| --- | --- | --- |
| `cd blood && blood check && blood lint && blood test && blood build rafiq.main -o build/rafiq.exe` | 0 | `ok: check`; lint advice-only (repo baseline, zero warnings); `ok listed=0 picked=281 executed=112 passed=281 failed=0 skipped=0 refused=0 cached=169`; `ok: built rafiq.main -> build/rafiq.exe` |

Individual gate lines were also run during development
(`blood check` ok, `blood lint` exit 0 after removing 14 new-file
warnings, `blood test` 281 passed, `blood build` ok). Test count grew
from the 237 baseline to 281 (+44: notify, scheduler, autostart,
updater, win builder tests).

## Acceptance criteria

| Requirement | Status | Evidence |
| --- | --- | --- |
| FR-16 prayer/pre-prayer notifications honoring per-prayer switches + lead | Met | `scheduler_collect_candidates` gates on `toggle_for` + clamped lead (default 0 = off); builders in `platform/notify.blood`; tests in `scheduler_tests.blood` / `notify_tests.blood` |
| FR-16 activation focuses app | Met (genuine attempt, live) | `platform/win/notify_win.blood` WndProc maps click messages (`tray_activation_for_mouse_message`) and focuses window `Rafiq` via `FindWindowW`/`ShowWindow`/`SetForegroundWindow`; mapping unit-tested; interactive click is manual-smoke (below) |
| FR-16 adhan only when enabled + volume > 0; stop halts current playback only | Met | `scheduler_adhan_audible` (volume > 0), `scheduler_start_due_adhan`, `scheduler_stop_current_playback` calls only `Host.audio_stop`; stop test proves future events still deliver |
| FR-18 launch-at-login, off by default, reversible, reflected in Settings | Met | `platform/autostart.blood` decide/apply/reconcile over `Host`; Live `HKCU\...\Run` `RafiqBlood` quoted value, delete-on-disable; `autostart_set_from_settings` flips settings field + host together; settings default `autostart: false` untouched |
| FR-19 HTTPS manifest, explicit action only, SHA-256 verified, apply on restart, abort without replacing exe | Met | `platform/updater.blood`: `updater_check` (explicit call only), `https://` gate at check/download/manifest-validate, `.part` download → `std.crypto.sha256` verify → staged rename → pending sibling → `updater_apply_pending`; every failure path leaves target untouched (tests with sentinel contents) |
| AC-11 Windows glue builds/links; fake-host tests for tray/countdown, notification scheduling/activation/click-to-focus, autostart idempotence, updater manifest/checksum/abort, audio; manual smoke or documented `Unsupported` | Met with documented residuals | All fake-host tests pass; native build links `user32`/`shell32`/`advapi32`/`winmm`/`kernel32`. Live tray/notifications are **real** (below); residuals are the icon path resolution and live HTTP composition root, both documented |

Related: FR-5 (Today prompts feed the scheduler inputs; stop-key
semantics preserved), NFR-5 (all FFI confined to `platform/win/**`,
no new lint warnings — the 14 warnings introduced mid-phase were
fixed, lint exits 0 with advice only, matching baseline), NFR-8
(non-Windows still prunes `@target(os = "windows")` bindings and
uses `Host.Stub`; `Fetcher.Fake`/`Host.Fake` are portable).

## Design summary

- **Notifications (`platform/notify.blood`)**: `NotificationRequest`
  builders (`prayer_due_notification`, `pre_prayer_notification`,
  `info_notification`), bounded FIFO queue (max 8, coalesce by
  identifier, overflow drops oldest), `dispatch_notification` /
  `dispatch_queue` over the `Host` seam (dequeue only after
  successful delivery).
- **Scheduler (`platform/scheduler.blood`)**: pure
  `scheduler_step(now, settings, today, tomorrow_fajr, watermark)`
  → events + new watermark. Watermark persisted via existing store
  key `scheduler.watermark_secs` (`rafiq.store.save_setting` /
  `get_setting`), survives restarts. Backwards clock resyncs to
  `now` with no events; events older than the 3600s catch-up window
  are counted `skipped_stale` (visible, not silent). `scheduler_run_once`
  enqueues + drains through `Host.notify`. No `sql` import added to
  domain; persistence helpers live in the platform layer beside the
  scheduler.
- **Live tray/balloon (`platform/win/notify_win.blood`)**: hidden
  message-only window (parent `HWND_MESSAGE`) using the built-in
  `STATIC` class — no `RegisterClassExW`. The window is subclassed
  with a Blood `@c_fn("rafiq_tray_wnd_proc")` WndProc via
  `SetWindowLongPtrW(GWLP_WNDPROC)`; messages are pumped
  cooperatively (`PeekMessageW`/`TranslateMessage`/`DispatchMessageW`,
  non-blocking, calling thread — no new OS thread, no C helper, no
  modal dialogs). Tray add/modify uses
  `NIF_MESSAGE | NIF_ICON | NIF_TIP`; balloons use `NIF_INFO`.
  `Host.Live.tray_show/tray_update_tip/tray_hide/notify` are real
  on Windows and typed `Unsupported` off Windows; `Shell_NotifyIconW`
  failure surfaces as typed `Failed`.
- **Autostart (`platform/autostart.blood`, `platform/win/autostart_win.blood`)**:
  pure decide table (NoOp/Enable/Disable), idempotent apply via
  `Host.autostart_is_enabled` → `Host.autostart_set` only on
  change; registry details (Run key path, value name `RafiqBlood`,
  quoted command, exact-match check, path validation) as pure
  builders in `win/`, actual registry calls stay in `win_live.blood`.
- **Updater (`platform/updater.blood`, `platform/win/updater_win.blood`)**:
  sibling `Fetcher` service (the `Host` service is deliberately
  unchanged: extending it would churn Fake/Stub/Live parity and
  existing host tests). `Fetcher.Fake` for tests (never network);
  `Fetcher.Live` adapts the locked first-party `http.Client`
  (GET → status/text/bytes, typed `FetchError` mapping).
  State machine `Idle → Checking → UpToDate|Available → Downloading
  → Verifying → Staged → ApplyPendingOnRestart|Error` with illegal
  transitions → `Error`. Download writes `.part`, SHA-256
  (lowercase hex, `std.crypto.sha256`) must match before rename to
  `rafiq-update-<version>.exe`; apply renames staged →
  `<exe>.pending` at prepare time and `.pending` → exe at startup
  (`updater_apply_pending`); the running executable is never
  replaced in tests (sentinel files only).
- **Host seam unchanged**: `host.blood`, `fake.blood`, `stub.blood`
  untouched — Fake/Stub parity preserved, all 237 baseline tests
  still pass. The legacy `Host.updater_check` op stays typed
  `Unsupported` on Live, documented in `win_live.blood` pointing at
  the `Fetcher` seam, so no fake success is claimed.

## FFI notes

- New Win32 symbols (all in `platform/win/**`, `ffi.symbols` in
  `package.blood`, linked from existing system libs
  `user32`/`shell32`/`kernel32`/`advapi32`/`winmm` — no new libs,
  no C sources): `GetModuleHandleW`, `CreateWindowExW`,
  `SetWindowLongPtrW`, `DefWindowProcW`, `PeekMessageW`,
  `TranslateMessage`, `DispatchMessageW`, `DestroyWindow`, plus the
  Blood-exported `rafiq_tray_wnd_proc` (`@c_fn("rafiq_tray_wnd_proc")`,
  address fetched via `WinSys.tray_wnd_proc_addr` returning
  `std.ffi.CFn<fn(u64, u32, u64, i64) -> i64>`).
- `NOTIFYICONDATAW.cb_size` is the literal `984u32` (Win64 size of
  the struct): `std.mem.size_of` is not public API at 0.0.26.
- `HWND_MESSAGE` crosses as `u64` `18446744073709551613`
  (`(HWND)-3` in u64 two's complement). `MSG` is declared as
  a `@repr(C)` struct filled by `PeekMessageW`.
- The `RegisterClassExW` route was investigated and rejected:
  `WNDCLASSEXW` embeds a wide-string class-name pointer, and user
  Blood code cannot mint a buffer address (`rt_slice_ptr` is a
  private std intrinsic; `Ptr.from_raw` needs `std.Unsafe` plus a
  numeric address). The `STATIC` + subclass route needs no such
  pointer. This is recorded in the `notify_win.blood` header.

## Deviations

- `blood/package.blood` — added 9 `ffi.symbols` (see FFI notes).
  Reason: live tray message window. Still inside the brief's
  allowed-deviation list; no new dependencies or caps.
- `blood/platform/win/win_sys.blood` — added `Msg` struct, tray
  constants and the 9 externs above. Reason: live tray.
- `blood/platform/win/win_live.blood` — `LiveState` gained tray
  fields; `tray_show`/`tray_update_tip`/`tray_hide`/`notify` are
  live; autostart ops refactored onto `autostart_win` builders;
  `updater_check` comment points at the `Fetcher` seam (behavior
  unchanged: typed `Unsupported`). Reason: FR-16/FR-18 live wiring.
- New test files (`notify_tests.blood`, `scheduler_tests.blood`,
  `autostart_tests.blood`, `updater_tests.blood`,
  `win/win_tests.blood`) — allowed-deviation test files.
- `blood/README.md` — Phase 9 docs + updated smoke checklist.

No lint allows added; no files outside `blood/**` touched except
this evidence file; `ui.desktop` not added.

## Blockers

None. No permission-denied commands; no product/design decision
required a stop.

## Gaps and residuals (recorded, not faked)

- **Live tray notifications: real, not `Unsupported`.** Remaining
  residuals: (1) icon path resolves relative to the working
  directory (`assets\icons\icon.ico`, then `blood\assets\icons\icon.ico`)
  until packaging embeds the resource — `LoadImageW` failure still
  adds the icon via the shell default fallback path in code;
  (2) interactive tray-click focus is covered by mapping tests +
  manual smoke (checklist item 4 in `blood/README.md`), not
  automated UI tests (headless environment).
- `Fetcher.Live` needs the app shell to compose the locked
  `http.Client.Live` + TLS stack before `updater_check` can run
  live; the updater core is proven against `Fetcher.Fake`. Default
  manifest URL is the placeholder
  `https://updates.example.invalid/rafiq/manifest.json` — the real
  release URL is a product decision for the shell/release phase.
- The scheduler loop driver (timer tick calling
  `scheduler_run_once`) and Settings UI wiring for autostart belong
  to the shell composition phase; the pure cores and Host calls are
  complete and tested.
- macOS/Linux: portable cores compile and test everywhere;
  tray/registry/notify stay Windows-only behind `Host.Stub`
  (documented follow-up per NFR-8/AC-12).

## Primary verification

Date: 2027-01-01
Base: baea0e8bde5f4bfffaab265345afd28aec4253f8
Code head: 8af1902bf1f796986eb863bdbf8095c01c7fe038 (evidence commit 4bc6bb7)

| Layer | Command | Exit | Result |
| --- | --- | --- | --- |
| static | `cd blood && blood check` | 0 | ok: check |
| static | `cd blood && blood lint` | 0 | exit 0, advice-only; no warnings/errors |
| unit | `cd blood && blood test` | 0 | listed=0 picked=281 executed=112 passed=281 failed=0 skipped=0 refused=0 cached=169 |
| build | `cd blood && blood build rafiq.main -o build/rafiq.exe` | 0 | ok: built rafiq.main -> build/rafiq.exe |
| smoke | `cd blood && .\build\rafiq.exe` | 0 | hello from rafiq |

Review notes: Diff vs base is 17 files (2609 insertions, 55 deletions): new `blood/platform/{notify,scheduler,autostart,updater}.blood`, new `blood/platform/win/{notify_win,autostart_win,updater_win}.blood`, five new test modules, plus allowed minimal deviations `blood/package.blood` (9 Win32 FFI symbols, no new deps/libs), `blood/platform/win/{win_sys,win_live}.blood`, and `blood/README.md`. Squash guard allowed over 9da4131, 99af4c1, c5a732c, 54ee0a4, 46db26e, 8af1902, 4bc6bb7. Live tray/balloon notifications are implemented (not typed Unsupported), with residuals recorded in evidence (cwd-relative icon path, interactive click manual smoke, Fetcher.Live shell composition, placeholder manifest URL, shell driver/settings wiring in later phase). Scheduler stop semantics and updater abort-on-failure verified by tests. Accepted Phase 9 slice; residual shell wiring remains for Phase 10/11.
