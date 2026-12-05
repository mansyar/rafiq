## Summary

Cuts Rafiq **1.6.0 "Resilience and Reach"** from `main`, shipping four completed and archived tracks merged since `v1.5.0`: Backup & Restore (`rafiq.backup` v1, atomic staging restore, and automatic `VACUUM INTO` snapshots), Accessibility Audit & Gate (blocking WCAG 2.2 A/AA `axe-core` CI gate in `en` + `id`), Command Palette & Shortcut Sheet (`Cmd/Ctrl+K` and `?`), and Cross-Platform Packaged Smoke (macOS launch+migration and Linux WebDriver/Xvfb alongside Windows CDP). All six shipped version entries report `1.6.0`, `CHANGELOG.md` carries the dated `1.6.0` notes extracted cleanly by `.github/workflows/release.yml`, `conductor/tech-stack.md` records the 1.6.0 baseline, and `conductor/workflow.md` aligns `commands.verify_phase` with `package.json`.

## Track

- **ID:** `20261206-release-160`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261206-release-160/spec.md`](conductor/archive/20261206-release-160/spec.md)
- **Plan:** [`conductor/archive/20261206-release-160/plan.md`](conductor/archive/20261206-release-160/plan.md)
- **Review:** [`conductor/archive/20261206-release-160/review.md`](conductor/archive/20261206-release-160/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Versions, Changelog, and Baseline Documentation | Bump all 6 versions to `1.6.0`, author `CHANGELOG.md`, record 1.6.0 baseline in `tech-stack.md`, align `workflow.md` `verify_phase` | verified | `cc7a385..920c679` (`d788eb6` code + `920c679` docs) | All 6 manifests + lockfile at `1.6.0`; exact 19-line `[1.6.0]` extraction confirmed. |
| 2: Pre-Release Gate, Coverage, Packaging, and Compatibility | Prove static, unit, audit, build, E2E, a11y, changed-line coverage, unsigned packaging, Windows native smoke, and v3→v4 compat | verified | `149f173` | Full local gate verified independently; unsigned 1.6.0 NSIS + MSI built; `SCHEMA_VERSION == 4`, 51 commands confirmed. |
| R1: Review Fixes | Resolve 4 Low traceability nits (`F1`–`F4`) in track verification/plan files | verified | `b21ef99` | Strict review passed (`PASS`, 0 remaining findings). |
| 3: Archive and Open the Release PR | Open PR, archive track, retire `RM-13`, verify all CI checks green | in progress | this PR | Archival commit follows PR open; CI watches all jobs including `accessibility` and 3-OS native smoke. |
| 4: Merge, Tag `v1.6.0`, Publish, and Verify Installer | Merge on explicit approval, tag `v1.6.0`, verify 3-OS release assets & `latest.json`/`.sig`, smoke published Windows NSIS installer | pending | post-merge | Executes after user merge approval. |

## Requirements

- [x] `FR-1` / `AC-1` — All six version manifests and `Cargo.lock` entries report `1.6.0` (`pnpm check:versions` `ok: true`, `cargo metadata --locked` exit 0)
- [x] `FR-2`, `FR-3` / `AC-2` — `CHANGELOG.md` contains `## [1.6.0] - 2026-12-06` ("Resilience and Reach") covering all four merged tracks, schema v4, 51 commands, and unsigned OS binaries / signed updater artifacts, with no `Unreleased` section
- [x] `FR-4` / `AC-3` — `[1.6.0]` changelog extraction and `scripts/release-workflow.test.mjs` (`tauri-action@v1` + `releaseBody`) pass
- [x] `FR-5` / `AC-4` — `conductor/tech-stack.md` records dated 1.6.0 baseline and `conductor/workflow.md` aligns `verify_phase` with `package.json`
- [x] `FR-6` / `AC-5` — Full local pre-release gate passes (`verify`, `audit:ci`, `build`, `e2e`, `test:a11y`, unsigned packaging, `native:smoke`, `native:compat`)
- [x] `FR-7` / `AC-6` — `pnpm coverage:diff` passes at 80% threshold (0 changed executable source lines)
- [x] `FR-8` / `AC-7` — `SCHEMA_VERSION == 4`, 51 registered Tauri commands, v2→v4 native smoke + 7-table backup/restore round-trip, and v3→v4 compat with pre-migration snapshot
- [ ] `FR-9` / `AC-8` — Archive, `[x]` registry, `RM-13` retired, all PR CI checks green, merge with merge commit on approval (in progress)
- [ ] `FR-10`–`FR-13` / `AC-9`–`AC-12` — Post-merge tag `v1.6.0`, 3-OS release assets, published Windows installer smoke, and archived Phase 4 evidence (post-merge)

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| Versions & Static | `pnpm check:versions && pnpm check:ui && pnpm check:rust` | pass | `conductor/archive/20261206-release-160/verification/integrated.md` |
| Unit & Script Tests | `pnpm verify` (552 Vitest + 142 script + 435 Rust) | pass | `conductor/archive/20261206-release-160/verification/integrated.md` |
| Security Audit | `pnpm audit:ci` (0 Cargo / 0 npm advisories) | pass | `conductor/archive/20261206-release-160/verification/integrated.md` |
| Coverage | `pnpm coverage:diff --base af51954807f4c2ab68cdd1b9842cc3e515890a0c` | pass | `conductor/archive/20261206-release-160/verification/integrated.md` |
| Build | `pnpm build && pnpm tauri build --config scripts/tauri-unsigned.json` | pass | `conductor/archive/20261206-release-160/verification/integrated.md` |
| E2E & Accessibility | `pnpm e2e` (62/62) + `pnpm test:a11y` (13/13 en+id, 0 violations) | pass | `conductor/archive/20261206-release-160/verification/integrated.md` |
| Native Smoke & Compat | `pnpm native:smoke` + `pnpm native:compat` (v3 fixture) | pass | `conductor/archive/20261206-release-160/verification/phase-2.md` |

## Review

- **Verdict:** `PASS`
- **Rounds:** 2
- **Fixed:** 4 Low traceability findings (`F1`–`F4`)
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- Local `pnpm native:smoke` first run failed because a stale installed `rafiq.exe` process (pid 21880) held the single-instance lock; stopping the stale instance let the identical rerun pass cleanly (no code changes).
- Local `pnpm native:compat` first run failed because the local machine's `%APPDATA%` DB was already schema v4; rerunning against a temp schema-v3 fixture verified v3→v4 migration and snapshot creation without modifying user data.
- OS binaries remain unsigned (SmartScreen/Gatekeeper warnings expected); updater artifacts remain signed via `TAURI_SIGNING_PRIVATE_KEY`. Tray close-to-tray behavior remains a manual per-OS check.

## Follow-ups

- None (`RM-13` retired on archival; `RM-14` unblocked after `v1.6.0` ships).

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

If a release issue appears after tagging `v1.6.0`, delete or replace the `v1.6.0` GitHub Release and tag before announcement, or cut a `1.6.1` patch release afterward — never move a published tag. SQLite stays at schema v4, so `v1.5.0` and local user data remain intact.
