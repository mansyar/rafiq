# Release 1.6.0 - Resilience and Reach — Implementation Plan

> **Branch:** `chore/20261206-release-160`
> **Base:** `main` @ `af51954807f4c2ab68cdd1b9842cc3e515890a0c`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Versions, Changelog, and Baseline Documentation

- **Goal:** All six shipped version entries report `1.6.0`, `CHANGELOG.md` contains the dated `1.6.0` ("Resilience and Reach") release notes extracted cleanly by `.github/workflows/release.yml`, `conductor/tech-stack.md` records the 1.6.0 baseline, and `conductor/workflow.md` aligns `commands.verify_phase` with `package.json`.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-5, AC-1, AC-2, AC-3, AC-4
- **Touches:** `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, `Cargo.lock`, `CHANGELOG.md`, `conductor/tech-stack.md`, `conductor/workflow.md`
- **Verification:** `pnpm verify`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `cc7a385..920c679` (`d788eb6` code + `920c679` docs)
- **Evidence:** `conductor/tracks/20261206-release-160/verification/phase-1.md`

- [x] **P1.T1: Bump every shipped version to `1.6.0`** — covers: FR-1, AC-1
  - [x] **P1.T1.1: Update `package.json` and `src-tauri/tauri.conf.json` to `1.6.0`**
  - [x] **P1.T1.2: Update `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, and both `rafiq`/`rafiq-core` entries in `Cargo.lock` to `1.6.0`**
  - [x] **P1.T1.3: Confirm all six values agree with `pnpm check:versions`**
- [x] **P1.T2: Author the `1.6.0` changelog and validate note extraction** — covers: FR-2, FR-3, FR-4, AC-2, AC-3
  - [x] **P1.T2.1: Add `## [1.6.0] - 2026-12-06` ("Resilience and Reach") to `CHANGELOG.md` covering Backup & Restore, Accessibility Audit & Gate, Command Palette & Shortcut Sheet, and macOS/Linux Packaged Smoke**
  - [x] **P1.T2.2: State SQLite schema v4, the 51-command contract, and unsigned OS binaries with signed updater artifacts; ensure no populated `Unreleased` section remains**
  - [x] **P1.T2.3: Validate `[1.6.0]` changelog extraction and `scripts/release-workflow.test.mjs` (`tauri-action@v1` + `releaseBody` wiring)**
- [x] **P1.T3: Record the `1.6.0` baseline and align workflow verification config** — covers: FR-5, AC-4
  - [x] **P1.T3.1: Add a dated `1.6.0` shipped baseline note to `conductor/tech-stack.md` (schema v4, 51 commands, axe gate, 3-OS packaged smoke)**
  - [x] **P1.T3.2: Align `commands.verify_phase` and the `pnpm verify` description in `conductor/workflow.md` to include `pnpm test:schema-compat`**

## Phase 2: Pre-Release Gate, Coverage, Packaging, and Compatibility

- **Goal:** The release commit passes the full local static, unit, audit, build, E2E, accessibility, changed-line coverage, unsigned packaging, Windows native smoke, and schema compatibility gates with schema v4 and 51 commands confirmed.
- **Depends on:** Phase 1
- **Covers:** FR-6, FR-7, FR-8, AC-5, AC-6, AC-7
- **Touches:** `conductor/tracks/20261206-release-160/verification/`
- **Verification:** `pnpm verify && pnpm audit:ci && pnpm build && pnpm e2e && pnpm test:a11y && pnpm tauri build --config scripts/tauri-unsigned.json && pnpm native:smoke && pnpm native:compat`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `149f173`
- **Evidence:** `conductor/tracks/20261206-release-160/verification/phase-2.md`

- [x] **P2.T1: Run static, unit, audit, build, E2E, and accessibility gates** — covers: FR-6, AC-5
  - [x] **P2.T1.1: Run `pnpm verify` and `pnpm audit:ci` and capture test, audit, and harness totals**
  - [x] **P2.T1.2: Run `pnpm build`, `pnpm e2e`, and `pnpm test:a11y` (en + id axe gate, zero violations of any impact)**
- [x] **P2.T2: Prove changed-line coverage on the release diff** — covers: FR-7, AC-6
  - [x] **P2.T2.1: Generate frontend lcov (`pnpm test:coverage`) and Rust Cobertura (`cargo llvm-cov --workspace --all-features --cobertura --output-path coverage/cobertura.xml`)**
  - [x] **P2.T2.2: Run `pnpm coverage:diff --base af51954807f4c2ab68cdd1b9842cc3e515890a0c` and record the TypeScript/Rust percentages (or zero changed executable lines)**
- [x] **P2.T3: Prove unsigned packaging, native smoke, schema v4, and 51-command contract** — covers: FR-6, FR-8, AC-5, AC-7
  - [x] **P2.T3.1: Build unsigned `1.6.0` desktop bundles with `pnpm tauri build --config scripts/tauri-unsigned.json`**
  - [x] **P2.T3.2: Run `pnpm native:smoke` (v2→v4 migration, Today/IPC, bookmark persistence across restart) and `pnpm native:compat` (v3→v4 migration with legacy rows intact)**
  - [x] **P2.T3.3: Verify `SCHEMA_VERSION == 4` and exactly 51 registered Tauri commands**

## Phase 3: Archive and Open the Release PR

- **Goal:** The release PR is open against `main` with all CI checks—including `accessibility` and all three OS native smoke jobs—green, the track is archived with a real `pr_url`, `conductor/tracks.md` shows `[x]`, and `RM-13` is retired from `conductor/roadmap.md`.
- **Depends on:** Phase 2
- **Covers:** FR-9, AC-8
- **Touches:** `conductor/tracks/20261206-release-160/`, `conductor/archive/20261206-release-160/`, `conductor/tracks.md`, `conductor/roadmap.md`
- **Verification:** `gh pr view <release-pr> --json state,mergeable,mergeStateStatus,headRefOid && gh pr checks <release-pr>`
- **Status:** verified
- **Result:** verified (PR #28 open and green 11/11 checks at `04acf33`, archived with `[x]` and `RM-13` retired)
- **Checkpoint:** `04acf33`
- **Evidence:** `https://github.com/mansyar/rafiq/pull/28`

- [x] **P3.T1: Open the `1.6.0` release PR against `main`** — covers: FR-9, AC-8
  - [x] **P3.T1.1: Write `pr.md` with the 1.6.0 summary, requirements coverage, verification matrix, and rollback note**
  - [x] **P3.T1.2: Push `chore/20261206-release-160` and open the release PR against `main`**
- [x] **P3.T2: Archive the track and retire `RM-13`** — covers: FR-9, AC-8
  - [x] **P3.T2.1: Move `conductor/tracks/20261206-release-160` to `conductor/archive/20261206-release-160`**
  - [x] **P3.T2.2: Mark `conductor/tracks.md` `[x]`, update archived `metadata.json` (`status: complete`, `pr_url`, `archive_path`), and retire `RM-13` from `conductor/roadmap.md`**
  - [x] **P3.T2.3: Push the single completion commit to the release PR**
- [x] **P3.T3: Confirm all release PR CI checks are green and mergeable** — covers: FR-9, AC-8
  - [x] **P3.T3.1: Confirm `rust`, `frontend`, `accessibility`, `audit`, `diff-coverage`, 3-OS `e2e`, `native-smoke`, `native-smoke-macos`, and `native-smoke-linux` all pass**

## Phase 4: Merge, Tag `v1.6.0`, Publish, and Verify Installer

- **Goal:** After explicit user approval, the release PR merges into `main` with a merge commit, tag `v1.6.0` publishes all 3-OS installers, `latest.json`, and `.sig` assets, the published Windows installer reports `Rafiq v1.6.0` on existing schema-v4 data without migration, and post-release evidence is recorded in the archive.
- **Depends on:** Phase 3
- **Covers:** FR-9, FR-10, FR-11, FR-12, FR-13, AC-8, AC-9, AC-10, AC-11, AC-12
- **Touches:** `conductor/archive/20261206-release-160/verification/phase-4.md`, `conductor/archive/20261206-release-160/metadata.json`
- **Verification:** `gh release view v1.6.0 --json tagName,url,assets`
- **Status:** verified
- **Result:** verified (PR #28 merged at `26c4d49`; tag `v1.6.0` run `47575761018` succeeded 3/3 OSes; all 12 assets + `latest.json` + `.sig` verified; published Windows NSIS installer reported `Rafiq v1.6.0` on schema-v4 data without migration)
- **Checkpoint:** `26c4d49ff1f97053545d04c3a8daf4ba0346c733`
- **Evidence:** `conductor/archive/20261206-release-160/verification/phase-4.md`

- [x] **P4.T1: Merge the release PR after explicit user approval** — covers: FR-9, AC-8
  - [x] **P4.T1.1: Merge with a merge commit, record the merge SHA, sync local `main`, and delete the release branch**
- [x] **P4.T2: Tag `v1.6.0` and watch the 3-OS release workflow** — covers: FR-10, AC-9
  - [x] **P4.T2.1: Create and push tag `v1.6.0` on the merged `main` commit**
  - [x] **P4.T2.2: Watch `.github/workflows/release.yml` succeed on Windows, macOS, and Linux**
- [x] **P4.T3: Verify published GitHub Release assets and updater manifest** — covers: FR-11, AC-10
  - [x] **P4.T3.1: Confirm Windows NSIS, macOS DMG, Linux AppImage/deb/rpm, `latest.json`, and per-platform `.sig` files**
  - [x] **P4.T3.2: Confirm `latest.json` points to `v1.6.0` with signed updater artifacts while OS binaries remain unsigned**
- [x] **P4.T4: Smoke the published Windows NSIS installer** — covers: FR-12, AC-11
  - [x] **P4.T4.1: Install from the published `v1.6.0` NSIS asset and confirm `Rafiq v1.6.0` launches cleanly**
  - [x] **P4.T4.2: Confirm existing schema-v4 data opens without triggering a migration**
- [x] **P4.T5: Record post-release evidence in the archive** — covers: FR-13, AC-12
  - [x] **P4.T5.1: Write `conductor/archive/20261206-release-160/verification/phase-4.md` and update archived `metadata.json` with release URL, merge SHA, tag, workflow status, assets, and installer smoke evidence**
  - [x] **P4.T5.2: Commit and push the post-release archive evidence to `main`**
