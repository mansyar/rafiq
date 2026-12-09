# 20261209-dependency-sweep — Dependency and toolchain sweep (RM-16)

- **Type / Priority:** chore / low
- **Status:** in_progress
- **Branch:** `chore/20261209-dependency-sweep` (base `main` @ `c34abdd`)
- **Roadmap:** RM-16
- **Depends on:** none

## Documents

- [spec.md](spec.md) — requirements and acceptance criteria
- [plan.md](plan.md) — phase plan (1 phase, 3 tasks)

## Summary

Three Dependabot PRs are open and PR #44 (12 npm updates) fails all four
native-smoke jobs; patch drift is accumulating on top. This track bisects
#44's breakage, triages PRs #32/#33, lands the safe updates plus remaining
`pnpm outdated` patches with full gates green, and documents the recurring
review cadence in `tech-stack.md`.
