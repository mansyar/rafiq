# Release 1.4.1 - Security Baseline - Implementation Plan

> **Branch:** `chore/20261203-release-141`
> **Base:** `main` @ `2b596597f9379ab9e3dec0c7f922c8c894273925`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Version Metadata and Changelog

- **Goal:** All six shipped version values report 1.4.1 and the changelog is a complete, accurate `[1.4.1]` Security Baseline release note.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, AC-1, AC-2
- **Touches:** `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, `Cargo.lock`, `CHANGELOG.md`
- **Verification:** `pnpm verify`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 480e552
- **Evidence:** conductor/tracks/20261203-release-141/verification/phase-1.md

- [x] **P1.T1: Bump the application and Tauri metadata to 1.4.1** - covers: FR-1
  - [x] **P1.T1.1: Update `package.json` and `src-tauri/tauri.conf.json`**
  - [x] **P1.T1.2: Update `src-tauri/Cargo.toml` and `crates/rafiq-core/Cargo.toml`**
- [x] **P1.T2: Refresh only the application lockfile entries** - covers: FR-1
  - [x] **P1.T2.1: Set `rafiq` and `rafiq-core` to 1.4.1 in `Cargo.lock`**
  - [x] **P1.T2.2: Confirm unrelated dependency versions are unchanged**
- [x] **P1.T3: Finalize the 1.4.1 changelog** - covers: FR-2, FR-3
  - [x] **P1.T3.1: Replace `Unreleased` with `[1.4.1] - 2026-12-03` and a Security Baseline summary**
  - [x] **P1.T3.2: Keep the dependency baseline and the jiff/tauri-action deferral rationale**
  - [x] **P1.T3.3: Remove the "version stays 1.4.0" and "no version bump" wording**
- [x] **P1.T4: Prove version and changelog consistency** - covers: AC-1, AC-2
  - [x] **P1.T4.1: Print all six versions and the extracted `[1.4.1]` release notes**
  - [x] **P1.T4.2: Run `pnpm verify`**
- [x] **P1.T5: Record Phase 1 evidence** - covers: AC-1, AC-2

## Phase 2: Pre-release Verification

- **Goal:** The release commit passes the full gate, packaged smoke, and 1.4.0 data compatibility before the release PR.
- **Depends on:** Phase 1
- **Covers:** FR-5, FR-11, AC-4, AC-9
- **Touches:** `conductor/tracks/20261203-release-141/verification/phase-2.md`
- **Verification:** `pnpm verify && pnpm build && pnpm e2e && pnpm audit:ci && pnpm tauri build --config scripts/tauri-unsigned.json && pnpm native:smoke`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 9981e8b
- **Evidence:** conductor/tracks/20261203-release-141/verification/phase-2.md

- [x] **P2.T1: Run the static, unit, audit, and coverage layers** - covers: FR-5
  - [x] **P2.T1.1: Run `pnpm verify` and capture test, audit, and coverage-parser totals**
  - [x] **P2.T1.2: Run `pnpm build` and `pnpm e2e`**
- [x] **P2.T2: Prove the packaged app and IPC boundary** - covers: FR-5
  - [x] **P2.T2.1: Build unsigned MSI/NSIS with the tracked config**
  - [x] **P2.T2.2: Run `pnpm native:smoke` and confirm schema 2 to 3, real IPC, and restart persistence**
- [x] **P2.T3: Prove 1.4.0 data compatibility** - covers: FR-11, AC-9
  - [x] **P2.T3.1: Confirm `SCHEMA_VERSION` is 3 and the storage schema matches tag `v1.4.0`**
  - [x] **P2.T3.2: Open an existing 1.4.0 data directory with the 1.4.1 binary**
- [x] **P2.T4: Record Phase 2 evidence** - covers: AC-4, AC-9

## Phase 3: Archive and Open the Release PR

- **Goal:** The completed track is archived with a real `pr_url`, the registry is `[x]`, and the release PR is open and green.
- **Depends on:** Phase 2
- **Covers:** FR-6, AC-5
- **Touches:** `conductor/tracks/20261203-release-141/`, `conductor/archive/20261203-release-141/`, `conductor/tracks.md`, `conductor/archive/20261203-release-141/metadata.json`, `conductor/archive/20261203-release-141/pr.md`
- **Verification:** `gh pr view <pr> --json state,mergeable,mergeStateStatus,headRefOid` and `gh pr checks <pr> --watch`
- **Status:** verified
- **Checkpoint:** 09bd855
- **Evidence:** conductor/archive/20261203-release-141/verification/phase-3.md

- [x] **P3.T1: Prepare the release PR** - covers: FR-6
  - [x] **P3.T1.1: Write `pr.md` with the 1.4.1 summary, requirements, verification, and rollback**
  - [x] **P3.T1.2: Push the branch and open the PR against `main`**
- [x] **P3.T2: Archive the track and record completion state** - covers: FR-6, AC-5
  - [x] **P3.T2.1: Move the track to `conductor/archive/20261203-release-141`**
  - [x] **P3.T2.2: Set registry `[x]`, metadata `status: complete`, `pr_url`, and `archive_path`**
  - [x] **P3.T2.3: Commit and push the completion commit as the final code commit**
- [x] **P3.T3: Verify the release PR is mergeable and green** - covers: FR-6, AC-5
- [x] **P3.T4: Record Phase 3 evidence** - covers: AC-5

## Phase 4: Merge, Publish, and Record Release Evidence

- **Goal:** The release PR is merged, tag `v1.4.1` publishes every expected asset, the published installer is smoked, and the archive records the release evidence.
- **Depends on:** Phase 3
- **Covers:** FR-4, FR-7, FR-8, FR-9, FR-10, FR-12, AC-3, AC-6, AC-7, AC-8, AC-10
- **Touches:** `conductor/archive/20261203-release-141/verification/phase-4.md`, `conductor/archive/20261203-release-141/metadata.json`
- **Verification:** `gh release view v1.4.1 --json tagName,url,assets` plus the published Windows installer smoke
- **Status:** verified
- **Checkpoint:** 1b354c8
- **Evidence:** conductor/archive/20261203-release-141/verification/phase-4.md

- [x] **P4.T1: Merge the release PR** - covers: FR-7
  - [x] **P4.T1.1: Merge with a merge commit and record the merge SHA**
  - [x] **P4.T1.2: Sync `main` and delete the release branch**
- [x] **P4.T2: Tag and publish** - covers: FR-7, FR-8, FR-9
  - [x] **P4.T2.1: Tag `v1.4.1` on the merge commit and push the tag**
  - [x] **P4.T2.2: Watch the release workflow to success on Windows, macOS, and Linux**
  - [x] **P4.T2.3: Verify installers, `latest.json`, and `.sig` assets**
- [x] **P4.T3: Smoke the published Windows installer** - covers: FR-10, AC-8
  - [x] **P4.T3.1: Install from the published NSIS asset**
  - [x] **P4.T3.2: Confirm the sidebar reports `Rafiq v1.4.1`**
- [x] **P4.T4: Record release evidence in the archive** - covers: FR-12, AC-10
  - [x] **P4.T4.1: Record the release URL, merge SHA, tag, assets, and installer proof**
  - [x] **P4.T4.2: Update archived metadata and commit the evidence to `main`**
- [x] **P4.T5: Verify registry and archive consistency** - covers: AC-10

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1 and F2.
- **Depends on:** Phase 2
- **Covers:** F1, F2
- **Touches:** `conductor/tracks/20261203-release-141/verification/phase-1.md`, `conductor/tracks/20261203-release-141/verification/phase-2.md`, `scripts/schema-compat.mjs`, `package.json`
- **Verification:** `pnpm verify && pnpm native:compat && git diff --check`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 9c140a7
- **Evidence:** conductor/tracks/20261203-release-141/verification/phase-R1.md

- [x] **R1.T1: Correct Phase 1 commit provenance** — covers: F1
- [x] **R1.T2: Track and run the 1.4.0 compatibility driver** — covers: F2
- [x] **R1.T3: Run the Phase R1 gate and record evidence** - covers: F1, F2

## Phase R2: Final Review Fixes

- **Goal:** Make the tracked compatibility driver fail closed when the app does not start, and clear the branch-wide whitespace gate.
- **Depends on:** Phase R1
- **Covers:** F3, F4
- **Touches:** `scripts/schema-compat.mjs`, `scripts/schema-compat.test.mjs`, `package.json`, `conductor/tracks/20261203-release-141/plan.md`, `conductor/tracks/20261203-release-141/verification/phase-R2.md`
- **Verification:** `pnpm verify && pnpm native:compat && git diff --check 2b59659..HEAD`, plus a no-startup negative control that must exit non-zero
- **Status:** verified
- **Checkpoint:** 1ea3ea2
- **Evidence:** conductor/tracks/20261203-release-141/verification/phase-R2.md

- [x] **R2.T1: Require startup evidence before a compatibility pass** - covers: F3
  - [x] **R2.T1.1: Poll for the isolated WebView2 profile and a live child; fail when neither is observed**
  - [x] **R2.T1.2: Extract pure startup/compatibility evaluators, add unit tests including the no-startup case, and wire the test into `pnpm verify`**
- [x] **R2.T2: Normalize `plan.md` and prove the ranged whitespace gate** - covers: F4
- [x] **R2.T3: Run the full R2 gate and the no-startup negative control** - covers: F3, F4
- [x] **R2.T4: Record Phase R2 evidence** - covers: F3, F4
