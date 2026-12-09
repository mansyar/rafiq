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
- Result: **partial** — local gates pass; the post-change CI measurement (AC-2/AC-3) belongs to the primary agent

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
| AC-2 (FR-2) | Post-change CI run shows `native-smoke-macos` ≤ 8 min with before/after step timings | Cuts in `f3fe491`; **pending primary** — measure on the track PR and append below | pending-primary |
| AC-3 (FR-3) | Job green in track PR CI, same evidence artifact, still launches/migrates/SIGTERM-verifies, all 12 checks pass | Proof semantics unchanged; `validateMacosResult` untouched; self-tests 89/89 pass; **pending primary** — PR CI verification | pending-primary |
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

## Post-change CI (pending primary)

Reserved for the primary agent, to be appended after the track PR opens.
Cold/warm protocol (review F1): the first PR run is necessarily
sccache-cold (nothing has saved this key yet; PR runs restore from the base
branch), so AC-2 is judged on a subsequent warm run on the same PR branch
(run 1 saves the branch cache), with each run's `sccache --show-stats`
output and cache state recorded here. The first post-merge main run is
likewise cold for the new lockfile/profile key and is expected to be
slower; that caveat belongs in the tech-stack note at doc sync.

- PR / run URL and head SHA: _pending_
- `native-smoke-macos` job wall time: _pending_ (target ≤ 8 min, from 16.1 min)
- Before/after step timings, especially "Build, launch and verify migration":
  13.87 min → _pending_
- `sccache --show-stats` output (cache hits/misses): _pending_
- All 12 CI checks green, evidence artifact uploaded: _pending_
- AC-2 / AC-3 status: _pending_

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
