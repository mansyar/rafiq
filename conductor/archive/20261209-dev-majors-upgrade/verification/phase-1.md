# Phase 1 Verification — Dev Dependency Majors (vitest 5 / jest-dom 8)

- Track: 20261209-dev-majors-upgrade
- Phase: 1 — Majors upgraded with provable test/coverage parity
- Date: 2026-12-10 (local, UTC+7; baseline taken 2026-12-09 23:57 local)
- Branch: `chore/20261209-dev-majors-upgrade`
- Base (main): `99fc880`
- Phase base: `82bdb8e` (in-progress mark; parent `876abc9`)
- Head at writing: `82bdb8e` + this track's task commit (see JSON report)
- Result: **verified** (locally; PR CI part of AC-5 pending primary)

## Baseline (recorded BEFORE bump — FR-1)

Measured on current majors before any bump, synchronous foreground:

| Item | Baseline (before) |
|---|---|
| vitest | 4.1.12 |
| @vitest/coverage-v8 | 4.1.12 |
| @testing-library/jest-dom | 7.0.1 |
| jsdom | 31.0.1 (`^31.0.1`) |
| `pnpm test` | 65 files, 733 passed (733); vitest Duration 62.36s; wall 69.3s |
| `pnpm test:coverage` | 65 files, 733 passed; Statements 93.61% (2346/2506), Branches 86.57% (1690/1952), Functions 94.33% (699/741), Lines 95.77% (2133/2227); thresholds 90/84/91/93 pass; vitest Duration 19.08s; wall 22.2s (warm) |
| `pnpm outdated` (baseline) | vitest 4.1.12→5.1.2, @vitest/coverage-v8 4.1.12→5.1.2, jest-dom 7.0.1→8.0.0; jsdom not listed |

## Bump (FR-2)

Command: `pnpm add -D vitest@latest @vitest/coverage-v8@latest @testing-library/jest-dom@latest` (exit 0)

Resolved versions (from `package.json` / `pnpm list`):

| Package | Before | After |
|---|---|---|
| vitest | ^4.1.12 (4.1.12) | ^5.1.2 (5.1.2) |
| @vitest/coverage-v8 | ^4.1.12 (4.1.12) | ^5.1.2 (5.1.2) |
| @testing-library/jest-dom | ^7.0.1 (7.0.1) | ^8.0.0 (8.0.0) |
| jsdom | ^31.0.1 (31.0.1) | ^31.0.1 (31.0.1) — **unchanged** |

jsdom decision: vitest 5.1.2 peerDependencies declare `jsdom: '*'` (plus `vite: '^6.4.0 || ^7.0.0 || ^8.0.0'`, satisfied by vite ^8.4.1; `@types/node: '^22.0.0 || >=24.0.0'`; engines node `^22.12.0 || ^24.0.0 || >=26.0.0`, local node v24.22.2 satisfies). No jsdom bump required; no pnpm overrides added.

Compat migration: **none required**. `pool: 'threads'` in `vite.config.ts` still accepted by vitest 5 (suite runs ~16s, no silent forks fallback; "65 workers spawned" reported). `@testing-library/jest-dom/vitest` subpath still exported in jest-dom 8.0.0 (verified in its `exports`), so `src/test/setup.ts` is unchanged. No changes to `vite.config.ts` or `src/test/setup.ts`.

## Commands (after bump)

| Layer | Command | Exit | Summary incl. counts/coverage%/wall time |
|---|---|---|---|
| install | `pnpm install --frozen-lockfile` | 0 | Already up to date, 0.9s |
| unit | `pnpm test` (before) | 0 | 65 files, 733 passed; Duration 62.36s, wall 69.3s (baseline) |
| unit | `pnpm test` (after) | 0 | 65 files, 733 passed; Duration 16.42s, wall 18.0s |
| coverage | `pnpm test:coverage` (before) | 0 | 733 passed; 93.61 / 86.57 / 94.33 / 95.77; Duration 19.08s, wall 22.2s |
| coverage | `pnpm test:coverage` (after) | 0 | 733 passed; 93.61 / 86.57 / 94.33 / 95.77; Duration 17.97s, wall 20.5s |
| fast | `pnpm test:fast` | 0 | 65 files, 733 passed (`--changed origin/main` selected full set on this branch); Duration 16.24s, wall 18.3s |
| ci-combo | `pnpm test:ci` | 0 | coverage as above + diff-coverage node tests 21 pass; wall 21.5s |
| ui-check | `pnpm check:ui` | 0 | biome check 252 files clean; `tsc --noEmit` clean; wall 3.8s |
| outdated | `pnpm outdated vitest @vitest/coverage-v8 @testing-library/jest-dom jsdom` (after) | 0 | No output — none of the four listed |
| e2e | `pnpm e2e` | 0 | 76 passed (1.0m), wall 62.1s; Playwright untouched |

All commands run synchronously foreground.

## Baseline vs after

| Metric | Baseline (before) | After | Delta |
|---|---|---|---|
| Test files | 65 passed | 65 passed | 0 |
| Tests | 733 passed | 733 passed | 0 |
| Statements | 93.61% (2346/2506) | 93.61% (2344/2504) | 0.00pt |
| Branches | 86.57% (1690/1952) | 86.57% (1690/1952) | 0.00pt |
| Functions | 94.33% (699/741) | 94.33% (699/741) | 0.00pt |
| Lines | 95.77% (2133/2227) | 95.77% (2131/2225) | 0.00pt |
| `pnpm test` wall | 69.3s (cold) / Duration 62.36s | 18.0s / Duration 16.42s | faster, no threads-pool regression |
| `pnpm test:coverage` wall | 22.2s (warm) / Duration 19.08s | 20.5s / Duration 17.97s | comparable |

Coverage totals differ by 2 statements/lines in both numerator and denominator (2506→2504, 2227→2225) with identical percentages to 2dp — a vitest 5 v8 counting nuance, well within AC-3 ±0.5pt. Thresholds 90/84/91/93 and exclusions (`src/App.tsx`, `src/main.tsx`) unchanged (`vite.config.ts` untouched).

Snapshot churn: none — `git status` shows only `package.json` + `pnpm-lock.yaml` modified; no snapshot files changed.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-1 | `pnpm outdated` no longer lists vitest/coverage-v8/jest-dom majors; frozen-lockfile install clean | outdated exit 0, no output for the four packages; `pnpm install --frozen-lockfile` exit 0 | verified |
| AC-2 | `pnpm test` passes with baseline-equal count (733 re-measured) | 733 passed before and after | verified |
| AC-3 | `pnpm test:coverage` passes 90/84/91/93 unchanged; within ±0.5pt of baseline | 93.61/86.57/94.33/95.77 both before and after (0.00pt delta); thresholds unchanged | verified |
| AC-4 | No product `src/` changes beyond `src/test/setup.ts` compat; `pnpm check:ui` clean | diff = `package.json` + `pnpm-lock.yaml` only (setup.ts/vite.config.ts untouched, no compat needed); check:ui exit 0 | verified |
| AC-5 | `pnpm test:fast` works under vitest 5; local `pnpm e2e` passes; PR CI frontend+e2e green | test:fast exit 0 (733 passed); e2e 76 passed; PR CI pending primary | verified locally / pending CI |

## Evidence paths

- This file: `conductor/tracks/20261209-dev-majors-upgrade/verification/phase-1.md`
- Coverage artifacts (generated): `coverage/frontend/` (json-summary/lcov from `pnpm test:coverage`)
- Diff: `package.json`, `pnpm-lock.yaml` only

## Deviations

- None. No compat edits were needed (pool `threads` and jest-dom `/vitest` entry both still valid in the new majors), so the diff is smaller than the Touches allowlist: only `package.json` + `pnpm-lock.yaml` plus this evidence file.
- jsdom not bumped: vitest 5.1.2 peer is `jsdom: '*'`, so the brief's "only if required" condition does not trigger.

## Notes

- Baseline wall time for the first `pnpm test` (69.3s, Duration 62.36s) was a cold run; warm baseline coverage run was 19.08s Duration. After-bump runs (16–18s Duration) show no threads→forks silent fallback.
- jest-dom 8.0.0 markdown: its `exports` map still includes `./vitest`; matcher set unchanged (suite passes, including all jest-dom matcher usages).
- PR CI frontend + e2e jobs (AC-5 remainder) to be checked by primary after PR creation; CI node must satisfy vitest 5 engines `^22.12.0 || ^24.0.0 || >=26.0.0`.

## Primary verification

Primary (orchestrator) independently re-ran on checkpoint 4b321e7 (single phase commit; squash guard can_squash=true but single-commit range so no-op, checkpoint retained):

| Layer | Command | Exit | Summary |
|---|---|---|---|
| unit | pnpm test | 0 | 65 files, 733 passed, Duration 16.81s, wall 18.6s (vitest v5.1.2) |
| coverage | pnpm test:coverage | 0 | 733 passed; 93.61/86.57/94.33/95.77 vs thresholds 90/84/91/93 unchanged; wall 21.1s |
| unit | pnpm test:fast | 0 | 733 passed, Duration 17.38s |
| static | pnpm check:ui | 0 | biome 252 files clean, tsc clean |
| deps | pnpm outdated vitest @vitest/coverage-v8 @testing-library/jest-dom jsdom | 0 | no output (none listed) |

Phase guard: working_tree.clean=true, state/secret violations none, single reported commit 4b321e7 in phase_base..HEAD. Diff manually verified: package.json + pnpm-lock.yaml + this evidence only; vite.config.ts thresholds/exclusions and src/test/setup.ts untouched.

