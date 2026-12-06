# Release 1.6.1 - Freshness and Restore Sync — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Cut and publish Rafiq **1.6.1 "Freshness and Restore Sync"** from `main`, which
carries two completed and archived bug-fix tracks merged since `v1.6.0`:
`20261206-freshness-gaps` (PR #29) and `20261206-backup-restore-sync` (PR #30).
This patch release bumps all six shipped version values to `1.6.1`, promotes
the `Unreleased` fixes in `CHANGELOG.md` into a dated `1.6.1` release section,
records the shipped `1.6.1` baseline in `conductor/tech-stack.md`, proves the
full local and 3-OS CI release gates (including `pnpm test:a11y`, schema v4,
and the 51-command contract), archives the track, merges the release PR on
approval, publishes tag `v1.6.1`, verifies all published assets, and smokes the
published Windows installer against existing schema-v4 data.

## Problem / Motivation

Rafiq `v1.6.0` is currently the latest published GitHub Release, so users
installing or auto-updating still experience two fixed regressions on `main`:
location/preference/setting edits and backup/snapshot restores wait up to 30
seconds for the background tick to refresh the system tray and prayer
reminders, and `resolved-location` remains cached for 5 minutes with
speculative device-date fetches on `/log` and in the command palette. Shipping
`v1.6.1` delivers both verified fixes immediately through the built-in signed
updater without altering the schema, command contract, or dependency graph.

## Goals & Success Metrics

- **Goal:** Publish GitHub Release `v1.6.1` delivering both merged freshness
  and post-restore sync bug fixes with signed updater artifacts and verified
  3-OS installers.
- **Metric:** `v1.6.1` is live on GitHub Releases; all six version values
  report `1.6.1`; all 11 PR CI checks and all 3 OS release workflow jobs pass;
  every expected installer, `latest.json`, and `.sig` asset is published; and
  the published Windows NSIS installer reports `Rafiq v1.6.1` and opens
  existing schema-v4 data without migration or spurious snapshots.

## Scope

### In Scope

- Bump `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`,
  `crates/rafiq-core/Cargo.toml`, and both `rafiq` / `rafiq-core` entries in
  `Cargo.lock` to `1.6.1`.
- Promote `CHANGELOG.md` `## [Unreleased]` into `## [1.6.1] - 2026-12-06`
  ("Freshness and Restore Sync") summarizing PR #29 and PR #30, stating that
  SQLite stays schema v4, the Tauri contract stays 51 commands, and OS binaries
  remain unsigned with signed updater artifacts, leaving no populated
  `Unreleased` section.
- Verify `.github/workflows/release.yml` extracts `[1.6.1]` notes cleanly and
  passes them as `releaseBody` to `tauri-apps/tauri-action@v1`.
- Add a dated `1.6.1` shipped baseline note to `conductor/tech-stack.md`.
- Execute the full local pre-release gate: `pnpm verify`, `pnpm audit:ci`,
  `pnpm build`, `pnpm e2e`, `pnpm test:a11y`, changed-line coverage (`>= 80%`),
  unsigned desktop packaging (`scripts/tauri-unsigned.json`),
  `pnpm native:smoke`, and `pnpm native:compat`.
- Confirm SQLite remains schema v4 and the Tauri command contract remains 51
  commands.
- Open the release PR, archive the track (`[x]` in `conductor/tracks.md`,
  `status: complete` and `pr_url` in archived `metadata.json`), confirm all 11
  CI checks (`rust`, `frontend`, `accessibility`, `audit`, `diff-coverage`,
  3-OS `e2e`, `native-smoke`, `native-smoke-macos`, `native-smoke-linux`) pass,
  and merge with a merge commit after explicit user approval.
- Tag `v1.6.1` on the merged `main` commit, verify `.github/workflows/release.yml`
  across Windows, macOS, and Linux, confirm all published release assets
  (`NSIS`, `DMG`, `.app.tar.gz`, `AppImage`, `deb`, `rpm`, `latest.json`,
  `.sig`), smoke the published Windows NSIS installer against existing
  schema-v4 data, and commit post-release archive evidence to `main`.

### Out of Scope

- New product features, UI changes, schema migrations, command-contract
  changes, or behavioral fixes beyond regressions surfaced by this release
  gate.
- Dependency upgrades, `conductor/workflow.md` CI-table rewrites, `.github/`
  workflow edits, `RM-14` content packs, or `RM-16` dependency cadence.
- Windows Authenticode signing, Apple notarization, or rotating the updater
  signing key.
- Automated tray UI testing (tray icon/menu/close-to-tray remains a manual
  per-OS check).

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Every shipped version manifest (`package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`) and both matching `Cargo.lock` package entries (`rafiq`, `rafiq-core`) report `1.6.1`. | must |
| FR-2 | `CHANGELOG.md` contains `## [1.6.1] - 2026-12-06` (updated to `2026-12-07` if publication crosses midnight before merge) with a "Freshness and Restore Sync" summary and no populated `Unreleased` section. | must |
| FR-3 | The `1.6.1` changelog accurately describes both PR #29 (immediate tray refresh on location/method/timezone/high-latitude changes, removing the 5-minute `resolved-location` cache, and waiting for `resolved-location` before date-keyed `/log` and command-palette requests) and PR #30 (immediate reminder reschedule and tray refresh after backup/snapshot restore once locks are released), while stating schema stays v4, the contract stays 51 commands, and OS binaries remain unsigned with signed updater artifacts. | must |
| FR-4 | `.github/workflows/release.yml` extracts the `[1.6.1]` section from `CHANGELOG.md` cleanly and passes it via `releaseBody` to `tauri-apps/tauri-action@v1`. | must |
| FR-5 | `conductor/tech-stack.md` records a dated `1.6.1` shipped baseline note covering the freshness and post-restore sync fixes (schema v4, 51 commands, unsigned OS binaries, signed updater artifacts). | must |
| FR-6 | The full local pre-release gate (`pnpm verify`, `pnpm audit:ci`, `pnpm build`, `pnpm e2e`, `pnpm test:a11y`, unsigned desktop packaging, `pnpm native:smoke`, `pnpm native:compat`) passes with exit 0 before tagging. | must |
| FR-7 | Changed-line coverage remains at or above 80% for TypeScript and Rust on the release diff (or reports zero changed executable lines when only non-executable files change). | must |
| FR-8 | SQLite remains `SCHEMA_VERSION = 4` and the Tauri command contract remains exactly 51 commands; `native:smoke` proves v2→v4 migration and restart survival, and `native:compat` proves v3→v4 migration with legacy rows intact. | must |
| FR-9 | The track archives with `[x]` in `conductor/tracks.md` and `status: complete` + `pr_url` in archived `metadata.json`; the release PR passes all 11 CI checks (including `accessibility` and all three OS native smoke jobs) and merges into `main` with a merge commit after explicit user approval. | must |
| FR-10 | Tag `v1.6.1` is pushed on the merged `main` commit and `.github/workflows/release.yml` finishes green on Windows, macOS, and Linux. | must |
| FR-11 | The GitHub Release publishes Windows NSIS, macOS DMG and `.app.tar.gz`, Linux AppImage/deb/rpm, `latest.json` pointing to `1.6.1`, and per-platform `.sig` assets; OS binaries remain unsigned while updater artifacts are signed with the existing release key. | must |
| FR-12 | The published Windows NSIS installer completes smoke verification, reports `Rafiq v1.6.1`, and opens an isolated copy of existing schema-v4 data without triggering a migration or creating a spurious snapshot. | must |
| FR-13 | The archived track records the release URL, merge commit SHA, tag `v1.6.1`, release workflow run/status, published asset list, and published-installer smoke evidence. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | All configured local and CI checks pass at the release commit with zero new warnings, zero high/critical advisories, and zero skipped gates. |
| NFR-2 | Version bumps, note extraction, and verification steps are reproducible from tracked scripts and commands without local-only state. |
| NFR-3 | No signing key, password, token, or secret is ever written to the repository, artifacts, or logs. |
| NFR-4 | Release notes make no false OS code-signing claim and accurately note SmartScreen/Gatekeeper expectations alongside signed updater artifacts. |
| NFR-5 | No application behavior, schema, dependency, or command-contract changes are introduced beyond fixing any regression uncovered by the release gate. |
| NFR-6 | The release can be rolled back cleanly by deleting or replacing the `v1.6.1` GitHub Release and tag without affecting `v1.6.0` or local user data. |
| NFR-7 | Release assets are built and uploaded exclusively by the tagged GitHub Actions release workflow on `main`; no locally built binary is uploaded. |
| NFR-8 | Publication follows the documented "archive, merge on approval, then tag" sequence using the configured `merge` commit strategy. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `pnpm check:versions` prints `1.6.1` across `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, and both `Cargo.lock` entries with `ok: true`. | FR-1 |
| AC-2 | `CHANGELOG.md` has `## [1.6.1] - 2026-12-06` (or `2026-12-07` if publication crosses midnight prior to merge) covering PR #29 and PR #30, schema v4, 51 commands, and unsigned-binary / signed-updater status, with no populated `Unreleased` section. | FR-2, FR-3 |
| AC-3 | Running the changelog extraction logic for `v1.6.1` outputs the exact `[1.6.1]` section and `scripts/release-workflow.test.mjs` passes verifying `releaseBody` wiring to `tauri-apps/tauri-action@v1`. | FR-4 |
| AC-4 | `conductor/tech-stack.md` contains the dated `1.6.1` shipped baseline note. | FR-5 |
| AC-5 | `pnpm verify`, `pnpm audit:ci`, `pnpm build`, `pnpm e2e`, `pnpm test:a11y`, unsigned desktop packaging (`scripts/tauri-unsigned.json`), `pnpm native:smoke`, and `pnpm native:compat` all exit 0 before tagging. | FR-6 |
| AC-6 | `pnpm coverage:diff` reports `>= 80%` changed-line coverage for TypeScript and Rust (or zero changed executable lines) against the track base commit. | FR-7 |
| AC-7 | `SCHEMA_VERSION` is 4, the Tauri command contract is 51 commands, `native:smoke` proves v2→v4 migration and restart read-back, and `native:compat` proves v3→v4 migration with legacy rows intact. | FR-8 |
| AC-8 | `conductor/tracks.md` marks the track `[x]`, archived `metadata.json` records `status: complete` and `pr_url`, all 11 PR CI checks (`rust`, `frontend`, `accessibility`, `audit`, `diff-coverage`, 3-OS `e2e`, `native-smoke`, `native-smoke-macos`, `native-smoke-linux`) are green, and the PR merges with a merge commit after user approval. | FR-9 |
| AC-9 | `.github/workflows/release.yml` succeeds on Windows, macOS, and Linux for tag `v1.6.1`. | FR-10 |
| AC-10 | `gh release view v1.6.1` lists Windows NSIS, macOS DMG + `.app.tar.gz`, Linux AppImage/deb/rpm, `latest.json` pointing to `1.6.1`, and per-platform `.sig` files; binaries remain unsigned and updater artifacts are signed. | FR-11 |
| AC-11 | Installing the published Windows NSIS asset launches `Rafiq v1.6.1` and opens an isolated copy of existing schema-v4 data without triggering a migration or creating a spurious snapshot. | FR-12 |
| AC-12 | Archived Phase 4 verification evidence and `metadata.json` record the release URL, merge commit SHA, tag `v1.6.1`, workflow status, published asset list, and installer smoke result. | FR-13 |

## Edge Cases

- A tag/version mismatch fails `.github/workflows/release.yml` fast; `v1.6.1`
  must not be pushed until `pnpm check:versions` reports `1.6.1` everywhere.
- Local time is close to midnight (`2026-12-06` → `2026-12-07`); if publication
  crosses midnight prior to merge, update the `CHANGELOG.md` date before
  merging so the release notes date matches publication.
- `native-smoke-macos` (`macos-15-intel`) or `native-smoke-linux`
  (`ubuntu-latest` WebDriver/Xvfb) may surface CI-only flakiness; resolve or
  rerun to green before merging and tagging.
- If one OS job in `.github/workflows/release.yml` fails after creating the
  GitHub Release, assets will be partially populated; rerun failed jobs rather
  than moving a published tag.
- Missing or expired `TAURI_SIGNING_PRIVATE_KEY` / password secrets must halt
  publication rather than shipping unsigned updater artifacts.
- Existing `v1.6.0` users already sit on SQLite schema v4; upgrading to
  `v1.6.1` must not run a migration or create a spurious pre-migration
  snapshot.
- Any post-release defect requires a `1.6.2` patch release, never mutating the
  `v1.6.1` tag.

## Dependencies

- **Tracks:** `20261206-freshness-gaps` (PR #29) and
  `20261206-backup-restore-sync` (PR #30) — both completed, archived, and
  merged on `main`.
- **External:** GitHub Actions CI & Release workflows,
  `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` secrets,
  GitHub Releases, and the existing minisign updater public key.

## Open Questions & Assumptions

- **Assumption:** Target release date is `2026-12-06`; if publication crosses
  midnight before merge, update the `CHANGELOG.md` date to `2026-12-07` prior
  to merge.
- **Assumption:** No dependency updates are included in `1.6.1`; the clean
  zero-advisory baseline from `pnpm audit:ci` holds.
- **Assumption:** Tray icon/menu/close-to-tray remains a manual per-OS check
  per `conductor/workflow.md` and does not block automated release gates.
- **Assumption:** The release PR is archived before merge (matching `1.4.x`,
  `1.5.0`, and `1.6.0`), with Phase 4 post-release evidence committed to `main`
  after publication.

## References

- `CHANGELOG.md` — current `## [Unreleased]` entries (PR #29 and PR #30).
- `conductor/archive/20261206-release-160/` — prior release template and flow.
- `conductor/archive/20261206-freshness-gaps/` — PR #29.
- `conductor/archive/20261206-backup-restore-sync/` — PR #30.
- `.github/workflows/release.yml` and `.github/workflows/ci.yml`.
- `scripts/version-check.mjs`, `scripts/release-workflow.test.mjs`, and
  `scripts/schema-compat.mjs`.
