# Release 1.3.0 - Trust — Implementation Plan

> **Branch:** `chore/20261202-release-130`
> **Base:** `main` @ `fe6098819a030d6905838e134ce85d9501e8ebd3`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Version Metadata and Changelog

- **Goal:** All shipped manifests report 1.3.0 and the changelog is a complete, accurate `[1.3.0]` release note.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, AC-1, AC-2
- **Touches:** `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, `Cargo.lock`, `CHANGELOG.md`
- **Verification:** version-check command plus `pnpm check:ui`
- **Status:** verified

- [x] **P1.T1: Bump the application crates and Tauri configuration to 1.3.0** - covers: FR-1
  - [x] **P1.T1.1: Update `package.json` and `src-tauri/tauri.conf.json`**
  - [x] **P1.T1.2: Update `src-tauri/Cargo.toml` and `crates/rafiq-core/Cargo.toml`**
  - [x] **P1.T1.3: Refresh only the `rafiq` and `rafiq-core` entries in `Cargo.lock`**
- [x] **P1.T2: Finalize the 1.3.0 changelog** - covers: FR-2, FR-3
  - [x] **P1.T2.1: Replace `Unreleased` with `[1.3.0] - 2026-12-02` and a Trust summary**
  - [x] **P1.T2.2: Correct the footnote-marker sentence to say markers are preserved**
  - [x] **P1.T2.3: Confirm timezone, scheduler, CSP/version, and attribution entries are present**
- [x] **P1.T3: Prove version and changelog consistency** - covers: AC-1, AC-2
  - [x] **P1.T3.1: Print all manifest/lockfile versions and the changelog heading**
  - [x] **P1.T3.2: Run `pnpm check:ui`**
- [x] **P1.T4: Record Phase 1 evidence** - covers: AC-1, AC-2

## Phase 2: Pre-release Verification

- **Goal:** The release commit passes the full gate, packaged smoke, and 1.2.0 data compatibility before tagging.
- **Depends on:** Phase 1
- **Covers:** FR-5, FR-10, AC-4, AC-8
- **Touches:** `conductor/tracks/20261202-release-130/verification/phase-2.md`
- **Verification:** `pnpm verify && pnpm build && pnpm e2e && pnpm tauri build --config scripts/tauri-unsigned.json`
- **Status:** verified

- [x] **P2.T1: Run the full release gate** - covers: FR-5
  - [x] **P2.T1.1: Run `pnpm verify` and capture the test totals**
  - [x] **P2.T1.2: Run `pnpm build` and `pnpm e2e`**
  - [x] **P2.T1.3: Build the unsigned MSI/NSIS and run the packaged smoke**
- [x] **P2.T2: Prove 1.2.0 schema compatibility** - covers: FR-10, AC-8
  - [x] **P2.T2.1: Compare `SCHEMA_VERSION` and storage schema with tag `v1.2.0`**
  - [x] **P2.T2.2: Open an existing 1.2.0 data directory with the 1.3.0 binary**
- [x] **P2.T3: Record Phase 2 evidence** - covers: AC-4, AC-8

## Phase 3: Publish v1.3.0

- **Goal:** The release PR is merged, tag `v1.3.0` triggers a green release workflow, and every expected asset is published and smoke-tested.
- **Depends on:** Phase 2
- **Covers:** FR-4, FR-6, FR-7, FR-8, FR-9, AC-3, AC-5, AC-6, AC-7
- **Touches:** `conductor/tracks/20261202-release-130/verification/phase-3.md`
- **Verification:** `gh release view v1.3.0` plus the published Windows installer smoke
- **Status:** verified

- [x] **P3.T1: Merge the release-preparation PR** — covers: FR-6
  - [x] **P3.T1.1: Record the PR URL and merge commit**
- [x] **P3.T2: Tag and publish** — covers: FR-6, FR-7, FR-8
  - [x] **P3.T2.1: Tag `v1.3.0` on `main` and push the tag**
  - [x] **P3.T2.2: Watch the release workflow to success on all three OSes**
  - [x] **P3.T2.3: Verify installers, `latest.json`, and `.sig` assets**
- [x] **P3.T3: Smoke the published Windows installer** — covers: FR-9, AC-7
  - [x] **P3.T3.1: Install from the published NSIS asset**
  - [x] **P3.T3.2: Confirm the sidebar reports `Rafiq v1.3.0`**
- [x] **P3.T4: Record Phase 3 evidence** — covers: AC-3, AC-5, AC-6, AC-7

## Phase 4: Archive with Release Evidence

- **Goal:** The track is archived as complete with the PR, release URL, and published assets recorded.
- **Depends on:** Phase 3
- **Covers:** FR-11, AC-9
- **Touches:** `conductor/archive/20261202-release-130/`, `conductor/tracks.md`, `conductor/archive/20261202-release-130/metadata.json`
- **Verification:** `git diff --check` plus metadata/registry read-back
- **Status:** verified

- [x] **P4.T1: Archive the track** — covers: FR-11
  - [x] **P4.T1.1: Move the track directory to `conductor/archive/20261202-release-130`**
  - [x] **P4.T1.2: Set registry `[x]` and archive link**
- [x] **P4.T2: Record release completion metadata** — covers: FR-11, AC-9
  - [x] **P4.T2.1: Set `status: complete`, `pr_url`, release URL, and asset evidence**
  - [x] **P4.T2.2: Commit and merge the archive PR**
- [x] **P4.T3: Record Phase 4 evidence** - covers: AC-9

## Phase R1: Review Fixes

- **Goal:** Close the round-1 review findings with tracked, reproducible release tooling and corrected evidence.
- **Depends on:** Phase 2
- **Covers:** NFR-2, FR-2, AC-2
- **Touches:** `scripts/version-check.mjs`, `scripts/tauri-unsigned.json`, `package.json`, `.github/workflows/ci.yml`, `CHANGELOG.md`, `conductor/tracks/20261202-release-130/verification/phase-1.md`, `conductor/tracks/20261202-release-130/verification/phase-2.md`, `conductor/tracks/20261202-release-130/verification/integrated.md`, `conductor/tracks/20261202-release-130/metadata.json`
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **R1.T1: Make version checking reproducible** - covers: NFR-2
  - [x] **R1.T1.1: Add `scripts/version-check.mjs` and a `check:versions` script**
  - [x] **R1.T1.2: Run the check in CI and reference it in evidence**
- [x] **R1.T2: Make unsigned packaging reproducible** - covers: NFR-2
  - [x] **R1.T2.1: Add tracked `scripts/tauri-unsigned.json` and update references**
- [x] **R1.T3: Correct evidence and metadata** - covers: FR-2, AC-2
  - [x] **R1.T3.1: Fix the Phase 1 AC-2 evidence cell**
  - [x] **R1.T3.2: Set `tasks_done` to the top-level count**
  - [x] **R1.T3.3: Move the documentation clarification from Fixed to Changed**
- [x] **R1.T4: Run the gate and record Phase R1 evidence** - covers: NFR-2, AC-2

## Phase R2: Final Review Fixes

- **Goal:** Close the round-2 review nits and make the recorded packaging command the one that ran.
- **Depends on:** Phase R1
- **Covers:** AC-4, NFR-1, FR-2, FR-11
- **Touches:** `biome.json`, `CHANGELOG.md`, `conductor/tracks/20261202-release-130/pr.md`, `conductor/tracks/20261202-release-130/verification/phase-2.md`, `conductor/tracks/20261202-release-130/verification/integrated.md`, `conductor/tracks/20261202-release-130/verification/phase-R2.md`, `conductor/tracks/20261202-release-130/metadata.json`
- **Verification:** `pnpm verify && pnpm tauri build --config scripts/tauri-unsigned.json`
- **Status:** verified

- [x] **R2.T1: Re-run unsigned packaging with the tracked overlay** - covers: AC-4
- [x] **R2.T2: Lint the release version script** - covers: NFR-1
- [x] **R2.T3: Correct the PR requirement mapping** - covers: FR-11
- [x] **R2.T4: Remove the editorial changelog note** - covers: FR-2
- [x] **R2.T5: Run the gate and record Phase R2 evidence** - covers: AC-4, NFR-1
