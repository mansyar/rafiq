# Release 1.4.0 - Foundation — Implementation Plan

> **Branch:** `chore/20261202-release-140`
> **Base:** `main` @ `5c4627f4abd28db55faf38bed1eae391ccd580db`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Version Metadata and Changelog

- **Goal:** All six shipped version values report 1.4.0 and the changelog is a complete, accurate `[1.4.0]` Foundation release note.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, AC-1, AC-2
- **Touches:** `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, `Cargo.lock`, `CHANGELOG.md`
- **Verification:** `pnpm verify`
- **Status:** verified
- [x] **P1.T1: Bump the application and Tauri metadata to 1.4.0** — covers: FR-1
- [x] **P1.T1.1: Update `package.json` and `src-tauri/tauri.conf.json`**
- [x] **P1.T1.2: Update `src-tauri/Cargo.toml` and `crates/rafiq-core/Cargo.toml`**
- [x] **P1.T2: Refresh only the application lockfile entries** — covers: FR-1
- [x] **P1.T2.1: Set `rafiq` and `rafiq-core` to 1.4.0 in `Cargo.lock`**
- [x] **P1.T2.2: Confirm unrelated dependency versions are unchanged**
- [x] **P1.T3: Finalize the 1.4.0 changelog** — covers: FR-2, FR-3
- [x] **P1.T3.1: Replace `Unreleased` with `[1.4.0] - 2026-12-02` and a Foundation summary**
- [x] **P1.T3.2: Record the dependency security refresh, command split, and CI hardening**
- [x] **P1.T3.3: State that no new user-facing features ship and remove the "no version bump" wording**
- [x] **P1.T4: Prove version and changelog consistency** — covers: AC-1, AC-2
- [x] **P1.T4.1: Print all six versions and the extracted `[1.4.0]` release notes**
- [x] **P1.T4.2: Run `pnpm verify`**
- [x] **P1.T5: Record Phase 1 evidence** — covers: AC-1, AC-2

## Phase 2: Pre-release Verification

- **Goal:** The release commit passes the full gate, packaged smoke, and 1.3.0 data compatibility before the release PR.
- **Depends on:** Phase 1
- **Covers:** FR-5, FR-11, AC-4, AC-9
- **Touches:** `conductor/tracks/20261202-release-140/verification/phase-2.md`, `scripts/native-smoke.mjs`, `scripts/native-smoke.test.mjs` (recorded deviation: the smoke expected a hardcoded version and was corrected to derive it from `package.json`)
- **Verification:** `pnpm verify && pnpm build && pnpm e2e && pnpm tauri build --config scripts/tauri-unsigned.json && pnpm native:smoke`
- **Status:** verified
- [x] **P2.T1: Run the static, unit, audit, and coverage layers** — covers: FR-5
- [x] **P2.T1.1: Run `pnpm verify` and capture test, audit, and coverage-parser totals**
- [x] **P2.T1.2: Run `pnpm build` and `pnpm e2e`**
- [x] **P2.T2: Prove the packaged app and IPC boundary** — covers: FR-5
- [x] **P2.T2.1: Build unsigned MSI/NSIS with the tracked config**
- [x] **P2.T2.2: Run `pnpm native:smoke` and confirm schema 2→3, real IPC, and restart persistence**
- [x] **P2.T3: Prove 1.3.0 data compatibility** — covers: FR-11, AC-9
- [x] **P2.T3.1: Confirm `SCHEMA_VERSION` is 3 and `db.rs` matches tag `v1.3.0`**
- [x] **P2.T3.2: Open an existing 1.3.0 data directory with the 1.4.0 binary**
- [x] **P2.T4: Record Phase 2 evidence** — covers: AC-4, AC-9

## Phase 3: Archive and Open the Release PR

- **Goal:** The completed track is archived with a real `pr_url`, the registry is `[x]`, and the release PR is open and green.
- **Depends on:** Phase 2
- **Covers:** FR-6, AC-5
- **Touches:** `conductor/tracks/20261202-release-140/`, `conductor/archive/20261202-release-140/`, `conductor/tracks.md`, `conductor/archive/20261202-release-140/metadata.json`, `conductor/archive/20261202-release-140/pr.md`
- **Verification:** `gh pr view <pr> --json state,mergeable,mergeStateStatus,headRefOid` and `gh pr checks <pr> --watch`
- **Status:** in_progress

- [ ] **P3.T1: Prepare the release PR** — covers: FR-6
  - [ ] **P3.T1.1: Write `pr.md` with the 1.4.0 summary, requirements, verification, and rollback**
  - [ ] **P3.T1.2: Push the branch and open the PR against `main`**
- [ ] **P3.T2: Archive the track and record completion state** — covers: FR-6, AC-5
  - [ ] **P3.T2.1: Move the track to `conductor/archive/20261202-release-140`**
  - [ ] **P3.T2.2: Set registry `[x]`, metadata `status: complete`, `pr_url`, and `archive_path`**
  - [ ] **P3.T2.3: Commit and push the completion commit as the final code commit**
- [ ] **P3.T3: Verify the release PR is mergeable and green** — covers: FR-6, AC-5
- [ ] **P3.T4: Record Phase 3 evidence** — covers: AC-5

## Phase 4: Merge, Publish, and Record Release Evidence

- **Goal:** The release PR is merged, tag `v1.4.0` publishes every expected asset, the published installer is smoked, and the archive records the release evidence.
- **Depends on:** Phase 3
- **Covers:** FR-4, FR-7, FR-8, FR-9, FR-10, FR-12, AC-3, AC-6, AC-7, AC-8, AC-10
- **Touches:** `conductor/archive/20261202-release-140/verification/phase-4.md`, `conductor/archive/20261202-release-140/metadata.json`
- **Verification:** `gh release view v1.4.0 --json tagName,url,assets` plus the published Windows installer smoke
- **Status:** pending

- [ ] **P4.T1: Merge the release PR** — covers: FR-7
  - [ ] **P4.T1.1: Merge with a merge commit and record the merge SHA**
  - [ ] **P4.T1.2: Sync `main` and delete the release branch**
- [ ] **P4.T2: Tag and publish** — covers: FR-7, FR-8, FR-9
  - [ ] **P4.T2.1: Tag `v1.4.0` on the merge commit and push the tag**
  - [ ] **P4.T2.2: Watch the release workflow to success on Windows, macOS, and Linux**
  - [ ] **P4.T2.3: Verify installers, `latest.json`, and `.sig` assets**
- [ ] **P4.T3: Smoke the published Windows installer** — covers: FR-10, AC-8
  - [ ] **P4.T3.1: Install from the published NSIS asset**
  - [ ] **P4.T3.2: Confirm the sidebar reports `Rafiq v1.4.0`**
- [ ] **P4.T4: Record release evidence in the archive** — covers: FR-12, AC-10
  - [ ] **P4.T4.1: Record the release URL, merge SHA, tag, assets, and installer proof**
  - [ ] **P4.T4.2: Update archived metadata and commit the evidence to `main`**
- [ ] **P4.T5: Verify registry and archive consistency** — covers: AC-10

## Phase R1: Review Fixes

- **Goal:** Close the four Low documentation-accuracy findings from review round 1 without changing release behavior.
- **Depends on:** Phase 4 plan definition; documentation only
- **Covers:** F1-F4
- **Touches:** `conductor/tech-stack.md`, `CHANGELOG.md`, `conductor/tracks/20261202-release-140/verification/phase-1.md`, `conductor/tracks/20261202-release-140/verification/phase-2.md`, `conductor/tracks/20261202-release-140/plan.md`, `conductor/tracks/20261202-release-140/verification/phase-R1.md`
- **Verification:** `pnpm check:versions && git diff --check`
- **Status:** verified

- [x] **R1.T1: Restore the historical 1.3.0 tech-stack note** - covers: F1
- [x] **R1.T2: Complete the 1.4.0 CI changelog bullet** - covers: F2
- [x] **R1.T3: Replace pre-squash evidence SHAs with branch-visible checkpoints** - covers: F3
- [x] **R1.T4: Add the smoke-script exception to Phase 2 Touches** - covers: F4
- [x] **R1.T5: Run verification and record Phase R1 evidence** - covers: F1-F4
