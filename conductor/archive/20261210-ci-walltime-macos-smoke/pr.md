## Summary

Builds the macOS native-smoke CI job at `CARGO_PROFILE_RELEASE_OPT_LEVEL=0`
instead of `1`, aligning it with the Windows and Linux jobs. This is the
third step in the CI wall-time series (after Windows and Linux): the smoke
job only launches the app and drives a migration, so unoptimized codegen
should cut the macOS Build step materially. Keep/rollback was decided by the
PR-branch CI run per FR-3: Build step 256s vs the 175s baseline median
(keep ≤148.75s) → criterion unmet, env rolled back to `1` (net no-change).
The verdict with numbers is recorded in the track evidence; this PR
therefore carries conductor evidence only.

## Track

- **ID:** `20261210-ci-walltime-macos-smoke`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261210-ci-walltime-macos-smoke/spec.md`](conductor/archive/20261210-ci-walltime-macos-smoke/spec.md)
- **Plan:** [`conductor/archive/20261210-ci-walltime-macos-smoke/plan.md`](conductor/archive/20261210-ci-walltime-macos-smoke/plan.md)
- **Review:** [`conductor/archive/20261210-ci-walltime-macos-smoke/review.md`](conductor/archive/20261210-ci-walltime-macos-smoke/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Baseline and align macOS opt-level | 5-run baseline (median Build step 175s), one-line env change, local gate | verified | `7d0f83b` | PR-run verdict (P1.T3.2): ROLLBACK — Build step 256s > 148.75s threshold |

## Requirements

- [x] `FR-1` — macOS job env `CARGO_PROFILE_RELEASE_OPT_LEVEL` `1` → `0`, only that line
- [x] `FR-2` — ≥3 baseline main-branch macOS durations recorded before the change (5 runs, median Build step 175s)
- [x] `FR-3` — keep only if PR Build step ≥15% below baseline median with job green, else rollback (verdict: ROLLBACK, Build 256s > 148.75s, env restored to `1`)
- [x] `FR-4` / `AC-3` — macOS job `success` on the PR run (run 48495413529, 336s, all per-job conclusions `success`)
- [x] `AC-1` — diff limited to the macOS env; all other jobs and `release.yml` byte-identical
- [x] `AC-4` — `pnpm verify` exits 0

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| gate | `pnpm verify` | pass (exit 0, 10/10; primary re-run after squash) | `conductor/archive/20261210-ci-walltime-macos-smoke/verification/integrated.md` |
| baseline | `gh run view` (5 main runs) | pass (evidence spot-checked by primary) | `conductor/archive/20261210-ci-walltime-macos-smoke/verification/phase-1.md` |

## Review

- **Verdict:** `PASS WITH FINDINGS`
- **Rounds:** 1
- **Fixed:** 1 finding (F1, Low — spec edge-case guards added to verdict instructions)
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- FR-3 verdict was ROLLBACK: the PR run's Build step (256s) did not meet the
  ≥15%-below-median rule (≤148.75s) despite the macOS job succeeding, so the
  env was restored to `1` and ci.yml is byte-identical to base.
- Overall macOS job time is highly variable (3.70m–6.75m); the verdict judges
  the Build step against the baseline median, with the spec's edge-case rules
  (ambiguous ±15% band re-run, drive-step balloon >1m, sccache anomaly).
- No timeout changes; `conductor/workflow.md` does not document the macOS
  opt-level, so no doc note was needed.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No migration or data impact; reverting restores `opt-level=1` behavior.
