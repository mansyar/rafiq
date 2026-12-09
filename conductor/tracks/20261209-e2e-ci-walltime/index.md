# Track: E2E CI wall time: parallelise the three OS legs

- **ID:** `20261209-e2e-ci-walltime`
- **Type:** chore
- **Priority:** medium
- **Status:** new
- **Branch:** `chore/20261209-e2e-ci-walltime`
- **Base:** `main` @ `2464e29f8e091d98cd0917bf14aa48c1a42946c3`

## Links

- [Specification](./spec.md)
- [Implementation Plan](./plan.md)
- [Metadata](./metadata.json)

## Summary

Cut the slowest E2E CI leg (Windows, 6m04s at CI `workers: 2`, no sharding)
to ≤4m05s by profiling each OS leg, sweeping Playwright workers/sharding, and
applying the winning configuration in `playwright.config.ts` +
`.github/workflows/e2e.yml` — with the full 24-spec count, CI retries/trace,
and failure-artifact uploads intact. File-disjoint from the running
Windows-smoke track.
