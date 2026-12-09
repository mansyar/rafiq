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
| AC-1 PR CI green; `Rust lint (fmt, clippy)` + `Rust test + coverage` present | PENDING-PR-RUN | Measured on the track PR run; local gates green |
| AC-2 `rust-coverage` uploaded by `rust-test` only; `diff-coverage` green needing only `[rust-test, frontend]` | PENDING-PR-RUN | `needs` verified locally; artifact upload unchanged in diff |
| AC-3 Diff confined to `ci.yml` + `workflow.md` table (+ conductor artifacts); `release.yml` unchanged | PASS | phase-1.md diff inspection |
| AC-4 Parallel Rust chain ≤ 4m00s on PR run (baseline 5.30m, run 48326618901) | PENDING-PR-RUN | Deferred by design — no PR existed at phase time; measured at integrated gate after PR opens |
| AC-5 `pnpm verify` passes locally | PASS | Primary re-run exit 0 |

## AC-4 measurement (filled after PR run)

_Pending PR run._
