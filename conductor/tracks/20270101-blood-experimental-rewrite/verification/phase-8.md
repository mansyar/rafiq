# Phase 8 Verification — Platform Host Seams and Core Windows Glue: Tray, Single-Instance, Links, Audio

| Field | Value |
| --- | --- |
| Track | `20270101-blood-experimental-rewrite` |
| Phase | 8 — Platform Host Seams and Core Windows Glue: Tray, Single-Instance, Links, Audio |
| Date | 2027-01-01 |
| Branch | `refactor/20270101-blood-experimental-rewrite` |
| Base commit | `a6efd8b` (Phase 7 plan-complete commit) |
| Head commit | `78f88c9` (evidence commit follows; see Notes) |
| Result | **Verified with documented gaps** — real Windows FFI for audio/links/mutex/autostart/paths; interactive tray and toast notifications return typed `Unsupported` on Live (AC-11 permits documented `Unsupported` for unreachable pieces) |

## Commands run

Run from `blood/` on Windows with Blood 0.0.26, in the foreground, exactly as briefed:

```powershell
blood check && blood lint && blood test && blood build rafiq.main -o build/rafiq.exe
.\build\rafiq.exe; "exit=$LASTEXITCODE"
```

| Command | Exit | Evidence |
| --- | --- | --- |
| `blood check` | 0 | `ok: check` |
| `blood lint` | 0 | Advice-level findings only (repo baseline `needless_clone`/`unmarked_copy`/`shadowed_param` etc. across older files, plus two new advice entries: `audio_host_tests` needless clone and `tray_menu` bool-param advice — see Notes). No warning-level findings; exit 0. |
| `blood test` | 0 | First standalone run: `listed=0 picked=237 executed=237 passed=237 failed=0`. Final chained run: `picked=237 passed=237` (146 content-hash cached passes, 91 executed). Baseline was 218 tests; Phase 8 adds 19 (host 7, tray 6, audio 6) → 237. |
| `blood build rafiq.main -o build/rafiq.exe` | 0 | `ok: built rafiq.main -> build/rafiq.exe` (links WinMM/Shell32/User32/Kernel32/Advapi32 system libraries; no C sources) |
| Smoke: `.\build\rafiq.exe` | 0 | Prints `hello from rafiq`, exit code 0 |

## Acceptance criteria and requirements

| ID | Claim | Evidence |
| --- | --- | --- |
| AC-10 | Dependency audit: only Blood std, locked first-party packages, and Windows system libraries; runnable binary | `blood/package.blood` adds only `ffi.symbols` + `ffi.windows` libs (`winmm`, `shell32`, `user32`, `kernel32`, `advapi32`); no new deps, no C sources. Binary built and smoke-ran (above). |
| AC-11 | Fake-host state tests for tray/countdown/notifications/autostart/single-instance/updater/audio; manual Windows smoke or documented `Unsupported` | 19 new tests in `blood/platform/host_tests.blood`, `tray_tests.blood`, `audio_host_tests.blood` (fake records tray/notification/autostart/single-instance/links/updater/audio; countdown + tray-menu formatting; stub returns typed `Unsupported` for all 22 ops). Manual smoke: binary launches; interactive tray/toast are documented `Unsupported` gaps (below), not faked. |
| AC-12 | Non-Windows stub: no Windows symbol reachable, `Unsupported` UI, no panic | `platform/stub.blood` (`Host.Stub`) fails every op with typed `Unsupported { op }`; all Win32 bindings are `@target(os = "windows")` in `platform/win/**` and Live ops guard with `std.os.target() is .Windows`, so non-Windows builds prune them. Stub tests assert the exact op-name tag for all 22 operations. |
| FR-15 | Tray icon/menu, close-to-tray with one-time explainer | Pure formatting complete + tested (`tray.blood`: countdown label, Show/Hide, Stop adhan enabled state, separator, Quit; `decide_close` one-time explainer). Win32 `Shell_NotifyIconW`/`LoadImageW` bindings declared in `win_sys.blood`, but interactive tray on Live is `Unsupported` (needs host HWND/message loop — see Gaps). Icon: `blood/assets/icons/tray.png`. |
| FR-17 | MP3 playback via OS media FFI: play/pause/resume/stop/volume/speed/position/duration/state; graceful errors | `Host.Live` audio via MCI (`mciSendStringW`, alias `rafiq_audio`; volume 0–100 → MCI 0–1000; rate validated 250–4000 thousandths, applied on next play; `status` polling for mode/position/length; `mciGetErrorStringW` text on failure). Pure state machine (`audio_host.blood`) evaluated-by-tests; fake-host audio flow tests; Blood `audio` package WAV/level helpers tested (DSP packet generation only — playback is MCI, there is no speaker backend in the audio package). |
| FR-19 | Single-instance focus existing window; external links via OS; updater seam | Named mutex `CreateMutexW` (`ERROR_ALREADY_EXISTS` → `AlreadyRunning`), `FindWindowW` + `ShowWindow(SW_RESTORE)`/`SetForegroundWindow` focus path; `ShellExecuteW` for `open_url`/`reveal_path`; `updater_check` host op defined (fake returns configured version; Live `Unsupported` — updater is a later phase). |
| FR-20 | Pure-Blood host: portable interface, unsafe code isolated in Windows boundary, typed `Unsupported` off Windows | `host.blood` (interface + validators + error type) has no Windows symbols; FFI/`std.Unsafe`-class code confined to `blood/platform/win/**`; `Host.Stub` is the non-Windows path; `data_dir` delegates to portable `paths.blood` on every layer. |
| NFR-5 | Dependency hygiene; no third-party code | Manifest adds zero dependencies and zero C sources; only OS system libraries linked (see ABI notes). |
| NFR-8 | Graceful degradation, no panics on missing capabilities | Every host op returns `HostError::{Unsupported, InvalidInput, Failed}`; null-handle/zero-return checks precede Win32 calls; MCI/registry/shell failures map to typed `Failed` with OS error text. |

### Task outcomes

| Task | Outcome | Commits |
| --- | --- | --- |
| P8.T1 Host interface + fake + stub | Done | `4b329fe` |
| P8.T2 Windows FFI bindings + manifest + ABI notes | Done (documented tray gap) | `163887c`, `78f88c9` (docs) |
| P8.T3 Windows MP3 (MCI) + fake/audio tests | Done | `163887c` |
| P8.T4 Tray menu/close-to-tray/single-instance/links | Done for formatting + fake + single-instance/links FFI; interactive tray Live = documented gap | `70a3180` (tray), `163887c` (mutex/links) |

## ABI / manifest link notes

- `blood/package.blood` gains one block:
  `ffi: Ffi { symbols: [...26 Win32 symbols...], windows: Link { libs: ["winmm", "shell32", "user32", "kernel32", "advapi32"] } }`.
  No `c_sources`: bindings call Win32 APIs directly. Caps unchanged (no new grants).
- All extern declarations live in `blood/platform/win/win_sys.blood` (`pub extern service WinSys`),
  each `@target(os = "windows")`, bound by exact symbol name with flat-pointer (`@ptr`) slice
  parameters, `u64` handles, `mut` scalar out-parameters, and an `@repr(C)` `NotifyIconDataW`
  passed by pointer — the header comment there records the full ABI rationale. `mciSendStringW`
  is called with a single flat `LPCWSTR` + NULL return buffer. Non-Windows builds prune every
  `@target(os = "windows")` declaration, so no Windows symbol is emitted (AC-12).
- Wide strings: `std.utf16.utf8_to_utf16`/`utf16_to_utf8_lossy` convert Blood UTF-8 to the
  `W`-API UTF-16 buffers (`win_wide_z`); embedded NULs are rejected by host validation first.
- Verification on this host: `blood build rafiq.main -o build/rafiq.exe` links cleanly against
  the five system libraries and the exe launches (smoke above).

## Manual Windows smoke steps (interactive tray/audio)

The shipped `rafiq.main` entry remains the greeting smoke binary; a windowed shell consumer is a
later phase. When a UI shell calls `Host.Live`, verify on Windows:

1. **Audio (MCI):** open a sample MP3 → play (audible), pause, resume, set volume (0/50/100),
   set rate (0.5×/1×/2×, takes effect on next play), seek to middle, `audio_snapshot` position
   advances and duration matches the file; stop returns position to 0; close releases the device.
   Missing/corrupt file → typed `Failed` containing the MCI error text, no crash.
2. **Single instance:** launch twice → second launch gets `AlreadyRunning` from the named mutex
   (the greeting binary exits; a windowed build should then `single_instance_focus` the first
   window by title).
3. **Links:** `open_url("https://example.com")` opens the default browser; `reveal_path` on an
   existing file opens Explorer with it selected; invalid schemes (e.g. `file://`) are rejected
   with `InvalidInput` before any FFI call.
4. **Tray / close-to-tray / notifications / updater (known gap):** confirm the app degrades
   gracefully — `tray_show`/`notify`/`updater_check` return typed `Unsupported` on Live today;
   no tray icon appears until the `ui.desktop` shell phase provides an HWND/message loop
   (upstream `ui.desktop` cannot emit native code on Blood 0.0.26 here due to `__asm__` in MSVC
   SDK headers — see README "Toolchain gotchas"). Menu formatting and the close-to-tray
   explainer gate are covered by `tray_tests.blood` meanwhile.

## Deviations

| File | Reason |
| --- | --- |
| `blood/README.md` | Allowed deviation: documents the host seam, FFI links, gaps, and smoke checklist (commit `78f88c9`). |
| `blood/platform/host_tests.blood`, `blood/platform/tray_tests.blood`, `blood/platform/audio_host_tests.blood` | Allowed deviation: new Phase 8 test files under `blood/platform/**/*_tests.blood`. |

No changes to `blood/main.blood` or `blood/main_tests.blood` were needed; the smoke binary is unchanged.

## Blockers

None. All verification commands ran locally; no denied-permission commands were required.

## Notes and gaps

- **Interactive tray (Live) — gap, not faked:** `win_sys.blood` declares `Shell_NotifyIconW`,
  `LoadImageW`, `LoadIconW`, `DestroyIcon`, `RegisterClassExW`, `CreateWindowExW`, `DefWindowProcW`,
  `GetMessageW`/`DispatchMessageW`/`TranslateMessage`, `PostQuitMessage`, `DestroyWindow` and the
  `@repr(C)` `NOTIFYICONDATAW`, and they compile/link. A working tray additionally needs an owning
  `HWND` with a pumped message loop and callback dispatch owned by the application shell; Blood
  0.0.26 cannot reproduce the upstream `ui.desktop` shell on this host (native emit fails on
  `__asm__` in MSVC SDK headers). Per the brief, `Host.Live.tray_show/tray_update_tip/tray_hide`
  therefore return typed `Unsupported` until the shell phase lands. Pure tray-menu/countdown/
  close-to-tray logic is complete and tested.
- **Toast notifications (Live) and updater check (Live)** return typed `Unsupported` for the same
  shell/updater-phase reasons; fake and stub behaviours are defined and tested.
- **Audio rate** is validated/stored and applied as an MCI `set … speed` on the next play (MCI
  speed cannot be changed reliably mid-playback on all drivers); position/duration are polled via
  `status` commands on every `audio_snapshot`.
- Lint note: the final chained run reported an advice-level `needless_clone` at
  `audio_host_tests.blood:91` (copy of `AudioPlayerState` passed to a read-borrow parameter).
  It is advice-level like the hundreds of pre-existing baseline findings and does not fail lint;
  the checker pass/fail signal is unaffected. (Earlier in the phase the equivalent clones in
  production files were removed; this test-file instance was left as-is to avoid extra churn.)
- The head commit recorded above is the last code commit (`78f88c9`); this evidence file is
  committed immediately after, so the branch head after settling will be the evidence commit.
- Test inventory: 237 total = 218 baseline + 19 new (host 7, tray 6, audio 6).

## Primary verification

Date: 2027-01-01
Base: a6efd8ba59216d79752a15070af445238c87221f
Phase head: 78f88c9 (evidence commit 3541e26)

| Layer | Command | Exit | Result |
| --- | --- | --- | --- |
| static | `cd blood && blood check` | 0 | ok: check |
| static | `cd blood && blood lint` | 0 | exit 0, advice-only findings (no warnings/errors) |
| unit | `cd blood && blood test` | 0 | listed=0 picked=237 executed=91 passed=237 failed=0 skipped=0 refused=0 cached=146 |
| native | `cd blood && blood build rafiq.main -o build/rafiq.exe` | 0 | ok: built rafiq.main -> build/rafiq.exe |
| native | `cd blood && .\build\rafiq.exe` | 0 | hello from rafiq |

Review notes: Guard reported clean tree, squash allowed over 4b329fe, 163887c, 70a3180, 78f88c9, 3541e26, no unreported commits. Diff vs base is 13 files (2180 insertions) under blood/package.blood, blood/README.md, blood/platform/** plus evidence. Deviations are allowed README docs and three new platform test files. P8.T4 interactive Live tray remains a documented typed `Unsupported` gap (Win32 bindings declared/linked, menu/countdown/close-to-tray logic and fake tests green); a native HWND/message-loop host is required in a later shell phase. Toast notifications and Live updater check likewise remain typed `Unsupported`. AC-10/AC-11/AC-12 satisfied at this layer per spec allowance; no third-party deps or C sources added.

