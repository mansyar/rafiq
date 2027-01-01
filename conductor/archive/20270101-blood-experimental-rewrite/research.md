# Blood Deep-Research Notes (2027-01-01)

Non-normative research that informed the track spec/plan. Requirements live in
`spec.md`; the task contract lives in `plan.md`.

## Toolchain on this machine

- `blood 0.0.26 (#2be6ca2d, store vintage #33f2e756)` at
  `C:\Users\Ansyar\AppData\Local\Programs\Blood\bin\blood.exe`.
- Upstream dev docs/clones consulted (read-only) target Blood 0.0.29:
  `C:\Users\Ansyar\AppData\Local\Temp\opencode\blood-src` (language repo) and
  `C:\Users\Ansyar\AppData\Local\Temp\opencode\blood-web` (separate web repo,
  not used because it is not an internal package of the Blood repo).
- Native prerequisites present: `clang 23.1.7`, `lld-link`, `wasm-ld` (scoop
  llvm). No extra Blood toolchains installed.
- CLI verbs verified: `new`, `check`, `test`, `build`, `run`, `lint`, `map`,
  `show`, `pkg`, `toolchain`, `guide`. A probe package under
  `C:\Users\Ansyar\AppData\Local\Temp\opencode\blood-probe` passed
  `blood check`, `blood lint`, and `blood test`.

## Language and package model

- Ownership checked without lifetimes, `needs`/`fails` effect declarations,
  `provide`, refinement types, `@derive`, structured concurrency, property/
  model testing, native + WASM targets.
- Manifest: `Package { name, version, entry, deps: [Dep { name, source, caps,
  allow_ffi }], grants, test_deps, caps, test_caps, ffi: Ffi { symbols, links },
  windows: Windows { icon, ... } }`.
- First-party sources: `.Blood` (official package at compiler tag, locked by
  `package.lock`), `.Path` (local workspace), `.Git` (external, disallowed).
- Tests live in sibling `*_tests.blood`, `tests.blood`, or inline `test`.

## Internal packages relevant to Rafiq (available to Blood 0.0.26)

| Package | Role for Rafiq | Notes / limits |
| --- | --- | --- |
| `ui` | Native GPU desktop UI, declarative views, styles, `ui.kit` controls, canvas, images, text fields/editors, commands/timers, headless `ui.Scene` + `ui.FakeShell`/`OutlineText` tests | Windows backend is experimental (Win32/D3D12/DirectWrite); Linux needs Vulkan/wgpu-native + Wayland/XCB/FreeType/HarfBuzz/Fontconfig; Arabic shaping/RTL via DirectWrite to validate; no audio API; `std.Unsafe` needed inside FFI boundary only |
| `ui.app` | `ui.app.run(title, w, h, state, draw, on) -> u8`, multi-window `Runner` | `allow_ffi: true` |
| `ui.desktop` | File dialogs, open/reveal URLs, clipboard files/PNG, dock badge, notifications, stored credentials | Windows supports dialogs/links/clipboard; notifications and stored credentials unsupported on Windows; Linux returns Unsupported |
| `sql` + `sql.sqlite` | Typed SQL interface + SQLite adapter over `bsqlite` | `@derive(sql.Row)`, `sql"..."` queries, `Open`/`Memory` layers; caps `[Clock, Fs, Stdio]` |
| `bsqlite` | Pure-Blood SQLite reader/transaction/WAL writer, no unsafe | No `WITH RECURSIVE`, no `VACUUM INTO`, no `ATTACH`/`DETACH`, limited virtual tables, WAL ~262k frames/hard link sidecars, Windows writer lock until close |
| `time` | Time zones (TZif v1-v4 reader/loader) | `needs Fs` for load from dir/system |
| `http`/`http.tls` | HTTP/1.1+2 clients/servers over TLS | Enables recitation CDN download + updater checks |
| `audio` (+ `audio.sfx`) | Pure Blood WAV encode/decode, resampling/speed, filters, synths, SFZ, loudness metrics | No speaker/device playback backend, no MP3 decoder; playback device must come from OS via FFI |
| `image`, `svg` | Image decode/resize/encode, SVG parse/CPU draw | For icons/illustrations/content images |
| `std.crypto` | `sha256`, `hmac_sha256`, ed25519 verify/sign/keygen | No minisign in std/pkg; updater uses SHA-256 manifest rather than Tauri/minisign |
| `flac` | Early FLAC encode/decode | Not needed for Alafasy MP3 recitation |

Other first-party packages available (`motion`, `mermaid`, `color`, `gpu`,
`verify`, `regex`, `zip`, `json` helpers, `walk`, etc.) are usable if needed;
third-party deps are never allowed.

## FFI model for Windows platform glue

- `extern service S { fn op(...) -> ... = "c_symbol" }` with `ffi: Ffi { symbols: [...] }`
  and `Dep { allow_ffi: true }`; links via `Link { c_sources, libs, frameworks,
  ld_flags }`.
- Slices pass as `(ptr, len)` unless `@ptr`; `@repr(C)` structs by pointer (or
  by value with `move`); scalars use `mut` out-params; `CStr`/`c"..."`;
  `@c_fn` callbacks with `allow_callbacks`.
- OS system libraries can be declared directly in Blood; no C sources needed
  for pure Win32 system calls. `std.Unsafe` is required for raw
  pointer/vtable/COM operations and must remain confined to `blood/platform/win/**`.

## Baseline Rafiq app findings

- Tauri 2 + React 19/TS app `rafiq` v1.8.0, pnpm 11.21.0, SQLite schema v4,
  ~20,261 lines Rust across `crates/rafiq-core` + `src-tauri`, 143 files in
  `src/`, 783 Vitest + 80 Playwright tests, 58 commands.
- Pages: calendar, log, onboarding, quran-bookmarks, quran-list, quran-reader,
  settings, today; shared libs cover prayer, hijri, daily, quran search/notes,
  recitation/cache/playback prefs, prayer prefs, adhan/autoplay, tray labels,
  autostart, updater, packs, backups, i18n.
- Bundled assets: `quran/quran.json` 4.9 MB, `cities.json` 644 KB,
  `daily/ayahs.json` 27 KB, `daily/hadiths.json` 76 KB,
  `hijri-events/{content,events}.json`, `packs/*.rafiqpack` (signed packs are
  out of scope for this experiment), `icons/*` (including `tray.png`).
- No custom font files in the repo; CSS references system fonts (`Source Serif
  4`, `Noto Naskh Arabic`, `Amiri`). Arabic rendering must rely on the platform
  text stack via `ui`.
- Existing gate: `pnpm verify` (Node script, two lanes) must remain untouched
  and green.

## Key constraints/risks recorded

- **Version skew:** installed CLI is 0.0.26 while upstream repo `HEAD` is ahead
  (0.0.29 docs). Implementation must target APIs in the installed package
  versions; unsupported newer APIs become documented gaps or require a
  toolchain install decision later.
- **Platform audio:** no internal MP3 playback; Windows glue must call OS media
  APIs from Blood FFI, with a feasibility spike in Phase 8.
- **Windows notifications:** `ui.desktop.notify` is Unsupported on Windows;
  Blood FFI to shell tray/balloon notification APIs is required in Phase 9.
- **Offline-first:** content is local; network only for recitation downloads
  and explicit updater checks.
- **Data:** isolated Blood data dir and fresh schema; no migration from the
  Tauri app's DB or `.rafiqpack` format. Backup uses checksummed JSON specific
  to the Blood app.
