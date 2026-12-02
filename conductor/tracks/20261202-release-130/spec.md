# Release 1.3.0 - Trust — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Cut and publish Rafiq **1.3.0 "Trust"** from the already-merged prayer-time,
scheduler-resilience, and release-hygiene work. This track versions every
manifest, finalizes the changelog and release notes, proves the release build,
publishes the tag-driven GitHub Release, verifies the signed updater artifacts
and installers, and archives the track with the published-release evidence.

## Problem / Motivation

All three 1.3.0 workstreams are merged on `main`, but the application still
reports 1.2.0 and the latest GitHub Release is v1.2.0. Users do not receive the
timezone and scheduler fixes, and the changelog remains under `Unreleased`.
Without a release cut, the work has no user-facing delivery and the next
version train has no stable baseline.

## Goals & Success Metrics

- **Goal:** Publish GitHub Release `v1.3.0` with consistent version metadata,
  accurate release notes, signed updater artifacts, and verified installers.
- **Metric:** `v1.3.0` is live; every expected asset, `latest.json`, and `.sig`
  is present; the Windows installer completes the packaged smoke; no version
  string remains at 1.2.0 in the shipped manifests.

## Scope

### In Scope

- Bump `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`,
  `crates/rafiq-core/Cargo.toml`, and the matching `Cargo.lock` entries to
  `1.3.0`.
- Convert `CHANGELOG.md` `Unreleased` into `[1.3.0] - 2026-12-02` with a
  `Trust` summary, corrected footnote-marker wording, and the user-facing
  timezone, scheduler, CSP, version, and attribution changes.
- Run the full verification and packaged smoke before tagging.
- Merge the release-preparation PR, tag `v1.3.0` on `main`, and let
  `.github/workflows/release.yml` publish the GitHub Release.
- Verify NSIS, DMG, AppImage, deb, rpm, `latest.json`, and `.sig` assets.
- Smoke the published Windows installer.
- Archive the track with the PR, release URL, and published-asset evidence.

### Out of Scope

- Windows Authenticode signing, Apple notarization, or changing the updater key.
- Behavioral, schema, IPC, prayer, scheduler, or content changes.
- 1.4.0 command splitting or CI hardening.
- Changing the tag-driven release architecture.
- Publishing macOS/Linux installers from a local machine.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Every shipped version manifest and the matching lockfile entries report `1.3.0`. | must |
| FR-2 | `CHANGELOG.md` contains `## [1.3.0] - 2026-12-02` with a Trust summary and accurate user-facing entries; `Unreleased` is empty or removed. | must |
| FR-3 | The changelog no longer says QuranEnc footnote markers are hidden; it states that markers are preserved and the full notes remain at QuranEnc. | must |
| FR-4 | The release notes extracted by the workflow come from the `[1.3.0]` section. | must |
| FR-5 | `pnpm verify`, `pnpm build`, `pnpm e2e`, unsigned desktop packaging, and the packaged smoke pass before tagging. | must |
| FR-6 | Tag `v1.3.0` is pushed on `main`; the release workflow accepts the tag-to-version match. | must |
| FR-7 | The GitHub Release publishes Windows NSIS, macOS DMG, Linux AppImage/deb/rpm, `latest.json`, and per-platform `.sig` assets. | must |
| FR-8 | Binaries remain unsigned; updater artifacts are signed with the existing release key. | must |
| FR-9 | The published Windows installer completes the packaged smoke and reports `Rafiq v1.3.0`. | must |
| FR-10 | The SQLite schema remains compatible with a 1.2.0 data directory; no migration is introduced. | must |
| FR-11 | The track archives with `status: complete`, the release PR URL, the GitHub Release URL, and recorded asset evidence. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | All configured checks pass at the release commit; the pre-existing Biome warning at `e2e/recitation.spec.ts:285` remains the only non-blocking warning. |
| NFR-2 | Version and release steps are reproducible from documented commands and do not depend on local-only files. |
| NFR-3 | No signing key, password, token, or secret is written to the repository or logs. |
| NFR-4 | Release notes accurately describe shipped behavior and do not claim code signing. |
| NFR-5 | No schema, command signature, prayer calculation, or scheduler behavior changes in this track. |
| NFR-6 | The release can be rolled back by deleting/replacing the GitHub Release and tag; the prior 1.2.0 release remains intact. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | A version check prints `1.3.0` for package, Tauri config, app Cargo, core Cargo, and both lockfile package entries. | FR-1 |
| AC-2 | `CHANGELOG.md` has the dated 1.3.0 section, the Trust summary, corrected marker wording, and no populated `Unreleased` section. | FR-2, FR-3 |
| AC-3 | The release workflow extracts notes from `[1.3.0]` and the tag check passes for `v1.3.0`. | FR-4, FR-6 |
| AC-4 | `pnpm verify`, `pnpm build`, `pnpm e2e`, unsigned packaging, and packaged smoke all exit 0 before the tag. | FR-5 |
| AC-5 | The release workflow is green on Windows, macOS, and Linux. | FR-6 |
| AC-6 | The published release contains every expected installer, `latest.json`, and `.sig` asset; binaries are unsigned and updater artifacts are signed. | FR-7, FR-8 |
| AC-7 | The published Windows installer opens and reports `Rafiq v1.3.0` in the sidebar. | FR-9 |
| AC-8 | `SCHEMA_VERSION` and the storage schema match the 1.2.0 release; an existing 1.2.0 database opens without migration. | FR-10 |
| AC-9 | The archived metadata records `status: complete`, `pr_url`, the release URL, and the published assets. | FR-11 |

## Edge Cases

- A tag/version mismatch causes the release workflow to fail; the tag must not
  be pushed until all manifests agree.
- If any platform release job fails, the GitHub Release may be partially
  populated; rerun the failed jobs before declaring success.
- The updater signing key or password may be unavailable; publication must stop
  rather than upload unsigned updater artifacts.
- A post-release defect requires a patch release, not moving the v1.3.0 tag.
- Local unsigned packaging must not be confused with signed OS binaries.

## Dependencies

- **Tracks:** Prayer-time correctness, scheduler resilience, and release
  hygiene are merged; all are complete and on `main`.
- **External:** GitHub Actions release workflow; `TAURI_SIGNING_PRIVATE_KEY` and
  password secrets; GitHub Releases; the existing updater public key.

## Open Questions & Assumptions

- **Assumption:** 1.3.0 ships unsigned OS installers and signed updater
  artifacts, matching the existing v1.2.0 release path.
- **Assumption:** The release date is 2026-12-02.
- **Assumption:** The update from 1.2.0 requires no SQLite migration.

## References

- `conductor/product.md` — 1.3.0 Trust scope.
- `CHANGELOG.md` — current Unreleased entries.
- `.github/workflows/release.yml` — tag-driven release pipeline.
- `conductor/workflow.md` — release checklist and deployment steps.
- Prior release: `conductor/archive/release-120_20260825/`.
