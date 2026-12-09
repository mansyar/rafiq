# Phase 1 Verification — Linux smoke fast-build overrides with parity evidence

- **Track:** 20261210-ci-walltime-linux-smoke — CI wall time: fast-build profile for the Linux native smoke job
- **Phase:** 1 — Linux smoke fast-build overrides with parity evidence
- **Date:** 2026-12-10
- **Branch:** chore/20261210-ci-walltime-linux-smoke
- **Base commit:** 963a94a77e7098bf1176772b96ff91bc576bc994
- **Head commit:** (recorded after commit in final report; baseline recorded before ci.yml edit)
- **Result:** verified — P1.T1 local + P1.T2 PR-run evidence (below)

## Baseline timing (P1.T1.1, recorded before editing ci.yml)

Re-derived via `gh api` (not taken blindly from the brief/spec reference):

- Latest completed `main` CI run: **48313415119** (`name: CI`, `event: push`, `head_branch: main`, `status: completed`, `conclusion: success`, `created_at: 2026-12-09T13:32:24Z`, `head_sha: 2ac598cd3d324ed38a31978fd4a34c615dedfeaf`)
- Linux job: **148336309017** — `Linux native smoke (WebDriver, Xvfb)`, started `2026-12-09T13:32:27Z`, completed `2026-12-09T13:39:25Z`, conclusion `success`
- Job wall time: **418s = 6m58s ≈ 6.97m** (matches reference 6.97m)

Per-step durations (computed from `started_at`/`completed_at`):

| Step | Duration | Started (UTC) | Completed (UTC) | Conclusion |
| --- | ---: | --- | --- | --- |
| Set up job | 3s | 2026-12-09T13:32:28Z | 2026-12-09T13:32:31Z | success |
| Run actions/checkout@v7 | 1s | 2026-12-09T13:32:31Z | 2026-12-09T13:32:32Z | success |
| Run pnpm/action-setup@v6 | 9s | 2026-12-09T13:32:32Z | 2026-12-09T13:32:41Z | success |
| Run actions/setup-node@v7 | 2s | 2026-12-09T13:32:41Z | 2026-12-09T13:32:43Z | success |
| Run dtolnay/rust-toolchain@stable | 2s | 2026-12-09T13:32:43Z | 2026-12-09T13:32:45Z | success |
| Run Swatinem/rust-cache@v2 | 3s | 2026-12-09T13:32:45Z | 2026-12-09T13:32:48Z | success |
| Install dependencies | 6s | 2026-12-09T13:32:48Z | 2026-12-09T13:32:54Z | success |
| Install WebKitGTK, WebDriver and Xvfb | 47s (0.78m) | 2026-12-09T13:32:54Z | 2026-12-09T13:33:41Z | success |
| Cache tauri-driver | 3s | 2026-12-09T13:33:41Z | 2026-12-09T13:33:44Z | success |
| Install tauri-driver | 0s | 2026-12-09T13:33:44Z | 2026-12-09T13:33:44Z | skipped |
| Native smoke self-tests | 1s | 2026-12-09T13:33:44Z | 2026-12-09T13:33:45Z | success |
| Build, drive WebDriver and verify persistence | 334s (5.57m) | 2026-12-09T13:33:46Z | 2026-12-09T13:39:20Z | success |
| Upload native smoke evidence | 1s | 2026-12-09T13:39:20Z | 2026-12-09T13:39:21Z | success |
| Post Cache tauri-driver | 0s | 2026-12-09T13:39:21Z | 2026-12-09T13:39:21Z | success |
| Post Run Swatinem/rust-cache@v2 | 0s | 2026-12-09T13:39:21Z | 2026-12-09T13:39:21Z | success |
| Post Run actions/setup-node@v7 | 2s | 2026-12-09T13:39:21Z | 2026-12-09T13:39:23Z | success |
| Post Run pnpm/action-setup@v6 | 0s | 2026-12-09T13:39:23Z | 2026-12-09T13:39:23Z | success |
| Post Run actions/checkout@v7 | 1s | 2026-12-09T13:39:23Z | 2026-12-09T13:39:24Z | success |
| Complete job | 0s | 2026-12-09T13:39:24Z | 2026-12-09T13:39:24Z | success |

## Change made (P1.T1.2)

`.github/workflows/ci.yml`, `native-smoke-linux` job-level env only (+8 lines): added the four Windows-parity entries mirroring the Windows smoke jobs (`CARGO_PROFILE_RELEASE_OPT_LEVEL: "0"`, `CARGO_PROFILE_RELEASE_CODEGEN_UNITS: "256"`, `CARGO_PROFILE_RELEASE_LTO: "false"`, `CARGO_PROFILE_RELEASE_SPLIT_DEBUGINFO: "off"`), preceded by the smoke-only-tuning comment adapted to this job (release binary driven via WebDriver/Xvfb, seeded migration, real IPC, restart persistence). `scripts/native-smoke-linux.mjs` untouched.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | ---: | --- |
| Baseline | `gh api "repos/:owner/:repo/actions/runs?branch=main&event=push&per_page=10"` | 0 | Latest completed main CI run 48313415119 (success, head `2ac598cd`) |
| Baseline | `gh api "repos/:owner/:repo/actions/runs/48313415119/jobs"` | 0 | Linux job 148336309017 success, 13:32:27Z–13:39:25Z = 418s ≈ 6.97m; build+drive step 334s = 5.57m; apt step 47s = 0.78m |
| Baseline record | Write baseline table to this file before any `ci.yml` edit | 0 | Baseline recorded above prior to the edit |
| Scope | `git diff --name-only 963a94a77e7098bf1176772b96ff91bc576bc994` | 0 | Tracked diff: only `.github/workflows/ci.yml` (verification file is the untracked conductor artifact, committed with this phase) |
| Scope | `git diff --exit-code <base> -- .github/workflows/release.yml src-tauri/Cargo.toml scripts/native-smoke-linux.mjs` | 0 | Zero diff on `release.yml`, `src-tauri/Cargo.toml`, `scripts/native-smoke-linux.mjs` |
| Syntax | `python -c "import yaml; d=yaml.safe_load(open('.github/workflows/ci.yml')); print(d['jobs']['native-smoke-linux']['env'])"` | 0 | Parses; Linux job env = `CARGO_INCREMENTAL=0` + the four `CARGO_PROFILE_RELEASE_*` overrides only |
| Local tests | `pnpm test:native-smoke` | 0 | 89/89 pass, 0 fail (includes `scripts/native/linux.test.mjs`, the CI "Native smoke self-tests" command) |
| Local tests | `pnpm check:ui` | 0 | Biome check clean (253 files), `tsc --noEmit` clean |

## Scope proof

`git diff` for `ci.yml` is a single hunk in the `native-smoke-linux` job env (@@ -371,6 +371,14 @@): the adapted smoke-only-tuning comment plus the four override entries. No other job, step, or script logic changed; `release.yml` and `src-tauri/Cargo.toml` untouched (exit 0 above).

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | `git diff` shows only the Linux job env additions in `ci.yml` (plus conductor artifacts); `release.yml` / `Cargo.toml` untouched | Scope commands above; single-hunk diff in `native-smoke-linux` env | verified |
| AC-2 | PR CI Linux native smoke job green with all 15 checks passing and evidence artifact uploaded | PR run 48323566490 job 148372403200 success; artifact result.json ok:true, 15/15 checks passed (see P1.T2) | verified |
| AC-3 | PR-run Linux job duration ≤ 3m30s, with before/after step durations recorded (baseline per FR-1) | PR job 207s = 3m27s vs baseline 418s = 6.97m (see P1.T2) | verified |
| AC-4 | Native smoke self-tests pass locally and `pnpm check:ui` stays clean | `pnpm test:native-smoke` 89/89 pass; `pnpm check:ui` exit 0 | verified |

NFR-1 (surgical scope: no script logic, no other jobs, no threshold/check changes) and NFR-2 (profile-dir contract: env overrides do not rename the Cargo profile directory; `target/release/rafiq` resolution unchanged in the untouched script) are satisfied by the confined diff above.

## Evidence paths

- `conductor/tracks/20261210-ci-walltime-linux-smoke/verification/phase-1.md` (this file)
- `.github/workflows/ci.yml` — `native-smoke-linux` job env diff vs base `963a94a77e7098bf1176772b96ff91bc576bc994`
- GitHub API: run `48313415119`, job `148336309017` (baseline; re-derived via `gh api`, matches the spec reference)

## Deviations

- None. The smoke-only-tuning comment wording is adapted to the Linux job (WebDriver/Xvfb + restart persistence) per the brief; the four env entries mirror the Windows smoke jobs exactly.

## Notes

- Result is `partial` at phase level only because AC-2/AC-3 are pending the PR run (P1.T2, driven by the primary after PR creation); they are not claimed verified here. P1.T1 itself (baseline-before-edit, Linux-job-only overrides, scope proof, local self-tests + `check:ui`) is complete.
- Baseline-first ordering was honored: the baseline table above was written to this file before `ci.yml` was edited.
- Per the brief, no push was performed; the primary creates the PR and runs P1.T2, which must show 15/15 checks and job duration ≤ 3m30s on the PR run.

## P1.T2 — PR-run evidence (appended by primary, 2026-12-10)

- PR: https://github.com/mansyar/rafiq/pull/52 (head at CI: a5e1593)
- CI run: **48323566490** (success; all 13 checks passed incl. `Linux native smoke (WebDriver, Xvfb)`, `Rust (fmt, clippy, test, coverage)`, `Changed-line coverage (80%)`)
- Linux job: **148372403200**, 2026-12-09T14:25:05Z → 14:28:32Z = **207s (3m27s) ≤ 3m30s**; conclusion success
- Checks: evidence artifact `native-smoke-linux-evidence` (id 16296531707, 8118 bytes); `result.json` ok:true, **15/15 checks passed** (seed ×3, migration ×2, today/fajr/bookmark UI+DB ×5, restart ×5), binary `src-tauri/target/release/rafiq`
- Cache state: tauri-driver served from cache (Install step skipped); Swatinem rust-cache restore on(PR runs restore-only per `save-if: main`)

| Step | Baseline (run 48313415119) | PR run (48323566490) |
| --- | ---: | ---: |
| Job total | 418s (6.97m) | 207s (3m27s) |
| Build, drive WebDriver and verify persistence | 334s (5.57m) | 143s (2m23s) |
| Install WebKitGTK, WebDriver and Xvfb | 47s (0.78m) | 28s |

Build+drive step cut 334s → 143s (−57%); job total 6.97m → 3m27s (−51%), inside the ≤3m30s target. AC-2/AC-3 verified; no hard-stop triggered (job green first attempt, no fallback values improvised).

