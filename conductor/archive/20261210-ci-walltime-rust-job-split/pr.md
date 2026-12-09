## Summary

Split the serial 5.30m `rust` CI job into two parallel jobs — `rust-lint` ("Rust lint (fmt, clippy)", 20m timeout) and `rust-test` ("Rust test + coverage", 45m timeout kept) — and retarget `diff-coverage` to need only `rust-test` + `frontend`. All gates, flags, env, cache behavior, and the `rust-coverage` artifact are unchanged; only scheduling changes.

## Track

- **ID:** `20261210-ci-walltime-rust-job-split`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261210-ci-walltime-rust-job-split/spec.md`](conductor/archive/20261210-ci-walltime-rust-job-split/spec.md)
- **Plan:** [`conductor/archive/20261210-ci-walltime-rust-job-split/plan.md`](conductor/archive/20261210-ci-walltime-rust-job-split/plan.md)
- **Review:** [`conductor/archive/20261210-ci-walltime-rust-job-split/review.md`](conductor/archive/20261210-ci-walltime-rust-job-split/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Split the Rust job | Parallel `rust-lint` + `rust-test`, `diff-coverage` retargeted, workflow table updated | verified | `fd4c4d4` | AC-4 PR-run timing measured at the integrated gate after this PR opens |

## Requirements

- [x] `FR-1` — Two independent jobs, neither `needs` the other, both on PR and main pushes
- [x] `FR-2` — `rust-lint` runs exactly fmt `--check` and Clippy `-D warnings`
- [x] `FR-3` — `rust-test` runs the single llvm-cov compile and uploads `rust-coverage`; no separate `cargo test`
- [x] `FR-4` — `diff-coverage` needs `[rust-test, frontend]`, otherwise unchanged
- [x] `FR-5` — FR-5 env/cache/apt/timeouts kept verbatim in both jobs
- [x] `FR-6` — No branch-protection reference to the retired check (verified at spec time)
- [x] `NFR-1` — No gate loosened (byte-faithful steps)
- [x] `NFR-2` — `release.yml`, Cargo profiles, app code untouched
- [x] `NFR-3` / `AC-4` — PR-run parallel chain **3m14s** vs 5.30m baseline (run `48339629465`, target ≤4m00s)
- [x] `AC-1` / `AC-2` — Green PR CI with both new check names; `diff-coverage` green; `rust-coverage` uploaded by `rust-test` only
- [x] `AC-3` — Diff confined to `ci.yml` + `conductor/workflow.md` table (+ conductor artifacts)
- [x] `AC-5` — `pnpm verify` passes locally

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| full gate | `pnpm verify` (primary re-run) | pass (exit 0) | `conductor/archive/20261210-ci-walltime-rust-job-split/verification/phase-1.md` |
| YAML structure | `yaml.safe_load` + job/needs assertions | pass | phase-1.md |
| PR CI + AC-4 timing | this PR's GitHub Actions run `48339629465` | pass — chain 3m14s vs 5.30m baseline | `verification/integrated.md` |

## Review

- **Verdict:** `PASS`
- **Rounds:** 1
- **Fixed:** 0 findings
- **Accepted/deferred:** 0 (PR-run evidence items deferred by design, not findings)

## Deviations and risks

- AC-4 marginal band: a PR-run parallel chain ≤ 4m30s with evidenced duplicated-setup explanation does not block; the tower decides. Target is ≤ 4m00s.
- `diff-coverage` may go green while lint is red; the PR remains blocked by the lint check (accepted edge case).

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

Reverting restores the single serial `rust` job and `diff-coverage`'s needs; no data or artifact migration is involved.
