# 20261209-fix-installed-baseline — Fix installed-app startup panic and ship 1.7.1

- **Type / Priority:** bugfix / medium
- **Status:** in_progress
- **Branch:** `bugfix/20261209-fix-installed-baseline` (base `main` @ `e5d6595`)
- **Depends on:** `20261209-release-170`

## Documents

- [spec.md](spec.md) — requirements and acceptance criteria
- [plan.md](plan.md) — phase plan (2 phases, 4 tasks)

## Summary

v1.7.0's published binaries panic on startup in the installed app because
`all_surahs()` can reach a `CARGO_MANIFEST_DIR` workspace fallback that does
not exist outside the dev workspace. The release was drafted by the tower.
This track cfg-gates the fallback to test/dev, ensures production startup
loads the bundled baseline through `PackManager` resources, adds regression
coverage, and ships 1.7.1 with a published-installer smoke gate.
