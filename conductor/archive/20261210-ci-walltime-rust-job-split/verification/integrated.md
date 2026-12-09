# Integrated verification — 20261210-ci-walltime-rust-job-split

Final checkpoint: `fd4c4d4` (phase commit) + `2ae9d2a` (orchestrator state). Tree unchanged since the last phase checkpoint except `conductor/` state, so final-phase verification layers are reused as permitted by conductor-implement §8.1; identity-critical layers were additionally re-run by the primary.

## Workflow-default layers (conductor/workflow.md Commands)

| Command | Result | Evidence |
|---|---|---|
| `pnpm verify` (primary re-run, foreground) | PASS exit 0 | phase-1.md Primary verification |
| `pnpm check:rust` (via verify) | PASS — fmt/clippy clean | phase-1.md |
| `cargo test --workspace` (via verify) | PASS — 0 failed | phase-1.md |
| YAML parse of `.github/workflows/ci.yml` (primary) | PASS — jobs/names/timeouts/`needs` as spec | phase-1.md Primary verification |
| Diff confined to Touches + conductor artifacts; `release.yml` untouched | PASS (`git diff --stat`) | phase-1.md |

## Acceptance criteria

| AC | Status | Evidence |
|---|---|---|
| AC-1 PR CI green; `Rust lint (fmt, clippy)` + `Rust test + coverage` present | PASS | PR #53 run `48339629465` on `606e906`: both checks success; all 14 checks passed |
| AC-2 `rust-coverage` uploaded by `rust-test` only; `diff-coverage` green needing only `[rust-test, frontend]` | PASS | `Upload coverage artifact` step success inside `rust-test` only; `Changed-line coverage (80%)` check success |
| AC-3 Diff confined to `ci.yml` + `workflow.md` table (+ conductor artifacts); `release.yml` unchanged | PASS | phase-1.md diff inspection |
| AC-4 Parallel Rust chain ≤ 4m00s on PR run (baseline 5.30m, run 48326618901) | PASS — 3m14s | PR run `48339629465` (see below) |
| AC-5 `pnpm verify` passes locally | PASS | Primary re-run exit 0 |

## AC-4 measurement (PR run 48339629465, head 606e906)

Jobs started simultaneously at 15:42:06Z (parallel, neither `needs` the other):

| Job | Started | Completed | Duration | Conclusion |
|---|---|---|---|---|
| Rust lint (fmt, clippy) | 15:42:06Z | 15:44:28Z | 2m22s | success |
| Rust test + coverage | 15:42:06Z | 15:45:20Z | 3m14s | success |

Parallel Rust chain (wall time) = max = **3m14s** vs serial baseline **5.30m** (run `48326618901` on `0335c00`) → 2m16s saved, inside the ≤4m00s target (marginal band not needed).

`rust-test` step breakdown: setup/toolchain/cache 15:42:06–15:42:12, Tauri apt 15:42:12–15:42:39, llvm-cov install instant, coverage compile/test 15:42:39–15:45:12 (2m33s), artifact upload 1s. The duplicated setup in both jobs ran concurrently and is not on the critical path beyond the test job's own setup.
