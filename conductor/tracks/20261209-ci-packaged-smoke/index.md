# 20261209-ci-packaged-smoke — Add installed-layout packaged smoke to the PR gate

- **Type / Priority:** chore / medium
- **Status:** in_progress
- **Branch:** `chore/20261209-ci-packaged-smoke` (base `main` @ `9ab29e0`)
- **Depends on:** none (parallel-safe with `20261209-harden-pack-fallbacks`)

## Documents

- [spec.md](spec.md) — requirements and acceptance criteria
- [plan.md](plan.md) — phase plan (1 phase, 3 tasks)

## Summary

v1.7.0's installed-app startup panic passed all 11 CI checks because the
existing native-smoke jobs launch the packaged exe from the build tree,
where the compile-time workspace path resolves. This track adds a required
PR-gate job that installs the unsigned package outside the workspace and
launches the installed app isolated — with a recorded red/green proof
against the pre-fix fallback — so installed-layout defects fail pre-merge.
