# Rust DX & Build Performance — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Reduce Rafiq’s Rust developer-experience cost without changing product behavior.
The track lowers disk usage, shortens the domain test loop, keeps full
verification trustworthy, and removes CI’s duplicate Rust compile by changing
the Cargo build graph, verification workflow, and coverage execution.

## Problem / Motivation

The current single Tauri crate compiles the app shell for every Rust test, so
domain work pays for Tauri, WebView2, plugins, and command registration.
`src-tauri/target` is approximately 45.7 GiB, including roughly 33.0 GiB of
debug artifacts, 8.6 GiB of coverage artifacts, two ~1,025 MiB
`rafiq_lib.lib` files, and 4.0 GiB of release artifacts. `pnpm verify` couples
frontend-only work to the full Rust gate. CI runs `cargo test` and then
`tarpaulin`, compiling the app twice. The result is slower feedback, higher CI
cost, and a growing risk that developers avoid running Rust tests locally.

## Goals & Success Metrics

- **Goal:** Make the common Rust loop and full gate cheaper without changing
  user-visible behavior.
- **Metric:** `src-tauri/target` is at or below 20 GiB after the documented
  clean/rebuild sequence.
- **Metric:** The core check/test loop is at least 50% faster than the recorded
  baseline.
- **Metric:** Full `pnpm verify` completes in 8 minutes or less.
- **Metric:** `cargo tree -p rafiq-core` contains no Tauri dependency.
- **Metric:** All existing Rust, frontend, and E2E tests continue to pass.

## Scope

### In Scope

- Cargo `dev` and `test` profiles with reduced debuginfo.
- Desktop-minimal crate types; remove `staticlib` and `cdylib` when both
  `cargo build` and `pnpm tauri build` pass.
- A Tauri-free `rafiq-core` workspace crate containing `city`, `daily`, `hijri`,
  `hijri_events`, `log`, `prayer`, `quran`, `recitation`, and `storage`.
- Fast UI, fast Rust, and full verification scripts, with `pnpm verify` retained
  as the phase gate.
- CI consolidation to one coverage compile per pull request, with
  non-incremental and reduced-debug settings.
- Developer documentation for the core boundary, fast/full commands, and
  artifact cleanup.
- Before/after measurements recorded as phase evidence.

### Out of Scope

- Framework migration to Electron, Rune, or another UI stack.
- Product behavior, UI, command names, database schema, or data-path changes.
- The roadmap’s `split-tauri-commands` refactor; command wrappers remain in the
  app crate and are not reorganized by family.
- The roadmap’s `ci-hardening` work; no native smoke test, audit expansion, or
  new release gate.
- Release signing, updater, installer, or mobile support.
- Unrelated dependency upgrades or formatting churn.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Record a repeatable baseline of target size, cold/warm Rust check time, Rust test time, and full `pnpm verify` time before making changes. | must |
| FR-2 | Add `debug = 1` for the `dev` and `test` profiles while preserving line-number backtraces and local incremental compilation. | must |
| FR-3 | Use the minimal desktop crate-type set; verify `cargo build` and `pnpm tauri build`, and document the fallback if rlib-only fails. | must |
| FR-4 | Create a `rafiq-core` crate with no Tauri dependency and move all Tauri-free modules into it; the app crate depends on core. | must |
| FR-5 | Split verification into fast UI, fast Rust, and full `verify`; `pnpm verify` remains the Conductor phase gate. | must |
| FR-6 | Replace CI’s `cargo test` plus `tarpaulin` double compile with one coverage run per pull request, preserving the coverage gate. | must |
| FR-7 | Tune CI for non-incremental, reduced-debug builds and avoid cache configurations that cannot fit the target size. | must |
| FR-8 | Update `tech-stack.md`, `workflow.md`, `README.md`, and `CHANGELOG.md` with the new commands, core boundary, and cleanup guidance. | should |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | `src-tauri/target` must be at or below 20 GiB after the documented rebuild sequence. |
| NFR-2 | The core check/test loop must be at least 50% faster than the recorded baseline. |
| NFR-3 | `rafiq-core` must not depend on `tauri`, any `tauri-plugin-*`, or app-specific OS glue. |
| NFR-4 | All existing Rust, frontend, and E2E tests must continue to pass; no tests or coverage may be deleted to hit targets. |
| NFR-5 | Windows local builds and Ubuntu CI must both pass; desktop packaging must still work. |
| NFR-6 | No unnecessary dependency upgrades; lockfile changes must be traceable to this track. |
| NFR-7 | SQLite schema, database location, command names, and user-visible behavior remain unchanged. |
| NFR-8 | Every phase writes evidence with before/after measurements where applicable. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Baseline measurements are recorded with machine, toolchain, and exact commands. | FR-1 |
| AC-2 | `src-tauri/target` is at or below 20 GiB after the documented clean/rebuild sequence. | FR-2, FR-3 |
| AC-3 | The core check/test loop is at least 50% faster than baseline. | FR-4 |
| AC-4 | Full `pnpm verify` completes in 8 minutes or less. | FR-5, FR-7 |
| AC-5 | `cargo build` and `pnpm tauri build` succeed with the new crate-type configuration. | FR-3 |
| AC-6 | `cargo tree -p rafiq-core` shows no Tauri dependency. | FR-4 |
| AC-7 | The full Rust test suite passes and the test count is not reduced. | FR-4, NFR-4 |
| AC-8 | `pnpm verify` remains the single phase gate and passes. | FR-5 |
| AC-9 | CI performs one coverage compile per pull request and still enforces coverage. | FR-6, FR-7 |
| AC-10 | Existing frontend and E2E tests pass unchanged. | NFR-7 |
| AC-11 | Developer documentation describes the new loop, core boundary, and cleanup commands. | FR-8 |
| AC-12 | No command names, schema, data paths, or product behavior changed. | NFR-7 |

## Edge Cases

- `cargo build` or `pnpm tauri build` fails with rlib-only: restore `cdylib`,
  keep `staticlib` removed, document the constraint, and retain the remaining
  artifact savings.
- A module cannot move to `rafiq-core` without a Tauri type: keep the OS glue in
  the app and move only the pure logic; do not add Tauri to the core crate.
- Bundled assets referenced by `include_str!` move or resolve differently:
  preserve the existing asset bytes and packaged paths, and verify a clean build.
- Feature unification changes after the workspace split: use `resolver = "2"`,
  run the full feature set, and document any required feature declaration.
- CI cache cannot hold the full target: cache dependencies or use a narrower
  key; a cache miss must not fail the job.
- Coverage tooling is unavailable: use one equivalent single-compile coverage
  command, not a return to test-plus-coverage double compilation.
- Tests that depend on temporary app-data directories or Tauri test isolation
  must still pass after the core extraction.
- The release build uses `tauri.release.json` and updater artifacts: ensure the
  crate-type and profile changes do not break packaging.
- Mobile remains a non-goal; do not preserve mobile-only artifacts solely for
  hypothetical future use.

## Dependencies

- **Tracks:** none.
- **Coordination:** This track must not absorb the roadmap’s
  `split-tauri-commands` or `ci-hardening` work. It changes build boundaries and
  developer workflow only.
- **External:** none.

## Open Questions & Assumptions

- **Assumption:** Desktop-only remains the product scope; mobile is a V1
  non-goal.
- **Assumption:** `tauri build` may support an rlib-only library. If not, keep
  `cdylib` and document why; removing `staticlib` still applies.
- **Assumption:** “Core loop” means `cargo test -p rafiq-core` and
  `cargo check -p rafiq-core` after extraction, compared with the recorded
  full-crate baseline. Full `cargo test` is also recorded.
- **Assumption:** Coverage runs once per pull request through `cargo llvm-cov`
  or an equivalent single-compile command, with the existing 80% new-code
  intent preserved.
- **Assumption:** A local `pnpm tauri build` smoke test is sufficient for
  packaging; signed release workflows are not run within this track.

## References

- `src-tauri/Cargo.toml`
- `package.json`
- `.github/workflows/ci.yml`
- `conductor/workflow.md`
- `conductor/tech-stack.md`
- `src-tauri/src/lib.rs`
- `src-tauri/src/commands.rs`
- `conductor/tracks/20261130-rust-dx-build-performance/verification/`
