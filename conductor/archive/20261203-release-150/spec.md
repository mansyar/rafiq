# Release 1.5.0 - Quran and Prayer - Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Cut and publish Rafiq **1.5.0 "Quran and Prayer"** from the current `main`, which
already contains the Quran bookmarks/notes/progress feature, prayer preferences,
and the merged `react-i18next` 18 baseline. This track bumps every shipped
version value, finalizes the release notes, upgrades `tauri-action` to v1,
proves schema-v4 compatibility, archives the track, merges the release PR,
publishes the tag-driven GitHub Release, verifies every expected asset, and
smokes the published Windows installer.

This is a minor release: it adds no new product behavior beyond the
already-merged features. It does include the merged `react-i18next` major and
the deferred release-automation upgrade.

## Problem / Motivation

`main` contains two completed flagship features, but the newest published
release is still `v1.4.1`. Users installing or auto-updating cannot access Quran
bookmarks, reading resume, prayer preferences, adhan volume, timezone override,
or high-latitude rules.

Two release debts remain:

- `tauri-action@v0` was explicitly deferred to the 1.5.0 release track because
  v1 changes release inputs and asset/`latest.json` naming that only a tagged
  release can validate.
- `react-i18next` 18 was merged through PR #18 but has not shipped in a release;
  the release cut must prove language switching and EN/ID rendering still
  behave.

If not released, the completed work remains invisible to users and the updater
path stays unvalidated.

## Goals & Success Metrics

- **Goal:** Publish GitHub Release `v1.5.0` containing both feature sets, the
  `react-i18next` 18 baseline, signed updater artifacts, and verified
  installers.
- **Metric:** `v1.5.0` is live; version checks report 1.5.0 in all six places;
  the release workflow is green on Windows, macOS, and Linux; every expected
  asset, `latest.json`, and `.sig` is present; the published Windows installer
  reports `Rafiq v1.5.0`; existing schema-v4 data opens without migration.

## Scope

### In Scope

- Include the already-merged `react-i18next` 18.0.3 baseline from PR #18 and
  verify language switching and EN/ID rendering.
- Bump `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`,
  `crates/rafiq-core/Cargo.toml`, and the `rafiq`/`rafiq-core` `Cargo.lock`
  entries to `1.5.0`.
- Convert `CHANGELOG.md` `Unreleased` into `[1.5.0] - 2026-12-03` with a
  "Quran and Prayer" summary covering both feature groups and the
  dependency/release-automation changes.
- Upgrade `.github/workflows/release.yml` from `tauri-apps/tauri-action@v0` to
  `@v1` without removed inputs.
- Run the full gate: static, unit, changed-line coverage, audit, build, E2E,
  unsigned desktop packaging, and Windows native smoke.
- Prove schema v4 and the 46-command contract; prove an existing schema-v4 data
  directory opens without migration through the native smoke.
- Archive the track, open the release PR, merge with a merge commit, and tag
  `v1.5.0` on the merged `main`.
- Verify NSIS, DMG, AppImage, deb, rpm, `latest.json`, and per-platform `.sig`
  assets.
- Smoke the published Windows installer and record `Rafiq v1.5.0`.
- Record the release URL, merge commit, tag, assets, and installer evidence in
  the archive.
- Update `conductor/tech-stack.md` with the `react-i18next` 18 and
  `tauri-action` v1 baseline.

### Out of Scope

- New features, schema changes, command-contract changes, or behavioral fixes
  beyond regressions found in this release gate.
- Other dependency upgrades: `vitest` 5, `@vitest/coverage-v8` 5,
  `@testing-library/jest-dom` 8, and unrelated minor updates.
- Windows Authenticode signing, Apple notarization, or changing the updater key.
- Backup/restore, accessibility pass, command palette, macOS/Linux packaged
  smoke, and 1.6.0 work.
- Changing the tag-driven release architecture or the three-OS release matrix.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | The release baseline includes `react-i18next` 18.0.3 with `i18next` 27 or later; no `<Trans>` migration is required because the app does not use it. | must |
| FR-2 | Every shipped version manifest and the matching lockfile entries report `1.5.0`. | must |
| FR-3 | `CHANGELOG.md` contains `## [1.5.0] - 2026-12-03`; `Unreleased` is empty or removed. | must |
| FR-4 | The 1.5.0 notes describe Quran bookmarks/notes/progress, prayer preferences, the CC0 adhan replacement, `react-i18next` 18, and `tauri-action` v1 without claiming OS code signing. | must |
| FR-5 | The release workflow extracts notes from the `[1.5.0]` section. | must |
| FR-6 | `.github/workflows/release.yml` uses `tauri-apps/tauri-action@v1` and no removed v1 inputs. | must |
| FR-7 | `pnpm verify`, `pnpm build`, `pnpm e2e`, `pnpm audit:ci`, unsigned desktop packaging, and `pnpm native:smoke` pass before tagging. | must |
| FR-8 | Changed-line coverage remains at or above 80% for the release diff. | must |
| FR-9 | The track archives with a complete registry entry and `pr_url`; the release PR merges into `main` with a merge commit. | must |
| FR-10 | Tag `v1.5.0` is pushed on the merged `main`; the release workflow accepts the tag-to-version match. | must |
| FR-11 | The GitHub Release publishes Windows NSIS, macOS DMG, Linux AppImage/deb/rpm, `latest.json`, and per-platform `.sig` assets. | must |
| FR-12 | Binaries remain unsigned; updater artifacts are signed with the existing release key. | must |
| FR-13 | The published Windows installer completes the packaged smoke, reports `Rafiq v1.5.0`, and opens existing schema-v4 data without migration. | must |
| FR-14 | The SQLite schema remains version 4 and the Tauri command contract remains exactly 46 commands. | must |
| FR-15 | PR #18 is recorded as merged into the 1.5.0 baseline; no duplicate upgrade PR remains open. | must |
| FR-16 | The archived track records the release URL, merge commit, tag, and published-asset evidence. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | All configured checks pass at the release commit; no new warnings or skipped gates are accepted. |
| NFR-2 | Version and release steps are reproducible from documented commands and do not depend on local-only files. |
| NFR-3 | No signing key, password, token, or secret is written to the repository or logs. |
| NFR-4 | Release notes accurately describe the two feature groups, the dependency changes, and the unsigned binary status. |
| NFR-5 | No schema, command signature, prayer calculation, scheduler, Quran, or UI behavior changes beyond regressions found by this release gate. |
| NFR-6 | The release can be rolled back by deleting or replacing the GitHub Release and tag; the prior `v1.4.1` release and local data remain intact. |
| NFR-7 | EN/ID catalogs remain at structural parity and language switching continues to re-render all main surfaces under `react-i18next` 18. |
| NFR-8 | Release assets are published only from the tagged merge commit on `main`; no local artifact is uploaded as a substitute. |
| NFR-9 | The release uses the documented "archive, merge, then tag" order and the configured merge-commit method. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | A version check prints `1.5.0` for package, Tauri config, app Cargo, core Cargo, and both lockfile package entries. | FR-2 |
| AC-2 | `CHANGELOG.md` has the dated 1.5.0 section, both feature groups, the dependency changes, no populated `Unreleased` section, and no false signing claim. | FR-3, FR-4 |
| AC-3 | The resolved tree reports `react-i18next` 18.0.3 and `i18next` at or above 27.0.1; the settings language-switch E2E test passes. | FR-1, NFR-7 |
| AC-4 | The release workflow uses `tauri-action@v1` and only valid v1 inputs; the extracted notes match `[1.5.0]`. | FR-5, FR-6 |
| AC-5 | `pnpm verify`, `pnpm build`, `pnpm e2e`, `pnpm audit:ci`, unsigned packaging, and `pnpm native:smoke` all exit 0 before the tag. | FR-7 |
| AC-6 | Changed-line coverage is at least 80% for TypeScript and Rust on the release diff. | FR-8 |
| AC-7 | The registry shows `[x]`, archived metadata records `status: complete` and the release PR URL, and the PR merges with a merge commit. | FR-9 |
| AC-8 | The release workflow is green on Windows, macOS, and Linux for tag `v1.5.0`. | FR-10 |
| AC-9 | The published release contains every expected installer, `latest.json`, and `.sig` asset; binaries are unsigned and updater artifacts are signed. | FR-11, FR-12 |
| AC-10 | The published Windows installer opens, reports `Rafiq v1.5.0`, and reads existing schema-v4 data. | FR-13 |
| AC-11 | `SCHEMA_VERSION` is 4, the command contract is 46, and the native smoke records v2→v4 migration and restart read-back. | FR-14 |
| AC-12 | The archived evidence records the release URL, merge commit, tag, PR #18 status, and published assets. | FR-15, FR-16 |

## Edge Cases

- A tag/version mismatch causes the release workflow to fail; the tag must not
  be pushed until all six version values agree.
- `tauri-action@v1` can fail only on the real tag because asset and
  `latest.json` names are versioned; fix forward by deleting the failed
  release/tag and rerunning, never by moving a published tag.
- If one platform release job fails, the GitHub Release may be partially
  populated; rerun the failed jobs before declaring success.
- The updater signing key or password may be unavailable; publication must stop
  rather than upload unsigned updater artifacts.
- A `react-i18next` 18 regression in language switching must be fixed before
  tagging, not shipped and patched later.
- Existing schema-v4 data must open without a migration; a v4 data directory is
  the primary compatibility fixture.
- A post-release defect requires a further patch release, not moving the
  `v1.5.0` tag.
- Local unsigned packaging must not be confused with signed OS binaries.

## Dependencies

- **Tracks:** `20261203-quran-bookmarks-notes-progress` and
  `20261203-prayer-preferences` — both merged on `main`.
- **External:** PR #18 (merged as `e15b968`); GitHub Actions release workflow;
  `TAURI_SIGNING_PRIVATE_KEY` and password secrets; GitHub Releases; the
  existing updater public key.
- **Roadmap:** RM-8.

## Open Questions & Assumptions

- **Assumption:** The release date is 2026-12-03.
- **Assumption:** PR #18 is the sole dependency-major change included; test-stack
  majors remain deferred.
- **Assumption:** `tauri-action@v1` floating major is used, matching `@v0`'s
  prior style.
- **Assumption:** 1.5.0 ships unsigned OS installers and signed updater
  artifacts, matching the 1.4.x release path.
- **Assumption:** No code changes are needed for `react-i18next` 18 unless the
  release gate exposes a regression.
- **Assumption:** The release PR is archived before merge, following the
  successful 1.4.x flow, with post-release evidence committed afterward.
- **Assumption:** The update from 1.4.1 requires no SQLite migration; schema
  stays version 4.

## References

- `conductor/roadmap.md` — RM-8.
- `conductor/archive/20261203-release-141/` — prior release flow.
- `CHANGELOG.md` — current `Unreleased` entries.
- `.github/workflows/release.yml` — tag-driven release pipeline.
- `conductor/workflow.md` — release checklist.
- `scripts/version-check.mjs` — six-value version gate.
- PR #18 — merged `react-i18next` 18.0.3 baseline.
- `https://github.com/tauri-apps/tauri-action/releases/tag/action-v1.0.0` — v1 release.
