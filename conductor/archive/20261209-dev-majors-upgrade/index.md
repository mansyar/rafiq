# Track: Dev dependency majors: vitest 5 and jest-dom 8 upgrade

- **ID:** `20261209-dev-majors-upgrade`
- **Type:** chore
- **Priority:** low
- **Status:** new
- **Branch:** `chore/20261209-dev-majors-upgrade`
- **Base:** `main` @ `99fc8805518a788b74db7daddd4207e958fbe7ca`

## Links

- [Specification](./spec.md)
- [Implementation Plan](./plan.md)
- [Metadata](./metadata.json)

## Summary

Upgrade the two pending dev-only majors — vitest 4.1.12 → latest 5.x (with
@vitest/coverage-v8 in lockstep) and @testing-library/jest-dom 7.0.1 → 8.0.0 —
with provable parity: baseline recorded first, compat-only edits in the
`vite.config.ts` test block / `src/test/setup.ts`, coverage thresholds
(90/84/91/93) and exclusions untouched, same test count, zero product-code
changes.
