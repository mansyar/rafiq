# Specification: E2E CI Wall Time — Parallelise the Three OS Legs

## Overview

The E2E workflow (`.github/workflows/e2e.yml`, Playwright against Vite + mocked
Tauri backend) is becoming the/PR ceiling: on PR #48's run the legs took
Windows 6m04s, macOS 5m03s, Ubuntu 2m27s at CI `workers: 2` with no sharding.
The sibling Windows native-smoke track targets ≤6min for its jobs, after which
the E2E Windows leg is the longest pole on every PR. Local evidence from the
fast-test-loop track showed `workers=4` scaling cleanly locally (97s, 76/76),
but CI runner tolerance is unmeasured.

## Goals

- Cut the slowest E2E leg's CI wall time by at least one third (Windows
  6m04s → ≤4m05s) in steady state, without losing any test coverage of
  behaviour or weakening failure diagnostics.

## Scope

**In scope**

- `playwright.config.ts` (CI worker count and/or shard wiring) and
  `.github/workflows/e2e.yml` (matrix/shard axes, artifact uploads).
- Profiling evidence for each OS leg at the current configuration and at the
  chosen configuration.

**Out of scope**

- Any product (`src/`, `src-tauri/`) or E2E spec changes.
- Native Tauri E2E (`TAURI_E2E_NATIVE=1`) — remains opt-in and untouched.
- The Windows/Linux/macOS native-smoke jobs (sibling tracks; `ci.yml`).

## Functional Requirements

- **FR-1 — Profile before changing.** Record per-leg wall times at the current
  configuration (baseline: Windows 6m04s, macOS 5m03s, Ubuntu 2m27s) and sweep
  the levers (CI `workers` count and/or Playwright `--shard`) with timings, so
  the chosen configuration is evidence-based rather than guessed.
- **FR-2 — Faster slowest leg.** The slowest E2E leg on a PR run takes
  ≤4m05s (≥33% under the 6m04s Windows baseline), achieved via CI worker
  tuning and/or sharding.
- **FR-3 — Same tests, same diagnostics.** Every leg still runs the full spec
  set across its shards (24 spec files; identical total test count to
  baseline). CI `retries: 1` and trace on-first-retry are preserved, and the
  failure-artifact uploads (`playwright-report/`, `test-results/`) remain
  wired for every leg/shard.

## Non-Functional Requirements

- **NFR-1 — Confinement.** Changes are limited to `playwright.config.ts`,
  `.github/workflows/e2e.yml`, and conductor artifacts — file-disjoint from
  the running `20261209-ci-walltime-windows-smoke` track so both can merge in
  any order. No product behaviour changes.
- **NFR-2 — Cost honesty.** If sharding increases total runner minutes, the
  evidence file must state the before/after runner-minute cost alongside the
  wall-time gain; prefer a workers-only fix if it meets FR-2.

## Acceptance Criteria

- **AC-1** (FR-2): On the track PR, all E2E legs pass and the slowest leg's
  job duration is ≤4m05s.
- **AC-2** (FR-3): Per-leg test totals (summed across shards) equal the
  baseline full count — no spec dropped, skipped, or silently narrowed.
- **AC-3** (FR-3, NFR-1): Local `pnpm e2e` passes; `pnpm test` unaffected;
  diff contains no `src/` or spec-file changes.
- **AC-4** (FR-1, FR-3, NFR-2): Phase evidence records baseline vs. chosen
  timings per leg, the lever chosen and why, runner-minute delta if sharded,
  and confirmation that retries/trace/artifact uploads are intact.

## Edge Cases & Failure Modes

- **Check-name drift:** adding a shard axis changes job names
  (`E2E (windows-latest · Vite + mock)` → `… (1/2)` suffixes). If branch
  protection requires those exact names, the rename could stall merges.
  Mitigation: keep the name pattern stable where possible, or verify via
  `gh api` whether required checks pin the names; if pinned and renaming is
  unavoidable, record it prominently in the PR body.
- **Runner contention:** `workers: 4` on 4-core hosted runners may contend
  with the Vite dev server and mock backend, causing flakes rather than
  speed. The sweep in FR-1 must watch for retry-rate regressions, not just
  wall time; a faster-but-flakier config fails FR-3's spirit.
- **Cold-cache variance:** first-run timings (pnpm store/browser install)
  skew leg durations; judge FR-2 on the PR run's step timings with install
  steps itemised, per the macOS-smoke track's warm/cold precedent.

## Dependencies

- None blocking. Runs in parallel with `20261209-ci-walltime-windows-smoke`
  (file-disjoint per NFR-1). Builds on `20261209-fast-test-loop`, which set
  `fullyParallel: true` and CI `workers: 2`.

## Open Questions & Assumptions

- Assumption: hosted runner core counts are the binding constraint on CI
  workers (Windows/macOS legs ≈2× Ubuntu at equal workers), so the sweep
  measures per-OS rather than assuming one global optimum.
- Assumption: branch protection does not pin E2E check names verbatim (to be
  verified in P1.T1 if sharding is chosen).

## References

- `.github/workflows/e2e.yml` — 3-OS matrix, no sharding today.
- `playwright.config.ts` lines 30–34 — `fullyParallel: true`, CI `workers: 2`,
  local `workers=4` measurement note (97s, 76/76).
- PR #48 CI run (head `dca323c`) — leg durations: Windows 6m04s, macOS 5m03s,
  Ubuntu 2m27s.
