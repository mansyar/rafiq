# Review — 20261209-e2e-ci-walltime

- Date: 2026-12-09
- Reviewer: conductor-reviewer delegate on `opencode-go/muse-ember-1.1-free`
- Range: `2464e29f8e091d98cd0917bf14aa48c1a42946c3..e1ba9ac`
- **Verdict: PASS** — no blockers.

## Findings

| # | Severity | Location | Requirement | Finding |
|---|---|---|---|---|
| F1 | minor | `.github/workflows/e2e.yml:55` | FR-2, NFR-1 | Cache key had no arch/payload-variant segment; latent wrong-arch/shell-less exact-hit risk if the matrix changes. |
| F2 | nit | `.github/workflows/e2e.yml:71` | FR-2 | Linux cache-hit runs full `install-deps chromium` against a shell-only payload (safe superset, slightly slower). |
| F3 | nit | `playwright.config.ts:32` | AC-4, FR-1 | Comment stated "hosted runners expose 4 cores" as fact before any PR-CI run. |
| F4 | nit | `plan.md:33` | AC-1, AC-2 | P1.T3.2 checked complete while AC-1/AC-2 correctly marked `pending-pr-ci`. |
| F5 | nit | `conductor/tech-stack.md:525` | NFR-1, Touches | Post-phase doc-sync outside Phase 1 Touches but inside spec NFR-1's conductor-artifacts allowance; note in PR body. |

Reviewer summary (verified): cache gating matrix complete and partial-restore-safe;
`--only-shell` valid for Playwright 1.65.2 and safe (no headed launches under `e2e/`);
workers change is the only behavioural config change (retries/trace/a11y untouched);
job name/matrix and failure-artifact uploads unchanged; implementation confined to
Touches (`ci.yml` untouched — sibling track disjoint); evidence honest about pending
PR-CI proof and the negative runner-minute delta.

## Fixes (round 1)

- **F1 fixed**: cache key/restore-prefix now
  `${{ runner.os }}-${{ runner.arch }}-playwright-shell-v1-${{ hashFiles('pnpm-lock.yaml') }}`.
- **F3 fixed**: comment softened to "≈4 cores; PR CI to confirm".
- **F4 fixed**: P1.T3.2 annotated "(PR-CI proof pending …)" — resolved once the
  primary appends PR timings to `phase-1.md`.
- **F5 fixed** (process): noted for the PR body.
- Verification after fixes: YAML parses; `pnpm check:ui` exit 0 (Biome 250 files + tsc).

## Overrides

- **F2 deferred**: keep `install-deps chromium` (full-browser deps) on the Linux
  cache-hit path. It is a safe superset of the headless-shell requirements, and
  changing it before PR CI proves the shell payload works on every leg would trade a
  known-safe step for an unproven one to save a few apt seconds. Revisit after the
  track PR's Ubuntu leg is green warm.

## PR-CI fix round (post-review, commit `d2f6dff`)

Cold PR run 48297842278 disproved two review-era assumptions: macOS Intel at
workers=4 failed 2 heavy specs (+2 flaky), and the Windows cold shell download
(2m57s) kept that leg at 5m17s. Fix (primary, inside Touches): macOS runs
workers=2 × 2 shards via the `PW_WORKERS` matrix; Windows/Ubuntu unchanged
(workers=4, original check names); shard-suffixed failure artifacts. Warm run
48299557727: Windows 2m51s ✓, Ubuntu 2m20s ✓, macOS shard 1/2 2m17s ✓, shard
2/2 passed on rerun attempt 2 (1m56s; attempt 1 failed the load-sensitive
recitation FR-4 test). AC-1/AC-2 verified — see phase-1.md "PR CI results".
This supersedes the F3-era "sharding rejected" note and partially overrides
the original no-shard decision with recorded evidence (spec-sanctioned lever).
