# Phase 2 Evidence — Cargo Artifact Diet

- **Track:** 20261130-rust-dx-build-performance (Rust DX & Build Performance)
- **Phase:** 2 — Cargo Artifact Diet
- **Date:** 2026-11-30
- **Branch:** `refactor/20261130-rust-dx-build-performance`
- **Phase base commit:** `0c69993cb9b2e2d6ba441c99a7f73e82b169bd97`
- **Head commit:** `ff4d96d` (rlib-only crate-type commit; see commits below)
- **Result:** **blocked**

Phase 2 applies reduced-debug dev/test profiles and removes desktop-unneeded
crate types from the Tauri library. The Rust build succeeds with an rlib-only
library. The configured phase gate `pnpm verify && pnpm tauri build` was
**denied by shell permissions** and could not be executed in this phase; the
primary must run it and return the result. Target-size measurement was likewise
denied by shell permissions.

## Commits in this phase

| SHA | Task | Change |
| --- | --- | --- |
| `fbcbc6c` | P2.T1 | `build(cargo): add reduced-debug dev and test profiles` — added `[profile.dev]` and `[profile.test]` with `debug = 1`. |
| `ff4d96d` | P2.T2 | `build(cargo): use rlib-only crate type for desktop builds` — changed `[lib] crate-type` from `["staticlib", "cdylib", "rlib"]` to `["rlib"]`. |

## P2.T1 — Reduced-debug dev and test profiles

Exact values written to `src-tauri/Cargo.toml`:

```toml
# Line tables only: backtraces keep line numbers while debug artifacts stay small.
# Incremental compilation stays at its default (on) for local dev/test loops.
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

## P2.T2 / P2.T3 — Crate-type reduction and rlib-only verification

- Start state: `crate-type = ["staticlib", "cdylib", "rlib"]`.
- Applied state: `crate-type = ["rlib"]` (lib name `rafiq_lib` unchanged).
- `src-tauri/src/main.rs` is a binary that calls `rafiq_lib::run()`, so the
  binary links the library as an rlib — rlib-only is structurally sufficient
  for the desktop binary build.
- `cargo build --manifest-path src-tauri/Cargo.toml` **exited 0** (fresh dev
  build, ~2m05s), proving rlib-only compiles cleanly.
- `pnpm tauri build` was **not runnable** (permission denied), so rlib-only is
  **not yet proven for desktop packaging**. No cdylib fallback was applied;
  the fallback decision is deferred to the primary after the gate is run.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| build | `cargo build --manifest-path src-tauri/Cargo.toml` | 0 | rlib-only library + binary built successfully in the dev profile (~2m05s). |
| gate | `pnpm verify && pnpm tauri build` | N/A — denied | `Permission denied: shell`. Exact command as briefed; not executed. Primary to run and hand back the result. |
| size | `du -sh src-tauri/target` | N/A — denied | `Permission denied: shell`. New target size could not be measured in this phase. |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-2 | `debug = 1` for dev and test, line backtraces + incremental preserved | P2.T1 exact TOML values | done |
| FR-3 / AC-5 | `cargo build` and `pnpm tauri build` succeed with new crate types | `cargo build` exit 0; `pnpm tauri build` denied | partial — blocked on packaging proof |
| NFR-1 / AC-2 | `src-tauri/target` at or below 20 GiB after rebuild | Size measurement denied; before values from Phase 1 only | blocked |
| NFR-5 | Windows local build and desktop packaging pass | `cargo build` passed locally; packaging gate denied | blocked |

## Target size

| Measurement | Value | Source |
| --- | --- | --- |
| Before — original cached `src-tauri/target` | 46,814.9 MiB (~45.7 GiB) | Phase 1 baseline (disk metric to beat) |
| Before — post-`cargo clean` rebuild | 5,108.1 MiB | Phase 1 baseline (clean rebuild, not the baseline metric) |
| After — post-change target | **Not measured** | `du -sh src-tauri/target` denied by shell permissions |

The original 46,814.9 MiB cached target was already cleaned before this phase
(Phase 1); the 5,108.1 MiB clean rebuild is not a product-size reduction and is
not the baseline metric. A post-change size must be captured once a permitted
measurement command is available.

## Evidence paths

- This report: `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-2.md`
- Phase 1 baseline (before values): `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-1.md`

## Deviations

None. All code changes stayed within `src-tauri/Cargo.toml`, which is in
`Touches`. No files outside `Touches` were modified.

## Notes / handoff to primary

1. **Gate blocked.** `pnpm verify && pnpm tauri build` returned
   `Permission denied: shell`. It was run exactly as briefed and was **not**
   retried, rephrased, or worked around. The primary must run it and return the
   outcome.
2. **Crate-type fallback not needed yet.** rlib-only is applied and `cargo
   build` passed. If the primary's `pnpm tauri build` fails with rlib-only, apply
   the spec fallback: set `crate-type = ["cdylib", "rlib"]` (restore `cdylib`,
   keep `staticlib` removed) and re-run the gate. If it passes, retain
   `["rlib"]`.
3. **Size measurement pending.** `du -sh src-tauri/target` was also denied. The
   primary should measure `src-tauri/target` after the successful build and
   compare against the 46,814.9 MiB baseline (AC-2 / NFR-1).
4. Product behavior, command names, schema, data paths, and the release profile
   were unchanged. The lib name `rafiq_lib` was not changed.
