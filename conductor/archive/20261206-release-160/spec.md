# Release 1.6.0 - Resilience and Reach — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Cut and publish Rafiq **1.6.0 "Resilience and Reach"** from `main`, which
already contains four completed and archived tracks merged since `v1.5.0`:
Backup & Restore, Accessibility Audit & Gate, Command Palette & Shortcut Sheet,
and macOS/Linux Packaged Smoke. This track bumps all six shipped version
values to `1.6.0`, authors the dated `1.6.0` changelog, records the shipped
1.6.0 baseline in `conductor/tech-stack.md`, aligns `workflow.md`'s
`verify_phase` with `package.json`, proves the full local and 3-OS CI release
gates (including `pnpm test:a11y`, schema v4, and the 51-command contract),
archives the track, merges the release PR on approval, publishes tag `v1.6.0`,
verifies all release assets, and smokes the published Windows installer.

## Problem / Motivation

`main` carries four user-facing and quality milestones beyond `v1.5.0` (backup
and restore with automatic snapshots, WCAG 2.2 A/AA accessibility hardening and
gating, the `Cmd/Ctrl+K` command palette and `?` shortcut sheet, and
cross-platform packaged smoke on Windows, macOS, and Linux), plus the release
notes output fix (PR #22). Users on `v1.5.0` cannot install or auto-update to
any of this work until `v1.6.0` is cut and published. In addition,
`conductor/workflow.md`'s `commands.verify_phase` is missing
`pnpm test:schema-compat` compared to `package.json`'s `verify` script.

## Goals & Success Metrics

- **Goal:** Publish GitHub Release `v1.6.0` delivering Backup & Restore,
  Accessibility hardening, Command Palette & Shortcut Sheet, and cross-platform
  packaged smoke verification with signed updater artifacts and verified
  installers.
- **Metric:** `v1.6.0` is live on GitHub Releases; all six version values
  report `1.6.0`; all PR CI checks (including `accessibility` and all three OS
  packaged smoke jobs) and all three OS release workflow jobs are green; every
  expected installer, `latest.json`, and `.sig` asset is published; and the
  published Windows installer reports `Rafiq v1.6.0` and opens existing
  schema-v4 data without migration.

## Scope

### In Scope

- Bump `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`,
  `crates/rafiq-core/Cargo.toml`, and both `rafiq` / `rafiq-core` entries in
  `Cargo.lock` to `1.6.0`.
- Author `## [1.6.0] - 2026-12-06` in `CHANGELOG.md` ("Resilience and Reach")
  covering Backup & Restore, Accessibility Audit & Gate, Command Palette &
  Shortcut Sheet, macOS/Linux Packaged Smoke, schema v4, the 51-command
  contract, and unsigned binary / signed updater status.
- Verify `.github/workflows/release.yml` extracts `[1.6.0]` notes and passes
  them as `releaseBody` to `tauri-apps/tauri-action@v1`.
- Update `conductor/tech-stack.md` with a dated 1.6.0 shipped baseline note,
  and sync `conductor/workflow.md`'s `commands.verify_phase` to include
  `pnpm test:schema-compat` matching `package.json`'s `verify` script.
- Execute the full local pre-release gate: `pnpm verify`, `pnpm audit:ci`,
  `pnpm build`, `pnpm e2e`, `pnpm test:a11y`, changed-line coverage (`>= 80%`),
  unsigned desktop build, `pnpm native:smoke`, and `pnpm native:compat`.
- Confirm SQLite remains schema v4 and the Tauri contract remains 51 commands.
- Open the release PR, verify all CI checks—including `accessibility`,
  `native-smoke`, `native-smoke-macos`, and `native-smoke-linux`—are green,
  archive the track (updating `tracks.md`, archived `metadata.json`, and
  retiring `RM-13` from `conductor/roadmap.md`), and merge with a merge commit
  after explicit approval.
- Tag `v1.6.0` on the merged `main` commit, verify the 3-OS release workflow
  and every published asset (`NSIS`, `DMG`, `AppImage`, `deb`, `rpm`,
  `latest.json`, `.sig`), smoke the published Windows NSIS installer against
  existing schema-v4 data, and commit post-release evidence to the archive.

### Out of Scope

- New product features, schema migrations, command-contract changes, or
  behavioral fixes beyond regressions surfaced by this release gate.
- Dependency upgrades (minor or major), `RM-15` bug fixes, `RM-16` cadence, or
  `RM-14` content packs.
- Windows Authenticode signing, Apple notarization, or rotating the updater
  signing key.
- Rewriting the tag-driven release architecture or automating tray checks
  (tray remains a manual checklist).

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Every shipped version manifest (`package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`) and both matching `Cargo.lock` package entries (`rafiq`, `rafiq-core`) report `1.6.0`. | must |
| FR-2 | `CHANGELOG.md` contains `## [1.6.0] - 2026-12-06` with a "Resilience and Reach" summary and no populated `Unreleased` section. | must |
| FR-3 | The `1.6.0` changelog accurately describes Backup & Restore (`rafiq.backup` v1, snapshots, 51 commands), Accessibility Audit & Gate (WCAG 2.2 A/AA axe gate), Command Palette & Shortcut Sheet (`Cmd/Ctrl+K`, `?`), and macOS/Linux Packaged Smoke, while stating schema stays v4 and OS binaries remain unsigned with signed updater artifacts. | must |
| FR-4 | `.github/workflows/release.yml` extracts the `[1.6.0]` section from `CHANGELOG.md` cleanly and passes it via `releaseBody` to `tauri-apps/tauri-action@v1`. | must |
| FR-5 | `conductor/tech-stack.md` records the dated 1.6.0 shipped baseline (schema v4, 51 commands, axe gate, 3-OS packaged smoke) and `conductor/workflow.md` aligns `commands.verify_phase` with `package.json`'s `verify` script (`pnpm test:schema-compat`). | must |
| FR-6 | The full local release gate (`pnpm verify`, `pnpm audit:ci`, `pnpm build`, `pnpm e2e`, `pnpm test:a11y`, unsigned desktop packaging, `pnpm native:smoke`, `pnpm native:compat`) passes with exit 0 before tagging. | must |
| FR-7 | Changed-line coverage remains at or above 80% for TypeScript and Rust on the release diff (or reports zero changed executable lines if only non-executable files change). | must |
| FR-8 | SQLite remains `SCHEMA_VERSION = 4` and the Tauri command contract remains exactly 51 commands; `native:smoke` and `native:compat` prove v2→v4 and v3→v4 migration and restart survival. | must |
| FR-9 | The track archives with `[x]` in `conductor/tracks.md`, `status: complete` and `pr_url` in archived `metadata.json`, and retires `RM-13` from `conductor/roadmap.md`; the release PR passes all CI checks (including `accessibility` and all three OS native smoke jobs) and merges into `main` with a merge commit after explicit user approval. | must |
| FR-10 | Tag `v1.6.0` is pushed on the merged `main` commit and `.github/workflows/release.yml` finishes green on Windows, macOS, and Linux. | must |
| FR-11 | The GitHub Release publishes Windows NSIS, macOS DMG, Linux AppImage/deb/rpm, `latest.json`, and per-platform `.sig` assets; OS binaries remain unsigned while updater artifacts are signed with the existing release key. | must |
| FR-12 | The published Windows NSIS installer completes smoke verification, reports `Rafiq v1.6.0`, and opens existing schema-v4 data without migration. | must |
| FR-13 | The archived track records the release URL, merge commit SHA, tag, CI/release workflow status, published asset list, and published-installer smoke evidence. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | All configured local and CI checks pass at the release commit with zero new warnings, zero high/critical advisories, and zero skipped gates. |
| NFR-2 | Version bumps, note extraction, and verification steps are reproducible from tracked scripts and commands without local-only state. |
| NFR-3 | No signing key, password, token, or secret is ever written to the repository, artifacts, or logs. |
| NFR-4 | Release notes make no false OS code-signing claim and accurately note SmartScreen/Gatekeeper expectations alongside signed updater artifacts. |
| NFR-5 | No application behavior, schema, or command-contract changes are introduced beyond fixing any regression uncovered by the release gate. |
| NFR-6 | The release can be rolled back cleanly by deleting or replacing the `v1.6.0` GitHub Release and tag without affecting `v1.5.0` or local user data. |
| NFR-7 | Release assets are built and uploaded exclusively by the tagged GitHub Actions release workflow on `main`; no locally built binary is uploaded. |
| NFR-8 | Publication follows the documented "archive, merge on approval, then tag" sequence using the configured `merge` commit strategy. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `pnpm check:versions` prints `1.6.0` across `package.json`, `tauri.conf.json`, app `Cargo.toml`, core `Cargo.toml`, and both `Cargo.lock` entries with `ok: true`. | FR-1 |
| AC-2 | `CHANGELOG.md` has `## [1.6.0] - 2026-12-06` ("Resilience and Reach") covering all four merged tracks, schema v4, 51 commands, and unsigned-binary / signed-updater status, with no populated `Unreleased` section. | FR-2, FR-3 |
| AC-3 | Running the changelog extraction logic for `v1.6.0` outputs the exact `[1.6.0]` section and `scripts/release-workflow.test.mjs` passes verifying `releaseBody` wiring to `tauri-apps/tauri-action@v1`. | FR-4 |
| AC-4 | `conductor/tech-stack.md` contains the dated 1.6.0 shipped baseline note, and `conductor/workflow.md`'s `commands.verify_phase` includes `pnpm test:schema-compat` matching `package.json`. | FR-5 |
| AC-5 | `pnpm verify`, `pnpm audit:ci`, `pnpm build`, `pnpm e2e`, `pnpm test:a11y`, unsigned desktop packaging (`scripts/tauri-unsigned.json`), `pnpm native:smoke`, and `pnpm native:compat` all exit 0 before tagging. | FR-6 |
| AC-6 | `pnpm coverage:diff` reports `>= 80%` changed-line coverage for TypeScript and Rust (or zero changed executable lines) against the track base commit. | FR-7 |
| AC-7 | `SCHEMA_VERSION` is 4, the Tauri command contract is 51 commands, `native:smoke` proves v2→v4 migration and restart read-back, and `native:compat` proves v3→v4 migration with legacy rows intact. | FR-8 |
| AC-8 | `conductor/tracks.md` marks the track `[x]`, archived `metadata.json` records `status: complete` and `pr_url`, `RM-13` is retired from `conductor/roadmap.md`, all PR CI checks (`rust`, `frontend`, `accessibility`, `audit`, `diff-coverage`, `e2e` 3-OS, `native-smoke`, `native-smoke-macos`, `native-smoke-linux`) are green, and the PR merges with a merge commit after user approval. | FR-9 |
| AC-9 | `.github/workflows/release.yml` succeeds on Windows, macOS, and Linux for tag `v1.6.0`. | FR-10 |
| AC-10 | `gh release view v1.6.0` lists Windows NSIS, macOS DMG, Linux AppImage/deb/rpm, `latest.json` pointing to `v1.6.0`, and per-platform `.sig` files; binaries remain unsigned and updater artifacts are signed. | FR-11 |
| AC-11 | Installing the published Windows NSIS asset launches `Rafiq v1.6.0` and opens an existing schema-v4 data directory without triggering a migration. | FR-12 |
| AC-12 | Archived Phase 4 verification evidence and `metadata.json` record the release URL, merge commit SHA, tag `v1.6.0`, workflow status, published asset list, and installer smoke result. | FR-13 |

## Edge Cases

- A tag/version mismatch fails `.github/workflows/release.yml` fast; `v1.6.0`
  must not be pushed until `pnpm check:versions` reports `1.6.0` everywhere.
- `native-smoke-macos` (launch + migration on `macos-15-intel`) or
  `native-smoke-linux` (WebDriver + Xvfb on `ubuntu-latest`) may surface
  CI-only flakiness or regressions on the release PR; resolve or rerun to
  green before merging and tagging.
- If one OS job in `.github/workflows/release.yml` fails after creating the
  GitHub Release, assets will be partially populated; rerun failed jobs (or
  delete and re-cut before announcing) rather than moving a published tag.
- Missing or expired `TAURI_SIGNING_PRIVATE_KEY` / password secrets must halt
  publication rather than shipping unsigned updater artifacts.
- Existing `v1.5.0` users already sit on SQLite schema v4; upgrading to
  `v1.6.0` must not run a migration or create a spurious pre-migration
  snapshot.
- Any post-release defect requires a `1.6.1` patch release, never mutating the
  `v1.6.0` tag.

## Dependencies

- **Tracks:** `20261204-backup-restore` (PR #24),
  `20261205-accessibility-audit` (PR #25), `20261205-command-palette`
  (PR #26), and `20261205-packaged-smoke-macos-linux` (PR #27) — all merged
  and archived on `main`.
- **External:** GitHub Actions CI & Release workflows, `TAURI_SIGNING_PRIVATE_KEY`
  and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` secrets, GitHub Releases, and the
  existing minisign updater public key.
- **Roadmap:** `RM-13` (unblocks `RM-14`).

## Open Questions & Assumptions

- **Assumption:** Release date is `2026-12-06`; if publication crosses midnight
  before tagging, update the `CHANGELOG.md` date prior to merge.
- **Assumption:** No dependency updates are included in `1.6.0`; the clean
  zero-advisory baseline from `pnpm audit:ci` holds.
- **Assumption:** Tray icon/menu/close-to-tray remains a manual per-OS check
  per `conductor/workflow.md` and does not block automated release gates.
- **Assumption:** The release PR is archived before merge (matching `1.4.x`
  and `1.5.0`), with Phase 4 post-release evidence committed to `main` after
  publication.

## References

- `conductor/roadmap.md` — `RM-13`.
- `conductor/archive/20261203-release-150/` — prior release template and flow.
- `conductor/archive/20261204-backup-restore/` — Backup & Restore (PR #24).
- `conductor/archive/20261205-accessibility-audit/` — Accessibility Audit & Gate (PR #25).
- `conductor/archive/20261205-command-palette/` — Command Palette & Shortcut Sheet (PR #26).
- `conductor/archive/20261205-packaged-smoke-macos-linux/` — macOS/Linux Packaged Smoke (PR #27).
- `.github/workflows/release.yml` and `.github/workflows/ci.yml`.
- `scripts/version-check.mjs` and `scripts/release-workflow.test.mjs`.
