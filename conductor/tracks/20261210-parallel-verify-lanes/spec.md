# Run local verify gates in parallel lanes — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Replace the serial `pnpm verify` shell chain with a small Node lane runner
(`scripts/verify.mjs`) that runs the same gates in two concurrent lanes —
frontend/node gates in one lane, Rust gates in the other — so local
verification wall time approaches the slower lane instead of the sum of all
steps. No gate is dropped, weakened, or reordered within its lane.

## Problem / Motivation

`pnpm verify` (`package.json`) is a 10-step serial `&&` chain. It runs at
every Conductor gate: each phase verification, integrated verification, and
review-fix round in every worker worktree. The frontend/node steps
(biome, tsc, vitest, node script tests) and the Rust steps (fmt, clippy,
cargo test) are independent — CI already exploits this with parallel jobs
(PR #53 split the Rust job; `frontend` runs separately) — but the local
chain pays for both serially on every run. Whoever runs verification locally
(dev loop, Conductor workers) waits the sum instead of the max.

## Goals & Success Metrics

- **Goal:** `pnpm verify` runs the identical gate set with frontend and Rust
  lanes concurrent; wall time is dominated by the slower lane.
- **Metric:** timed `pnpm verify` before (serial baseline, measured
  pre-change on the same machine) vs after (parallel), recorded in
  `verification/phase-1.md`; after must be strictly less than before.

## Scope

### In Scope

- New `scripts/verify.mjs` lane runner (Node stdlib only); `package.json`
  `verify` script points at it.
- Lane A (serial): `check:versions`, `check:ui`, `test`, `test:packs`,
  `test:audit`, `test:diff-coverage`, `test:native-smoke`,
  `test:schema-compat`.
- Lane B (serial): `check:rust`, `cargo test --workspace`.
- `scripts/verify.test.mjs` unit tests wired into the existing `test:audit`
  gate.
- `conductor/workflow.md` sync: `verify_phase` becomes `pnpm verify`;
  gate descriptions/table updated to match.

### Out of Scope

- Any CI workflow change (`.github/workflows/*` untouched; PR #53 already
  parallelized CI).
- Changes to individual gate scripts (`check:ui`, `check:rust`, tests).
- Running `check:rust` concurrently with `cargo test` (cargo lock).
- Lefthook hook changes, CLI flags/args for `verify`, output buffering.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | `pnpm verify` runs Lane **A** (`check:versions`, `check:ui`, `test`, `test:packs`, `test:audit`, `test:diff-coverage`, `test:native-smoke`, `test:schema-compat`) and Lane **B** (`check:rust`, `cargo test --workspace`) concurrently; steps within a lane stay serial in the listed order. | must |
| FR-2 | Within a lane, stop at the first failing step (later steps in that lane do not run). The other lane is allowed to settle. All lane failures are aggregated and reported; the process exits non-zero if any step failed, zero only if every step passed. | must |
| FR-3 | Cross-platform spawning: on Windows `pnpm` resolves to a `.cmd` shim, so steps spawn through a shell mirroring the existing `scripts/native-smoke.mjs` pattern; POSIX behavior is the same commands. | must |
| FR-4 | Each step prints a timing line (step name, ok/FAILED, duration); the runner prints a final summary. Stdout/stderr of steps are inherited (interleaved lane output is acceptable). | must |
| FR-5 | `scripts/verify.test.mjs` covers the runner with an injected step executor: lane definitions equal the previous serial gate set exactly; lanes run concurrently; Lane B steps never overlap; within-lane stop and cross-lane aggregation/exit-code semantics hold. Wired into the always-run `test:audit` gate. | must |
| FR-6 | `conductor/workflow.md` updated: `verify_phase` is `pnpm verify`, and the verify/gate descriptions match the lane implementation. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Node stdlib only — no new dependencies; individual gate scripts and `.github/workflows/*` are untouched. |
| NFR-2 | The gate set is identical to the pre-change `verify` chain: no step dropped, added (beyond FR-5's tests joining `test:audit`), or reordered within its lane. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `pnpm verify` exits 0 on a clean tree with all gates passing. | FR-1 |
| AC-2 | A failing step makes the runner exit non-zero, the other lane still settles, and failures from both lanes are reported (proven by injected-executor unit tests; a real broken gate likewise fails `pnpm verify`). | FR-2 |
| AC-3 | `scripts/verify.test.mjs` passes as part of `pnpm test:audit`. | FR-5 |
| AC-4 | `verification/phase-1.md` records serial-baseline and parallel wall times from the same machine; parallel < serial. | FR-1 |
| AC-5 | Diff is confined to `scripts/verify.mjs`, `scripts/verify.test.mjs`, `package.json`, `conductor/workflow.md` (plus track evidence); no `.github/workflows` changes. | NFR-1 |
| AC-6 | `verify_phase` in `conductor/workflow.md` is `pnpm verify` and the documented gate expansion matches the `package.json` chain. | FR-6 |

## Edge Cases

- Both lanes fail: both failures reported, single non-zero exit.
- A step is killed by signal / exits without a code: treated as failure.
- User interrupts (`Ctrl-C`): terminal signals reach shell children as
  before; no special handling required beyond not masking the exit.
- Two `verify` runs at once: cargo lock contention is pre-existing
  behavior, unchanged.
- Lane output interleaving on one terminal: acceptable; timing lines keep
  results attributable per step.

## Dependencies

- **Tracks:** none
- **External:** none

## Open Questions & Assumptions

- **Assumption:** aligning `verify_phase` to `pnpm verify` adds `test:packs`
  to the phase gate (the current `verify_phase` chain omits it). This is an
  intentional strengthening, recorded here rather than silently diverging.
- **Assumption:** baseline/after timings are measured warm on one machine;
  absolute savings vary, but parallel wall < serial wall must hold in the
  recorded evidence.
- **Question:** none blocking.

## References

- `package.json` `verify` chain; `conductor/workflow.md` verification
  strategy and gate table
- PR #53 (`20261210-ci-walltime-rust-job-split`) — CI-side parallelization
  this track mirrors locally
