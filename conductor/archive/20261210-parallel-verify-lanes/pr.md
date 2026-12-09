## Summary

Replace the serial `pnpm verify` shell chain with a small Node lane runner
(`scripts/verify.mjs`) that runs the identical gate set in two concurrent
lanes — frontend/node gates and Rust gates — so local verification wall time
approaches the slower lane instead of the sum of all steps. Same gates, same
within-lane order, no CI or gate-script changes.

## Track

- **ID:** `20261210-parallel-verify-lanes`
- **Type:** chore
- **Spec:** [`conductor/archive/20261210-parallel-verify-lanes/spec.md`](conductor/archive/20261210-parallel-verify-lanes/spec.md)
- **Plan:** [`conductor/archive/20261210-parallel-verify-lanes/plan.md`](conductor/archive/20261210-parallel-verify-lanes/plan.md)
- **Review:** [`conductor/archive/20261210-parallel-verify-lanes/review.md`](conductor/archive/20261210-parallel-verify-lanes/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Parallel-lane verify runner | Identical gates in concurrent lanes, proven faster, still green | verified | `9243b7e` | Attempt 1 blocked by local rustc 1.92 < required 1.94 (environment-only fix via rustup; no repo toolchain file), then completed. Review-fix round added log-format + executor-rejection tests (`ee3d966`). |

## Requirements

- [x] `FR-1` — Lane A (8 frontend/node steps) and Lane B (`check:rust`, `cargo test --workspace`) run concurrently, serial within lanes (test: `scripts/verify.test.mjs`)
- [x] `FR-2` — Within-lane stop at first failure; other lane settles; failures aggregated; non-zero exit iff any failure
- [x] `FR-3` — Windows shell spawning mirroring `scripts/native-smoke.mjs`
- [x] `FR-4` — Per-step timing lines + final summary; inherited stdio
- [x] `FR-5` — Injected-executor unit tests wired into `test:audit`
- [x] `FR-6` — `verify_phase` is `pnpm verify`; workflow docs match implementation
- [x] `NFR-1`/`NFR-2` — Node stdlib only; gate set identical to pre-change chain
- [x] `AC-1`–`AC-6` — see verification evidence

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| timing | serial baseline vs parallel `pnpm verify` (same machine, warm) | pass — 120.27s → 88.25s | `conductor/archive/20261210-parallel-verify-lanes/verification/phase-1.md` |
| unit | `node --test scripts/verify.test.mjs` | pass 9/9 | `scripts/verify.test.mjs` |
| audit | `pnpm test:audit` | pass 38/38 | integrated verification |
| full gate | `pnpm verify` (integrated + review-fix reruns) | pass — exit 0, 10/10 steps | `conductor/archive/20261210-parallel-verify-lanes/verification/integrated.md` |

## Review

- **Verdict:** `PASS`
- **Rounds:** 1 (fix round applied for minor + nit findings)
- **Fixed:** 2 findings (minor: FR-4/rejection test coverage; nit: evidence FR labels)
- **Accepted/deferred:** 0

## Deviations and risks

- Aligning `verify_phase` to `pnpm verify` adds `test:packs` to the phase gate — intentional strengthening recorded in the spec.
- Lane wall time is cache/load-sensitive (32s–105s warm observed); the recorded same-session comparison is the AC-4 evidence.
- Attempt 1 environment fault (rustc too old locally) resolved outside the repo; CI uses floating stable and was unaffected.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

Reverting restores the serial `pnpm verify` chain and the previous
`verify_phase` documentation; no data or migration impact.
