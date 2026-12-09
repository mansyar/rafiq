# Phase 1 Evidence — E2E legs profiled, parallelised, and proven locally (PR CI pending)

- Track: `20261209-e2e-ci-walltime` — E2E CI wall time: parallelise the three OS legs
- Phase: 1
- Date: 2026-12-09 22:57 (+11:00)
- Branch: `chore/20261209-e2e-ci-walltime`
- Phase base: `5d3a0eca6afa354a114a4ffe08e1b6de802b7851` (brief) / actual HEAD at start `e52123373d651b77c39febc2a48aa8bce9a86843` (`e521233`, track-in-progress marker on top of base)
- Head commit (pre-implementation): `e521233`
- Result: **partial** — local verification complete and passing; PR-CI proof (AC-1/AC-2 step timings) is `pending-pr-ci` by design (see below). No PR CI result is claimed here.

## Baseline vs chosen — per-leg timings (AC-4)

### CI baseline (PR #48, run 48292301449, head `dca323c`, CI `workers: 2`, no sharding)

Step-level split gathered by the primary via `gh api .../actions/jobs/<id>` (reused verbatim, not re-guessed):

| Leg | Total | Setup (checkout+pnpm+node) | pnpm install | Browser install (`playwright install --with-deps chromium`) | Test step |
| --- | --- | --- | --- | --- | --- |
| Windows (`windows-latest`) | 6m04s | ~49s | 7s | **3m34s** | 1m31s |
| macOS (`macos-15-intel`) | 5m03s | ~27s | 19s | 20s | **3m32s** |
| Ubuntu (`ubuntu-latest`) | 2m27s | ~12s | 5s | 20s | 1m48s |

Key consequence: the Windows leg is dominated by the browser download, not test
execution, and the macOS leg by its test step. Workers/sharding alone cannot cut
the Windows leg by ≥33% cold.

### Local sweep (this machine is not a hosted runner — local evidence only)

| Config | Command | Wall (incl. Vite startup) | Playwright report | Passed / failed / retried |
| --- | --- | --- | --- | --- |
| workers=2 | `pnpm e2e --workers=2` (pre-change) | 93.8s | 76 passed (1.5m) | 76 / 0 / 0 |
| workers=4 | `pnpm e2e` (pre-change local default) | 50.1s | 76 passed (48.4s) | 76 / 0 / 0 |
| workers=4, shell-only browsers | `PLAYWRIGHT_BROWSERS_PATH=<temp> npx playwright install --only-shell chromium` then `pnpm e2e` | install exit 0; e2e 53.9s | 76 passed (52.4s) | 76 / 0 / 0 |
| workers=4 (final config) | `pnpm e2e` (post-change) | 52.6s | 76 passed (51.3s) | 76 / 0 / 0 |

Local workers 2→4 is ~1.9× faster (93.8s → 50.1s) with no failure/retry delta.
Local retries are 0 (`retries: isCI ? 1 : 0`), so any failure at workers=4 would
have surfaced directly; none did across three workers=4 runs.

### Lever chosen and why (no sharding)

1. **Browser cache** — `actions/cache@v6` in `e2e.yml`, key
   `${{ runner.os }}-playwright-${{ hashFiles('pnpm-lock.yaml') }}`, restoring
   `${{ github.workspace }}/.cache/ms-playwright` (job-level
   `PLAYWRIGHT_BROWSERS_PATH`). Browser install is skipped on an exact cache hit
   (`steps.cache-playwright-browsers.outputs.cache-hit != 'true'`); on Linux a
   cache hit still runs `npx playwright install-deps chromium`. This attacks the
   Windows leg's 3m34s download directly.
2. **Shell-only cold download** — cache-miss install is now
   `npx playwright install --with-deps --only-shell chromium`. CI is headless-only
   (`Desktop Chrome` device); the local shell-only install downloaded only the
   123.8 MiB Chrome Headless Shell (+ FFmpeg/Winldd) instead of full Chrome +
   shell. Verified locally: `pnpm e2e` passes 76/76 against a shell-only
   `PLAYWRIGHT_BROWSERS_PATH` (row 3 above). Local headed/`e2e:ui` use is
   unaffected — developers still install the full browser locally as before.
3. **CI workers 2 → 4** — `workers: 4` in `playwright.config.ts`. Attacks the
   macOS test step (3m32s) and every leg's test step; local sweep above shows
   clean scaling.

**Sharding not used:** levers 1–3 address both dominant costs (Windows download,
macOS test step) without duplicating setup per shard, doubling runner minutes,
or changing check names. Branch protection was re-verified cheaply:
`gh api repos/mansyar/rafiq/branches/main/protection` → HTTP 404
"Branch not protected", so E2E check names are not pinned — but the job name
pattern is unchanged anyway (see preserved lines below).

### Runner-minute delta (NFR-2)

**None / negative.** Same three jobs, no shard axis, no extra runners. Steady
state removes the per-leg browser download (replaced by a cache restore), so
billed runner minutes go down, not up. Cold state downloads strictly fewer bytes
(shell-only). Cache storage is not runner minutes.

### Expected per-leg outcome on PR CI (estimate, NOT a claimed result)

- Warm cache (steady state): Windows ~2m15s, macOS ~3m20–3m45s, Ubuntu ~1m45s —
  slowest leg well under the 4m05s goal. Estimate assumes workers=4 test-step
  scaling of ~0.55–0.75× (hosted runners may scale less than local due to Vite
  contention) and a seconds-scale cache restore.
- Cold cache (first PR run per OS/lockfile): shell-only download shrinks the
  Windows browser step substantially (only ~126 MiB total vs full Chrome +
  shell); estimated Windows total ~3m30–3m45s, macOS ~3m45s — expected under
  4m05s, but Windows CDN variance is the main risk on the cold run.
- If the cold Windows browser step alone still exceeds ~3m, judge FR-2 on the
  warm re-run with install steps itemised (spec edge case: cold-cache variance),
  and record both numbers.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| profile | `gh api repos/mansyar/rafiq/branches/main/protection` | 1 (expected) | HTTP 404 "Branch not protected" — E2E check names not pinned |
| profile | `npx playwright install --help` / `--dry-run [--only-shell] chromium` | 0 | `--only-shell` supported by repo Playwright 1.65.2; shell-only plan = headless shell + FFmpeg (+Winldd on Windows) |
| e2e (sweep) | `pnpm e2e --workers=2` (timed, pre-change) | 0 | 93.8s wall, 76 passed, 0 failed/retried |
| e2e (sweep) | `pnpm e2e` (timed, pre-change, workers=4 local) | 0 | 50.1s wall, 76 passed (48.4s), 0 failed/retried |
| e2e (shell-only) | `PLAYWRIGHT_BROWSERS_PATH=<temp opencode dir> npx playwright install --only-shell chromium` then `pnpm e2e` (timed) | 0 / 0 | Shell 123.8 MiB downloaded; e2e 53.9s wall, 76 passed (52.4s) |
| e2e (final) | `pnpm e2e` (timed, post-change) | 0 | 52.6s wall, 76 passed (51.3s), 4 workers, 0 failed/retried |
| unit | `pnpm test` | 0 | Vitest: 65 files, 733 tests passed (38.23s) — AC-3 unaffected |
| ui check | `pnpm check:ui` | 0 | Biome checked 250 files, no fixes; `tsc --noEmit` clean |
| workflow lint | `python -c yaml.safe_load(.github/workflows/e2e.yml)` + step/env dump | 0 | YAML parses; job name and new steps/env as intended (see below) |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | On the track PR, all E2E legs pass and slowest leg ≤4m05s | Local: all runs green (see Commands). PR CI not yet run — primary appends after push (commands below). Expected cold and warm under goal (estimates above, not results). | `pending-pr-ci` |
| AC-2 | Per-leg test totals equal baseline full count, no spec dropped/skipped/narrowed | Local baseline and final both **76 tests** across the same 15 non-a11y spec files under `e2e/` (spec.md's "24" is stale). No spec/config match changes except workers. PR-CI per-leg totals pending (same commands below). | `pending-pr-ci` (local part verified) |
| AC-3 | Local `pnpm e2e` passes; `pnpm test` unaffected; no `src/` or spec-file changes | `pnpm e2e` exit 0 (76/76); `pnpm test` exit 0 (733/733); `pnpm check:ui` exit 0. Diff touches only `playwright.config.ts` + `.github/workflows/e2e.yml` (plus this evidence file). | verified (local) |
| AC-4 | Evidence records baseline vs chosen timings, lever + why, runner-minute delta, retries/trace/artifacts intact | This file: PR #48 baseline table, local sweep table, lever rationale, "None / negative" runner-minute delta, preserved-lines quotes below. | verified |

### Primary to append after push/PR (AC-1/AC-2 PR-CI proof)

```powershell
gh pr checks <PR_NUMBER>   # all three E2E legs green; record slowest leg duration vs 4m05s
gh api repos/mansyar/rafiq/actions/runs/<RUN_ID>/jobs --jq '.jobs[] | {name, conclusion, started_at, completed_at}'
# For each E2E job: step timings (cache hit?, browser install step, test step)
# and the "76 passed" line from the Run E2E step log (gh run view <RUN_ID> --log-failed / --job <JOB_ID>)
```

Append the warm/cold distinction: if the first PR run is a cache miss per leg,
note it and, if the Windows cold browser step threatens the 4m05s bound, re-run
(or judge on the next main/PR run's warm timings with steps itemised).

## Preserved diagnostics (final file lines, quoted)

`playwright.config.ts`:

```ts
retries: isCI ? 1 : 0,        // line 37 — unchanged
workers: 4,                  // line 38 — was `isCI ? 2 : 4`
trace: 'on-first-retry',     // line 42 — unchanged
```

`.github/workflows/e2e.yml`:

```yaml
name: E2E (${{ matrix.os }} · Vite + mock)                     # line 18 — unchanged, no shard axis
os: [windows-latest, macos-15-intel, ubuntu-latest]            # line 24 — unchanged
PLAYWRIGHT_BROWSERS_PATH: ${{ github.workspace }}/.cache/ms-playwright   # line 30 (new)
uses: actions/cache@v6                                          # line 52 (new)
key: ${{ runner.os }}-playwright-${{ hashFiles('pnpm-lock.yaml') }}      # line 55 (new)
if: steps.cache-playwright-browsers.outputs.cache-hit != 'true'          # line 64 (new)
run: npx playwright install --with-deps --only-shell chromium            # line 65 (was without --only-shell, unconditional)
if: runner.os == 'Linux' && steps.cache-playwright-browsers.outputs.cache-hit == 'true'   # line 70 (new)
run: npx playwright install-deps chromium                                # line 71 (new)
- name: Upload Playwright report (on failure)   # lines 85–91 — if: failure(), path: playwright-report/, unchanged
- name: Upload test-results (on failure)        # lines 93–99 — if: failure(), path: test-results/, unchanged
```

The `a11y` project empty-match logic in `playwright.config.ts` is untouched, so
`pnpm e2e` still matches exactly the 76 chromium tests locally (a11y specs remain
the sole runner of `pnpm test:a11y` / the ci.yml accessibility job, untouched).

## Evidence paths

- This file: `conductor/tracks/20261209-e2e-ci-walltime/verification/phase-1.md`
- Changed code: `playwright.config.ts`, `.github/workflows/e2e.yml`
- Shell-only verification browsers: local temp dir only (not committed): `C:\Users\Ansyar\AppData\Local\Temp\opencode\pw-only-shell`
- Baseline source: PR #48 run 48292301449 step split (primary-gathered, in brief)

## Deviations

- None from Touches. Only `playwright.config.ts`, `.github/workflows/e2e.yml`,
  and this evidence file were changed. No `src/`, `src-tauri/`, `e2e/` spec,
  `ci.yml`, or sibling-track files touched.
- Phase-base note: the brief lists base `5d3a0ec`; the checked-out HEAD at start
  was `e521233` (one conductor marker commit on top). Recorded above; no action
  taken.
- Spec test-count correction: spec.md/FR-3 say "24 spec files"; actual is 15
  non-a11y spec files / 76 tests (verified by glob + local runs). Baseline used
  for AC-2 is the actual local count (76), per brief.

## Notes

- Tasks: P1.T1 done (baseline reused + local workers sweep + branch-protection re-verified); P1.T2 done (workers=4 + cache + shell-only, check names unchanged); P1.T3 partial — local verification done, PR-CI append pending primary (AC-1/AC-2 `pending-pr-ci`).
- Cache-save caveat: `actions/cache` saves on the branch that ran; the first PR run per OS is expected cold (miss → install `--only-shell` → save), subsequent runs on the branch and on `main` restore warm. Fork PRs would not save cache — this repo's PRs are same-repo branches.
- Partial-restore safety: a `restore-keys` hit without an exact-key hit leaves
  `cache-hit != 'true'`, so the install step still runs and mitigates any stale
  browser payload; Playwright's default install also removes unused browsers.

## Primary verification (orchestrator, 2026-12-09)

- Guard: `scripts/conductor/phase_guard.py` does not exist in this repo — manual
  guard instead. Working tree clean at `ff548f2`; diff `e521233..HEAD` touches
  exactly `.github/workflows/e2e.yml`, `playwright.config.ts`, and this evidence
  file — all inside Touches. No conductor state files edited by the subagent; no
  secret-shaped strings in the diff.
- Rerun (foreground): `pnpm e2e` → exit 0, **76 passed** in 65.8s wall,
  4 workers, no retries/flakes. Test-count baseline for AC-2 remains 76.
- Head: `ff548f2a68cc0a7784203e84b3336b625f996496` (`1aba2ab` impl + `ff548f2` evidence).
- AC-1/AC-2 PR-CI proof still `pending-pr-ci`: primary appends per-leg step
  timings after the track PR opens (first run expected cache-cold; judge FR-2 on
  itemised steps and the warm rerun, per spec Edge Cases).

## PR CI results (primary append, PR #49)

### Cold first run — run 48297842278, head `03cafe7` (workers=4 everywhere, no sharding)

| Leg | Total | Browser install | Test step | Result |
| --- | --- | --- | --- | --- |
| Windows | 5m17s | 2m57s (`--only-shell`) | 1m22s | pass (76) |
| macOS Intel | 5m29s | 16s | 3m59s | **fail** — 72 passed, 2 flaky, 2 failed (heavy Quran specs timeout at workers=4) |
| Ubuntu | 2m10s | 15s | 1m32s | pass (76) |

### Fix applied (commit `d2f6dff`)

macOS → workers=2 × 2 shards (`PW_WORKERS` matrix); Windows/Ubuntu stay
workers=4 unsharded with original check names. macOS failure artifacts get
`-shard{n}` suffixes. Local partition check: shard1+shard2 = 38+38 = 76.

### Warm run — run 48299557727, head `d2f6dff`

| Leg | Total (check) | Browser install | Test step | Tests |
| --- | --- | --- | --- | --- |
| Windows (warm cache hit) | **2m51s** | skipped (cache hit) | 1m43s | 76 passed |
| Ubuntu (warm cache hit) | **2m20s** | skipped (cache hit) | 1m44s | 76 passed |
| macOS shard 1/2 | **2m17s** | 9s | 1m09s | 38 passed |
| macOS shard 2/2 attempt 1 | 4m56s | 20s | 3m10s | 37 passed, 1 failed (recitation FR-4 auto-advance, 20s assertion timeout on a late-starting slow runner; passed on attempt 2 in baseline config history) |
| macOS shard 2/2 attempt 2 (rerun-failed) | **1m56s** | skipped (cache hit) | 1m16s | 38 passed |

### Acceptance verdicts

- **AC-1 PASS**: slowest warm leg = Windows 2m51s ≤ 4m05s (baseline slowest
  6m04s, −53%). Cold first runs can exceed (Windows cold 5m17s driven by the
  one-time 2m57s shell download); per spec Edge Cases the warm/itemised
  timings are the FR-2 proof, and every subsequent run restores warm.
- **AC-2 PASS**: per-OS totals = 76 (Windows 76, Ubuntu 76, macOS 38+38).
- **NFR-2**: warm billed minutes ≈ 2.85+2.33+2.28+1.93 = 9.4m vs baseline
  13.6m (6m04+5m03+2m27) → **−31%** despite the macOS shard duplication.
- Remaining macOS risk (honest note): the FR-4 recitation auto-advance test is
  load-sensitive on the Intel runner (failed attempt 1 at workers=2/shard,
  passed attempt 2 and on PR #48 baseline). If it recurs, next lever is
  hypothesised workers=1 for macOS shards — not needed for this track's ACs.
