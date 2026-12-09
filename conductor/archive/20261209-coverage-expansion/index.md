# 20261209-coverage-expansion — Coverage expansion: worst-covered modules and threshold ratchet

- **Type / Priority:** chore / medium
- **Status:** new
- **Branch:** `chore/20261209-coverage-expansion` (base `main` @ `25b77fb`)
- **Depends on:** none

## Documents

- [spec.md](spec.md) — requirements and acceptance criteria
- [plan.md](plan.md) — phase plan (1 phase, 4 tasks)

## Summary

Frontend coverage is 82.7% lines overall but concentrated blind spots remain:
`recitation-player` 20%, the whole onboarding UI cluster 0%, `date-converter`
30%, core `prayer.ts` 57%. This track brings every module to ≥ 80% lines,
ratchets global Vitest thresholds above today's baseline so regressions fail
loudly, and verifies the local coverage lane is reliable on Windows.
Test-only changes; no product behavior changes.
