# 20261209-ci-walltime-macos-smoke — CI wall time: cut the macOS native-smoke job

- **Type / Priority:** chore / medium
- **Status:** new
- **Branch:** `chore/20261209-ci-walltime-macos-smoke` (base `main` @ `6411606`)
- **Depends on:** none

## Documents

- [spec.md](spec.md) — requirements and acceptance criteria
- [plan.md](plan.md) — phase plan (1 phase, 3 tasks)

## Summary

The `native-smoke-macos` CI job takes 16.1 min — 13.9 min of it is the single
"Build, launch and verify migration" step (full `tauri build` every run;
rust-cache runs with `cache-targets: false`). This one job sets PR feedback
latency. The track profiles the step, cuts the job to ≤ 8 min via
evidence-backed cache/profile changes, and keeps the packaged
launch + migration + SIGTERM proof (and all other gates) intact.
