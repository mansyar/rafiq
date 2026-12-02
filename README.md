# Rafiq — Muslim Companion (رفيق)

A private, offline-first, cross-platform desktop companion for practicing Muslims —
prayer times with adhan, Quran reading & recitation, prayer tracking, and
Hijri-aware daily guidance. Your data never leaves your machine.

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
- `pnpm verify` — full phase gate: `check:ui`, Vitest, `check:rust`, and
  `cargo test --workspace`
- `pnpm e2e` — Playwright end-to-end suite (Vite + mocked Tauri IPC)

`check:ui` and `check:rust` are iteration loops. `pnpm verify` is the complete
gate and is what must pass before a change is considered done.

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