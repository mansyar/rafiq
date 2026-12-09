# Phase 1 verification evidence — parallel verify lanes (attempt 2)

- Track: `20261210-parallel-verify-lanes`
- Branch: `chore/20261210-parallel-verify-lanes`
- Base (attempt 2): `ed400716bfed74395a49779da5a833d0c970181a`
- Date: 2026-12-10
- Status: **complete**

## Result summary

| Requirement | Status | Evidence |
| --- | --- | --- |
| FR-1: `pnpm verify` runs Lane A and Lane B concurrently | implemented | `scripts/verify.mjs` (`LANES`, `runVerify` via `Promise.all`); concurrency unit test |
| FR-2: within-lane stop at first failure; other lane settles; failures aggregated; non-zero exit on any failure; steps within a lane serial (Lane B `cargo` steps never overlap) | implemented | `runLane` awaits each step and breaks on failure; unit tests for within-lane stop, both-lane aggregation, signal/no-code failure, all-pass zero, Lane B non-overlap |
| FR-3: cross-platform spawning (Windows `pnpm` `.cmd` shim via shell, mirroring `scripts/native-smoke.mjs`) | implemented | `executeStep` spawns the command string with `shell: true`, `stdio: 'inherit'`, `cwd: ROOT`; exercised by repeated real Windows `pnpm verify` runs (exit 0) |
| FR-4: per-step timing lines + final summary; inherited stdio | implemented | `[verify] <step> ... ok (Xs)` lines and `[verify] summary: ...` in the parallel run log below; log-format unit test added in review-fix round |
| FR-5: `scripts/verify.test.mjs` injected-executor tests (gate-set parity, concurrency, Lane B serialization, stop, aggregation/exit codes), wired into `test:audit` | implemented | `node --test scripts/verify.test.mjs` and `pnpm test:audit` runs below |
| FR-6: `conductor/workflow.md` synced (`verify_phase: "pnpm verify"`, lane model, `test:packs` in phase gate) | implemented | docs commit below |

## Timing (warm, same machine)

| Run | Command | Exit code | Wall time |
| --- | --- | --- | --- |
| Serial baseline (final pre-change run) | `pnpm verify` (previous serial chain) | 0 | **120.27s** |
| Parallel lanes | `pnpm verify` (`node scripts/verify.mjs`) | 0 | **88.25s** (runner-internal summary: 10/10 steps in 80.21s) |

Improvement: 120.27s → 88.25s wall (~27% faster). Both runs were warm
(Cargo artifacts cached). For honesty, the full baseline attempt sequence
was:

1. Cold run under rustc 1.100.1 (full Rust recompile): exit 0, 419.19s —
   not comparable as a warm baseline.
2. Second run under machine load: exit 1, 265.11s — flaky Vitest
   `TestTimeoutError` (5000ms) in `quran-list.test.tsx` /
   `command-palette.test.tsx` and a Vitest worker-start timeout. Unrelated
   to this change (serial chain, pre-existing load flakiness).
3. Warm rerun: exit 0, 120.27s — recorded as the serial baseline above.

## Verification commands

| Command | Result | Output summary |
| --- | --- | --- |
| `rustc --version` / `cargo --version` | pass | rustc 1.100.1 / cargo 1.100.1 after `rustup default stable-x86_64-pc-windows-msvc` (see Notes) |
| `pnpm verify` (serial, pre-change, final warm run) | pass (exit 0) | All 10 gates passed incl. Vitest, Clippy `-D warnings`, `cargo test --workspace`; 120.27s |
| `node --test scripts/verify.test.mjs` | pass | 7/7 tests pass |
| `pnpm test:audit` | pass | 36/36 tests pass (29 existing + 7 new `verify.test.mjs` tests) |
| `pnpm exec biome check scripts/verify.mjs scripts/verify.test.mjs` | n/a | Scripts are Biome-ignored (same as other `scripts/*.mjs`); lefthook Biome check passed on `package.json` commit |
| `pnpm verify` (parallel lanes, timed) | pass (exit 0) | 10/10 steps ok in 88.25s wall; per-step lines interleaved across lanes (e.g. Lane B `cargo test --workspace ... ok (19.75s)` completed before Lane A `pnpm test ... ok (40.35s)`) |

## Files changed

- `scripts/verify.mjs` (new) — lane definitions, serial lane runner,
  concurrent `Promise.all` aggregation, shell spawning mirroring
  `scripts/native-smoke.mjs`.
- `scripts/verify.test.mjs` (new) — `node:test` coverage: lane definitions
  equal the previous serial gate set exactly, lanes concurrent (deferred
  gates), Lane B never overlaps, within-lane stop, both-lane failure
  aggregation, signal-with-no-code failure, all-pass exit 0.
- `package.json` — `verify` → `node scripts/verify.mjs`; `test:audit`
  appends `scripts/verify.test.mjs`.
- `conductor/workflow.md` — `verify_phase: "pnpm verify"`; Before Committing
  and Verification Strategy gate table updated to the lane model;
  `pnpm test:packs` added to the gate (previously omitted from
  `verify_phase`, now included via `pnpm verify`).

## Commits

- `79760914fcde2a524951c0e98274a8f2a895f259` feat(scripts): Add parallel-lane verify runner
- `9c59558e53b45947dca349e840aa6aec65bbf41b` test(scripts): Cover verify runner lanes and failure semantics
- `2c9f4efa88242872876d246286e7916f5a1c125d` chore(scripts): Run pnpm verify through the lane runner
- `bad30cadfe5abec66a7d0096b34067e0af152b5b` docs(conductor): Sync verify_phase to pnpm verify lanes
- (this evidence commit)

## Notes / deviations

- **Rust toolchain default (environment only, no repo change):** after
  `rustup update stable` (rustc 1.100.1), the rustup default toolchain was
  still pinned to the old named toolchain `1.92.0-x86_64-pc-windows-msvc`,
  so plain `rustc`/`cargo` resolved to 1.92.0 and attempt 1's baseline
  failed `check:rust` (`tauri-plugin-dialog@2.9.0` / `tauri-plugin-fs@2.8.0`
  require rustc 1.94). Fixed with
  `rustup default stable-x86_64-pc-windows-msvc`; no `rust-toolchain*` file
  exists in the repo and none was added. This completes the orchestrator's
  toolchain update intent; the MSRV failure was a compiler-version issue,
  not a repo defect.
- Baseline run 2 (above) failed only on Vitest timeouts under machine load;
  the warm rerun passed. No retry-chasing beyond that single rerun.
- No changes to `.github/workflows`, gate scripts, Cargo manifests,
  lefthook, spec, or plan. One machine only; no cross-machine claims.

## Primary verification (orchestrator, independent rerun)

- Date: 2026-12-10
- Command: `pnpm verify` (timed with a stopwatch, foreground)
- Result: **exit 0**, wall **105.39s**, runner summary `10/10 steps passed in 104.05s`
- Includes `pnpm test:audit` 36/36 (with the 7 new `verify.test.mjs` tests),
  Vitest 733/733, and `cargo test --workspace` — all passing in the rerun.
- Diff confinement re-checked by the orchestrator (`git diff --stat` vs phase
  base `ed40071`): only `scripts/verify.mjs`, `scripts/verify.test.mjs`,
  `package.json`, `conductor/workflow.md`, and this evidence file.
- Note: `phase_guard.py` flags `conductor/workflow.md` as a conductor-state
  touch, but it is an explicit planned `Touches` entry required by FR-6/AC-6,
  so it is accepted as planned scope, not a violation.
- Phase 1 accepted; task commits squashed to a single phase checkpoint.
