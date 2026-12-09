# Fast inner test loop: tiered lanes and parallel e2e

## Overview

Developer-experience debt, measured on 2026-12-09: `pnpm test` (Vitest,
48 test files) takes **184.5s wall time** locally (~3.8s/file). A three-minute
unit-feedback loop is the single biggest friction in daily development:
developers batch changes, skip local runs, or run watch-mode subsets and lean
on CI — so breakage surfaces late. On top of that, `pnpm verify` chains 13
steps serially (Vitest, node:test suites, native smokes, rustfmt/clippy
`-D warnings`, `cargo test --workspace` with 508 Rust tests) with no tiered
fast lane, and Playwright e2e runs fully serial (`workers: 1`,
`fullyParallel: false`, 24 specs × 3 OS runners in CI).

This track profiles where the unit wall time actually goes, cuts it with
evidence-backed configuration/test changes (target: `pnpm test` ≤ 60s on a
comparable machine, same or more tests), adds a documented tiered-lane usage
(fast local lane vs full CI gate, with zero loss of CI coverage), and enables
safe e2e parallelism where fixture isolation proves it safe.

The work is deliberately confined to test configuration, scripts, and CI —
file-disjoint from parallel tracks that add tests under `src/**/*.test.*` —
so several projects can develop in parallel without merge collisions.

## Requirements

### Functional Requirements

- **FR-1 (unit speed):** Profile Vitest execution (per-file durations) and
  eliminate the dominant costs — pool/isolation settings, per-file
  environment (jsdom only where needed), and genuinely slow tests — so
  `pnpm test` wall time drops from the 184.5s baseline to **≤ 60s** on a
  comparable machine. No test file or test case may be deleted, skipped, or
  `.todo`'d to hit the target; test count is preserved or increased.
- **FR-2 (tiered lanes):** Provide a documented fast lane for the inner loop
  (e.g. a `test:fast` script and/or staged `verify` usage) that gives quick
  feedback on typical changes, while the full gate (`pnpm verify` and all CI
  jobs) keeps identical coverage — nothing that runs in CI today may be
  dropped from CI. Lane definitions and when-to-use guidance are recorded in
  evidence for doc-sync into `conductor/tech-stack.md`.
- **FR-3 (e2e parallelism):** Enable safe Playwright parallelism
  (`workers > 1` and/or `fullyParallel`, CI sharding if beneficial) backed by
  the existing per-test isolated-dir fixtures, **or** record measurement
  evidence showing why serial execution must stay. Existing CI retry/trace
  behavior (`retries: 1`, `trace: on-first-retry` in CI) is preserved.
- **FR-4 (coverage intact):** `pnpm test:coverage` and the diff-coverage gate
  (`test:diff-coverage` / CI `diff-coverage` job) still pass after the
  changes; reported coverage semantics do not shrink to flatter the numbers.

### Non-Functional Requirements

- **NFR-1:** No product behavior changes. Touches are confined to test
  configuration (`vite.config.ts` test block, `playwright.config.ts`),
  `package.json` scripts, CI workflows, `src/test/setup.ts`, and
  test-environment annotations/minimal harness fixes in test files.
- **NFR-2:** No new runtime dependency. A dev-dependency swap (e.g. test
  environment) is allowed only with before/after timing evidence in the
  track evidence and full gates green.
- **NFR-3:** CI wall time must not increase; ideally the e2e/frontend jobs get
  faster or stay equal.
- **NFR-4 (parallel safety):** Changes must not collide with parallel tracks:
  no edits to product `src` modules, and test-file edits limited to
  environment annotations or speed-proven harness fixes.

### Acceptance Criteria

- **AC-1 (FR-1):** Evidence records baseline vs final `pnpm test` wall times
  and per-file durations; final ≤ 60s (or the achievable floor with the
  remaining bottleneck named), test count ≥ baseline, zero new skips.
- **AC-2 (FR-2):** Fast-lane command(s) exist and are documented in evidence
  (for `tech-stack.md` doc-sync); `pnpm verify` and CI job set still run
  everything they ran before.
- **AC-3 (FR-3):** E2E runs with parallelism/sharding enabled and green
  locally + in CI, or evidence shows measured failure reasons for parallelism
  and serial execution is kept deliberately.
- **AC-4 (FR-4, NFR-1..4):** `pnpm test:coverage` + diff-coverage pass; track
  PR CI fully green incl. e2e and native-smoke jobs; diff touches only
  allowed files.

## Out of Scope

- Adding tests for uncovered modules (separate coverage track).
- Rust test speed (e.g. cargo-nextest) — noted as a future follow-up.
- E2E flake quarantine/reporting systems.
- Releasing a new version.

## Dependencies

- None. Base `main` @ `cbbc19a`.
- Baseline measurement: tower-side `pnpm test` = 184.5s (2026-12-09).
