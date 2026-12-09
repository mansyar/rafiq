# Phase 1 Verification — CI wall time: cut the macOS native-smoke job

- Track: `20261209-ci-walltime-macos-smoke`
- Phase: 1 — Profile, optimize, verify the macOS smoke job
- Date: 2026-12-09
- Branch: `chore/20261209-ci-walltime-macos-smoke` (not switched)
- Phase base commit: `6352f0469cd8f3b1a35c049ecabc66bcc618bc20`
- Code head at verification: `10a8bed` (`perf(smoke): record build and launch phase timings in macos smoke result`)
- Commits in phase: task commits `f3fe491` (CI cut), `10a8bed` (script
  instrumentation), `715ad5c` (this evidence file) — squashed by the primary
  agent into a single phase commit before first push (guard `can_squash: true`;
  originals were unpushed, so no history rewrite on any shared branch)
- Result: **verified** — local gates pass and AC-2/AC-3 measured on PR #47 (see "Post-change CI" below)

## Summary

The 16.1 min `native-smoke-macos` job was profiled from existing CI log timestamps
(no new CI runs were needed). 97% of the single 13.87 min build step is cargo
compile/link. Two changes were applied, both scoped to the smoke job:

1. `.github/workflows/ci.yml` (`native-smoke-macos` only): job-scoped Cargo
   profile env (`opt-level=1`, `codegen-units=256`, `lto=false`), sccache as
   `RUSTC_WRAPPER` with a run-scoped restore-key chain, and an `always()` stats
   step. The shipped release profile, `release.yml`, runner, triggers, both
   timeouts, the Swatinem rust-cache step and all other jobs are unchanged.
2. `scripts/native-smoke-macos.mjs`: `Date.now()` phase marks feeding
   `result.timings = { buildMs, launchToMigrationMs, sigtermMs, totalMs }` and
   `result.build.profileEnv`; two new log lines. All proof checks, the build
   command and `validateMacosResult` are unchanged. No test file edits were
   needed.

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| External input | none (primary agent's `gh run view` extraction) | — | Baseline phase split from CI run `48247254973`, job `148108816008`; failure cross-check from run `48250206457` |
| Static inspection | native `grep`/`read`/`glob` over `scripts/native-smoke-macos.mjs`, `scripts/native/macos.test.mjs`, `scripts/native-smoke.test.mjs`, `.github/workflows/ci.yml`, spec/plan/tech-stack/workflow | 0 | Located probe points; confirmed self-tests assert no `timings`/`build.profileEnv` shape; confirmed no `rust-toolchain*` pin file |
| Config | `python -c "import yaml; yaml.safe_load(open('.github/workflows/ci.yml', encoding='utf-8')); print('ci.yml YAML OK')"` | 0 | `ci.yml YAML OK` |
| Self-test | `pnpm test:native-smoke` | 0 | 89/89 pass; no test edits required |
| Verification (attempt 1) | `pnpm test:native-smoke && pnpm verify && python -c "import yaml; ..."` | 1 | Reached `pnpm check:rust`; blocked by local toolchain: `rustc 1.92.0` vs `tauri-plugin-dialog@2.9.0`/`tauri-plugin-fs@2.8.0` requiring 1.94. Pre-existing environment mismatch; no Rust file or lockfile touched by this phase. |
| Toolchain diagnosis | `rustc --version && rustup toolchain list`; `rustc +stable --version` | 0 | Default `1.92.0`; already-installed `stable` = `1.98.0`, matching CI's `dtolnay/rust-toolchain@stable` |
| Verification (final) | `pnpm test:native-smoke && pnpm verify && python -c "import yaml; yaml.safe_load(open('.github/workflows/ci.yml', encoding='utf-8')); print('ci.yml YAML OK')"` (run with `$env:RUSTUP_TOOLCHAIN = 'stable'` set in the shell process) | 0 | 89/89 native smoke tests, 614/614 Vitest, 7/7 pack, 29/29 audit, 21/21 diff-coverage, 13/13 schema-compat, `cargo fmt --check` + clippy, 194+6+303+1 Rust tests; `ci.yml YAML OK` |
| Scope check | `git status --short`; `git log --oneline --max-count=4` | 0 | Clean tree; only the two code commits plus this evidence file |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-1 (FR-1) | Evidence records the baseline phase split (build / bundle / launch-wait) for the 13.87 min step | Baseline phase-split table below, extracted from CI run `48247254973`; new `Timings …` log + `result.timings` for post-change attribution | done |
| AC-2 (FR-2) | Post-change CI run shows `native-smoke-macos` ≤ 8 min with before/after step timings | Cuts in `f3fe491`; measured on PR #47 run `48265529912` (below) | done (warm; cold caveat below) |
| AC-3 (FR-3) | Job green in track PR CI, same evidence artifact, still launches/migrates/SIGTERM-verifies, all 12 checks pass | Proof semantics unchanged; PR CI green on both attempts with artifact uploaded (below) | done |
| AC-4 (NFR-1..4) | Diff touches only allowed files; `pnpm verify` and `pnpm test:native-smoke` pass; shipped release profile unchanged | Verification commands above (exit 0); only `.github/workflows/ci.yml`, `scripts/native-smoke-macos.mjs` and this evidence file changed; no Cargo.toml/profile edit | done |

## Baseline phase split (External Inputs)

From CI run `48247254973` (PR #46, success), job `148108816008`
"macOS native smoke (launch + migration)":

| Phase | Duration | Source |
|---|---|---|
| Job setup before build step (checkout, pnpm, node, toolchain, rust-cache restore, install, self-tests) | 2.05 min (06:53:07Z → 06:55:10Z) | step timestamps |
| `beforeBuildCommand` (`pnpm build` = tsc + vite) | ~7 s (06:55:14Z → ~06:55:21Z) | log |
| Cargo compile + link (default release opt-3, incremental off, no target cache) | **13m 30s** | cargo log line at 07:08:51.525Z: `Finished release profile [optimized] target(s) in 13m 30s` |
| Tauri bundling (`.app` only) | ~0.9 s (07:08:51.5Z → 07:08:52.4Z) | log `Finished 1 bundle at:` |
| Launch → migration reached schema v4 | 9.2 s (07:08:52.78Z → 07:09:01.97Z) | script log timestamps |
| SIGTERM → exit + assertions | ~0.6 s | script log |
| Build step total | 13.87 min (06:55:10Z → 07:09:02Z) | step timestamps |
| Job total | 16.1 min (06:53:07Z → 07:09:11Z) | job timestamps |

97% of the build step is cargo compile/link. Failure cross-check: main push
run `48250206457` (base `6411606`) ran the same step 07:16:57Z → 07:32:11Z =
15m14s and failed on `timeout-minutes: 15`. Compile variance alone breaches
the timeout today, so the cut must restore headroom rather than hit ≤ 8 min
once.

## Probe points added

| Phase | Location in `scripts/native-smoke-macos.mjs` | New mark |
|---|---|---|
| Build start | `runBuild()`, `log('Building packaged app (…)')` | `startedAt = Date.now()` |
| Build finish | `runBuild()`, previously `log('Build finished')` | `Build finished in <buildMs>ms`; returns `buildMs` → `result.timings.buildMs` |
| Launch | `main()`, `log('Launched packaged app pid …')` | `launchedAt = Date.now()` |
| Migration reached | `main()`, `log('Migration reached schema v…')` | `result.timings.launchToMigrationMs = Date.now() - launchedAt` |
| SIGTERM exit | `main()`, `stopApp()` / `waitForExit()` and `log('SIGTERM ended with code …')` | `sigtermStartedAt` → `result.timings.sigtermMs` |
| Final summary | immediately before `log('All macOS launch-smoke assertions passed')` | `Timings build_ms=… launch_to_migration_ms=… sigterm_ms=… total_ms=…` |
| Total | `finally` block | `result.timings.totalMs` filled if the success path was not reached |

`result.timings` fields are `null` for unreached phases (e.g. `buildMs` with
`--skip-build`). `result.build.profileEnv` reads
`CARGO_PROFILE_RELEASE_OPT_LEVEL`, `CARGO_PROFILE_RELEASE_CODEGEN_UNITS`,
`CARGO_PROFILE_RELEASE_LTO` and `RUSTC_WRAPPER`, using `null` when unset. Every
pre-existing result field is preserved.

## Cache safety

- sccache is content-addressed over the exact rustc invocation, including
  opt-level and codegen-units. Smoke artifacts therefore cannot collide with
  differently-flagged release builds or with each other across profile settings.
- The Swatinem rust-cache step is untouched, including `cache-targets: "false"`
  and the main-only `save-if` policy. The new sccache cache uses a
  `${{ github.run_id }}-${{ github.run_attempt }}` key suffix, forcing a fresh
  save every run while `restore-keys` supply the previous store. The primary
  restore-key carries the `hashFiles('Cargo.lock')` hash; a generic-prefix
  fallback intentionally still restores the prior store after a lock change —
  stale entries are misses, never wrong artifacts, because sccache is
  content-addressed (reviewer F2 correction to an earlier "invalidates" claim).
- The Cargo profile settings are job-scoped env vars in `native-smoke-macos`
  only: no `[profile.release]` was added to any `Cargo.toml`, so the shipped
  release profile and `release.yml` are unchanged (NFR-1).
- Windows and Linux native-smoke jobs were not touched (NFR-3). The script is
  macOS-gated before any proof work, and adding result fields cannot affect
  their validators.

## Post-change CI (primary measurement)

PR: https://github.com/mansyar/rafiq/pull/47 — head `348cc03` (phase commit
`6691120` + review fix `57e7b36` + review docs). Run:
https://github.com/mansyar/rafiq/actions/runs/48265529912 — attempt 1 cold,
attempt 2 warm (rerun). Both attempts: all 12 checks green;
`native-smoke-macos-evidence` artifact uploaded (5,842 bytes, not expired).

| Metric | Baseline (run 48247254973) | Attempt 1 (cold) | Attempt 2 (warm) |
| --- | --- | --- | --- |
| Job wall time | 16.1 min (966s) | 628s (10.5 min) | **214s (3.6 min)** |
| "Build, launch and verify migration" step | 13.87 min (832s) | 541s | 114s |
| Script `build_ms` | cargo alone 13m30s | 531,407 | 108,202 |
| `launch_to_migration_ms` | 9.2s | 7,482 | 4,322 |
| `sigterm_ms` | ~0.6s | 201 | 465 |
| sccache | n/a | 0 hits / 461 misses (428 Rust); saved 298 MiB | 461 hits (428 Rust, 100%); restored attempt-1 key |

- **AC-2 met (warm):** 214s ≤ 480s target. Cold caveat per review F1: the
  cold first run (628s) exceeds 8 min on the profile change alone (build
  step 541s, still 35% under baseline); warm sccache hits provide the rest.
  The first post-merge main run is expected cold (~10.5 min one-off), then
  warm (~3.6 min). The 15-min step timeout now has >5 min headroom even
  cold and ~13 min warm — the baseline timeout flake (push run
  48250206457, 15m14s) is fixed in both states.
- **AC-3 met:** identical packaged `.app` build/launch/migration/SIGTERM
  proof green in both attempts; evidence artifact uploaded; 12/12 checks.
  Other jobs on the cold run, all green with definitions untouched (NFR-3):
  Windows installed 432s, Windows smoke 421s, Linux 364s, Rust 237s,
  Accessibility 132s.
- **Review F4 (cache quota) closed by measurement:** each sccache entry is
  309,389,630 bytes (~0.3 GiB); two entries total ~0.62 GiB of the 10 GiB
  repo quota (48 caches repo-wide). The 6G `SCCACHE_CACHE_SIZE` cap does
  not bind and no eviction pressure was observed; no change made.
- Remaining warm bottleneck is job setup (~100s of checkout/toolchain/
  node/install steps); the 114s build step is mostly app-crate link +
  bundling + the frontend build. Further cuts would target setup and are
  out of scope here.

## Deviations

- Local verification required selecting the already-installed `stable`
  toolchain (`1.98.0`) via the process env `$env:RUSTUP_TOOLCHAIN = 'stable'`
  before the mandated command. The machine default is `1.92.0`, below the
  `rustc 1.94` required by current Tauri plugin dependencies; the first exact
  command run failed at `pnpm check:rust` for that reason. CI uses
  `dtolnay/rust-toolchain@stable`, so this matches the CI environment. No
  repository file, lockfile or persistent machine toolchain setting was changed.
- No self-test edits were made: all 89 assertions pass with the wider result
  shape, as the brief prefers.

## Notes

- `timeout-minutes: 15` was deliberately left unchanged; the sccache restore
  chain plus `opt-level=1`/`codegen-units=256`/`lto=false` are expected to
  restore headroom, but the primary agent must confirm with PR CI timing.
- The final `Timings …` log appears before the success log; `result.timings.totalMs`
  in the result JSON is recorded at that moment, while `result.durationMs` is
  the final `finally`-block duration (a few ms later).
- Evidence is committed separately from the code cuts, per the suggested
  commit sequence.

## Primary verification (local)

Primary agent, independent of the phase executor, 2026-12-09, on the
identical tree (squash does not change file contents):

- Diff inspected commit-by-commit: only `.github/workflows/ci.yml`
  (`native-smoke-macos` job: env, sccache steps, stats step — no runner,
  timeout, trigger, Swatinem, or other-job change) and
  `scripts/native-smoke-macos.mjs` (timing marks + result fields only;
  spawn command, bundle resolution, all proof checks and
  `validateMacosResult` untouched) plus this evidence file.
- `phase_guard.py --phase 1` (reported task commits): `ok: true`, no
  blockers, no state/secret violations, clean tree, `can_squash: true`.
  (Its touches parser reads only the first plan bullet and its progress
  counts are pre-acceptance zeros; both are superseded by the acceptance
  state commit after PR CI.)
- `pnpm test:native-smoke`: 89/89 pass.
- `python -c yaml.safe_load(ci.yml)`: OK.
- `pnpm verify` (with `$env:RUSTUP_TOOLCHAIN = 'stable'` for the local
  toolchain reason in Deviations): exit 0.

Result after primary local verification: P1.T1 done, P1.T2 done, P1.T3
local gates done. AC-2/AC-3 remain pending the track PR CI measurement
(below), which the primary agent appends after the PR runs.
