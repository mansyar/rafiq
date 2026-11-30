# Phase 2 Evidence — Cargo Artifact Diet

- **Track:** 20261130-rust-dx-build-performance (Rust DX & Build Performance)
- **Phase:** 2 — Cargo Artifact Diet
- **Date:** 2026-12-01
- **Branch:** `refactor/20261130-rust-dx-build-performance`
- **Phase base commit:** `0c69993cb9b2e2d6ba441c99a7f73e82b169bd97`
- **Phase commits:** `fbcbc6c`, `ff4d96d`, `35fd8e3`
- **Result:** **verified** (desktop packaging proven; updater signing is out of scope and unavailable locally without the encrypted-key password)

Phase 2 applies reduced-debug dev/test profiles and removes desktop-unneeded
crate types from the Tauri library. The Rust build and desktop packaging both
succeed with an rlib-only library. The existing `src-tauri/target` is **10,786.5
MiB**, below the 20 GiB success threshold.

## Commits in this phase

| SHA | Task | Change |
| --- | --- | --- |
| `fbcbc6c` | P2.T1 | `build(cargo): add reduced-debug dev and test profiles` — added `[profile.dev]` and `[profile.test]` with `debug = 1`. |
| `ff4d96d` | P2.T2 | `build(cargo): use rlib-only crate type for desktop builds` — changed `[lib] crate-type` from `["staticlib", "cdylib", "rlib"]` to `["rlib"]`. |
| `35fd8e3` | Evidence | `docs(conductor): record Phase 2 evidence (blocked on tauri build)` — initial evidence; superseded by this report. |

## P2.T1 — Reduced-debug dev and test profiles

Exact values written to `src-tauri/Cargo.toml`:

```toml
[profile.dev]
debug = 1

[profile.test]
debug = 1
```

- `debug = 1` emits line tables only, preserving **line-number backtraces**
  (FR-2) while shrinking debug artifacts (NFR-1).
- No `incremental` key was set, so **local incremental compilation remains at
  its default (on)** for dev and test.
- `[profile.release]` was **not touched**; release behavior is unchanged.

## P2.T2 / P2.T3 — Crate-type reduction and desktop proof

- Start state: `crate-type = ["staticlib", "cdylib", "rlib"]`.
- Applied state: `crate-type = ["rlib"]` (lib name `rafiq_lib` unchanged).
- `src-tauri/src/main.rs` is a binary that calls `rafiq_lib::run()`, so it links
  the library as an rlib.
- `cargo build --manifest-path src-tauri/Cargo.toml` exited 0.
- `pnpm tauri build` compiled the release binary and produced both the MSI and
  NSIS installers. It then failed at the final updater-artifact signing step
  because the encrypted `~/.tauri/rafiq.key` password was unavailable in the
  non-interactive environment.
- Re-running packaging with the same build but updater artifacts disabled for
  the local proof exited 0 and produced both installers:

```text
pnpm tauri build --config .conductor/evidence/tauri-unsigned.json
```

The temporary override contains only `{"bundle":{"createUpdaterArtifacts":false}}`
and is ignored under `.conductor/`. No tracked Tauri configuration was changed.
Release signing and updater artifact creation are explicitly out of scope for
this track. rlib-only is therefore proven for the desktop binary and both
desktop installers.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| build | `cargo build --manifest-path src-tauri/Cargo.toml` | 0 | rlib-only library + binary built successfully. |
| gate | `pnpm verify` | 0 | Biome 139 files (one pre-existing warning), tsc clean, Vitest 29 files / 259 tests, rustfmt, Clippy `-D warnings`, Cargo 245 unit + 6 integration = 251 tests. |
| package | `pnpm tauri build` | 1 | Release binary, MSI (`9.4 MiB`), and NSIS (`7.1 MiB`) built; failed only at encrypted updater-key password prompt. |
| package proof | `pnpm tauri build --config .conductor/evidence/tauri-unsigned.json` | 0 | Release binary + MSI + NSIS produced with updater artifacts disabled. |
| size | PowerShell recursive file-length sum over `src-tauri/target` | 0 | **10,786.5 MiB**. |

## Target size

| Measurement | Value | Source |
| --- | --- | --- |
| Before — original cached `src-tauri/target` | 46,814.9 MiB (~45.7 GiB) | Phase 1 baseline |
| Before — post-`cargo clean` rebuild | 5,108.1 MiB | Phase 1 baseline |
| After — current `src-tauri/target` | **10,786.5 MiB (~10.5 GiB)** | Primary measurement after Phase 2 builds |
| After — `src-tauri/target/debug` | 9,000.1 MiB | Primary measurement |
| After — `src-tauri/target/release` | 1,786.4 MiB | Primary measurement |
| Latest MSI | 9.4 MiB | `src-tauri/target/release/bundle/msi/` |
| Latest NSIS installer | 7.1 MiB | `src-tauri/target/release/bundle/nsis/` |

The original 46,814.9 MiB cached target was already cleaned in Phase 1. The
current target is below the 20 GiB threshold (NFR-1 / AC-2).

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-2 | `debug = 1` for dev and test, line backtraces + incremental preserved | Exact TOML values; no `incremental` override; release untouched | verified |
| FR-3 / AC-5 | `cargo build` and desktop packaging succeed with new crate types | `cargo build` exit 0; `pnpm tauri build` produced exe/MSI/NSIS then failed only at out-of-scope updater signing; unsigned packaging proof exit 0 | verified with documented signing deviation |
| NFR-1 / AC-2 | `src-tauri/target` at or below 20 GiB after rebuild | 10,786.5 MiB | verified |
| NFR-5 | Windows local build and desktop packaging pass | Windows release build, MSI, and NSIS produced | verified |

## Evidence paths

- This report: `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-2.md`
- Phase 1 baseline: `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-1.md`
- Local unsigned packaging override: `.conductor/evidence/tauri-unsigned.json` (ignored)

## Deviations

- The exact `pnpm tauri build` command exits 1 **after** producing both
  installers because the local updater signing key is password-protected and no
  password is available to a non-interactive shell. Release signing/updater
  artifacts are out of scope. Desktop packaging was proven with the same build
  and both bundles using a temporary ignored override that disables only updater
  artifact creation.
- No files outside `Touches` were modified. The only tracked changes are
  `src-tauri/Cargo.toml` and this evidence file.

## Primary verification

- **Verified by:** conductor-implement primary
- **Date:** 2026-12-01
- **`pnpm verify`:** exit 0; 259 frontend tests and 251 Rust tests passed.
- **`pnpm tauri build`:** exit 1 after release build and both installers; failure
  is the out-of-scope encrypted updater-key password prompt.
- **Unsigned packaging proof:** exit 0; MSI and NSIS produced.
- **Target size:** 10,786.5 MiB, below 20 GiB.
- **Working tree:** clean except ignored `.conductor/` evidence.

## Notes

- rlib-only is retained; no cdylib fallback was needed.
- Product behavior, command names, schema, data paths, and the release profile
  were unchanged.
