# Release 1.4.1 - Security Baseline - Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Cut and publish Rafiq **1.4.1 "Security Baseline"** from the dependency refresh
already merged into `main`. This track bumps every shipped version value,
converts the current `Unreleased` dependency notes into a dated patch release,
runs the full release gate and packaged smoke, archives the track, merges the
release PR, publishes the tag-driven GitHub Release, verifies every expected
asset, and smokes the published Windows installer.

This is a maintenance release. It adds no product behavior, schema migration,
Tauri command, UI change, or new feature.

## Problem / Motivation

Rafiq 1.4.0 is the latest published release, but its tag predates the dependency
security baseline merged in PR #16. Users who install or auto-update therefore
receive the old dependency graph even though `main` audits clean. The current
changelog also says the application version stays 1.4.0 and that the entry ships
no user-facing changes; that wording must become a proper 1.4.1 release note so
the tag/version guard and release notes are accurate.

## Goals & Success Metrics

- **Goal:** Publish GitHub Release `v1.4.1` containing the refreshed dependency
  baseline, signed updater artifacts, and verified installers, with no product
  behavior change.
- **Metric:** `v1.4.1` is live; every expected asset, `latest.json`, and `.sig`
  is present; the published Windows installer reports `Rafiq v1.4.1`; a 1.4.0
  data directory opens unchanged on schema version 3.

## Scope

### In Scope

- Bump `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`,
  `crates/rafiq-core/Cargo.toml`, and the `rafiq`/`rafiq-core` `Cargo.lock`
  entries to `1.4.1`.
- Convert `CHANGELOG.md` `Unreleased` into `[1.4.1] - 2026-12-03` with a
  "Security Baseline" summary of the dependency refresh; remove the "application
  version stays 1.4.0" and "no version bump" wording.
- Run `pnpm verify`, `pnpm build`, `pnpm e2e`, `pnpm audit:ci`, unsigned desktop
  packaging, and `pnpm native:smoke` before tagging.
- Prove that a 1.4.0 data directory opens under schema version 3 without a
  migration.
- Archive the track, open the release PR, merge it with a merge commit, and tag
  `v1.4.1` on the merged `main`.
- Verify NSIS, DMG, AppImage, deb, rpm, `latest.json`, and per-platform `.sig`
  assets.
- Smoke the published Windows installer and record `Rafiq v1.4.1`.
- Record the release URL, merge commit, tag, assets, and installer evidence in
  the archived track.

### Out of Scope

- New features, schema changes, command-contract changes, UI changes, or
  behavioral fixes.
- Dependency upgrades beyond the already-merged baseline; `jiff` 1.x and
  `tauri-action` v1 remain deferred.
- Windows Authenticode signing, Apple notarization, or changing the updater key.
- 1.5.0 Quran bookmarks or prayer preferences.
- Changing the tag-driven release architecture or the three-OS release matrix.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Every shipped version manifest and the matching lockfile entries report `1.4.1`. | must |
| FR-2 | `CHANGELOG.md` contains `## [1.4.1] - 2026-12-03`; `Unreleased` is empty or removed. | must |
| FR-3 | The 1.4.1 notes describe only the dependency security baseline, retain the `jiff` and `tauri-action` deferral rationale, state that there are no new user-facing features, and remove the "application version stays 1.4.0" wording. | must |
| FR-4 | The release workflow extracts release notes from the `[1.4.1]` section. | must |
| FR-5 | `pnpm verify`, `pnpm build`, `pnpm e2e`, `pnpm audit:ci`, unsigned desktop packaging, and `pnpm native:smoke` pass before tagging. | must |
| FR-6 | The track archives with a complete registry entry and `pr_url`; the release PR merges into `main` with a merge commit. | must |
| FR-7 | Tag `v1.4.1` is pushed on the merged `main`; the release workflow accepts the tag-to-version match. | must |
| FR-8 | The GitHub Release publishes Windows NSIS, macOS DMG, Linux AppImage/deb/rpm, `latest.json`, and per-platform `.sig` assets. | must |
| FR-9 | Binaries remain unsigned; updater artifacts are signed with the existing release key. | must |
| FR-10 | The published Windows installer completes the packaged smoke and reports `Rafiq v1.4.1`. | must |
| FR-11 | The SQLite schema remains version 3 and compatible with a 1.4.0 data directory; no migration is introduced. | must |
| FR-12 | The archived track records the release URL, merge commit, tag, and published-asset evidence. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | All configured checks pass at the release commit; the pre-existing Biome warning at `e2e/recitation.spec.ts:285` remains the only non-blocking warning. |
| NFR-2 | Version and release steps are reproducible from documented commands and do not depend on local-only files. |
| NFR-3 | No signing key, password, token, or secret is written to the repository or logs. |
| NFR-4 | Release notes accurately describe the dependency refresh and do not claim OS code signing or new features. |
| NFR-5 | No schema, command signature, prayer calculation, scheduler, Quran, or UI behavior changes in this track. |
| NFR-6 | The release can be rolled back by deleting or replacing the GitHub Release and tag; the prior 1.4.0 release and its data remain intact. |
| NFR-7 | The release uses the documented "archive, merge, then tag" order and the configured merge-commit method. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | A version check prints `1.4.1` for package, Tauri config, app Cargo, core Cargo, and both lockfile package entries. | FR-1 |
| AC-2 | `CHANGELOG.md` has the dated 1.4.1 section, the dependency baseline summary, no populated `Unreleased` section, no "version stays 1.4.0" claim, and no new-feature claim. | FR-2, FR-3 |
| AC-3 | The release workflow extracts notes from `[1.4.1]` and the tag check passes for `v1.4.1`. | FR-4, FR-7 |
| AC-4 | `pnpm verify`, `pnpm build`, `pnpm e2e`, `pnpm audit:ci`, unsigned packaging, and `pnpm native:smoke` all exit 0 before the tag. | FR-5 |
| AC-5 | The registry shows `[x]`, archived metadata records `status: complete` and the release PR URL, and the PR merges with a merge commit. | FR-6 |
| AC-6 | The release workflow is green on Windows, macOS, and Linux. | FR-7 |
| AC-7 | The published release contains every expected installer, `latest.json`, and `.sig` asset; binaries are unsigned and updater artifacts are signed. | FR-8, FR-9 |
| AC-8 | The published Windows installer opens and reports `Rafiq v1.4.1` in the sidebar. | FR-10 |
| AC-9 | `SCHEMA_VERSION` is 3 and an existing 1.4.0 data directory opens without migration. | FR-11 |
| AC-10 | The archived evidence records the release URL, merge commit, tag, and published assets. | FR-12 |

## Edge Cases

- A tag/version mismatch causes the release workflow to fail; the tag must not
  be pushed until all six version values agree.
- If any platform release job fails, the GitHub Release may be partially
  populated; rerun the failed jobs before declaring success.
- The updater signing key or password may be unavailable; publication must stop
  rather than upload unsigned updater artifacts.
- A post-release defect requires a further patch release, not moving the
  `v1.4.1` tag.
- Local unsigned packaging must not be confused with signed OS binaries.
- The release must not include feature work or a schema migration.

## Dependencies

- **Tracks:** the dependency baseline track is merged on `main`; no intermediate
  track remains active.
- **External:** GitHub Actions release workflow; `TAURI_SIGNING_PRIVATE_KEY` and
  password secrets; GitHub Releases; the existing updater public key.
- **Roadmap:** RM-18.

## Open Questions & Assumptions

- **Assumption:** The release date is 2026-12-03.
- **Assumption:** 1.4.1 ships unsigned OS installers and signed updater
  artifacts, matching the existing 1.4.0 release path.
- **Assumption:** No new dependency or product change is included; the release
  packages the already-merged baseline.
- **Assumption:** The release PR is archived before merge, following the
  successful 1.4.0 flow, with post-release evidence committed afterward.
- **Assumption:** The update from 1.4.0 requires no SQLite migration; schema
  version remains 3.

## References

- `conductor/roadmap.md` - RM-18.
- `conductor/archive/20261202-release-140/` - prior release flow.
- `CHANGELOG.md` - current `Unreleased` entry.
- `.github/workflows/release.yml` - tag-driven release pipeline.
- `conductor/workflow.md` - release checklist and deployment steps.
- `scripts/version-check.mjs` - version consistency gate.
- PR #16 - merged dependency baseline.
