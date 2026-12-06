## Summary

Cuts Rafiq **1.6.1 "Freshness and Restore Sync"** from `main`, shipping two completed and archived bug-fix tracks merged since `v1.6.0`: `20261206-freshness-gaps` (PR #29: immediate tray refresh on city/method/timezone/high-latitude changes after lock release, fresh `resolved-location` resolution on mount and window focus, and waiting for `resolved-location` before date-keyed `/log` and command-palette requests) and `20261206-backup-restore-sync` (PR #30: immediate reminder reschedule and tray refresh after backup and snapshot restores once SQLite and backup locks are released). All six shipped version entries report `1.6.1`, `CHANGELOG.md` promotes `[Unreleased]` into `## [1.6.1] - 2026-12-07` extracted cleanly by `.github/workflows/release.yml`, and `conductor/tech-stack.md` records the `1.6.1` shipped baseline.

## Track

- **ID:** `20261206-release-161`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261206-release-161/spec.md`](conductor/archive/20261206-release-161/spec.md)
- **Plan:** [`conductor/archive/20261206-release-161/plan.md`](conductor/archive/20261206-release-161/plan.md)
- **Review:** [`conductor/archive/20261206-release-161/review.md`](conductor/archive/20261206-release-161/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Versions, Changelog, and Baseline Documentation | Bump all 6 versions to `1.6.1`, promote `[Unreleased]` in `CHANGELOG.md`, record `1.6.1` baseline in `tech-stack.md` | verified | `d03d272..37d8d36` (`f9a7584` code + `37d8d36` docs) | All 6 manifests + lockfile at `1.6.1`; exact 10-line `[1.6.1]` extraction confirmed. |
| 2: Pre-Release Gate, Coverage, Packaging, and Compatibility | Prove static, unit, audit, build, E2E, a11y, changed-line coverage, unsigned packaging, Windows native smoke, and v3→v4 compat | verified | `786fa8b` | Full local gate verified independently; unsigned `1.6.1` NSIS + MSI built; `SCHEMA_VERSION == 4`, 51 commands confirmed. |
| R1: Review Fixes & Midnight Rollover | Resolve Low traceability nits `F1`–`F2` and update `CHANGELOG.md` date to `2026-12-07` (`F3`) | verified | `b2d914e` | `tech-stack.md:267` aligned to `2026-12-07`; strict review passed (`PASS`, 0 remaining findings). |
| 3: Archive and Open the Release PR | Open PR, archive track, verify all 11 CI checks green | in progress | this PR | Archival completion commit follows PR open; CI watches all jobs including `accessibility` and 3-OS native smoke. |
| 4: Merge, Tag `v1.6.1`, Publish, and Verify Installer | Merge on explicit approval, tag `v1.6.1`, verify 3-OS release assets & `latest.json`/`.sig`, smoke published Windows NSIS installer | pending | post-merge | Executes after user merge approval. |

## Requirements

- [x] `FR-1` / `AC-1` — All six version manifests and `Cargo.lock` entries report `1.6.1` (`pnpm check:versions` `ok: true`, `cargo metadata --locked` exit 0)
- [x] `FR-2`, `FR-3` / `AC-2` — `CHANGELOG.md` contains `## [1.6.1] - 2026-12-07` ("Freshness and Restore Sync") summarizing PR #29 and PR #30, schema v4, 51 commands, and unsigned OS binaries / signed updater artifacts, with no populated `Unreleased` section
- [x] `FR-4` / `AC-3` — `[1.6.1]` changelog extraction and `scripts/release-workflow.test.mjs` (`tauri-action@v1` + `releaseBody`) pass
- [x] `FR-5` / `AC-4` — `conductor/tech-stack.md` records dated `2026-12-07` `1.6.1` shipped baseline
- [x] `FR-6` / `AC-5` — Full local pre-release gate passes (`verify`, `audit:ci`, `build`, `e2e`, `test:a11y`, unsigned packaging, `native:smoke`, `native:compat`)
- [x] `FR-7` / `AC-6` — `pnpm coverage:diff` passes at 80% threshold (0 changed executable source lines)
- [x] `FR-8` / `AC-7` — `SCHEMA_VERSION == 4`, 51 registered Tauri commands, v2→v4 native smoke + 7-table backup/restore round-trip, and v3→v4 compat with pre-migration v3 snapshot
- [ ] `FR-9` / `AC-8` — Archive, `[x]` registry, all 11 PR CI checks green, merge with merge commit on approval (in progress)
- [ ] `FR-10`–`FR-13` / `AC-9`–`AC-12` — Post-merge tag `v1.6.1`, 3-OS release assets, published Windows NSIS installer smoke against schema-v4 data, and archived Phase 4 evidence (post-merge)

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| Versions & Static | `pnpm check:versions && pnpm check:ui && pnpm check:rust` | pass | `conductor/archive/20261206-release-161/verification/integrated.md` |
| Unit & Script Tests | `pnpm verify` (557 Vitest + 142 script + 452 Rust) | pass | `conductor/archive/20261206-release-161/verification/integrated.md` |
| Security Audit | `pnpm audit:ci` (0 Cargo / 0 npm advisories) | pass | `conductor/archive/20261206-release-161/verification/integrated.md` |
| Coverage | `pnpm coverage:diff --base 5ed82d8614a7817f195965b1583aba1cf4ec4a8c` | pass | `conductor/archive/20261206-release-161/verification/integrated.md` |
| Build | `pnpm build && pnpm tauri build --config scripts/tauri-unsigned.json` | pass | `conductor/archive/20261206-release-161/verification/integrated.md` |
| E2E & Accessibility | `pnpm e2e` (62/62) + `pnpm test:a11y` (13/13 `en`+`id`, 0 violations) | pass | `conductor/archive/20261206-release-161/verification/integrated.md` |
| Native Smoke & Compat | `pnpm native:smoke` + `pnpm native:compat` (v3 fixture) | pass | `conductor/archive/20261206-release-161/verification/phase-2.md` |

## Review

- **Verdict:** `PASS`
- **Rounds:** 2
- **Fixed:** 3 Low findings (`F1`–`F3`)
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- Local `pnpm native:compat` failed on the machine's default `%APPDATA%\com.rafiqcompanion.app\rafiq.db` because it is already at schema v4; rerunning against an isolated temp schema-v3 fixture verified v3→v4 migration and snapshot creation without altering user data.
- OS binaries remain unsigned (SmartScreen/Gatekeeper warnings expected); updater artifacts remain signed via `TAURI_SIGNING_PRIVATE_KEY`. Tray close-to-tray behavior remains a manual per-OS check.

## Follow-ups

- None.

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

If a release issue appears after tagging `v1.6.1`, delete or replace the `v1.6.1` GitHub Release and tag before announcement, or cut a `1.6.2` patch release afterward — never mutate a published tag. SQLite stays at schema v4, so `v1.6.0` and local user data remain intact.
