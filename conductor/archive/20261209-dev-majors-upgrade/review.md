# Review: Dev dependency majors: vitest 5 and jest-dom 8 upgrade

- **Track:** `20261209-dev-majors-upgrade`
- **Type:** `chore`
- **Branch:** `chore/20261209-dev-majors-upgrade`
- **Range:** `99fc8805518a788b74db7daddd4207e958fbe7ca..e07eff9`
- **Date:** `2026-12-10`
- **Verdict:** `PASS`

## Summary

Read-only review of the full track range. The non-conductor diff is exactly three
version lines in `package.json` (vitest ^4.1.12→^5.1.2, @vitest/coverage-v8
^4.1.12→^5.1.2, @testing-library/jest-dom ^7.0.1→^8.0.0) plus `pnpm-lock.yaml`;
`vite.config.ts` and `src/test/setup.ts` are byte-identical to base, so thresholds
90/84/91/93, entry-shell exclusions, pool `threads`, and the jest-dom `/vitest`
entry are all unchanged. Baseline-first parity is proven: 733 tests and identical
coverage percentages (93.61/86.57/94.33/95.77, 0.00pt delta) before and after.
No findings. The single reviewer `needs` entry — PR CI frontend + e2e checks
confirming the CI Node 22.x satisfies vitest 5 engines — is pending by design
until PR creation and is tracked as the AC-5 remainder, not a finding.

## Verification

Freshness reuse: `verification/integrated.md` (commit `136a23c`) passed all
required layers; since then only `conductor/tech-stack.md` changed (docs sync),
so no non-conductor code changed and the integrated results stand.

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `pnpm test` | pass (733) | `verification/phase-1.md`, `verification/integrated.md` |
| coverage | `pnpm test:coverage` | pass (93.61/86.57/94.33/95.77 vs 90/84/91/93) | `verification/phase-1.md`, `verification/integrated.md` |
| lint+typecheck | `pnpm check:ui` | pass (biome 252 files, tsc clean) | `verification/phase-1.md` |
| build | `pnpm build` | pass | `verification/integrated.md` |
| audit | `pnpm audit:ci` | pass (0 vulnerabilities) | `verification/integrated.md` |
| e2e | `pnpm e2e` | pass (76) | `verification/integrated.md` |
| rust | `RUSTUP_TOOLCHAIN=stable pnpm check:rust && cargo test --workspace` | pass (504) | `verification/integrated.md` |
| unit (fast) | `pnpm test:fast` | pass (733) | `verification/phase-1.md` |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1.1 | `verification/phase-1.md` baseline section | covered |
| FR-2 | P1.T1.2 | `package.json:73,79,87`; lockfile importers; frozen install in `phase-1.md` | covered |
| FR-3 | P1.T2.1 | `pnpm test`/`test:coverage`/`test:fast`/`test:ci` in `phase-1.md` + primary re-runs | covered |
| FR-4 | P1.T1.3 | empty diff for `vite.config.ts` + `src/test/setup.ts` vs base | covered |
| NFR-1 | P1.T1/P1.T2 | non-conductor diff = `package.json` + `pnpm-lock.yaml` only | covered |
| NFR-2 | P1.T1.3 | `vite.config.ts` byte-identical; thresholds/exclusions unchanged | covered |
| AC-1 | P1.T1.2 | `pnpm outdated` no output; frozen-lockfile clean | covered |
| AC-2 | P1.T2.1 | 733 passed before and after | covered |
| AC-3 | P1.T2.1 | identical percentages, 0.00pt delta, thresholds unchanged | covered |
| AC-4 | P1.T2.1 | no `src/` changes; `pnpm check:ui` clean | covered |
| AC-5 | P1.T2.1 | `test:fast` + local `pnpm e2e` pass; PR CI frontend+e2e pending by design | covered (CI remainder at PR) |

## Findings

### Critical

- <none>

### High

- <none>

### Medium

- <none>

### Low

- <none>

## Overrides

- <none>

## Plan compliance

Phase 1 is `verified` with checkpoint `4b321e7` and evidence linked; every task
and sub-task (P1.T1, P1.T1.1–T1.3, P1.T2, P1.T2.1–T2.2) is `[x]` and was
implemented. The final diff stays within the plan `Touches` union (no compat
edits were needed, so `vite.config.ts`/`src/test/setup.ts` are untouched — inside
the allowance, not a deviation). No task was dropped.

## Out of scope

- PR CI confirmation (frontend + e2e jobs, Node 22.x engine satisfaction) —
  discharged at the PR watch step; recorded as the AC-5 remainder.
- Other patch-level dependency drift (`pnpm outdated` leftovers) — explicitly
  out of scope per spec; a later sweep.

## Debt

- <none>

## Doc sync

`updated` — `conductor/tech-stack.md` synchronized before review (commit
`e07eff9`): the "deferred majors" dependency-sweep note now records the landed
versions, and a 2026-12-10 note records baseline/parity, unchanged jsdom (peer
`jsdom: *`), and untouched thresholds/exclusions. Post-review sync found no
further doc changes needed (no review fixes).

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS | 0 | 0 | 0 | 0 | 0 |
