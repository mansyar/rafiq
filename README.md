# Rafiq — Muslim Companion (رفيق)

A private, offline-first, cross-platform desktop companion for practicing Muslims —
prayer times with configurable adhan reminders, Quran reading and recitation
with bookmarks, ayah and surah notes, and reading resume, prayer tracking, and
Hijri-aware daily guidance.
Your data never leaves your machine.

Built with **Tauri 2** (Rust core) + **React 19 / TypeScript** (Vite) + Tailwind CSS.

## Download

Grab the latest installer for your platform from the
[Releases page](https://github.com/mansyar/rafiq/releases/latest):
Windows (NSIS installer), macOS (DMG), and Linux (deb / AppImage / rpm).

The app checks for updates in the background at most once a day and offers a
one-click "restart to update". Update manifests are signed with minisign and
verified before install.

> **Unsigned builds — what to expect**
>
> These builds are not code-signed or notarized yet, so your OS may warn on
> first launch:
>
> - **Windows:** SmartScreen shows "Windows protected your PC". Choose
>   *More info* → *Run anyway*.
> - **macOS:** Gatekeeper blocks apps from unidentified developers. Right-click
>   the app → *Open* → *Open* (or allow it under System Settings → Privacy &
>   Security).
> - **Linux:** mark the AppImage executable (`chmod +x`) if your file manager
>   doesn't offer to run it.

## Getting Started

Prerequisites: [Node.js](https://nodejs.org) + [pnpm](https://pnpm.io) + [Rust](https://rustup.rs)

```bash
pnpm install
pnpm tauri:dev
```

## Prayer times and reminders

Open **Settings → Prayer Reminders** to turn the global notification and adhan
masters on or off, then choose which prayers remind you. A prayer with its
reminder switch off stays visible in Today with a muted-bell marker, but it
sends no notification and plays no adhan. The adhan volume is adjustable from
0 to 100 and can be previewed before saving. When the adhan is playing, stop it
from the prayer prompt's Stop button, by dismissing the prompt (Dismiss or
Esc), from the in-window playing indicator, or from the tray's "Stop adhan"
menu item — stopping only silences the current playback; later prayers still
fire and nothing is logged.

An optional pre-prayer reminder lead is available from **Settings → Prayer
Reminders**. It is off by default; choose 5, 10, 15, or 30 minutes, or a custom
lead from 1 to 60 minutes. When enabled, each reminder-enabled prayer gets one
notification-only reminder that many minutes before the prayer, independent of
the at-time notification and adhan masters. Reminders are delivered while Rafiq
is running (including from the tray) and do not fire while the app is closed.

By default prayer times use the selected city's timezone. You can override it
with any valid IANA timezone (for example `Europe/London`); the override applies
to Today, notifications, the tray countdown, and prayer-log day boundaries, and
never rewrites past log entries. For high-latitude cities, choose the middle of
the night, seventh of the night, or twilight-angle rule (middle of the night is
the default).

## Quran reading, bookmarks, and notes

Open **Quran** to browse all 114 surahs, search by name, or search ayah text
across Arabic and all three translations. Matching surahs and ayahs appear in
labeled sections with highlighted excerpts; selecting an ayah opens the reader
at that verse. If more than 50 ayahs match, refine the query to narrow results.
In the reader you can bookmark any ayah, attach a note to a bookmarked ayah, and
keep one note per surah. The reader remembers where you stopped: the Quran list shows a
**Continue reading** card, and the reader offers a **Continue at ayah …** pill
that jumps to the saved ayah only when you click it. **Bookmarks** in the Quran
list opens `/quran/bookmarks`, which groups saved ayahs by surah, lets you jump
back into the reader, edit or delete bookmarks, and edit surah notes. Everything
is stored locally in the app database — there is no account, cloud sync, or
export.

## Development

```bash
pnpm install
```

- `pnpm dev` — Vite dev server (frontend only, no Rust build)
- `pnpm build` — `tsc` typecheck + production frontend build
- `pnpm tauri:dev` — full desktop app in development mode (Vite + Tauri shell);
  applies the isolated development CSP that allows the localhost Vite HMR origins
- `pnpm check:ui` — fast frontend loop: Biome lint/format + `tsc --noEmit`
- `pnpm check:rust` — fast Rust loop: workspace `cargo fmt --all --check` +
  workspace Clippy with `-D warnings`
- `pnpm test` — Vitest frontend unit tests
- `pnpm test:coverage` — Vitest with v8 coverage; writes
  `coverage/frontend/lcov.info`
- `pnpm test:ci` — the CI-equivalent coverage run: `test:coverage` plus the
  diff-coverage parser tests
- `pnpm test:audit` — Node tests for the Cargo and npm advisory severity
  classifiers
- `pnpm audit:ci` — blocking Cargo + npm dependency audit (high/critical)
- `pnpm test:diff-coverage` — Node tests for the changed-line coverage parsers
- `pnpm coverage:diff` — changed-line coverage against an explicit base ref
  (`--base <ref>` is required; `--lcov` and `--cobertura` default to the CI
  artifact paths)
- `pnpm test:native-smoke` — self-tests for the Windows native smoke harness
- `pnpm native:smoke` — Windows only: build the packaged app and prove schema
  v2→v4 migration, real Tauri IPC, Today/prayer rows, a prayer-log entry, and a
  Quran bookmark surviving restart
- `pnpm native:smoke:installed` — Windows only: build the unsigned NSIS
  installer, install outside the workspace, launch the installed exe isolated,
  and prove clean startup, schema v4, and a Quran bookmark round trip
- `pnpm verify` — full phase gate: version consistency (`check:versions`), UI
  static checks (Biome + `tsc --noEmit`), Vitest, audit gate tests,
  diff-coverage tests, native-smoke tests, workspace Rust format + Clippy
  (`-D warnings`), and `cargo test --workspace`
- `pnpm e2e` — Playwright end-to-end suite (Vite + mocked Tauri IPC); the
  Windows native smoke covers the real packaged app and IPC boundary

`check:ui` and `check:rust` are iteration loops. `pnpm verify` is the complete
gate and is what must pass before a change is considered done.

### Quality and CI gates

The PR gate proves more than the mocked web UI:

- **Dependency advisories.** `pnpm audit:ci` runs the repository-owned Cargo and
  npm gates. High and critical advisories block, including dev-only ones (no
  exceptions are currently approved); a missing or unrecognised severity fails
  closed as `unknown`. Medium and low findings are printed without failing.
- **Changed-line coverage.** 80% of changed executable lines is required in both
  TypeScript (Vitest v8 lcov) and Rust (`cargo llvm-cov` Cobertura), measured
  against the PR base. Deleted files, pure renames, tests, and non-code changes
  are ignored; a changed source file with no coverage record fails closed. One
  documented policy exclusion exists: `src-tauri/src/tray/runtime.rs` is
  OS-level tray glue covered by the manual tray check, and the gate prints the
  exclusion instead of applying it silently.
- **Windows native smoke.** `pnpm native:smoke` seeds a schema-v2 SQLite
  database, launches the real packaged exe in WebView2, and proves migration to
  schema v4 (including the three Quran tables), real Tauri IPC (location, prayer
  times, prayer log, bookmark add/list), Today rows, and a prayer-log write plus
  Quran bookmark that are read back after restart. It runs on
  `windows-latest` in CI and uploads screenshots, logs, and `result.json`. The
  companion `pnpm native:smoke:installed` gate installs the unsigned NSIS
  package to a prefix outside the workspace and launches the installed exe, so
  defects that only appear without the build tree (the 1.7.0 startup panic)
  fail the PR gate. Tray
  close-to-tray behaviour remains a manual check because it needs a real
  notification-area interaction.
- **Dependabot and workflow hygiene.** Dependabot checks npm, Cargo, and GitHub
  Actions weekly (grouped minor/patch updates, separate security PRs). CI and
  E2E workflows default to `contents: read`, cancel superseded pull-request
  runs, and give every job an explicit timeout; only the release workflow keeps
  `contents: write`.

### Rust workspace

Cargo uses a root workspace. Pure domain logic lives in `crates/rafiq-core` and
does **not** depend on Tauri — it contains `city`, `daily`, `hijri`,
`hijri_events`, `log`, `prayer`, `quran`, `recitation`, and `storage`. The
`src-tauri` package keeps the Tauri commands, tray, scheduler, and OS-specific
glue. For the fast domain loop, run:

```bash
cargo check -p rafiq-core
cargo test -p rafiq-core
```

These only compile and test the core crate; they do not build Tauri. Use
`cargo test --workspace` (or `pnpm verify`) when a change crosses the boundary.

### Build artifacts

`src-tauri/target` is the workspace target directory, pinned by
`.cargo/config.toml`. Keep it at or below **20 GiB**. When it grows past the
budget, run `cargo clean` from the repository root:

```bash
cargo clean
```

This deletes build artifacts only (never source, lockfiles, or installed
dependencies), and the next build will be slower because everything is
recompiled.

## Experimental Blood rewrite

An experimental rewrite of the app in the [Blood](https://github.com/anomalyco/blood)
language lives under [`blood/`](blood/README.md). It is self-contained,
uses only Blood's standard library and first-party Blood packages, and keeps
all existing Tauri/Rust/React code untouched; the Tauri app remains the
production app. Build, test, and known-gap details are in
[`blood/README.md`](blood/README.md), and the feature/platform parity matrix is
in [`blood/PARITY.md`](blood/PARITY.md).

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Tauri](https://marketplace.visualstudio.com/items?itemName=tauri-apps.tauri-vscode) + [rust-analyzer](https://marketplace.visualstudio.com/items?itemName=rust-lang.rust-analyzer)

## Licensing and attribution

[ATTRIBUTION.md](ATTRIBUTION.md) is the canonical record of the licences and
permission bases for everything shipped with Rafiq: the application code, Quran
Arabic text and translation editions, recitation audio, bundled adhan audio,
fonts, city data, and daily/Hijri content. Each entry names its source, its
licence or permission basis, and the date it was verified. Add a new entry
there before bundling any new content.

## License

Copyright © 2026 Rafiq contributors.

Licensed under either of the MIT license or the Apache License, Version 2.0,
at your option — both texts are in [LICENSE](LICENSE).