# Stabilize load-flaky Vitest gate — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

The local gate flakes under parallel-lane load: `pnpm verify` runs Lane A
(Vitest) concurrently with Lane B (`cargo test`), and recent worker cycles hit
Vitest worker timeouts and a command-palette `aria-activedescendant` timing
failure that pass on re-run. Root-cause and eliminate the flake in test
infrastructure/test code, without weakening assertions or giving up the
parallel-lane wall-time win.

## Problem / Motivation

False-red gate runs waste a full re-run (~35s+ warm, more cold) and erode
trust in the gate: a real failure becomes indistinguishable from "probably
the flake again". Two flakes were observed in the last few worker cycles
(parallel-verify cycle: command-palette timeout; prune cycle: Vitest worker
timeouts), both only under load, both green on isolated re-run.

## Goals & Success Metrics

- **Goal:** consecutive `pnpm verify` runs under normal parallel-lane load
  are reliably green; the failing test(s) pass under stress, not just in
  isolation.
- **Metric:** AC-1…AC-4 pass; zero flakes across the recorded stress loop;
  parallel-verify wall time not materially regressed (before/after timing
  recorded).

## Scope

### In Scope

- Reproduction/characterization runs (full verify + targeted stress).
- Vitest configuration (`vite.config.ts` test block), the affected test
  file(s), and — only if evidence demands it — `scripts/verify.mjs` lane
  behavior.
- Evidence of repeated green runs under load.

### Out of Scope

- Product behavior changes in `src/` (a genuine component bug found during
  root-cause may be fixed minimally, with its own failing-then-passing test).
- Skipping/quarantining tests, loosening assertions, or raising coverage
  gates. CI workflow changes. Dependency upgrades (separate candidate).

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Characterize before changing: record baseline evidence — repeated `pnpm verify` runs and a targeted stress loop (affected test file(s) run repeatedly, including while Lane B cargo tests run concurrently) — with exact failing test names/messages. If the flake does not reproduce in the recorded loop, state the loop size honestly and proceed to harden the known weak points identified by inspection. | must |
| FR-2 | Fix the root cause in test infrastructure and/or test code only: Vitest pool/worker/timeout configuration, async handling in the affected test(s) (e.g. `aria-activedescendant` act/wait patterns), or `scripts/verify.mjs` concurrency limits **only if** recorded evidence shows CPU starvation from parallel lanes. No `.skip`/quarantine, no weakened assertions, gate set unchanged. | must |
| FR-3 | Stability evidence: after the fix, ≥5 consecutive `pnpm verify` runs exit 0 **and** the targeted stress loop (≥20 iterations of the previously failing file(s), under concurrent load where feasible) is green; record before/after verify wall timing showing the parallel-lane benefit is preserved. | must |
| FR-4 | Diff confined to test config, test files, and (only with recorded justification) `scripts/verify.mjs`, plus `conductor/**` state. Any `src/` change must be a minimal bug fix proven by a failing-then-passing test. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | No new dependencies; no CI/gate-script semantics changes beyond a justified concurrency limit. |
| NFR-2 | The standard local gate stays green: `pnpm verify` exits 0 (that is also the stability evidence). |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Baseline characterization recorded (commands, iteration counts, exact failures or honest non-reproduction) in `verification/phase-1.md`. | FR-1 |
| AC-2 | Fix diff contains no `.skip`, no loosened assertions, no gate removals; root cause named in evidence (config, async test, or lane contention) with the change matching it. | FR-2, FR-4 |
| AC-3 | ≥5 consecutive `pnpm verify` exit 0 and ≥20 targeted stress iterations green after the fix; before/after timing recorded. | FR-3 |
| AC-4 | `pnpm verify` exits 0 on the final tree. | NFR-2 |

## Edge Cases

- Flake does not reproduce locally: rely on inspection-hardening + the stress
  loop under artificial concurrent load (e.g. cargo test running beside the
  targeted Vitest file); record the limitation honestly.
- Fix candidates that merely raise timeouts without addressing worker
  starvation must be justified by the characterization data.

## Dependencies

- **Tracks:** none. Builds on the parallel-lane verifier
  (`20261210-parallel-verify-lanes`).

## Open Questions & Assumptions

- **Assumption:** `conductor/roadmap.md` Now/Next/Later buckets are empty
  (verified this cycle); proposed directly from observed gate flakes.

## References

- `vite.config.ts` (Vitest `test` block)
- `src/components/command/command-palette.test.tsx`
- `scripts/verify.mjs` (parallel lanes), `package.json` (`verify`, `test`)
- Prior flake sightings: parallel-verify and prune-stale-worktrees worker evidence
