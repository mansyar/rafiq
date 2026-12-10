# Phase 1 Verification — macOS opt-level 0

- Track: `20261210-ci-walltime-macos-smoke` — CI wall time: align macOS native smoke to opt-level 0 fast-build
- Phase: 1 — macOS opt-level 0
- Date: 2026-12-10
- Branch: `chore/20261210-ci-walltime-macos-smoke`
- Phase base: `a386ed8e7bcceb555ff0280eb9fa9a11b69c7da9` (branch head at phase start: `05ad068dd56878b6dd0a4744d347933822b4b36b`)
- Head (change commit): `34a1803a8942c5b7d5787a637079976e528db867` (`ci: build macOS native smoke at opt-level 0`); this evidence file is committed on top of it.
- Result: **verified**. PR-run verdict (P1.T3.2) recorded by primary: **ROLLBACK** — env restored to `"1"` (net no-change vs base). See the verdict section below.

## Change

P1.T2 changed only the macOS job env in `.github/workflows/ci.yml`: `CARGO_PROFILE_RELEASE_OPT_LEVEL` `"1"` → `"0"` on the `native-smoke-macos` job (line 331). No other job, step, timeout, or workflow file was touched; `release.yml` is untouched.

Site confirmation (P1.T1.2), grep of `CARGO_PROFILE_RELEASE_OPT_LEVEL` in `.github/workflows/ci.yml` before the change — exactly 4 occurrences:

| Line | Job | Value before |
|------|-----|--------------|
| 226 | `native-smoke` (Windows) | `"0"` |
| 280 | `native-smoke-installed` (Windows) | `"0"` |
| 331 | `native-smoke-macos` (macOS) | `"1"` ← only macOS occurrence, the change site |
| 406 | `native-smoke-linux` (Linux) | `"0"` |

`conductor/workflow.md` documentation check: grep for `CARGO_PROFILE_RELEASE_OPT_LEVEL` and for `native-smoke-macos` / `macOS native smoke` returned **no matches** — it does not document the macOS opt-level anywhere, so per the phase brief **no doc change was made**.

Exact diff of `.github/workflows/ci.yml`:

```diff
diff --git a/.github/workflows/ci.yml b/.github/workflows/ci.yml
index 6708539..ebceb60 100644
--- a/.github/workflows/ci.yml
+++ b/.github/workflows/ci.yml
@@ -328,7 +328,7 @@ jobs:
       # (real .app build, launch, migration, SIGTERM exit) is unchanged.
       RUSTC_WRAPPER: sccache
       SCCACHE_CACHE_SIZE: "6G"
-      CARGO_PROFILE_RELEASE_OPT_LEVEL: "1"
+      CARGO_PROFILE_RELEASE_OPT_LEVEL: "0"
       CARGO_PROFILE_RELEASE_CODEGEN_UNITS: "256"
       CARGO_PROFILE_RELEASE_LTO: "false"
     steps:
```

Scope proof: `git diff --stat` for the change commit shows `1 file changed, 1 insertion(+), 1 deletion(-)` — `.github/workflows/ci.yml` only.

## Baseline (P1.T1.1) — collected BEFORE the change

Method: `gh run view <id> --json databaseId,workflowName,event,headBranch,status,conclusion,createdAt,headSha,jobs` per run. Per run: the `macOS native smoke (launch + migration)` job (`native-smoke-macos`) total duration from job `startedAt`/`completedAt`, the `Build, launch and verify migration` step duration, and the cache-related step durations exactly as named by GitHub (`Restore sccache cache`, `Run Swatinem/rust-cache@v2`, `Post Restore sccache cache`). All runs are workflow `CI`, event `push`, branch `main`.

| Run id | DB head SHA | Run verdict | macOS job verdict | macOS job duration | Build step duration | `Restore sccache cache` | `Run Swatinem/rust-cache@v2` | `Post Restore sccache cache` |
|--------|-------------|-------------|-------------------|--------------------|---------------------|-------------------------|------------------------------|------------------------------|
| 48470972054 | `a386ed8e…b69c7da9` | success | success | 405s (6m45s) — 04:18:37Z→04:25:22Z | 256s (4m16s) | 8s | 11s | 12s |
| 48462060266 | `fa0228ea…8cffb5` | failure (other job) | success | 367s (6m07s) — 03:08:51Z→03:14:58Z | 201s (3m21s) | 22s | 16s | 8s |
| 48411354116 | `741d8f33…bafee65744f` | success | success | 303s (5m03s) — 21:38:15Z→21:43:18Z | 175s (2m55s) | 8s | 9s | 8s |
| 48326618901 | `0335c00f…c81ddbfc` | success | success | 228s (3m48s) — 14:40:03Z→14:43:51Z | 101s (1m41s) | 16s | 8s | 15s |
| 48313415119 | `2ac598cd…5dedfeaf` | success | success | 231s (3m51s) — 13:32:28Z→13:36:19Z | 114s (1m54s) | 11s | 10s | 17s |

Notes on the table:

- 5 valid baseline runs (≥3 required). In every run the macOS job and its Build step executed and concluded `success`. Run `48462060266` concluded `failure` overall due to another job; its macOS job conclusion was `success` and is included on the same basis as the others.
- Suggested starting-point run `48301883775` was attempted and excluded: `gh` returned exit 1, `failed to get run: HTTP 404: Not Found (https://api.github.com/repos/mansyar/rafiq/actions/runs/48301883775?exclude_pull_requests=true)`. No numbers were invented for it.
- Cross-check against spec observations: `48470972054` job 405s = 6.75m, Build 256s = 4.27m ✓; `48462060266` job 367s = 6.12m, Build 201s = 3.35m ✓.

Median calculation (Build-step durations across the 5 runs where the macOS job executed the Build step):

- Values (seconds): 256, 201, 175, 101, 114
- Sorted ascending: 101, 114, **175**, 201, 256
- Median = middle value = **175s (2m55s)**

Keep threshold for the PR run (FR-3): Build step ≥15% below the baseline median → ≤ 0.85 × 175s = **148.75s**.

## Commands

| Layer | Command | Exit | Summary |
|-------|---------|------|---------|
| baseline | `gh run view <id> --json databaseId,workflowName,event,headBranch,status,conclusion,createdAt,headSha,jobs` for ids `48470972054, 48462060266, 48411354116, 48326618901, 48313415119` | 0 | 5 main-branch runs extracted; durations and median 175s in the baseline table above. |
| baseline | `gh run view 48301883775 --json …` | 1 | `HTTP 404: Not Found` — run not found via API; excluded, no numbers invented. |
| site | `grep CARGO_PROFILE_RELEASE_OPT_LEVEL .github/workflows/ci.yml` | 0 | 4 occurrences (lines 226/280/331/406); only line 331 (macOS) was `"1"`. |
| docs | `grep CARGO_PROFILE_RELEASE_OPT_LEVEL` and `grep native-smoke-macos\|macOS native smoke` in `conductor/workflow.md` | 0 (no matches) | workflow.md does not document the macOS opt-level → no doc change. |
| gate (attempt 1) | `pnpm verify` | 1 | Unrelated flake: 1 UI test failed — `src/components/command/command-palette.test.tsx > wraps with arrows, jumps with Home/End and tracks aria-activedescendant` (expected `_r_3_-option-10`, received `_r_3_-option-15`) while Rust compilation ran in parallel lanes; 732/733 tests passed, all other lanes ok. A ci.yml-only env change cannot affect Vitest. |
| diagnostic | `pnpm exec vitest run src/components/command/command-palette.test.tsx` | 0 | 22/22 tests passed in isolation (2.06s) — confirms the attempt-1 failure was load-related flake, not a regression. |
| gate (attempt 2) | `pnpm verify` | 0 | 10/10 steps passed in 29.00s (check:versions, check:rust, check:ui, cargo test 194+303+6+1 passed, pnpm test 733 passed, test:packs, test:audit, test:diff-coverage, test:native-smoke, test:schema-compat). |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|----|-----------|----------|--------|
| FR-1 | macOS job `CARGO_PROFILE_RELEASE_OPT_LEVEL` `1`→`0`; sccache setup, codegen-units, LTO, every other job/workflow and `release.yml` unchanged | Exact diff above (1 line, line 331); `git diff --stat` shows only `.github/workflows/ci.yml` | pass |
| FR-2 | ≥3 recent main-run macOS job + Build-step durations recorded before the change (run ids cited) | Baseline table: 5 runs (`48470972054`, `48462060266`, `48411354116`, `48326618901`, `48313415119`), collected before the edit | pass |
| FR-3 (baseline side) | Baseline median established for the keep/rollback rule | Median Build step = 175s; keep threshold ≤148.75s stated above | pass (baseline side) |
| FR-3 / AC-2 (PR side) | PR-branch run: keep only if Build step ≥15% below baseline median with the job green; otherwise rollback to `"1"`; verdict recorded with numbers. AC-2 also requires the PR-run duration in evidence | PR run `48495413529`: Build step 256s vs ≤148.75s keep threshold → **ROLLBACK**, env restored to `"1"` (see verdict section) | pass (verdict recorded) |
| FR-4 (local side) | macOS smoke still verifies launch + migration; job `success` on the PR run (and post-merge on merge-push) | Local side: nothing about the job's steps/proof changed (env value only); `pnpm verify` includes `test:native-smoke` (89 passed). PR run macOS job conclusion `success` (336s) | pass |
| AC-1 | Diff touches only the macOS job env (`opt-level=0`) and, if applicable, the `workflow.md` note; all other jobs and `release.yml` byte-identical | 1-line diff in the macOS env block; `conductor/workflow.md` does not document the opt-level (grep: no matches) so no note was needed; `release.yml` untouched | pass |
| AC-2 | Evidence tables ≥3 baseline durations (run ids) and the PR-run duration; keep/rollback verdict per FR-3 ≥15% rule with numbers stated | Baseline table + PR-run duration 256s and ROLLBACK verdict below | pass |
| AC-3 | PR-branch CI run's macOS job conclusion is `success` (run id, per-job conclusion named) | Run `48495413529`, `macOS native smoke (launch + migration)` = `success` (all 10 CI jobs success, named below) | pass |
| AC-4 | `pnpm verify` exits 0 | Attempt 2 exit 0, 10/10 steps (attempt 1 flake documented in Commands) | pass |

## PR-run verdict (P1.T3.2): pending-by-design — primary records after PR CI

> **PR-run verdict (P1.T3.2): pending-by-design — primary records after PR CI.**
>
> Keep rule (spec FR-3, quoted): "keep only if the Build step is ≥15% below the FR-2 baseline median with the job green; otherwise roll the env back to `1` on the branch (net no-change) and record the verdict with numbers."
>
> Baseline median Build step (FR-2): **175s** → keep requires the PR run's `Build, launch and verify migration` step ≤ **148.75s** AND the `macOS native smoke (launch + migration)` job concluding `success`. Anything else → rollback the env to `"1"`. No timeout changes are permitted.
>
> Spec edge-case guards (spec.md Edge Cases): if the PR run is ambiguous (inside the ±15% band), re-run once via an empty push before deciding — judge on the Build step against the baseline median, not a single job total; a launch/migration drive portion ballooning >1m vs baseline counts as criterion unmet → rollback; on a cold sccache cache, judge the Build step net of gross cache misses only if the restore steps show an anomaly, and state it explicitly.
>
> This phase deliberately does not attempt the PR-run verdict (primary-only step after PR creation, as in the `20261210-ci-walltime-linux-smoke` precedent). The primary appends the PR run id, macOS job duration/conclusion, Build-step duration, and the keep/rollback verdict here after PR CI.

## PR-run verdict (P1.T3.2) — recorded by primary, 2026-12-10: ROLLBACK

- PR: https://github.com/mansyar/rafiq/pull/57 (head at CI: `a613faa42eee94800d77834bf869c47e61d94557`)
- CI run: **48495413529** (`pull_request`, conclusion `success`); E2E (Tauri) run 48495413516 also `success`. All 14 checks passed.
- Per-job conclusions (CI run 48495413529, all `success`): `Windows native smoke (migration + IPC)`, `Frontend (biome, tsc, vitest)`, `Dependency audit (Cargo, npm)`, `Accessibility (axe, Chromium)`, `Linux native smoke (WebDriver, Xvfb)`, `Rust lint (fmt, clippy)`, `Windows native smoke (installed package)`, `Rust test + coverage`, `macOS native smoke (launch + migration)`, `Changed-line coverage (80%)`.
- macOS job: **336s**, conclusion `success`. `Build, launch and verify migration` step: **256s**, `success`.
- Cache steps: `Restore sccache cache` 12s; `Run Swatinem/rust-cache@v2` 1s; `Post Restore sccache cache` 11s — within/near baseline ranges (8–22s / 8–16s / 8–17s); no gross restore anomaly.
- Rule application: keep requires Build step ≤148.75s AND job `success`. Job `success` ✓; Build 256s is +46% vs the 175s median and 72% above the keep threshold. The spec's ±15% ambiguous band around the median is [148.75s, 201.25s]; 256s lies outside it, so no empty-push re-run applies. With no restore-step anomaly, no net-of-misses adjustment is permitted.
- **Verdict: ROLLBACK.** The env was restored to `"1"` on the branch; `.github/workflows/ci.yml` is byte-identical to base `a386ed8e` (verified: empty `git diff <base> -- .github/workflows/ci.yml`). Net track change: conductor evidence only.

## Deviations

None. Scope stayed within the phase contract: `.github/workflows/ci.yml` (macOS job env only) plus this evidence file. `conductor/workflow.md` was not edited because grep confirms it does not document the macOS opt-level (recorded above). No timeout was changed; `release.yml` untouched; plan.md/spec.md/metadata and other conductor docs untouched.

## Notes

- The first `pnpm verify` attempt failed on a single unrelated UI test under heavy parallel compile load; the same test passes in isolation (22/22) and the full gate passed on retry (exit 0, 10/10). This is recorded in the Commands table rather than hidden.
- `pnpm verify` prints a pre-existing console warning in `streaming-file-picker` tests during the run; it also appears in the passing attempt and is unrelated to this change.
- A scratch baseline-extraction script was used during collection and deleted before commit; all extracted numbers live in the baseline table above.
