# Review — 20261210-ci-walltime-linux-smoke

- **Track:** CI wall time: fast-build profile for the Linux native smoke job
- **Type:** chore
- **Branch:** chore/20261210-ci-walltime-linux-smoke
- **Range:** 2ac598cd3d324ed38a31978fd4a34c615dedfeaf..HEAD (code head 3cddeca; docs-only commits after)
- **Date:** 2026-12-10
- **Verdict:** PASS

## Summary

Single-hunk, job-scoped change: the Windows-parity `CARGO_PROFILE_RELEASE_*`
override set added to the `native-smoke-linux` job env in ci.yml only.
Shipped release profile, `release.yml`, and `scripts/native-smoke-linux.mjs`
untouched. Baseline re-derived via `gh api` before the edit (run 48313415119:
job 6.97m, build+drive 5.57m, apt 0.78m). AC-2/AC-3 complete on the PR run
under P1.T2 (pending by design; not claimed verified locally), matching the
archived Windows/macOS wall-time tracks.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| versions | `pnpm check:versions` | pass | verification/integrated.md |
| ui/lint/types | `pnpm check:ui` | pass | verification/integrated.md |
| unit | `pnpm test` | pass (733) | verification/integrated.md |
| audit | `pnpm test:audit` | pass (29) | verification/integrated.md |
| diff-cov | `pnpm test:diff-coverage` | pass (21) | verification/integrated.md |
| native-smoke self-tests | `pnpm test:native-smoke` | pass (89) | verification/phase-1.md |
| schema-compat | `pnpm test:schema-compat` | pass (13) | verification/integrated.md |
| rust | `pnpm check:rust`, `cargo test --workspace` | not run locally (rustc 1.92 < 1.94-required deps; zero Rust files changed) — PR CI covers | verification/integrated.md |
| guard | phase_guard.py | ok:true | verification/integrated.md |

Freshness reuse accepted by reviewer: integrated verification at d712355
against code head 3cddeca; HEAD differs only in conductor docs.

## Requirements

| ID | Status | Evidence |
| --- | --- | --- |
| FR-1 | covered | phase-1.md baseline table (gh api, pre-edit) |
| FR-2 | covered | ci.yml Linux job env lines 378-381 mirror Windows 198-201 |
| FR-3 | pending-by-design (P1.T2) | PR-run 15/15 proof after PR creation; battery/upload steps untouched |
| FR-4 | covered | diff confined to ci.yml Linux env; release.yml/Cargo.toml zero diff |
| NFR-1 | covered | script logic byte-identical |
| NFR-2 | covered | target/release/rafiq resolution unchanged |
| AC-1 | covered | scope proof in phase-1.md |
| AC-2 | pending-by-design (P1.T2) | PR CI evidence |
| AC-3 | pending-by-design (P1.T2) | PR-run duration vs 6.97m baseline |
| AC-4 | covered | test:native-smoke 89/89 + check:ui clean |

## Findings

None.

## Plan compliance

P1.T1 (+ subtasks) done and verified; P1.T2 open pending PR CI by design.
Diff within Touches union. No deviations.

## Out of scope

- Fallback profile values on a red PR Linux job (spec hard stop; would need
  a spec amendment, not silent adjustment).

## Debt

None.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS | 0 | 0 | 0 | 0 | — |

## Doc sync

none — CI-only change; product.md/index.md unaffected (see integrated.md).
