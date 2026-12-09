# Run local verify gates in parallel lanes — Implementation Plan

> **Branch:** `chore/20261210-parallel-verify-lanes`
> **Base:** `main` @ `741d8f33b0f711cbc074b3e02ef40bafee65744f`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Parallel-lane verify runner

- **Goal:** `pnpm verify` runs the identical gate set in concurrent
  frontend/Rust lanes, is proven faster than the serial baseline on the
  same machine, and stays green.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-5, FR-6, NFR-1, NFR-2, AC-1, AC-2, AC-3, AC-4, AC-5, AC-6
- **Touches:** `scripts/verify.mjs`, `scripts/verify.test.mjs`, `package.json`, `conductor/workflow.md`
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **P1.T1: Baseline timing and lane runner** — covers: FR-1, FR-2, FR-3, FR-4, NFR-1, NFR-2
  - [x] **P1.T1.1: Measure the serial baseline** — time the current `pnpm verify` chain on this machine (wall + per-step impression); record the number for P1.T3 evidence before changing anything.
  - [x] **P1.T1.2: Implement `scripts/verify.mjs`** — exported lane definitions (Lane A frontend/node chain, Lane B `check:rust` then `cargo test --workspace`), injectable step executor, shell spawn for Windows `.cmd` shims, per-step timing lines, stop-on-first-failure per lane with cross-lane settle + failure aggregation and exit codes.
  - [x] **P1.T1.3: Point `package.json` at the runner** — `verify` script becomes `node scripts/verify.mjs`; no other script changes.
- [x] **P1.T2: Runner unit tests** — covers: FR-5
  - [x] **P1.T2.1: Add `scripts/verify.test.mjs`** — node:test style matching sibling script tests; injected executor proves exact gate-set parity, lane concurrency, Lane B serialization, within-lane stop, cross-lane aggregation, exit codes.
  - [x] **P1.T2.2: Wire into `test:audit`** — append the new test file to the existing `test:audit` command in `package.json`.
- [x] **P1.T3: Docs sync and timing evidence** — covers: FR-6
  - [x] **P1.T3.1: Sync `conductor/workflow.md`** — `verify_phase` becomes `pnpm verify`; update the verify description and gate table to the lane model (note `test:packs` now included in the phase gate).
  - [x] **P1.T3.2: Record evidence** — run timed `pnpm verify`; write `verification/phase-1.md` with serial baseline vs parallel wall times, gate-set parity statement, and the green result.
