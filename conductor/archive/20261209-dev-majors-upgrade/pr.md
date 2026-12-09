## Summary

Lands the two pending dev-only majors — vitest 4.1.12 → 5.1.2 (with
@vitest/coverage-v8 in lockstep) and @testing-library/jest-dom 7.0.1 → 8.0.0 —
with provable parity: baseline recorded before the bump, identical test count
(733) and coverage percentages after, coverage thresholds (90/84/91/93) and
exclusions untouched, and zero product-code changes. The diff is `package.json`
+ `pnpm-lock.yaml` only; neither the vitest `threads` pool nor the jest-dom
`/vitest` entry needed compat edits, and jsdom stays at ^31.0.1 because vitest
5.1.2 declares peer `jsdom: *`.

## Track

- **ID:** `20261209-dev-majors-upgrade`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261209-dev-majors-upgrade/spec.md`](conductor/archive/20261209-dev-majors-upgrade/spec.md)
- **Plan:** [`conductor/archive/20261209-dev-majors-upgrade/plan.md`](conductor/archive/20261209-dev-majors-upgrade/plan.md)
- **Review:** [`conductor/archive/20261209-dev-majors-upgrade/review.md`](conductor/archive/20261209-dev-majors-upgrade/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Majors upgraded with provable test/coverage parity | vitest 5.x + coverage-v8 5.x + jest-dom 8.x with same test count, thresholds, and exclusions; zero product changes | verified | `4b321e7` | Baseline first (733 tests, 93.61/86.57/94.33/95.77). No compat edits required; jsdom unchanged (peer `jsdom: *`); 0.00pt coverage delta; zero snapshot churn |

## Requirements

- [x] `FR-1` — Baseline recorded before bumping: test count, coverage vs 90/84/91/93, wall time
- [x] `FR-2` — vitest/@vitest/coverage-v8 ^5.1.2, jest-dom ^8.0.0; frozen-lockfile install clean; jsdom peer resolved explicitly (unchanged)
- [x] `FR-3` — Behaviour parity: 733 tests pass after; coverage passes unchanged thresholds; `test:fast`, `test:coverage`, `test:ci` work under vitest 5
- [x] `FR-4` — Compat-only edits: none required — `vite.config.ts`/`src/test/setup.ts` untouched
- [x] `NFR-1` — Confinement: diff limited to `package.json`, `pnpm-lock.yaml`, conductor artifacts
- [x] `NFR-2` — No flattering: thresholds and coverage exclusions unchanged
- [x] `AC-1` — `pnpm outdated` no longer lists vitest/coverage-v8/jest-dom; frozen install clean
- [x] `AC-2` — `pnpm test` passes with baseline-equal count (733)
- [x] `AC-3` — `pnpm test:coverage` passes 90/84/91/93 unchanged; 0.00pt delta per metric
- [x] `AC-4` — No product `src/` changes; `pnpm check:ui` clean
- [x] `AC-5` — `pnpm test:fast` works; local `pnpm e2e` passes (76); PR CI frontend + e2e green is the remaining confirmation at watch time

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| unit | `pnpm test` | pass (733, before and after) | `conductor/archive/20261209-dev-majors-upgrade/verification/phase-1.md` |
| coverage | `pnpm test:coverage` | pass (93.61/86.57/94.33/95.77 vs 90/84/91/93) | `conductor/archive/20261209-dev-majors-upgrade/verification/phase-1.md` |
| lint+typecheck | `pnpm check:ui` | pass | `conductor/archive/20261209-dev-majors-upgrade/verification/integrated.md` |
| audit | `pnpm audit:ci` | pass (0 vulnerabilities) | `conductor/archive/20261209-dev-majors-upgrade/verification/integrated.md` |
| build | `pnpm build` | pass | `conductor/archive/20261209-dev-majors-upgrade/verification/integrated.md` |
| e2e | `pnpm e2e` | pass (76) | `conductor/archive/20261209-dev-majors-upgrade/verification/integrated.md` |
| rust | `RUSTUP_TOOLCHAIN=stable pnpm check:rust && cargo test --workspace` | pass (504) | `conductor/archive/20261209-dev-majors-upgrade/verification/integrated.md` |

## Review

- **Verdict:** `PASS`
- **Rounds:** 1
- **Fixed:** 0 findings (none raised)
- **Accepted/deferred:** 0 (see `review.md`). The reviewer's single `needs`
  item — PR CI frontend + e2e confirming Node 22.x satisfies vitest 5 engines —
  is discharged at PR watch time, not a finding.

## Deviations and risks

- None. No compat edits were needed: vitest 5 still accepts pool `threads`
  (wall time improved, no silent forks fallback) and jest-dom 8 still exports
  `./vitest`. jsdom not bumped: vitest 5.1.2 peer is `jsdom: *` (31.0.1
  satisfies it). Coverage denominators shifted by 2 (v8 counting nuance in the
  new major); percentages are identical to baseline.
- Residual risk: CI pins `node-version: 22` (minor unpinned); vitest 5 engines
  require ^22.12.0 || ^24 || >=26. PR CI frontend/e2e jobs are the confirming
  evidence (AC-5 remainder).

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

Dev-tooling only: reverting restores vitest 4.1.12 / jest-dom 7.0.1 pins and
lockfile. No migrations, flags, or data impact.
