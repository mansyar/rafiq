# Release 1.4.0 - Foundation — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Cut and publish Rafiq **1.4.0 "Foundation"** from the already-merged dependency
security refresh, Tauri command split, and CI hardening work. This track versions
every manifest, finalizes the changelog and release notes, proves the release
build and 1.3.0 data compatibility, archives the release track, merges the
release PR, publishes the tag-driven GitHub Release, and verifies the signed
updater artifacts and installers.

## Problem / Motivation

Three substantial changes are merged on `main` but the application and latest
GitHub Release are still 1.3.0. Users therefore do not receive the dependency
security refresh, and the repository has no stable released baseline for the
next feature work. The changelog still describes the work as unreleased and
explicitly says there is no version bump.

## Goals & Success Metrics

- **Goal:** Publish GitHub Release `v1.4.0` with consistent version metadata,
  accurate release notes, signed updater artifacts, and verified installers.
- **Metric:** `v1.4.0` is live; every expected asset, `latest.json`, and `.sig`
  is present; the published Windows installer completes the packaged smoke; no
  shipped manifest remains at 1.3.0.

## Scope

### In Scope

- Bump `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`,
  `crates/rafiq-core/Cargo.toml`, and the matching `Cargo.lock` entries to
  `1.4.0`.
- Convert `CHANGELOG.md` `Unreleased` into `[1.4.0] - 2026-12-02` with a
  `Foundation` summary covering the dependency security refresh, command split,
  and CI hardening; state that there are no new user-facing features.
- Run the full verification, build, E2E, unsigned packaging, and packaged smoke
  before tagging.
- Prove that a 1.3.0 data directory opens under schema version 3 without a
  migration.
- Archive the release track, complete the release PR, merge it with a merge
  commit, and tag `v1.4.0` on `main`.
- Verify NSIS, DMG, AppImage, deb, rpm, `latest.json`, and `.sig` assets.
- Smoke the published Windows installer and record `Rafiq v1.4.0`.
- Record the release URL and published-asset evidence in the archived track.

### Out of Scope

- Any open Dependabot PR or dependency upgrade; those wait for RM-5.
- New features, schema changes, command-contract changes, UI changes, or
  behavioral fixes.
- Windows Authenticode signing, Apple notarization, or changing the updater key.
- 1.5.0 Quran bookmarks or prayer preferences.
- Changing the tag-driven release architecture or the three-OS release matrix.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Every shipped version manifest and the matching lockfile entries report `1.4.0`. | must |
| FR-2 | `CHANGELOG.md` contains `## [1.4.0] - 2026-12-02` with a Foundation summary; `Unreleased` is empty or removed. | must |
| FR-3 | The 1.4.0 notes describe the dependency security refresh, command split, and CI hardening, state that there are no new user-facing features, and remove the "no version bump" language. | must |
| FR-4 | The release workflow extracts release notes from the `[1.4.0]` section. | must |
| FR-5 | `pnpm verify`, `pnpm build`, `pnpm e2e`, unsigned desktop packaging, and the packaged smoke pass before tagging. | must |
| FR-6 | The track archives with a complete registry entry and `pr_url`; the release PR merges into `main` with a merge commit. | must |
| FR-7 | Tag `v1.4.0` is pushed on the merged `main`; the release workflow accepts the tag-to-version match. | must |
| FR-8 | The GitHub Release publishes Windows NSIS, macOS DMG, Linux AppImage/deb/rpm, `latest.json`, and per-platform `.sig` assets. | must |
| FR-9 | Binaries remain unsigned; updater artifacts are signed with the existing release key. | must |
| FR-10 | The published Windows installer completes the packaged smoke and reports `Rafiq v1.4.0`. | must |
| FR-11 | The SQLite schema remains version 3 and compatible with a 1.3.0 data directory; no migration is introduced. | must |
| FR-12 | The archived track records the release URL, merge commit, tag, and published-asset evidence. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | All configured checks pass at the release commit; the pre-existing Biome warning at `e2e/recitation.spec.ts:285` remains the only non-blocking warning. |
| NFR-2 | Version and release steps are reproducible from documented commands and do not depend on local-only files. |
| NFR-3 | No signing key, password, token, or secret is written to the repository or logs. |
| NFR-4 | Release notes accurately describe shipped behavior and do not claim OS code signing or new features. |
| NFR-5 | No schema, command signature, prayer calculation, scheduler, or UI behavior changes in this track. |
| NFR-6 | The release can be rolled back by deleting or replacing the GitHub Release and tag; the prior 1.3.0 release and its data remain intact. |
| NFR-7 | The release uses the documented "archive, merge, then tag" order and the configured merge-commit method. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | A version check prints `1.4.0` for package, Tauri config, app Cargo, core Cargo, and both lockfile package entries. | FR-1 |
| AC-2 | `CHANGELOG.md` has the dated 1.4.0 section, the Foundation summary, no populated `Unreleased` section, and no "no version bump" claim. | FR-2, FR-3 |
| AC-3 | The release workflow extracts notes from `[1.4.0]` and the tag check passes for `v1.4.0`. | FR-4, FR-7 |
| AC-4 | `pnpm verify`, `pnpm build`, `pnpm e2e`, unsigned packaging, and packaged smoke all exit 0 before the tag. | FR-5 |
| AC-5 | The registry shows `[x]`, archived metadata records `status: complete` and the release PR URL, and the PR merges with a merge commit. | FR-6 |
| AC-6 | The release workflow is green on Windows, macOS, and Linux. | FR-7 |
| AC-7 | The published release contains every expected installer, `latest.json`, and `.sig` asset; binaries are unsigned and updater artifacts are signed. | FR-8, FR-9 |
| AC-8 | The published Windows installer opens and reports `Rafiq v1.4.0` in the sidebar. | FR-10 |
| AC-9 | `SCHEMA_VERSION` is 3 and an existing 1.3.0 data directory opens without migration. | FR-11 |
| AC-10 | The archived evidence records the release URL, merge commit, tag, and published assets. | FR-12 |

## Edge Cases

- A tag/version mismatch causes the release workflow to fail; the tag must not
  be pushed until all six version values agree.
- If any platform release job fails, the GitHub Release may be partially
  populated; rerun the failed jobs before declaring success.
- The updater signing key or password may be unavailable; publication must stop
  rather than upload unsigned updater artifacts.
- A post-release defect requires a patch release, not moving the v1.4.0 tag.
- Local unsigned packaging must not be confused with signed OS binaries.
- The open Dependabot branches must not be merged into the release branch.

## Dependencies

- **Tracks:** dependency security refresh, command split, and CI hardening are
  merged on `main`; no intermediate track remains active.
- **External:** GitHub Actions release workflow; `TAURI_SIGNING_PRIVATE_KEY` and
  password secrets; GitHub Releases; the existing updater public key.
- **Roadmap:** RM-4; RM-5 (Dependabot triage) is explicitly deferred until
  after this release.

## Open Questions & Assumptions

- **Assumption:** 1.4.0 ships unsigned OS installers and signed updater
  artifacts, matching the existing v1.3.0 release path.
- **Assumption:** The release date is 2026-12-02.
- **Assumption:** No Dependabot PR is part of 1.4.0.
- **Assumption:** The update from 1.3.0 requires no SQLite migration; schema
  version remains 3.
- **Assumption:** The release PR may be archived before merge, following the
  successful 1.3.0 flow, with post-release evidence committed afterward.

## References

- `conductor/roadmap.md` — RM-4 and the deferred RM-5.
- `conductor/archive/20261202-release-130/` — prior release flow.
- `CHANGELOG.md` — current `Unreleased` entry.
- `.github/workflows/release.yml` — tag-driven release pipeline.
- `conductor/workflow.md` — release checklist and deployment steps.
- `scripts/version-check.mjs` — version consistency gate.
