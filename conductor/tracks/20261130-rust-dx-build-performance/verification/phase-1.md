# Phase 1 Evidence — Baseline and Guardrails

- **Track:** 20261130-rust-dx-build-performance (Rust DX & Build Performance)
- **Phase:** 1 — Baseline and Guardrails
- **Date:** 2026-11-30 (baseline captured 2026-11-30T22:19:17+11:00; phase-gate `pnpm verify` re-run started 22:32:25)
- **Branch:** `refactor/20261130-rust-dx-build-performance`
- **Base commit:** `83aa51d0d6de78ca1ccd02c1b6f11cb87846e4b7` (`main`)
- **Head commit:** `e4d4201199bb76adfb703e26a900f9c9edb7c2e6` (phase base; no code commits added in this phase)
- **Result:** **verified**

Phase 1 records a reproducible pre-change baseline of target size and Rust/frontend
timings, and locks in behavior-protecting guardrails before any build-graph change.
No product or build code was modified; the only repository commits in the phase
range are Conductor state commits.

## P1.T1 — Environment and repository baseline

| Field | Value |
| --- | --- |
| Date captured | 2026-11-30T22:19:17+11:00 |
| OS | Microsoft Windows 11 Home Single Language |
| CPU | 12th Gen Intel(R) Core(TM) i9-12900HK |
| Memory | 31.7 GiB |
| Node | v24.22.2 |
| pnpm | 11.21.0 |
| rustc | 1.92.0 (ded5c06cf 2025-12-08) |
| cargo | 1.92.0 (344c4567c 2025-10-21) |
| Branch | `refactor/20261130-rust-dx-build-performance` |
| Base (`main`) | `83aa51d0d6de78ca1ccd02c1b6f11cb87846e4b7` |
| Phase base / head | `e4d4201199bb76adfb703e26a900f9c9edb7c2e6` |

## P1.T2 — Target size and artifact breakdown

Two distinct figures must not be confused:

1. **Original cached `src-tauri/target` = 46,814.9 MiB (~45.7 GiB).** This is the
   baseline disk-usage metric and the value later phases must drive at or below
   the 20 GiB success metric. Breakdown:
   - `debug`: 33,811.2 MiB
   - `llvm-cov-target`: 8,831.2 MiB
   - `release`: 4,125.2 MiB
   - `tarpaulin`: 47.2 MiB

2. **Post-`cargo clean` rebuild = 5,108.1 MiB.** The primary ran `cargo clean`
   once (removed 58,402 files / 45.7 GiB) to obtain a cold measurement; the
   subsequent cold `cargo test` rebuilt a 5,108.1 MiB target. **This is a clean
   rebuild, not a reduction in committed product size and not the baseline disk
   metric.** It is recorded only to document the reproducible clean/rebuild
   sequence. `cargo clean` was not repeated in this phase.

## P1.T3 — Cold/warm check, test, and full verify timings

| Scenario | Command | Duration | Exit | Evidence |
| --- | --- | --- | --- | --- |
| Cold build | `cargo test --manifest-path src-tauri/Cargo.toml` (after `cargo clean`) | 384.34 s | 0 | `.conductor/evidence/baseline-cold-test.log` |
| Warm test | `cargo test --manifest-path src-tauri/Cargo.toml` | 22.14 s | 0 | `.conductor/evidence/baseline-warm-test.log` |
| Warm check | `cargo check --manifest-path src-tauri/Cargo.toml` | 117.23 s | 0 | `.conductor/evidence/baseline-warm-check.log` |
| Warm full gate | `pnpm verify` | 65.19 s | 0 | `.conductor/evidence/baseline-verify.log` |

These are the comparison baselines for later phases (core check/test loop ≥50%
faster; full `pnpm verify` ≤ 8 minutes).

## Commands (phase-gate re-run)

The phase gate was run exactly as briefed: `pnpm verify`. It chains the layers
below; all steps exited 0. The current run re-confirmed behavior at the phase
base after the cold rebuild.

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static | `pnpm check` (`biome check .`) | 0 | 139 files checked; 1 pre-existing `noUnusedFunctionParameters` warning in `e2e/recitation.spec.ts:285` (FIXABLE, no fixes applied — warning only) |
| static | `pnpm exec tsc --noEmit` | 0 | Typecheck clean |
| unit | `pnpm test` (`vitest run`) | 0 | 29 files, 259 tests passed (run at 22:32:25, 13.54 s) |
| static | `cargo fmt --manifest-path src-tauri/Cargo.toml --check` | 0 | Formatting clean |
| static | `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets --all-features -- -D warnings` | 0 | No warnings |
| unit | `cargo test --manifest-path src-tauri/Cargo.toml` | 0 | 245 lib + 0 main + 6 integration = 251 passed, 0 failed |
| **gate** | **`pnpm verify`** | **0** | Full chain passed; phase gate satisfied |

## P1.T4 — Guardrails

- **No dependency upgrades / lockfile changes.** `git diff --stat
  83aa51d0d6de78ca1ccd02c1b6f11cb87846e4b7 e4d4201199bb76adfb703e26a900f9c9edb7c2e6`
  shows only 5 Conductor state files (`conductor/tracks.md`,
  `.../index.md`, `.../metadata.json`, `.../plan.md`, `.../spec.md`). No
  `Cargo.toml`, `Cargo.lock`, `package.json`, or `pnpm-lock.yaml` changes.
  This phase introduced zero code or dependency changes; all future lockfile
  changes must be traceable to a specific track task.
- **Test counts preserved (baseline):** Rust 245 unit + 6 integration = **251
  passed, 0 failed**; frontend **29 files / 259 tests passed**. No tests were
  deleted or skipped to reach a target. Later phases must not reduce these
  counts (AC-7, NFR-4).

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Baseline measurements recorded with machine, toolchain, and exact commands | P1.T1 table + P1.T2/P1.T3 tables + 4 baseline log files | verified |
| NFR-6 | No unnecessary dependency upgrades; lockfile changes traceable | `git diff --stat base..head` — only Conductor state files | verified |
| NFR-8 | Every phase writes evidence with before/after measurements | This file; before values recorded, after values deferred to phases 2/7 | verified |
| AC-7 (baseline ref) | Full Rust test suite passes; test count recorded (not reduced) | `pnpm verify` — 251 Rust tests passed | verified (baseline; final parity in Phase 4) |
| AC-8 (baseline ref) | `pnpm verify` remains the single phase gate and passes | `pnpm verify` exit 0 | verified (baseline; re-asserted each phase) |

## Evidence paths

- `.conductor/evidence/baseline-verify.log`
- `.conductor/evidence/baseline-cold-test.log`
- `.conductor/evidence/baseline-warm-test.log`
- `.conductor/evidence/baseline-warm-check.log`
- This report: `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-1.md`

## Deviations

None. All work stayed within the single touched file (the evidence report). No
`cargo clean` was repeated; no product, build, or dependency files were changed.

## Notes

- The 1 Biome warning in `e2e/recitation.spec.ts:285` is pre-existing (present
  in `baseline-verify.log`); it is a non-blocking lint warning and was left
  untouched to avoid scope creep outside this phase.
- Baseline timing figures are taken verbatim from the primary's captured values
  and logs as instructed; the phase-gate `pnpm verify` re-run exists to confirm
  current behavior, not to replace those recorded baselines.
- The disk metric to beat is the original cached 46,814.9 MiB target, not the
  5,108.1 MiB clean rebuild (which is a fresh rebuild, not a product-size
  reduction).
- Product behavior, command names, schema, and data paths were unchanged.

## Primary verification

- **Verified by:** conductor-implement primary
- **Date:** 2026-11-30T22:34:12+11:00
- **Command:** `pnpm verify`
- **Exit code:** 0
- **Result:** pass
- **Evidence:** Biome checked 139 files with one pre-existing warning; `tsc --noEmit` passed; Vitest passed 29 files / 259 tests; rustfmt and Clippy (`-D warnings`) passed; Cargo tests passed 245 unit + 6 integration = 251 tests.
- **Working tree:** clean after the subagent commit; the only phase diff was this evidence file.
