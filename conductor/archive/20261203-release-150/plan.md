# Release 1.5.0 - Quran and Prayer - Implementation Plan

> **Branch:** `chore/20261203-release-150`
> **Base:** `main` @ `e15b968d5a911c470b4ff602ad7fe8aac538d9ca`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Release Baseline, Versions, Notes, and Workflow

- **Goal:** The release commit reports 1.5.0 everywhere, carries accurate 1.5.0 notes, validates the `react-i18next` 18 baseline, and uses `tauri-action@v1`.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-5, FR-6, FR-15, AC-1, AC-2, AC-3, AC-4
- **Touches:** `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, `Cargo.lock`, `CHANGELOG.md`, `.github/workflows/release.yml`, `conductor/tech-stack.md`
- **Verification:** `pnpm verify && pnpm e2e e2e/settings.spec.ts`
- **Status:** verified
- **Result:** PASS - six versions at 1.5.0; 1.5.0 changelog extracted; `react-i18next` 18.0.3 / `i18next` 27.2.10 with language-switch E2E; `tauri-action@v1`; full gate green.
- **Checkpoint:** `75ab09f` (code) + `b504950` (tech-stack docs)
- **Evidence:** `conductor/tracks/20261203-release-150/verification/phase-1.md`

- [x] **P1.T1: Confirm the merged `react-i18next` 18 baseline** - covers: FR-1, FR-15
  - [x] **P1.T1.1: Confirm `react-i18next` resolves to 18.0.3 and `i18next` to at least 27.0.1**
  - [x] **P1.T1.2: Confirm the app still has no `<Trans>` or removed `react-i18next` API usage**
  - [x] **P1.T1.3: Confirm PR #18 is merged and no duplicate upgrade PR remains open**
- [x] **P1.T2: Bump every shipped version to 1.5.0** - covers: FR-2
  - [x] **P1.T2.1: Update `package.json` and `src-tauri/tauri.conf.json`**
  - [x] **P1.T2.2: Update `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, and both `Cargo.lock` package entries**
  - [x] **P1.T2.3: Prove all six values agree with `pnpm check:versions`**
- [x] **P1.T3: Finalize the 1.5.0 changelog** - covers: FR-3, FR-4, FR-5
  - [x] **P1.T3.1: Replace `Unreleased` with `[1.5.0] - 2026-12-03` and a Quran and Prayer summary**
  - [x] **P1.T3.2: Keep the Quran, prayer preference, adhan, timezone, and high-latitude entries**
  - [x] **P1.T3.3: Add the `react-i18next` 18 and `tauri-action` v1 changes; state that binaries remain unsigned**
  - [x] **P1.T3.4: Prove the release workflow extracts the `[1.5.0]` section**
- [x] **P1.T4: Upgrade the release workflow to `tauri-action@v1`** - covers: FR-6
  - [x] **P1.T4.1: Change the action reference to `tauri-apps/tauri-action@v1`**
  - [x] **P1.T4.2: Remove or replace any input removed in v1; keep the current NSIS and signing behavior**
  - [x] **P1.T4.3: Validate the workflow references the tagged version and existing secrets**
- [x] **P1.T5: Record the 1.5.0 dependency and release baseline in the tech stack** - covers: FR-1, FR-6
  - [x] **P1.T5.1: Add a dated note for `react-i18next` 18.0.3, `i18next` 27.2.10, `tauri-action` v1, schema v4, and 46 commands**
  - [x] **P1.T5.2: Remove wording that still defers `tauri-action` v1 to a future release**
- [x] **P1.T6: Prove the release metadata and language baseline** - covers: AC-1, AC-2, AC-3, AC-4
  - [x] **P1.T6.1: Print the six versions, resolved i18n versions, extracted release notes, and action reference**
  - [x] **P1.T6.2: Run the phase verification command**

## Phase 2: Release Gate and Compatibility

- **Goal:** The release commit passes the full gate, changed-line coverage, packaging, native smoke, schema compatibility, and the 46-command contract before the PR.
- **Depends on:** Phase 1
- **Covers:** FR-7, FR-8, FR-12, FR-14, AC-5, AC-6, AC-11
- **Touches:** `conductor/tracks/20261203-release-150/verification/`, `src/pages/log.test.tsx`
- **Verification:** `pnpm verify && pnpm audit:ci && pnpm build && pnpm e2e && pnpm tauri build --config scripts/tauri-unsigned.json && pnpm native:smoke`
- **Status:** verified
- **Result:** PASS - exact gate exit 0; 429 Vitest, 58 Playwright, Rust 154 + 6 + 223, 0 advisories; unsigned 1.5.0 MSI/NSIS; native smoke and v3→v4 compat pass; coverage diff has no relevant changes.
- **Checkpoint:** `6a138af942c608aa820ae4005366cfc5b5004117`
- **Evidence:** `conductor/tracks/20261203-release-150/verification/phase-2.md`

- [x] **P2.T1: Run the full static, unit, audit, and E2E gate** - covers: FR-7
  - [x] **P2.T1.1: Run `pnpm verify` and capture the test, audit, and harness totals**
  - [x] **P2.T1.2: Run `pnpm audit:ci`, `pnpm build`, and `pnpm e2e`**
- [x] **P2.T2: Prove changed-line coverage** - covers: FR-8
  - [x] **P2.T2.1: Generate frontend lcov with `pnpm test:coverage`**
  - [x] **P2.T2.2: Generate Rust Cobertura with `cargo llvm-cov --workspace --all-features --cobertura --output-path coverage/cobertura.xml`**
  - [x] **P2.T2.3: Run `pnpm coverage:diff --base e15b968d5a911c470b4ff602ad7fe8aac538d9ca` and record the percentages**
- [x] **P2.T3: Prove packaged and native behavior** - covers: FR-7, FR-12, FR-14
  - [x] **P2.T3.1: Build unsigned desktop bundles with the tracked config**
  - [x] **P2.T3.2: Run `pnpm native:smoke` and confirm v2→v4 migration, Today rows, real IPC, and restart read-back**
  - [x] **P2.T3.3: Confirm the schema remains v4 and the command contract remains exactly 46**
- [x] **P2.T4: Prove schema and data compatibility** - covers: FR-14, AC-11
  - [x] **P2.T4.1: Run `pnpm native:compat` to prove v3→v4 migration with legacy rows preserved**
  - [x] **P2.T4.2: Confirm the native smoke's post-migration restart proves schema-v4 data opens without another migration**
- [x] **P2.T5: Record Phase 2 evidence** - covers: AC-5, AC-6, AC-11

## Phase 3: Archive and Open the Release PR

- **Goal:** The completed track is archived with a real `pr_url`, the registry is `[x]`, and the release PR is open and green.
- **Depends on:** Phase 2
- **Covers:** FR-9, AC-7
- **Touches:** `conductor/tracks/20261203-release-150/`, `conductor/archive/20261203-release-150/`, `conductor/tracks.md`, `conductor/archive/20261203-release-150/metadata.json`, `conductor/archive/20261203-release-150/pr.md`
- **Verification:** `gh pr view <release-pr> --json state,mergeable,mergeStateStatus,headRefOid` and `gh pr checks <release-pr> --watch`
- **Status:** verified
- **Result:** PASS - archived with a real `pr_url`, registry `[x]`, PR #21 open and green (8/8 checks), mergeable and clean at head `ea28f14`.
- **Checkpoint:** `ea28f143221845b81294945b9431bfab8ff71e27`
- **Evidence:** `conductor/archive/20261203-release-150/verification/phase-3.md`

- [x] **P3.T1: Prepare the release PR** - covers: FR-9
  - [x] **P3.T1.1: Write `pr.md` with the 1.5.0 summary, requirements, verification, and rollback**
  - [x] **P3.T1.2: Push the branch and open the PR against `main`**
- [x] **P3.T2: Archive the track and record completion state** - covers: FR-9
  - [x] **P3.T2.1: Move the track to `conductor/archive/20261203-release-150`**
  - [x] **P3.T2.2: Set registry `[x]`, metadata `status: complete`, `pr_url`, and `archive_path`**
  - [x] **P3.T2.3: Commit and push the completion commit as the final code commit**
- [x] **P3.T3: Verify the release PR is mergeable and green** - covers: AC-7
- [x] **P3.T4: Record Phase 3 evidence** - covers: AC-7

## Phase 4: Merge, Publish, and Record Release Evidence

- **Goal:** The release PR is merged, tag `v1.5.0` publishes every expected asset, the published installer is smoked, and the archive records the release evidence.
- **Depends on:** Phase 3 and explicit user approval to merge
- **Covers:** FR-10, FR-11, FR-12, FR-13, FR-16, AC-8, AC-9, AC-10, AC-12
- **Touches:** `conductor/archive/20261203-release-150/verification/phase-4.md`, `conductor/archive/20261203-release-150/metadata.json`
- **Verification:** `gh release view v1.5.0 --json tagName,url,assets` plus the published Windows installer smoke
- **Status:** verified
- **Result:** PASS - PR #21 merged as `d459782`; `v1.5.0` published NSIS, DMG, AppImage, deb, rpm, `latest.json`, and updater signatures; published Windows installer reports `Rafiq v1.5.0` and reopened schema-v4 data without migration.
- **Checkpoint:** `d459782ffb8de8c3c9470226d1a2088d05d9fb99`
- **Evidence:** `conductor/archive/20261203-release-150/verification/phase-4.md`

- [x] **P4.T1: Merge the release PR after approval** - covers: FR-10
  - [x] **P4.T1.1: Merge with a merge commit and record the merge SHA**
  - [x] **P4.T1.2: Sync `main` and delete the release branch**
- [x] **P4.T2: Tag and publish** - covers: FR-10
  - [x] **P4.T2.1: Tag `v1.5.0` on the merge commit and push the tag**
  - [x] **P4.T2.2: Watch the release workflow to success on Windows, macOS, and Linux**
- [x] **P4.T3: Verify published assets** - covers: FR-11, FR-12
  - [x] **P4.T3.1: Confirm NSIS, DMG, AppImage, deb, and rpm assets**
  - [x] **P4.T3.2: Confirm `latest.json` and per-platform `.sig` assets**
  - [x] **P4.T3.3: Confirm `latest.json` points at the `v1.5.0` release and binaries remain unsigned**
- [x] **P4.T4: Smoke the published Windows installer** - covers: FR-13
  - [x] **P4.T4.1: Install from the published NSIS asset and confirm `Rafiq v1.5.0`**
  - [x] **P4.T4.2: Confirm existing schema-v4 data opens without migration**
- [x] **P4.T5: Record release evidence in the archive** - covers: FR-16
  - [x] **P4.T5.1: Record the release URL, merge SHA, tag, PR #18 status, and assets**
  - [x] **P4.T5.2: Update archived metadata and commit the evidence to `main`**
  - [x] **P4.T5.3: Verify registry and archive consistency**

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1, F2, and F3.
- **Depends on:** Phase 2
- **Covers:** F1, F2, F3
- **Touches:** `.github/workflows/release.yml`, `scripts/release-workflow.test.mjs`, `package.json`, `conductor/tech-stack.md`, `conductor/tracks/20261203-release-150/verification/`
- **Verification:** `pnpm verify && pnpm audit:ci && pnpm build && pnpm e2e && pnpm tauri build --config scripts/tauri-unsigned.json && pnpm native:smoke`
- **Status:** verified
- **Result:** PASS - all three findings closed; exact gate exit 0.
- **Checkpoint:** `df8f11f0ff4635f2aff4673147a759dea2fdef3f`
- **Evidence:** `conductor/tracks/20261203-release-150/verification/phase-R1.md`

- [x] **R1.T1: Preserve the extracted release notes in the v1 action** - covers: F1
  - [x] **R1.T1.1: Export the extracted notes as a step output and pass `releaseBody`**
  - [x] **R1.T1.2: Add a workflow guard test and wire it into the audit suite**
- [x] **R1.T2: Correct evidence traceability** - covers: F2
  - [x] **R1.T2.1: Relabel the integrated and Phase 2 acceptance-criteria rows**
- [x] **R1.T3: Correct the tech-stack baseline wording** - covers: F3
- [x] **R1.T4: Re-run the exact release gate and record evidence** - covers: F1, F2, F3

## Phase R2: Review Fixes (Round 2)

- **Goal:** Close the two Low findings from the round-2 re-review: harden the release-workflow guard against the exact empty-body regression, and refresh integrated evidence to the fixed head.
- **Depends on:** Phase R1
- **Covers:** L1, L2
- **Touches:** `scripts/release-workflow.test.mjs`, `conductor/tracks/20261203-release-150/verification/integrated.md`, `conductor/tracks/20261203-release-150/verification/phase-R2.md`
- **Verification:** `pnpm verify`
- **Status:** verified
- **Result:** PASS - L1/L2 closed; `pnpm verify` exit 0; negative mutation fails as intended.
- **Checkpoint:** `80269e18ae421a5a0c2a481ea4f54deb68847e4c`
- **Evidence:** `conductor/tracks/20261203-release-150/verification/phase-R2.md`

- [x] **R2.T1: Assert the output redirection and action placement** - covers: L1
  - [x] **R2.T1.1: Assert `>> "$GITHUB_OUTPUT"` and that `releaseBody` sits in the tauri-action `with` block**
  - [x] **R2.T1.2: Confirm the guard fails if the redirection or `releaseBody` is removed**
- [x] **R2.T2: Refresh integrated evidence traceability** - covers: L2
  - [x] **R2.T2.1: Point the integrated header and gate line at `df8f11f` and audit 28**
- [x] **R2.T3: Run `pnpm verify` and record Phase R2 evidence** - covers: L1, L2
