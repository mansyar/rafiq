# 20261209-fast-test-loop — Fast inner test loop: tiered lanes and parallel e2e

- **Type / Priority:** chore / medium
- **Status:** new
- **Branch:** `chore/20261209-fast-test-loop` (base `main` @ `cbbc19a`)
- **Depends on:** none

## Documents

- [spec.md](spec.md) — requirements and acceptance criteria
- [plan.md](plan.md) — phase plan (1 phase, 3 tasks)

## Summary

`pnpm test` takes 184.5s locally (48 test files) — the inner loop is the
project's biggest DX friction. This track profiles the Vitest wall time,
cuts it to ≤60s without dropping tests, adds a tiered fast lane (full CI
gate unchanged), and enables safe Playwright parallelism. Touches are
config/scripts/CI only, so it runs safely alongside parallel tracks.
