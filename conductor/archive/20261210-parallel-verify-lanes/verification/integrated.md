# Integrated Verification — 20261210-parallel-verify-lanes

- **Track:** `20261210-parallel-verify-lanes`
- **Date:** 2026-12-10
- **Branch:** `chore/20261210-parallel-verify-lanes`
- **Base commit:** `741d8f33b0f711cbc074b3e02ef40bafee65744f` (`main`)
- **Head commit:** phase checkpoint `9243b7e` (before this evidence commit)
- **Result:** `verified`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| full gate | `pnpm verify` (integrated, timed, foreground) | 0 | Wall 32.48s warm; runner summary `10/10 steps passed in 31.41s`. Earlier primary-verification reruns on the same code: 105.39s and 88.25s (subagent) depending on cache warmth/load; all exit 0. |
| unit (runner) | `node --test scripts/verify.test.mjs` | 0 | 7/7 pass (also covered inside `pnpm test:audit`, 36/36). |
| phase guard | `phase_guard.py --track 20261210-parallel-verify-lanes --phase 1 --phase-base ed40071…` | — | `phases_verified: 1`, `tasks_done: 10/10`, evidence present, `has_primary_verification: true`, `can_squash: true`, no secret violations, clean tree. Two generic "state file" blockers are false positives: `plan.md` is orchestrator-owned by design, and `conductor/workflow.md` is a planned `Touches` entry required by FR-6. |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | `pnpm verify` exits 0 on a clean tree | Integrated run above (exit 0, 10/10 steps) | pass |
| AC-2 | Failing step → non-zero exit, other lane settles, failures aggregated | `scripts/verify.test.mjs` injected-executor tests (7/7): same-lane stop, cross-lane settle + aggregation, both-lanes-fail reporting | pass |
| AC-3 | `scripts/verify.test.mjs` passes inside `pnpm test:audit` | `test:audit` 36/36 in every `pnpm verify` run | pass |
| AC-4 | Serial baseline vs parallel wall time recorded; parallel < serial | `verification/phase-1.md`: baseline 120.27s warm → parallel 88.25s (same machine); orchestrator reruns 105.39s / 32.48s warm-cache | pass |
| AC-5 | Diff confined to the four planned files + track evidence; no workflow changes | `git diff --stat main..HEAD`: only `scripts/verify.mjs`, `scripts/verify.test.mjs`, `package.json`, `conductor/workflow.md`, track files; `.github/workflows` untouched | pass |
| AC-6 | `verify_phase` is `pnpm verify`; documented gates match `package.json` | `conductor/workflow.md` `verify_phase: pnpm verify`; gate-component table lists the lane steps | pass |

## Evidence

- `conductor/tracks/20261210-parallel-verify-lanes/verification/phase-1.md`
  (baseline/parallel timing, FR/AC mapping, primary-verification rerun)
- `scripts/verify.test.mjs` (7 injected-executor tests)

## Deviations

- Phase attempt 1 was blocked by a pre-existing environment fault (local
  rustc 1.92.0 < crate-required 1.94); fixed environment-only with
  `rustup update stable` / `rustup default stable-x86_64-pc-windows-msvc`
  (no repo toolchain file added) and re-dispatched. Recorded in
  `phase-1.md`.
- FR-5/FR-6 labels in the subagent's evidence mapping table are swapped
  relative to `spec.md`; content for both requirements is present and the
  AC table above maps them correctly.

## Notes

- Lane wall time is cache/load-sensitive (32s–105s observed); the recorded
  same-session baseline→parallel comparison (120.27s → 88.25s) is the
  AC-4 evidence. No gate was dropped, added (beyond FR-5 tests joining
  `test:audit`), or reordered within its lane.
