# Phase 1 Verification: Profile, speed up, tier, parallelize

- **Track:** 20261209-fast-test-loop — Fast inner test loop: tiered lanes and parallel e2e
- **Phase:** 1
- **Date:** 2026-12-09
- **Branch:** chore/20261209-fast-test-loop
- **Base commit:** aaaabadf968b00f06662dcb8ac637f37470e7508
- **Head commit:** da2061094cd20277480a35ca60cd771701f8dd89 (phase commits f8e5d0c, da20610)
- **Result:** partial — all unit-speed, fast-lane, e2e-parallelism and coverage criteria verified locally; the Rust leg of `pnpm verify` could not run on this machine because the installed rustc (1.92.0) is older than the 1.94 required by the locked Tauri plugins (pre-existing, unrelated to this diff; PR CI verification is the primary's step).

## Machine and baseline provenance

| Item | Value |
|---|---|
| CPUs | 20 logical processors |
| Node | v24.22.2 |
| pnpm | 11.21.0 |
| Vitest | 4.1.12 |
| Load note | This box was CPU-saturated during measurement (~100% CPU, ~102 node processes from parallel agent sessions). Absolute times are therefore conservative and variable run-to-run; before/after ratios and Vitest's internal aggregate breakdowns are the reliable signals. |
| Tower baseline (brief) | `pnpm test` 184.5s wall, 48 test files (2026-12-09, comparable machine) |
| This-machine baseline | 91.2s wall, 54 test files (suite has grown since the tower measurement) |

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| Unit (baseline) | `pnpm exec vitest run --reporter=json --outputFile=.conductor/evidence/baseline.json` | 1 | 91.2s wall; 614 tests, 613 passed, 1 failed, 0 pending, 0 todo. The single failure (`quran-reader.test.tsx` "keeps the recitation button free of nested controls", role query timeout) passes when the file is run alone (21/21) and passed in every subsequent full run — a load flake under saturation, not a code failure. |
| Unit (experiment) | `pnpm exec vitest run --pool=threads --reporter=json --outputFile=.conductor/evidence/threads.json` | 0 | 32.3s wall; 614/614 passed. |
| Unit (experiment) | `pnpm exec vitest run --pool=threads --no-isolate --reporter=json --outputFile=.conductor/evidence/threads-noisolate.json` | 0 | 39.1s wall; 614/614 passed but slower than isolate:true — rejected (also avoids state-leak risk). |
| Unit (final) | `pnpm test` | 0 | Final-config samples: 36.4s wall (Vitest Duration 26.51s), 25.8s wall (Duration 20.61s); 54 files / 614 tests passed, 0 skipped, 0 todo. In-verify and coverage runs showed Durations of 13.04s / 13.88s. |
| Fast lane | `pnpm test:fast` | 0 | `vitest run --changed`; with config/setup files in the working diff it correctly widened to the full suite (54/614 passed, 44.2s wall under load). For ordinary source edits it runs only tests related to changed files. |
| Coverage | `pnpm test:coverage` | 0 | 54/614 passed; Statements 80.15% (2019/2519), Branches 75.71% (1478/1952), Functions 73.72% (550/746), Lines 82.7% (1851/2238). Semantics unchanged (`all: true`, same include/exclude). |
| Diff-coverage self-tests | `pnpm test:diff-coverage` | 0 | 21/21 passed. |
| E2E (serial baseline) | `pnpm e2e` (original config: workers 1, fullyParallel false) | 1 | 348.8s wall; 75 passed, 1 failed (adhan.spec.ts `page.goto` 30s timeout under CPU saturation). |
| E2E (experiment) | `pnpm exec playwright test --workers=4` | 0 | 97.0s wall; 76/76 passed. |
| E2E (final config) | `pnpm e2e` (fullyParallel, workers 4 local) | 0 | 62.1s wall; 76/76 passed. |
| Full gate | `pnpm verify` | 101 | Every JS-side step passed (details below); failed at `check:rust` because local rustc 1.92.0 < 1.94 required by locked `tauri-plugin-dialog@2.9.0` / `tauri-plugin-tauri-plugin-fs@2.8.0`. `cargo test --workspace` was not reached. No Rust/Cargo files are in this diff. |

### `pnpm verify` step results (in chain order)

| Step | Result |
|---|---|
| `check:versions` | pass |
| `check:ui` (biome + tsc) | pass |
| `pnpm test` | pass — 54 files, 614 tests, Vitest Duration 13.04s in this run |
| `pnpm test:packs` | pass — 7/7 |
| `pnpm test:audit` | pass — 29/29 |
| `pnpm test:diff-coverage` | pass — 21/21 |
| `pnpm test:native-smoke` | pass — 89/89 |
| `pnpm test:schema-compat` | pass — 13/13 |
| `check:rust` (rustfmt + clippy `-D warnings`) | **blocked by machine toolchain**: `error: rustc 1.92.0 is not supported by the following packages: tauri-plugin-dialog@2.9.0 requires rustc 1.94; tauri-plugin-fs@2.8.0 requires rustc 1.94` |
| `cargo test --workspace` (508 Rust tests) | not reached due to previous step |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-1 (FR-1) | Final `pnpm test` ≤ 60s (or floor + named bottleneck), test count ≥ baseline, zero new skips | This machine: forks baseline 91.2s → final config 25.8–36.4s wall (Vitest Duration 20.61s on the best final sample; 13.04s inside `pnpm verify`). Test files 54 → 54, tests 614 → 614, skipped/todo 0 → 0 (JSON reports: baseline pending 0/todo 0; all final runs pass 614/614 with no pending/todo). Tower projection: 184.5s × (32.3/91.2 threads ratio) ≈ 65s before the setup cut; the setup cut removed ~62% of aggregate setup CPU, giving margin, but the tower number itself must be confirmed on that machine. Remaining bottleneck if the tower lands above 60s: per-file jsdom `environment` creation + module `import` in the 23 `.tsx` suites (aggregate environment 100–193s CPU across workers vs 28–60s actual test execution) — further wins would need `isolate:false`-style reuse (measured slower here) or a lighter DOM environment (dev-dependency swap, out of this phase's evidence). | verified (this machine); tower confirmation pending |
| AC-2 (FR-2) | Fast lane exists and is documented; `pnpm verify` and CI job set unchanged in coverage | `test:fast` added (`vitest run --changed`); semantics and staged guidance recorded below for tech-stack doc-sync. `pnpm verify` script untouched (still 13 serial steps incl. cargo). No workflow files changed (`git diff aaaabad..HEAD -- .github/workflows/` is empty): every CI job/step that runs today still runs. | verified |
| AC-3 (FR-3) | E2E parallelism enabled and green, or measured serial rationale | Serial baseline 348.8s (75/76, one load-timeout) → `--workers=4` experiment 97.0s (76/76) → shipped config (`fullyParallel: true`, `workers: isCI ? 2 : 4`) final `pnpm e2e` 62.1s (76/76). Fixture isolation inspected: per-test fresh Playwright page/context with its own mocked-Tauri localStorage and read-only shared Vite webServer; no `.serial` suites exist; native isolated-dir helper is per-process. CI `retries: 1` and `trace: on-first-retry` preserved verbatim. | verified locally; CI confirmation is primary's PR step |
| AC-4 (FR-4, NFR-1..4) | Coverage + diff-coverage pass; PR CI green; diff touches only allowed files | `pnpm test:coverage` exit 0 (80.15% statements, `all: true` unchanged); `pnpm test:diff-coverage` 21/21. Diff is confined to `vite.config.ts` (test block), `src/test/setup.ts`, `package.json` (one script), `playwright.config.ts` — all within Touches; no product code, no dependencies, no workflow changes, no test-file edits at all. PR CI green to be verified by primary. | verified locally except PR CI (primary) and local cargo leg (toolchain, see Deviations) |

## Speedups applied and measured effects

1. **`pool: 'threads'` in `vite.config.ts` test block** (commit f8e5d0c). Forks baseline 91.2s wall → 32.3s with threads alone (≈2.8×), all 614 tests passing. Per-file durations show the forks pool's spawn/env-churn gaps between batches disappeared. Slowest files before → after (threads run): `log.test.tsx` 17.1s → 4.9s; `quran-reader.test.tsx` 9.5s → 3.4s; `settings.test.tsx` 9.0s → 2.2s; `quran-bookmarks.test.tsx` 7.6s → (≤2.2s band); `today.test.tsx` 6.2s → 1.8s. A single-file forks run showed the pathology directly: Duration 53.12s of which tests were only 6.06s (environment 19.44s, import 12.87s, setup 10.35s).
2. **`--no-isolate` rejected**: threads+no-isolate measured 39.1s (slower than isolated threads at 32.3s; slowest file 8.6s vs 4.9s) and carries cross-file state-leak risk. Isolation stays at the default `true`.
3. **Lazy DOM setup in `src/test/setup.ts`** (commit f8e5d0c). Testing Library + jest-dom are now imported (dynamic import) only when `window` exists; the 31 pure-node suites (`src/lib/*.test.ts`, `e2e/helpers/*.test.ts`) skip that import. Verified first that no node-env file uses jest-dom matchers or `@testing-library/react` (script in evidence). Aggregate setup CPU across workers fell from 143.45s (threads-only run) to 54.71s / 52.10s (final-config runs); full-suite wall samples after both changes: 36.4s and 25.8s (vs 34.9s threads-only), with Vitest Duration 26.51s / 20.61s. HTMLMediaElement stub and jsdom `cleanup()` semantics are unchanged in DOM environments.
4. **Per-file environments**: already optimal before this phase (default `node`; `// @vitest-environment jsdom` on exactly the 23 `.tsx` suites) — verified, no change needed.
5. **Max workers**: left at Vitest defaults (adapts to machine core count); no evidence on this saturated box justified an override.

## Fast lane and staged-verify guidance (for tech-stack doc-sync)

Lanes (nothing removed from `pnpm verify` or CI):

| Lane | Command | When to use |
|---|---|---|
| Inner loop | `pnpm test:fast` (`vitest run --changed`) | While editing: runs tests related to files changed in the working tree. Note it widens to the full suite when config/setup files change (observed behaviour, by design). |
| Inner loop, targeted | `pnpm exec vitest run <path-or-pattern>` / `pnpm test:watch` | Single-suite debugging during development. |
| Standard local gate | `pnpm test` | Before committing: full unit suite (~15–35s on this machine). |
| Coverage gate | `pnpm test:coverage`, `pnpm test:diff-coverage`, `pnpm coverage:diff` | Before pushing changes that touch product code. |
| E2E | `pnpm e2e` | Parallel by default now (4 workers locally / 2 in CI, fullyParallel); ~1 min locally. |
| Full gate (CI parity) | `pnpm verify` | Pre-PR: all 13 steps including Rust fmt/clippy and `cargo test --workspace`. |

Suggested staged sequence for a typical change: edit → `pnpm test:fast` → `pnpm test` → `pnpm test:coverage` (if product code changed) → `pnpm e2e` (if UI/e2e-relevant) → `pnpm verify` before opening/updating the PR.

## E2E parallelism detail

- Serial baseline (original config, workers 1): **348.8s**, 75 passed / 1 failed (adhan `page.goto` 30s timeout while the dev server was cold under load). Playwright reported 5.7m.
- Experiment `--workers=4` (fullyParallel still false): **97.0s**, 76/76 passed.
- Shipped config `pnpm e2e` (`fullyParallel: true`, `workers: isCI ? 2 : 4`): **62.1s**, 76/76 passed (Playwright 1.0m).
- CI safety: `retries: isCI ? 1 : 0` and `trace: 'on-first-retry'` unchanged; `forbidOnly: isCI` unchanged. No CI sharding added — with 2 workers/fullyParallel each of the 3 OS runners finishes in roughly half the previous serial time, and sharding would add matrix/check-name churn for little gain; revisit only if CI durations say otherwise.
- Isolation basis: each test installs its own mock Tauri (`installMockTauri(page)`) with fresh page context + `localStorage rafiq:e2e:mock`; the single shared webServer is a read-only Vite dev server; native-mode per-test dirs (`e2e/helpers/isolated-dir.ts`) are per-worker-process state. No `test.describe.serial` / `.serial` usage anywhere in `e2e/`.

## Test-count and skip accounting

| Metric | Baseline (this machine, JSON) | Final |
|---|---|---|
| Test files | 54 | 54 |
| Tests total | 614 | 614 |
| Passed | 613 (1 load flake, passes alone and in all later runs) | 614 |
| Failed | 1 (flake, see Commands table) | 0 |
| Pending/skipped | 0 | 0 |
| Todo | 0 | 0 |

Zero new skips/todos; no test file or test body was edited (diff contains no `*.test.*` changes).

## CI confirmation

`git diff aaaabad..HEAD` touches only `package.json`, `playwright.config.ts`, `src/test/setup.ts`, `vite.config.ts` (23 insertions, 9 deletions). `.github/workflows/ci.yml` and `.github/workflows/e2e.yml` are **unchanged** (empty diff): the CI job/step set, required checks, retry/trace behaviour and native-smoke jobs are identical to before. The only CI-visible behaviour change is through `playwright.config.ts` (workers/fullyParallel) and the faster Vitest pool, both via the existing job commands.

## Evidence paths

- `.conductor/evidence/baseline.json` — baseline JSON reporter output (per-file timings, counts)
- `.conductor/evidence/baseline-stdout.txt`
- `.conductor/evidence/threads.json`, `.conductor/evidence/threads-stdout.txt` — threads experiment
- `.conductor/evidence/threads-noisolate.json`, `.conductor/evidence/threads-noisolate-stdout.txt` — isolate:false experiment (rejected)
- `.conductor/evidence/final-test.txt` (threads only), `final-test2.txt`, `final-test3.txt` (final config samples)
- `.conductor/evidence/test-fast.txt` — `pnpm test:fast` verification run
- `.conductor/evidence/coverage.txt` — `pnpm test:coverage` output
- `.conductor/evidence/diff-coverage.txt` — `pnpm test:diff-coverage` output
- `.conductor/evidence/e2e-serial.txt` — serial baseline (348.8s, 75/76)
- `.conductor/evidence/e2e-parallel4.txt` — `--workers=4` experiment (97.0s, 76/76)
- `.conductor/evidence/e2e-final.txt` — final config `pnpm e2e` (62.1s, 76/76)
- `.conductor/evidence/verify.txt` — full `pnpm verify` transcript (fails at check:rust, toolchain)
- `.conductor/evidence/check-dom-matchers.mjs` — audit proving no node-env suite needs jest-dom/RTL from setup

## Deviations

- None within Touches. No test files, workflows, lockfiles or product files were modified; no dev-dependency changes.
- Environment deviation (not a code deviation): `pnpm verify`'s Rust leg (`check:rust`, `cargo test --workspace`) could not execute on this machine — installed rustc is 1.92.0 while locked `tauri-plugin-dialog@2.9.0` and `tauri-plugin-fs@2.8.0` require rustc 1.94. Only toolchain 1.92 is installed (`rustup toolchain list` shows just `stable` = 1.92.0); installing a new toolchain on this shared, saturated box was judged out of scope. The failure is pre-existing on the base commit (this phase's diff contains no Rust/Cargo changes) and must be covered by PR CI's toolchain. All eight JS-side verify steps passed in the same run.

## Notes

- Absolute timings on this machine are depressed/variable because of extreme parallel load (100% CPU, ~102 node processes). Ratios (forks 91.2s → threads 32.3s → final 25.8–36.4s; e2e serial 348.8s → parallel 62.1s) and Vitest aggregate breakdowns (setup 143s → ~53s CPU) are the load-bearing evidence.
- The tower's 184.5s baseline is ~2× this machine's forks baseline, so the ≤60s target on the tower, while projected at ~55–65s after both changes, should be confirmed with one timed `pnpm test` there. If it lands above 60s, the named remaining bottleneck is jsdom environment creation + module import for the 23 `.tsx` suites (see AC-1), not pool startup anymore.
- Baseline single failure (`quran-reader` nested-controls role query) reproduced only in the first, forks-under-load run; it passed alone (21/21) and in every threads/final full run (614/614). Recorded here so the count reconciliation (613 vs 614 baseline passed) is auditable.
- `test:fast` uses Vitest's `--changed`; its observed widening to the full suite when config files change is the safe direction and is documented in the lane table above.

## Primary independent verification (2026-12-09)

Re-run by the primary conductor on this machine (still under heavy parallel-track load):

| Command | Exit | Summary |
|---|---|---|
| `pnpm test` (1st run) | 1 | 613/614 — one load flake: `command-palette.test.tsx` timing timeout under ~89 concurrent node processes; that file alone passes 22/22 (7.87s) |
| `pnpm test` (rerun) | 0 | 54 files / 614 tests passed, 0 skipped/todo; Vitest Duration 25.64s, wall 33.4s |
| `pnpm test:coverage` | 0 | Statements 80.15% (2019/2519) — identical to subagent run; `all: true` unchanged |
| `pnpm test:diff-coverage` | 0 | 21/21 passed |
| `pnpm e2e` (timed) | 0 | 76/76 passed, wall 98.6s under load (serial baseline was 348.8s) |
| `pnpm verify` | 101 | All JS-side steps passed (614/614 unit in 34.60s Duration, packs 7, audit 29, diff-coverage 21, native-smoke 89, schema-compat 13); stops only at `check:rust` — local rustc 1.92.0 < 1.94 required by locked Tauri plugins. Rust leg deferred to PR CI toolchain. |

Phase guard: no `phase_guard.py` exists in this repository (manual equivalent, as in prior tracks) — `git diff aaaabad..HEAD` audited directly: only `package.json`, `playwright.config.ts`, `src/test/setup.ts`, `vite.config.ts`, all within Phase 1 Touches; `.github/workflows/` diff empty; no secrets; working tree clean apart from this evidence file and ignored artifacts.
