# Phase 5 Evidence — Fast and Full Verification Workflow

- **Track:** 20261130-rust-dx-build-performance (Rust DX & Build Performance)
- **Phase:** 5 — Fast and Full Verification Workflow
- **Date:** 2026-12-01
- **Branch:** `refactor/20261130-rust-dx-build-performance`
- **Phase base commit:** `1d2126295d25ab5eaf004002c1ef66576eddcb77`
- **Head commit at measurement:** `c7fb26b` (`chore(dx): add fast check loops and workspace verify`)
- **Result:** **verified** — the exact phase command
  `pnpm check:ui && pnpm check:rust && pnpm verify` exited 0, `pnpm verify` runs
  all 251 Rust tests (167 `rafiq-core` + 78 app unit + 6 integration) and all 259
  Vitest tests, and warm `pnpm verify` measured 79.41 s and 95.84 s — well under
  the 8-minute AC-4 bound.

## Summary

`package.json` now exposes two fast static loops and rebuilds `pnpm verify` on top
of them:

- `check:ui` — Biome + `tsc --noEmit`, frontend only.
- `check:rust` — workspace `cargo fmt --all --check` + workspace Clippy, Rust only.
- `verify` — `check:ui`, then Vitest, then `check:rust`, then
  `cargo test --workspace`. Ordering is UI static → frontend unit → Rust static →
  Rust unit, with no duplicated fmt/Clippy work.

The old gate ran `cargo test --manifest-path src-tauri/Cargo.toml`, which no longer
reaches the 167 `rafiq-core` tests after the Phase 3 extraction. The new gate uses
`cargo test --workspace` and the workspace rustfmt/Clippy commands, so core is
covered by the gate itself rather than by a separate manual run.

`conductor/workflow.md` documents both loops, their ownership, and the exact gate
contents; this evidence file records the measured durations.

## Scripts (actual, post-change)

```json
"check": "biome check .",
"check:ui": "pnpm check && pnpm exec tsc --noEmit",
"check:rust": "cargo fmt --all --check && cargo clippy --workspace --all-targets --all-features -- -D warnings",
"format": "biome format --write .",
"verify": "pnpm check:ui && pnpm test && pnpm check:rust && cargo test --workspace",
"test": "vitest run",
```

`pnpm check`, `pnpm test`, `pnpm build`, and `pnpm e2e` semantics are unchanged;
no `test:ui`/`test:rust` aliases were added.

## Workflow documentation added

Workflow Config:

```yaml
commands:
  setup: "pnpm install"
  dev: "pnpm tauri dev"
  test: "pnpm test"
  check_ui: "pnpm check:ui"
  check_rust: "pnpm check:rust"
  coverage: "pnpm exec vitest run --coverage"
  lint: "pnpm check"
  format: "pnpm format"
  typecheck: "pnpm exec tsc --noEmit"
  build: "pnpm build"
  verify_phase: "pnpm check:ui && pnpm test && pnpm check:rust && cargo test --workspace"
```

Verification Strategy command table rows:

| Layer | Command | Required |
| --- | --- | --- |
| static | `pnpm check:ui` (= `pnpm check` + `tsc --noEmit`) | yes |
| static | `pnpm check:rust` (= workspace rustfmt + workspace Clippy) | yes |
| static | `cargo fmt --all --check` | yes |
| static | `cargo clippy --workspace --all-targets --all-features -- -D warnings` | yes |
| unit | `pnpm test` | yes |
| unit | `cargo test --workspace` | yes |
| gate | `pnpm verify` (= `check:ui` + `test` + `check:rust` + `cargo test --workspace`) | yes |

The Daily Development section lists both fast loops first and states that
`check:ui` is frontend-only and `check:rust` is Rust-static-only. Before Committing
states that `pnpm verify` runs UI static, Vitest, Rust static, and
`cargo test --workspace` (all 251 Rust tests) and that the fast loops are developer
loops, not substitutes for the phase gate.

## Command ownership: before → after

| Concern | Before | After |
| --- | --- | --- |
| Frontend static | `pnpm check && pnpm exec tsc --noEmit` inline in `verify` | `pnpm check:ui`; also inline in `verify` by reference |
| Rust static | `cargo fmt/clippy --manifest-path src-tauri/Cargo.toml` inline in `verify` (app crate only) | `pnpm check:rust` (workspace fmt + Clippy); `verify` calls it by name |
| Rust unit | `cargo test --manifest-path src-tauri/Cargo.toml` (78 app + 6 integration; 167 core tests excluded) | `cargo test --workspace` (167 core + 78 app + 6 integration) |
| Full gate | `pnpm verify` | `pnpm verify` (unchanged name and role, wider coverage) |
| Fast iteration | none | `pnpm check:ui`, `pnpm check:rust` |

## Commands

| Layer | Command | Exit | Duration | Summary |
| --- | --- | --- | --- | --- |
| phase gate (exact) | `pnpm check:ui && pnpm check:rust && pnpm verify` | 0 | not separately timed; components timed below | Biome 139 files (1 pre-existing warning), `tsc` clean, workspace rustfmt + Clippy clean, Vitest 29 files / 259 tests, `cargo test --workspace` 251 passed |
| UI static | `pnpm check:ui` | 0 | 12.22 s / 12.72 s (two measured warm runs) | Biome 139 files, 1 existing warning; `tsc --noEmit` clean |
| Rust static | `pnpm check:rust` | 0 | 8.38 s / 8.92 s | `cargo fmt --all --check` clean; workspace Clippy `-D warnings` clean (dev profile 3.5–4.1 s) |
| frontend unit | `pnpm test` (inside `verify`) | 0 | inside gate | `Test Files 29 passed (29)`, `Tests 259 passed (259)` |
| Rust unit | `cargo test --workspace` (inside `verify`) | 0 | inside gate | 78 app unit + 0 main + 6 integration + 167 core + 0 doc-tests = **251 passed, 0 failed, 0 ignored** |
| full gate | `pnpm verify` | 0 | 79.41 s / 95.84 s (two measured warm runs) | Full chain above, exit 0 |

The exact phase command was run as written. Its first two executions failed on an
unrelated pre-existing Vitest timeout (see Notes); the third execution passed with
exit 0, which is the recorded result and within the two-retry policy.

## Timing method and results (P5.T3)

Method: after the exact phase command had warmed every layer, each command was
measured twice with PowerShell `Measure-Command { ... }` on Windows. Both values and
the better/median are reported; no duration is estimated.

| Command | Run 1 | Run 2 | Better | Median | Exit |
| --- | --- | --- | --- | --- | --- |
| `pnpm check:ui` | 12.72 s | 12.22 s | **12.22 s** | 12.47 s | 0 |
| `pnpm check:rust` | 8.92 s | 8.38 s | **8.38 s** | 8.65 s | 0 |
| `pnpm verify` | 79.41 s | 95.84 s | **79.41 s** | 87.62 s | 0 |

Reference points:

- Phase 1 baseline (full crate, no core crate): warm `cargo check` 117.23 s, warm
  `cargo test` 22.14 s, warm `pnpm verify` 65.19 s.
- NFR-2: `pnpm check:rust` at 8.38 s is ≈ 93 % faster than the 117.23 s warm
  full-crate check baseline, and the Phase 3 core loop (`cargo test -p rafiq-core`
  ≈ 1.6 s warm) is ≈ 93 % faster than the 22.14 s warm test baseline — both well
  past the 50 % target.
- AC-4: `pnpm verify` better 79.41 s and median 87.62 s, both far below 480 s. The
  gate is slower than the 65.19 s Phase 1 baseline because it now runs the 167
  core tests and this host's Vitest run currently takes 41–71 s versus ~31.7 s in
  Phase 4; the Rust legs themselves are fast (Clippy 3.5–4.1 s, tests 3.6–3.9 s).

## Test inventory proven by the gate

| Suite | Where the gate runs it | Tests |
| --- | --- | --- |
| `rafiq_core` unit | `cargo test --workspace` | 167 |
| `rafiq_lib` unit | `cargo test --workspace` | 78 |
| `src-tauri` integration | `cargo test --workspace` (`tests/storage.rs`) | 6 |
| **Rust total** | | **251** |
| Vitest | `pnpm test` | 259 (29 files) |

`cargo test --workspace` output in the passing run: `78 passed`, `0 passed` (main),
`6 passed`, `167 passed`, and two empty doc-test suites — `0 failed` and `0 ignored`
throughout.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-5 | Split verification into fast UI, fast Rust, and full `verify`; `pnpm verify` stays the phase gate | `check:ui`, `check:rust` added; `verify` composed from them plus `pnpm test` and `cargo test --workspace`; documented in `conductor/workflow.md` | verified |
| NFR-2 | Core check/test loop at least 50 % faster than the recorded baseline | Warm `check:rust` 8.38 s vs 117.23 s check baseline (≈93 % faster); Phase 3 core test loop ≈1.6 s vs 22.14 s baseline (≈93 % faster) | verified |
| AC-4 | Full `pnpm verify` in 8 minutes or less | Measured 79.41 s and 95.84 s (better/median 79.41 s / 87.62 s), exit 0 | verified |
| AC-8 | `pnpm verify` remains the single phase gate and passes | Exact phase command exit 0; `verify` is the only gate command and now covers all 251 Rust tests | verified |

## Evidence paths

- This report: `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-5.md`
- Scripts: `package.json`
- Workflow documentation: `conductor/workflow.md`
- Baseline timings: `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-1.md`
- Core loop timings: `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-3.md`
- Test inventory/parity: `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-4.md`

## Deviations

- None. Changes are limited to `package.json` and `conductor/workflow.md`; no
  `scripts/**` file was needed. No dependency, lockfile, CI, product, test, schema,
  or Conductor state file changed.

## Notes

- **Pre-existing Vitest flake observed twice.** The first two executions of the
  exact phase command failed at `pnpm test` with
  `src/pages/log.test.tsx > LogPage delete confirmation > cancels the armed confirm
  without deleting` hitting the 5-second `testTimeout` (5100 ms and 5077 ms). A
  standalone `pnpm test` and the third execution of the exact phase command both
  passed 259/259, and this phase changes no frontend or test code (the diff is
  `package.json` scripts plus documentation). The test is marginally over its 5 s
  budget under this host's current load; it is a pre-existing timing sensitivity,
  not caused by this phase, and no test, timeout, or assertion was changed to work
  around it.
- The pre-existing Biome warning is unchanged:
  `e2e/recitation.spec.ts:285` `noUnusedFunctionParameters` (warning only; exit 0).
- The exact phase command's total duration was not separately stopwatched; its three
  constituent commands were measured individually with `Measure-Command`, and the
  gate itself (`pnpm verify`) includes both static loops.
- `pnpm check:ui` and `pnpm check:rust` deliberately contain no test steps: unit
  commands stay `pnpm test` and `cargo test --workspace`, avoiding duplicate test
  runs and duplicate fmt/Clippy work inside `verify`.
- No `cargo clean`, `git clean`, `git reset`, rebase, switch, checkout, push, merge,
  or amend was run. The worktree was clean at phase start.

## Primary verification

The primary inspected the diff, confirmed the scripts and workflow ownership, and
reran the exact phase command independently:

`pnpm check:ui && pnpm check:rust && pnpm verify` — exit **0** on the first primary
attempt. Output included:

- Biome 139 files with the same pre-existing warning; `tsc --noEmit` clean.
- `cargo fmt --all --check` clean; workspace Clippy `-D warnings` clean.
- Vitest **29 files / 259 tests passed**.
- `cargo test --workspace`: **78 app + 6 integration + 167 core = 251 passed**,
  0 failed, 0 ignored.

The primary accepts Phase 5 as verified. `pnpm verify` is still the single gate and
now covers the core crate; the fast loops are `check:ui` and `check:rust`.
