# Track: CI wall time: fast-build profile for the Linux native smoke job

- **Track ID:** `20261210-ci-walltime-linux-smoke`
- **Type:** chore · **Priority:** medium
- **Branch:** `chore/20261210-ci-walltime-linux-smoke` (base `main` @ `2ac598c`)

## Artifacts

- [Specification](./spec.md)
- [Implementation Plan](./plan.md)
- [Metadata](./metadata.json)

## Summary

Mirror the proven Windows/macOS fast-build `CARGO_PROFILE_RELEASE_*` overrides
into the Linux native smoke job (the slowest CI job at 6.97m), scoped to that
job only, targeting ≤3m30s with all 15 WebDriver checks and the shipped release
profile untouched.
