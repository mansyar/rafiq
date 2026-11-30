# Phase 3 Evidence — Core Crate and Pure Domain Extraction

- **Track:** 20261130-rust-dx-build-performance (Rust DX & Build Performance)
- **Phase:** 3 — Core Crate and Pure Domain Extraction
- **Date:** 2026-12-01
- **Branch:** `refactor/20261130-rust-dx-build-performance`
- **Phase base commit:** `a8f7bbb0e81dd110d6b937eda324c6b62b96e84f`
- **Phase commits:** `d8886b8`, `3a177da`, `5480bef`
- **Result:** **verified**

Phase 3 introduces a Tauri-free `rafiq-core` workspace crate, moves the pure
domain modules into it unchanged, and leaves `src-tauri` as the Tauri adapter
(app shell, command wrappers, tray, scheduler glue). The core crate's dependency
graph contains no `tauri`, no `tauri-plugin-*`, no `tauri-build`, and no
app-package dependency. The phase gate `cargo test -p rafiq-core && pnpm verify`
exits 0, all 251 Rust tests still pass, and the warm core test loop drops from
the recorded 22.14 s full-crate baseline to ~1.6 s.

## Commits in this phase

| SHA | Task | Change |
| --- | --- | --- |
| `d8886b8` | P3.T1 | `refactor(rust): add workspace and rafiq-core package skeleton` — root workspace (resolver 2), `crates/rafiq-core` package, path dependency from `src-tauri`, lockfile moved to the workspace root. |
| `3a177da` | P3.T2, P3.T3 | `refactor(rust): move pure domain modules into rafiq-core` — nine modules moved (`city`, `prayer`, `hijri`, `quran`, `recitation`, `daily`, `log`, `storage`, `hijri_events`). |
| `5480bef` | P3.T4 | `refactor(rust): point app commands and scheduler at rafiq-core` — app imports updated; command names and contracts unchanged. |

Git records every module move as a rename with 98–100 % similarity
(`git diff --name-status a8f7bbb..HEAD`), which is the mechanical proof that the
moved code is byte-identical apart from the asset path fixes noted below.

## Workspace layout

```toml
# Cargo.toml (repo root)
[workspace]
members = ["crates/rafiq-core", "src-tauri"]
resolver = "2"

[profile.dev]
debug = 1

[profile.test]
debug = 1
```

- `crates/rafiq-core/Cargo.toml`: package `rafiq-core`, `[lib] name = "rafiq_core"`,
  dependencies limited to `serde`, `serde_json`, `rusqlite` (bundled),
  `adhan` (crate `adhaan`), `chrono`, `jiff`, `icu_calendar`, `reqwest`
  (`default-features = false`, `rustls-tls`). It has **no** `tauri`,
  `tauri-plugin-*`, `tauri-build`, or app dependency.
- `src-tauri/Cargo.toml`: package `rafiq`, lib name `rafiq_lib`,
  `crate-type = ["rlib"]`, now depends on `rafiq-core = { path = "../crates/rafiq-core" }`.
  `adhan` and `icu_calendar` were removed from the app because only the moved
  `prayer`/`hijri` modules used them.
- The `[profile.dev]` / `[profile.test]` sections moved from `src-tauri/Cargo.toml`
  to the workspace root with identical values (`debug = 1`), because member
  profile settings are ignored in a workspace.

## Module moves

| Module | From | To |
| --- | --- | --- |
| `city` | `src-tauri/src/city/mod.rs` | `crates/rafiq-core/src/city/mod.rs` |
| `prayer` | `src-tauri/src/prayer/mod.rs` | `crates/rafiq-core/src/prayer/mod.rs` |
| `hijri` | `src-tauri/src/hijri/mod.rs` | `crates/rafiq-core/src/hijri/mod.rs` |
| `quran` | `src-tauri/src/quran/mod.rs` | `crates/rafiq-core/src/quran/mod.rs` |
| `recitation` | `src-tauri/src/recitation/mod.rs` | `crates/rafiq-core/src/recitation/mod.rs` |
| `daily` | `src-tauri/src/daily/mod.rs` | `crates/rafiq-core/src/daily/mod.rs` |
| `log` | `src-tauri/src/log/mod.rs` | `crates/rafiq-core/src/log/mod.rs` |
| `storage` | `src-tauri/src/storage/{mod,db,recitation,settings}.rs` | `crates/rafiq-core/src/storage/*` |
| `hijri_events` | `src-tauri/src/hijri_events/mod.rs` | `crates/rafiq-core/src/hijri_events/mod.rs` |

Only two kinds of edits were needed inside the moved files:

1. `include_str!` paths (compile-time bundled assets stay at `src-tauri/assets/`):
   `cities.json`, `daily/hadiths.json`, `daily/ayahs.json`, `quran/quran.json`,
   `hijri-events/events.json`, `hijri-events/content.json`.
2. `recitation::try_e2e_fixture_bytes` probes `../../e2e/fixtures/ayah-1.mp3`
   instead of `../e2e/...`, because the core manifest dir is now `crates/rafiq-core`.

Module visibility, public APIs, serde shapes and every test were preserved.
No schema, database-path, command-name or behavior change was made.

## Tauri-free proof (P3.T5, NFR-3, AC-6)

```text
> cargo tree -p rafiq-core --depth 1
rafiq-core v1.2.0 (D:\Projects\muslim-companion\crates\rafiq-core)
├── adhaan v0.3.0
├── chrono v0.4.45
├── icu_calendar v2.3.0
├── jiff v0.2.35
├── reqwest v0.12.28
├── rusqlite v0.40.2
├── serde v1.0.229
└── serde_json v1.0.151

> cargo tree -p rafiq-core
exit 0 — full tree printed; no `tauri`, `tauri-plugin-*`, `tauri-build`,
`webview2-com`, `wry`, or `tao` entry appears anywhere in it.

> cargo tree -p rafiq-core --invert tauri
error: package ID specification `tauri` did not match any packages
exit 1 — no package in the core graph depends on `tauri` (it is not even a
package specifiable against `-p rafiq-core`).

> cargo tree --invert tauri          (workspace-wide, for contrast)
tauri v2.11.5
├── rafiq v1.2.0 (D:\Projects\muslim-companion\src-tauri)
├── tauri-plugin-autostart v2.5.1
│   └── rafiq v1.2.0 (D:\Projects\muslim-companion\src-tauri)
├── tauri-plugin-notification v2.3.3
│   └── rafiq v1.2.0 (D:\Projects\muslim-companion\src-tauri)
├── tauri-plugin-opener v2.5.4
│   └── rafiq v1.2.0 (D:\Projects\muslim-companion\src-tauri)
├── tauri-plugin-process v2.3.1
│   └── rafiq v1.2.0 (D:\Projects\muslim-companion\src-tauri)
├── tauri-plugin-single-instance v2.4.3
│   └── rafiq v1.2.0 (D:\Projects\muslim-companion\src-tauri)
└── tauri-plugin-updater v2.10.1
    └── rafiq v1.2.0 (D:\Projects\muslim-companion\src-tauri)
```

`tauri` is reachable only from the app crate (`rafiq`) and the plugins it
registers. `rafiq-core` never appears as a dependent.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| core test | `cargo test -p rafiq-core` | 0 | `167 passed; 0 failed` (all moved domain tests), warm build `1.44 s`, run `0.18 s`. |
| core check | `cargo check -p rafiq-core` | 0 | First run after the test build `34.03 s` (check artifacts separate from test artifacts); warm rerun `1.38 s`. |
| dependency proof | `cargo tree -p rafiq-core` | 0 | Core graph lists only the eight domain dependencies; no Tauri crate. |
| dependency proof | `cargo tree -p rafiq-core --invert tauri` | 1 | `error: package ID specification 'tauri' did not match any packages` — Tauri absent from the core graph. |
| dependency proof | `cargo tree --invert tauri` | 0 | Dependents of `tauri` are `rafiq` and its six `tauri-plugin-*` crates only. |
| gate | `cargo test -p rafiq-core && pnpm verify` | 0 | Core 167 tests, then Biome 139 files (one pre-existing warning), tsc clean, Vitest 29 files / 259 tests, rustfmt, clippy `-D warnings`, app 78 unit + 6 integration tests. |
| gate (retry) | `pnpm verify` | 0 | Same result; first attempt failed only on rustfmt drift from the longer `rafiq_core::` paths, fixed with `cargo fmt`. |

## Core loop measurement (P3.T6)

| Loop | Baseline (Phase 1, warm, full crate) | After extraction (core, warm) | Change |
| --- | --- | --- | --- |
| Test | 22.14 s `cargo test` | 1.44 s build + 0.18 s run ≈ **1.6 s** `cargo test -p rafiq-core` | ≈ 93 % faster |
| Check | 117.23 s `cargo check` | **1.38 s** `cargo check -p rafiq-core` (warm rerun) | ≈ 98.8 % faster |
| Full app test | 22.14 s | 18.15 s build + 1.21 s run ≈ 19.4 s `cargo test --manifest-path src-tauri/Cargo.toml` | small win; Tauri still compiles for the app |

Both core measurements clear the 50 % target (NFR-2 / AC-3). The first
`cargo check -p rafiq-core` in a fresh session costs 34.03 s because `cargo
check` builds its own metadata artifacts for the dependency set, which is still
71 % below the 117.23 s baseline. Cold numbers are deliberately excluded: no
`cargo clean` was run and `src-tauri/target` was not deleted. The primary will
append the clean stopwatch measurement for AC-3.

## Test counts

| Suite | Before (Phase 2) | After |
| --- | --- | --- |
| `rafiq-core` unit tests | — | 167 |
| `rafiq` app unit tests | 245 | 78 |
| `rafiq` integration tests (`tests/storage.rs`) | 6 | 6 |
| **Rust total** | **251** | **251** |
| Vitest | 259 | 259 |
| Biome files | 139 | 139 |

Tests were relocated with their modules, not deleted or ignored: the 167 tests
now run in the Tauri-free crate, and the 78 that exercise the command adapters
and app-only helpers stayed in `commands.rs`/`scheduler`/`tray`.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-4 | `rafiq-core` crate with no Tauri dependency; Tauri-free modules moved; app depends on core | Workspace manifests, 9 module renames at 98–100 % similarity, `rafiq-core` path dependency | verified |
| NFR-3 | Core must not depend on `tauri`, any `tauri-plugin-*`, or app-specific OS glue | `cargo tree -p rafiq-core` (depth-1 and full) plus `--invert tauri` failure | verified |
| AC-3 | Core check/test loop at least 50 % faster than baseline | Warm test ≈ 1.6 s vs 22.14 s; warm check 1.38 s vs 117.23 s | verified for the core loop (primary stopwatch pending) |
| AC-6 | `cargo tree -p rafiq-core` shows no Tauri dependency | Dependency proof block above | verified |
| NFR-7 / AC-12 | No command names, schema, data paths, or product behavior changed | `commands.rs` diff is only `crate::…` → `rafiq_core::…` plus rustfmt; 34-command list unchanged; schema code moved verbatim | verified in this phase, re-proven in Phase 4 |
| NFR-4 / AC-7 | Test count not reduced | 167 + 78 + 6 = 251 Rust tests, same total as Phase 2 | verified in this phase, re-proven in Phase 4 |

## Evidence paths

- This report: `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-3.md`
- Phase 1 baseline: `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-1.md`
- Phase 2 evidence: `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-2.md`
- Workspace manifests: `Cargo.toml`, `crates/rafiq-core/Cargo.toml`, `src-tauri/Cargo.toml`
- Target-dir pin: `.cargo/config.toml`

## Deviations

| File | Reason |
| --- | --- |
| `src-tauri/src/scheduler/mod.rs` (outside Touches) | The scheduler stays in the app, but it imported `crate::prayer::…`. Four references were rewritten to `rafiq_core::prayer::…`; nothing else changed. |
| `.cargo/config.toml` (new, outside Touches) | `[build] target-dir = "src-tauri/target"` keeps the existing warm target directory, the CI `rust-cache` path (`src-tauri -> target`) and the AC-2 size metric (`src-tauri/target`) valid after the workspace split. Without it the workspace root would create a new `target/` and orphan the cached 10.5 GiB. |
| `src-tauri/Cargo.lock` → `Cargo.lock` (move, outside Touches) | A workspace root requires the lockfile at the root. Git records it as a 99 % rename; dependency versions are unchanged. |

No other file outside Touches was modified. `package.json`, CI workflows,
product docs, Conductor state files and `src-tauri/target` were not touched.

## Notes

- `src-tauri/src/lib.rs` keeps `run()`, plugin registration, `setup`, the
  close-to-tray window handler and the full 34-command `tauri::generate_handler!`
  list. It only lost the nine moved `pub mod` lines and gained
  `pub use rafiq_core::storage;` so the untouched integration test
  (`rafiq_lib::storage::…`) keeps compiling without editing a file outside
  Touches.
- `commands.rs` remains the adapter layer. Its diff is exclusively
  `crate::…` → `rafiq_core::…` path rewrites and the rustfmt re-wrapping those
  longer paths forced; no handler logic, command name, argument or return type
  changed. The inline `#[cfg(test)] mod tests` stayed in the app and still drives
  the `*_impl` functions.
- `crate::scheduler` and `crate::tray` deliberately stayed app-local; the core
  crate contains no OS glue.
- Intermediate commits are only fully buildable from `5480bef` onward: the
  skeleton commit declares modules that arrive in the move commit, and the move
  commit leaves the app's old `pub mod` declarations until the import commit.
  Each commit is task-scoped and the phase head is green.
- First `cargo test -p rafiq-core` after the split took ~1 m 17 s to compile the
  core dependency set (feature unification changed once); subsequent runs are
  incremental.
- Pre-existing, unrelated: Biome reports one `noUnusedFunctionParameters`
  warning in `e2e/recitation.spec.ts:285` (warning only, exit 0); not touched.

## Primary verification

The primary independently re-ran the dependency proof and the phase gate on
2026-12-01:

| Check | Command | Exit | Result |
| --- | --- | --- | --- |
| Core graph | `cargo tree -p rafiq-core --depth 1` | 0 | Only `adhaan`, `chrono`, `icu_calendar`, `jiff`, `reqwest`, `rusqlite`, `serde`, `serde_json`; no Tauri/plugin/app crate. |
| Core Tauri proof | `cargo tree -p rafiq-core --invert tauri` | 101 | `package ID specification 'tauri' did not match any packages` — expected absence proof. |
| Core test | `Measure-Command { cargo test -p rafiq-core }` | 0 | `2.68 s` warm. `cargo test -p rafiq-core -- --list` reports **167 tests**. |
| Core check | `Measure-Command { cargo check -p rafiq-core }` | 0 | `1.50 s` warm. |
| Integration tests | `cargo test -p rafiq --test storage` | 0 | 6 passed, 0 failed. |
| Full gate | `pnpm verify` | 0 | Biome 139 files (one pre-existing warning), tsc clean, Vitest 29 files / 259 tests, rustfmt, Clippy `-D warnings`, app 78 unit + 6 integration tests. |
| Worktree | `git diff --check` / `git status --porcelain` | 0 | Clean before this evidence append. |

The primary accepts the documented out-of-Touches deviations:
`.cargo/config.toml` (preserves `src-tauri/target` and the size metric),
`src-tauri/src/scheduler/mod.rs` (four import rewrites), and the lockfile move to
the workspace root. No dependency versions, command names, schema, or product
behavior changed. Phase 3 is verified.
