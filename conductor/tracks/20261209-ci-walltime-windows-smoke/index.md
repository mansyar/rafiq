# 20261209-ci-walltime-windows-smoke — CI wall time: cut the Windows native-smoke jobs

- **Type / Priority:** chore / medium
- **Status:** new
- **Branch:** `chore/20261209-ci-walltime-windows-smoke` (base `main` @ `25b77fb`)
- **Depends on:** none

## Documents

- [spec.md](spec.md) — requirements and acceptance criteria
- [plan.md](plan.md) — phase plan (1 phase, 3 tasks)

## Summary

The two Windows native-smoke jobs (9.7 / 9.4 min) are now the CI ceiling
after the macOS fix. Both compile from a cold target dir
(`cache-targets: "false"`). This track profiles inside the build step,
applies the proven macOS levers (target caching where it measures
positive, smoke-isolated Cargo profile), and brings each job to ≤ 6 min
warm — with the build-tree IPC proof, the installed-NSIS-outside-workspace
CDP proof, evidence uploads, and the shipped release profile all unchanged.
Runs in parallel with `20261209-coverage-expansion`; touches are disjoint.
