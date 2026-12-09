## Summary

Cuts Rafiq **1.7.0 "Signed Content Packs and Mihrab"** from `main`, shipping five completed tracks merged since `v1.6.1`: `20261207-content-packs` (PR #35: Quran and city data moved into signed content packs with embedded fallback and rollback, 51→56 commands), `20261209-daily-hijri-packs` (PR #36: daily and hijri-events data in a combined signed pack), `20261209-daily-hijri-frontend-label` (PR #37: frontend `PackId` member and `names.daily_hijri` i18n label, RM-20), `20261209-enforce-min-app-version` (PR #38: `min_app_version` enforced in `verify_contents`, RM-21), and `20261209-mihrab-redesign` (PR #39: Mihrab UI redesign — frozen shell, Today hero, all-pages harmonization). All six shipped version entries report `1.7.0`, `CHANGELOG.md` promotes `[Unreleased]` into `## [1.7.0] - 2026-12-09` extracted cleanly by `.github/workflows/release.yml`, and `conductor/tech-stack.md` records the `1.7.0` shipped baseline.

## Track

- **ID:** `20261209-release-170`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261209-release-170/spec.md`](conductor/archive/20261209-release-170/spec.md)
- **Plan:** [`conductor/archive/20261209-release-170/plan.md`](conductor/archive/20261209-release-170/plan.md)
- **Review:** [`conductor/archive/20261209-release-170/review.md`](conductor/archive/20261209-release-170/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Versions, Changelog, and Baseline Documentation | Bump all 6 versions to `1.7.0`, promote `[Unreleased]` in `CHANGELOG.md`, record `1.7.0` baseline in `tech-stack.md` | verified | `85c6aff..4b3edc2` (state `401a7f3`) | All 6 manifests + lockfile at `1.7.0`; `[1.7.0]` extraction slices cleanly into `releaseBody` for `tauri-action@v1`. |
| 2: Pre-Release Gate and Packaging | Prove verify, audit, build, E2E, a11y, changed-line coverage, unsigned packaging, Windows native smoke, and schema-v3→v4 compat | verified | `7944ed8` (state `3d838a6`) | Full gate green on independent primary rerun; unsigned `1.7.0` NSIS + MSI built; `SCHEMA_VERSION == 4`, 56 commands confirmed. |
| Review | Independent read-only review of `5ff3d4e..f95bae3` | pass with findings | `2715f67` | One Low cosmetic finding (`F1`, tracks registry separators) fixed in `54dd260`. |
| 3: Archive and Open the Release PR | Open PR, archive track, verify all 11 CI checks green | in progress | this PR | Archival completion commit follows PR open; CI watches all jobs including `accessibility` and 3-OS native smoke. |
| 4: Merge, Tag `v1.7.0`, Publish, and Verify Installer | Merge on approval, tag `v1.7.0`, verify 3-OS release assets & `latest.json`/`.sig`, smoke published Windows NSIS installer | pending | post-merge | Executes after tower merge decision. |

## Requirements

- [x] `FR-1` — All six version manifests and `Cargo.lock` entries report `1.7.0` (`pnpm check:versions` `ok: true`, `cargo metadata --locked` exit 0)
- [x] `FR-2` — `CHANGELOG.md` contains `## [1.7.0] - 2026-12-09` ("Signed Content Packs and Mihrab") summarizing PR #35–#39, schema v4, 56 commands, and unsigned OS binaries / signed updater artifacts, with no populated `Unreleased` section
- [x] `FR-3` — `conductor/tech-stack.md` records dated `2026-12-09` `1.7.0` shipped baseline
- [x] `FR-4` — Full local pre-release gate passes (`verify`, `audit:ci`, `build`, `e2e`, `test:a11y`, unsigned packaging, `native:smoke`, `native:compat`); changed-line coverage ≥80% (no coverage-relevant changes)
- [ ] `FR-5` — Archive, `[x]` registry, all 11 PR CI checks green, merge with merge commit on approval (in progress)
- [ ] `FR-6` — Post-merge tag `v1.7.0`, 3-OS release assets, published Windows NSIS installer smoke against schema-v4 data, and archived Phase 4 evidence (post-merge)

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| Versions & Static | `pnpm verify` (versions, Biome 231 files, `tsc`, Clippy `-D warnings`) | pass | `conductor/archive/20261209-release-170/verification/integrated.md` |
| Unit & Script Tests | `pnpm verify` (614 Vitest + 149 script + 499 Rust) | pass | `conductor/archive/20261209-release-170/verification/integrated.md` |
| Security Audit | `pnpm audit:ci` (0 advisories) | pass | `conductor/archive/20261209-release-170/verification/integrated.md` |
| Coverage | `pnpm coverage:diff --base 5ff3d4e1d17412faa1303d04d4736e1215ca856c` | pass | `conductor/archive/20261209-release-170/verification/integrated.md` |
| Build | `pnpm build && pnpm tauri build --config scripts/tauri-unsigned.json` | pass | `conductor/archive/20261209-release-170/verification/integrated.md` |
| E2E & Accessibility | `pnpm e2e` (76/76) + `pnpm test:a11y` (21/21 `en`+`id`, 0 violations) | pass | `conductor/archive/20261209-release-170/verification/integrated.md` |
| Native Smoke & Compat | `pnpm native:smoke` + `pnpm native:compat` (isolated schema-v3 fixture) | pass | `conductor/archive/20261209-release-170/verification/phase-2.md` |

## Review

- **Verdict:** `PASS WITH FINDINGS`
- **Rounds:** 1
- **Fixed:** 1 Low finding (`F1`, `54dd260`)
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- Local `pnpm native:compat` against the machine's default data directory exits 1 because it is already at schema v4 (probe expects v3); rerunning against an isolated temp schema-v3 fixture verified v3→v4 migration and snapshot creation without altering user data.
- OS binaries remain unsigned (SmartScreen/Gatekeeper warnings expected); updater artifacts remain signed via `TAURI_SIGNING_PRIVATE_KEY` (present by name in repo secrets; publish halts if unavailable). Tray close-to-tray behavior remains a manual per-OS check.

## Follow-ups

- None.

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

If a release issue appears after tagging `v1.7.0`, delete or replace the `v1.7.0` GitHub Release and tag before announcement, or cut a `1.7.1` patch release afterward — never mutate a published tag. SQLite stays at schema v4, so `v1.6.1` and local user data remain intact.
