# Specification: Dev Dependency Majors — Vitest 5 and jest-dom 8 Upgrade

## Overview

`pnpm outdated` (2026-12-09) shows only patch-level drift except two dev-only
majors: `vitest` 4.1.12 → 5.1.2 (with `@vitest/coverage-v8` pinned to the same
major today) and `@testing-library/jest-dom` 7.0.1 → 8.0.0. Staying on majors
behind invites wider jumps later (config/coverage churn compounds) and misses
whatever fixes 5.x carries into the suite that now runs 733 tests at
95.77% lines coverage (thresholds 90/84/91/93, set by
`20261209-coverage-expansion`). The upgrade is confined to dev tooling: the
shipped bundle, Playwright E2E, and all product code must be untouched.

## Goals

- Land vitest 5.x, @vitest/coverage-v8 5.x, and jest-dom 8.x with provably
  identical test/coverage behaviour: same test count, same thresholds, same
  coverage exclusions, no product changes.

## Scope

**In scope**

- `package.json` + `pnpm-lock.yaml`: vitest, @vitest/coverage-v8, jest-dom
  major bumps; jsdom only if vitest 5 peer ranges require it (recorded).
- Compat-only edits in the `vite.config.ts` test block and
  `src/test/setup.ts` (jest-dom matcher import) if the majors rename anything.
- Baseline-vs-after evidence (test count, coverage summary, wall time).

**Out of scope**

- Any product (`src/` app code) behaviour change; test rewrites beyond
  mechanical compat shims.
- Threshold or coverage-exclusion changes — the existing 90/84/91/93 and the
  `src/App.tsx`/`src/main.tsx` entry-shell exclusions stand as-is.
- Other dependency updates (patch bumps for react-query, vite, lucide-react
  stay for a later sweep), Playwright/E2E config, CI workflow shapes.

## Functional Requirements

- **FR-1 — Baseline first.** Before bumping, record on the current majors:
  full-suite test count and pass/fail, `pnpm test:coverage` summary percentages
  against thresholds 90/84/91/93, and suite wall time.
- **FR-2 — Majors landed.** vitest and @vitest/coverage-v8 at the latest 5.x,
  @testing-library/jest-dom at latest 8.x, resolved with a clean
  `pnpm install --frozen-lockfile`; peer conflicts (notably jsdom) resolved
  explicitly and recorded, not papered over with overrides.
- **FR-3 — Behaviour parity.** After the bump the full unit suite passes with
  the baseline test count, coverage passes the unchanged thresholds with
  percentages within noise of baseline, and `test:fast` (`--changed
  origin/main`), `test:coverage`, and `test:ci` all work under vitest 5.
- **FR-4 — Compat-only code edits.** Any `vite.config.ts`/`src/test/setup.ts`
  edits are limited to renamed options/imports required by the majors
  (e.g. pool naming, jest-dom `/vitest` entry). No test logic, matcher
  semantics, or exclusion-list changes.

## Non-Functional Requirements

- **NFR-1 — Confinement.** Diff limited to `package.json`, `pnpm-lock.yaml`,
  the test block of `vite.config.ts`, `src/test/setup.ts`, and conductor
  artifacts. Shipped product code and bundle inputs unchanged.
- **NFR-2 — No flattering.** Thresholds and coverage exclusions must not move
  to accommodate the upgrade; a threshold failure caused by vitest 5
  measurement changes is investigated and reported, not ratified away.

## Acceptance Criteria

- **AC-1** (FR-2): `pnpm outdated` no longer lists vitest, coverage-v8, or
  jest-dom for majors; frozen-lockfile install clean.
- **AC-2** (FR-3): `pnpm test` passes with test count equal to the FR-1
  baseline (733 at track start; re-measure, do not trust).
- **AC-3** (FR-3, NFR-2): `pnpm test:coverage` passes thresholds
  90/84/91/93 unchanged; reported coverage within ±0.5pt of baseline per
  metric, or any larger delta explained by a vitest 5 measurement change in
  the evidence file.
- **AC-4** (FR-4, NFR-1): Diff contains no product `src/` changes beyond
  `src/test/setup.ts` import compat; `pnpm check:ui` (biome + tsc) clean.
- **AC-5** (FR-3): `pnpm test:fast` works under vitest 5; local `pnpm e2e`
  passes (Playwright untouched); PR CI frontend + e2e jobs green.

## Edge Cases & Failure Modes

- **Option renames:** vitest 5 may rename/deprecate pool config (`pool:
  'threads'` was a measured 3× win in `20261209-fast-test-loop`) or the
  `--changed` flag semantics. A silent fallback to the forks pool would show
  up as a wall-time regression — FR-1's baseline timing exists to catch it.
- **Coverage measurement drift:** v8 coverage internals change between
  majors; percentages may shift slightly. AC-3 bounds acceptable drift and
  NFR-2 forbids quietly lowering thresholds to absorb it.
- **jest-dom v8 entry changes:** `@testing-library/jest-dom/vitest` import
  in `src/test/setup.ts` may move; matcher set must remain identical
  (toBeInTheDocument etc. across the suite).
- **jsdom peer range:** vitest 5 may require a newer jsdom than the current
  `^31.0.1`; bump jsdom only to satisfy peers and record the constraint.
- **Snapshot churn:** if any snapshot formats change format, each churned
  snapshot must be reviewed as serialisation-only, not behaviour drift —
  record counts in evidence.

## Dependencies

- None blocking; tower idle (0/3 slots). Builds on
  `20261209-coverage-expansion` (thresholds/exclusions being preserved) and
  `20261209-fast-test-loop` (threads pool, test:fast).

## Open Questions & Assumptions

- Assumption: vitest 5.x latest remains 5.1.2-line at execution time; the
  worker installs the newest published 5.x/8.x and records exact versions.
- Assumption: CI node versions (frontend job) already satisfy vitest 5
  engines; verified in-phase via PR CI if local differs.

## References

- `package.json` devDependencies — vitest ^4.1.12, @vitest/coverage-v8
  ^4.1.12, @testing-library/jest-dom 7.0.1, jsdom ^31.0.1.
- `vite.config.ts` lines 11–48 — test block: pool 'threads', coverage v8,
  thresholds 90/84/91/93, entry-shell exclusions.
- `src/test/setup.ts:21` — dynamic `@testing-library/jest-dom/vitest` import.
- `pnpm outdated` run 2026-12-09 — vitest 5.1.2, jest-dom 8.0.0 available.
