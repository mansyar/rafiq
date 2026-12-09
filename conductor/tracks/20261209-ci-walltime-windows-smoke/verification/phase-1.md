# Verification: Phase 1 — Profile, optimize, verify (Windows native-smoke wall time)

- Track: `20261209-ci-walltime-windows-smoke`
- Branch: `chore/20261209-ci-walltime-windows-smoke`
- Result: **target met** — iteration 4 (job-env opt-level 0 + split-debuginfo
  off, run `48297670579`) runs both Windows jobs green at 277s / 318s, under
  the 6-minute (360s) warm target, with proofs and evidence intact. sccache
  warm builds reproducibly fail the CDP proof on Windows (iterations 1–2), so
  no compile cache ships; with no cache to warm, cold and warm runs are the
  same measurement.

## Baseline profile (before this change)

Measured on `main` @ `25b77fb`, CI run `48282636262` (2026-12-09), job
`started_at`/`completed_at` and step timestamps from the GitHub API:

| Phase | Windows native smoke (migration + IPC) | Windows native smoke (installed package) |
|---|---|---|
| Job wall time | 583s (9m43s) | 565s (9m25s) |
| Setup before the smoke step | 99s | 90s |
| — checkout + pnpm setup + node setup + rust toolchain | ~55s | ~49s |
| — Swatinem/rust-cache restore | 19s | 15s |
| — `pnpm install --frozen-lockfile` | 9s | 10s |
| — `pnpm test:native-smoke` | 8s | 7s |
| Smoke step (`pnpm native:smoke` / `native:smoke:installed`) | 476s (7m56s) | 470s (7m50s) |
| — of which cargo `Finished release in …` | 7m22s (reported) | 7m25s (reported) |
| — NSIS bundle / install / launch→migration→IPC | n/a | ~13s / seconds / ~22s |
| Evidence upload + post steps | ~8s | ~5s |

Compile/link is ~97% of the smoke step and ~76% of the whole job. Setup,
restore, bundle, install, and the launch/migration/IPC proof itself are
already near their floor. This is the same shape the macOS track measured
(compile-dominated single build step), so the macOS-proven levers apply.

## Lever decisions

| Candidate | Decision | Evidence |
|---|---|---|
| Target-dir caching (Swatinem `cache-targets: "true"`) | **Rejected** | Setup+restore is only 90–99s of a ~570s job and Swatinem restore itself is 15–19s; the target dir (~10.8 GiB, per the existing `rust` job comment) exceeds the repo cache budget and would evict other caches. The dominant cost is compiling, which target caching only helps on exact main-to-main reuse; branch/PR runs also would not save under the current main-only `save-if`. |
| Smoke-isolated release profile (opt-level 0, codegen-units 256, LTO off, split-debuginfo off) | **Adopted, via job env only** | Directly attacks the 442s cargo compile even on a cold cache. Opt-level 1 alone measured 403s/517s (iteration 3, run `48295815040`); dropping to opt-level 0 with split-debuginfo off brought builds to 191s/240s and both jobs under target (iteration 4). Job-scoped `CARGO_PROFILE_RELEASE_*` env vars keep the shipped release profile byte-identical (no `[profile]` added to `src-tauri/Cargo.toml`; `release.yml` untouched). |
| sccache (content-addressed compile cache) | **Rejected for Windows after two warm failures** | Warm runs skip recompiling identical crates and content addressing includes profile flags. But iteration 1 (shared store, run `48290599674`) and iteration 2 (per-job isolated stores, run `48294409569`) both hit 100% (430/430), built in ~101s, and produced binaries that never reached WebView2 CDP, while cold misses with identical env passed. Iteration 3 removes sccache from both Windows jobs. |
| Dedupe the two Windows jobs (one build feeding both proofs) | **Rejected** | The jobs build differently (`--no-bundle` build-tree exe vs NSIS bundle) and prove different layouts; sharing a built artifact would serialize the jobs and add a large upload/download. Wall time is the per-job maximum, which dedupe would not reduce below the single-build time anyway. |
| Keep Swatinem registry cache as-is | **Adopted (unchanged)** | `cache-targets: "false"`, main-only `save-if` — untouched in both jobs. |

## Changes

Code changes are confined to the two Windows jobs in `.github/workflows/ci.yml`
plus additive timing fields in the two Windows smoke scripts. Two further
branch changes are track bookkeeping, not shipped code: `conductor/workflow.md`
carries the conductor phase-agent model rename (`e75b5f5`, identical to the
change already on `main`), and this track's own `conductor/tracks/` artifacts
(spec/plan/metadata/verification) document the work:

- Job env (both jobs, job-scoped only), final state:
  `CARGO_PROFILE_RELEASE_OPT_LEVEL=0`,
  `CARGO_PROFILE_RELEASE_CODEGEN_UNITS=256`,
  `CARGO_PROFILE_RELEASE_LTO=false`,
  `CARGO_PROFILE_RELEASE_SPLIT_DEBUGINFO=off`. `CARGO_INCREMENTAL=0` unchanged.
- sccache was tried in iterations 1–2 (`RUSTC_WRAPPER=sccache`,
  `SCCACHE_CACHE_SIZE=6G`, install/configure/restore/stats steps, shared
  then per-job-isolated `actions/cache` stores) and removed in iteration 3
  (`04a43ea`) after both warm runs failed the CDP proof at 100% hits — see
  "Post-change CI". Iteration 4 then dropped opt-level 1 → 0 and disabled
  split debuginfo (`b03b8c2`). The macOS job's env and sccache setup are
  untouched.
- `scripts/native-smoke.mjs` / `scripts/native-smoke-installed.mjs`: additive
  `result.timings` (`buildMs`, `launchToMigrationMs`, `totalMs`) and
  `profileEnv` recording (`result.build.profileEnv` /
  `result.buildInfo.profileEnv`, the installed script's existing
  `build: 'built'|'reused'` string is preserved), mirroring
  `scripts/native-smoke-macos.mjs`. `runBuild`/`runBundleBuild` now return
  `buildMs` and log it. No existing proof check, assertion, or result field
  was changed; evidence uploads are untouched. No self-test edits were
  needed (the validators ignore extra fields; the suites stayed green
  unmodified).
- Temporary deviation, disclosed and reverted: `workflow_dispatch:` was added
  to the `ci.yml` triggers during measurement iterations (the workflow
  otherwise triggers only on `push` to `main` and `pull_request`, and the
  phase could not open a PR, so without it no branch CI run could be produced
  at all). It was removed again before the track PR (review finding), so the
  shipped triggers are exactly the pre-track `push`/`pull_request` set; the
  final confirmation is the pull_request-event run on the track PR.

## Local verification

| Check | Command | Result |
|---|---|---|
| Native-smoke self-tests | `$env:RUSTUP_TOOLCHAIN='stable'; pnpm test:native-smoke` | 89/89 pass, 0 fail |
| Workflow YAML | `python -c "import yaml; yaml.safe_load(...)"` | OK |
| Release profile untouched | `git diff 25b77fb -- src-tauri/Cargo.toml src-tauri/tauri.conf.json` | empty (no diff) |

## Post-change CI

Branch pushes alone do not trigger CI (`push` targets `main` only), so each
measurement below is a `workflow_dispatch` run on the branch. The warm run is
dispatched only after the cold run has saved its store (the shared
concurrency group also serializes same-ref runs).

### Iteration 1 — shared store (`4a5af81`)

Cold run `48289668392` (head `4a5af81`, attempt 1): **success**, all jobs
green. Both Windows jobs reported `Cache not found` (first-ever store) as
expected.

| Job | Wall time | Smoke step | `build_ms` | sccache |
|---|---|---|---|---|
| Windows native smoke (migration + IPC) | 546s (9m06s) | 457s | 448,059 | 0 hits / 430 misses (412 Rust, 18 C/C++), 5 compile failures, 354 MiB |
| Windows native smoke (installed package) | 569s (9m29s) | 490s | 480,912 | 0 hits / 430 misses, 5 compile failures, 354 MiB |

Proofs intact cold: `launch_to_migration_ms` 4,412 / 4,434; all assertions
passed; evidence artifacts `native-smoke-evidence` (271,429 B) and
`native-smoke-installed-evidence` (3,292 B) uploaded. Cold wall time is
essentially unchanged from baseline (583s/565s) — on a miss, sccache overhead
offsets the opt-level-1 gain on Windows. Stores saved under
`...-48289668392-1-main` (367,920,816 B uploaded) and `-1-installed`.

Warm run `48290599674` (head `e75b5f5`, dispatched after the cold run
finished and saved): **failure** — both Windows jobs.

| Job | Wall time | Build | sccache | Proof outcome |
|---|---|---|---|---|
| Windows native smoke (migration + IPC) | 422s | `build_ms` 101,944 | 430 hits / 0 misses (100%), restored `...-1-installed` | FAIL: app launched (pid recorded) but WebView2 CDP never started — 2 attempts × 120s `fetch failed`; empty `app.log`; `launchToMigrationMs: null` |
| Windows native smoke (installed package) | 381s | fast (hits) | 430 hits / 0 misses (100%), restored `...-1-installed` | FAIL: `CDP never started ... within 120000ms: TypeError: fetch failed` |

The 5 sccache "compilation failures" occur identically on cold misses, so
they are not the differentiator; hit-vs-miss is. The warm binaries are fast
to produce but do not reach CDP. Because both jobs prefix-restored the
*installed* job's store, iteration 2 isolates the stores per job to test
whether cross-job restore is the cause.

### Iteration 2 — isolated per-job stores (`ce46e29`)

Cold run `48292775265` (head `ce46e29`): **success**. Cache-not-found on both
jobs (new key shape), proofs intact.

| Job | Wall time | `build_ms` | sccache | Evidence |
|---|---|---|---|---|
| Windows native smoke (migration + IPC) | 559s (9m19s) | 467,592 | 0 hits / 430 misses, 354 MiB | passed; artifact 271,273 B |
| Windows native smoke (installed package) | 469s (7m49s) | 367,826 | 0 hits / 430 misses, 354 MiB | passed; artifact 3,300 B |

Warm run `48294409569` (head `ce46e29`): **failure** — both Windows jobs,
again. Each job restored only its own segment
(`...-main-...-48292775265-1` / `...-installed-...-48292775265-1`), hit
430/430 (100%), built in ~101s (main `build_ms` 101,187), and the app again
never reached WebView2 CDP (2 × 120s `fetch failed`; installed job
`CDP never started`). Wall times were misleadingly "fast" (421s / 329s)
only because the proof failed early.

Conclusion: cross-job store sharing was **not** the cause. Identical profile
env on cold misses passes; 100%-hit builds reproducibly produce a binary
that launches (pid recorded, process alive) but never opens CDP, on both
jobs, across two independent warm runs. sccache's Rust artifacts on Windows
(MSVC) do not produce a runnable smoke binary in this setup, while the same
approach works on macOS (archive track). Per FR-1, the proof is not weakened
to chase the lever.

### Iteration 3 — profile-only, sccache removed (`04a43ea`)

Run `48295815040` (head `04a43ea`): **success** — every executed job green
(changed-line coverage job skipped, as on baseline/dispatch runs). With no
compile cache, cold and warm runs are the same measurement; this is the
floor.

| Job | Wall time | `build_ms` | `launch_to_migration_ms` | Proof / evidence |
|---|---|---|---|---|
| Windows native smoke (migration + IPC) | 403s (6m43s) | 327,963 | 4,192 | all assertions passed; artifact 271,260 B (`16280402586`) |
| Windows native smoke (installed package) | 517s (8m37s) | 431,855 | 4,135 | all assertions passed; artifact 3,293 B (`16281017619`) |

Versus baseline (583s / 565s), the profile-only floor is −180s on the
migration+IPC job and −48s on the installed job, with large runner-to-runner
variance (cold `build_ms` across runs: 328k–481k). Both jobs remain **above
the 6-minute (360s) target** — by 43s and 157s respectively. The only lever
that reached the target (sccache hits, ~101s builds, 329–422s failing jobs)
breaks the proof on Windows, so per FR-1 it was rejected and the floor is
recorded here instead of weakening either proof.

### Iteration 4 — opt-level 0 + split-debuginfo off (final, `b03b8c2`)

Run `48297670579` (head `b03b8c2`, `workflow_dispatch`): **success** — every
job green (changed-line coverage skipped on dispatch, as on baseline). The
only change from iteration 3 is job-env: `CARGO_PROFILE_RELEASE_OPT_LEVEL`
1 → 0 and `CARGO_PROFILE_RELEASE_SPLIT_DEBUGINFO=off` on both Windows jobs
(the scripts' `profileEnv` recording was extended to match). No compile
cache exists in this configuration, so this run is simultaneously the cold
and the warm measurement.

| Job | Wall time | `build_ms` | `launch_to_migration_ms` | Proof / evidence |
|---|---|---|---|---|
| Windows native smoke (migration + IPC) | 277s (4m37s) | 191,108 | 8,852 | all assertions passed; evidence uploaded |
| Windows native smoke (installed package) | 318s (5m18s) | 239,618 | 4,966 | all assertions passed; evidence uploaded |

Versus baseline (583s / 565s) that is −306s / −247s; versus the opt-level-1
floor (403s / 517s) it is −126s / −199s. Both jobs are under the 360s target
with proofs and evidence uploads unchanged.

Repeat run `48298818630` (head `30f76ec`, same code as `b03b8c2`; docs-only
delta): **success** — migration+IPC 277s, installed 329s, both green. Two
consecutive samples at ≤360s on both jobs at the final configuration.

Repeat confirmation run `48298818630` (head `30f76ec`, docs-only delta from
`b03b8c2`, `workflow_dispatch`): **success** — Windows native smoke
(migration + IPC) 277s, Windows native smoke (installed package) 329s, both
green. Two independent samples at the shipped configuration are ≤360s;
observed margins are 83s (migration) and 31s (installed, worst sample).

## Acceptance criteria

| AC | Claim | Evidence | State |
|---|---|---|---|
| AC-1 (FR-1) | Baseline phase split recorded; dominant cost identified | Baseline table above (run `48282636262`); additive `result.timings` for post-change attribution | done |
| AC-2 (FR-2) | Post-change: both Windows jobs ≤ 6 min warm, proofs unchanged | Runs `48297670579` (277s / 318s) and repeat `48298818630` (277s / 329s), all assertions passed, evidence uploaded; no cache exists to warm, so cold = warm. sccache warm runs `48290599674` / `48294409569` failed the CDP proof at 100% hits and the lever was rejected instead of weakening proofs. Final confirmation on the pull_request-event run of the track PR (dispatch events skip the coverage job by design) | done (dispatch samples); PR-run confirmation pending |
| AC-3 (FR-3) | Shipped release profile / bundle config byte-identical | `git diff 25b77fb -- src-tauri/Cargo.toml src-tauri/tauri.conf.json` empty; no `[profile]` added; profile tuning is job-env only | done |
| AC-4 | `pnpm test:native-smoke` green; evidence uploads intact | 89/89 local; evidence steps untouched in diff | done |

## Residual risks

- No compile cache remains on the Windows jobs: every run pays the full
  opt-level-0 compile (191s/240s `build_ms` in the final run). Windows
  runner variance is real (opt-level-1 builds ranged 328k–481k `build_ms`
  across runs), so a slow runner could occasionally exceed 360s — the
  target is met on both measured samples, with worst observed margins of
  83s (migration + IPC, 277s twice) and 31s (installed package, 329s), and
  the job timeout (30 min) is unaffected. Root-causing why 100%-hit sccache
  binaries hang before WebView2 CDP (both attempts, both jobs, two
  independent warm runs; empty `app.log`) remains a possible follow-up,
  but is no longer needed to meet the target.
- Target-dir caching was not revisited: size (~10.8 GiB) exceeds the repo
  cache budget per the lever table.
- The first post-merge `main` run saves under the main-only Swatinem
  `save-if` unchanged; no Windows sccache entries are created any more (the
  iteration 1–2 branch entries expire on their own).
