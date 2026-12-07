# Release 1.6.1 - Freshness and Restore Sync — Implementation Plan

> **Branch:** `chore/20261206-release-161`
> **Base:** `main` @ `5ed82d8614a7817f195965b1583aba1cf4ec4a8c`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Versions, Changelog, and Baseline Documentation

- **Goal:** All six shipped version entries report `1.6.1`, `CHANGELOG.md` promotes `[Unreleased]` into the dated `1.6.1` ("Freshness and Restore Sync") section extracted cleanly by `.github/workflows/release.yml`, and `conductor/tech-stack.md` records the dated `1.6.1` shipped baseline.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-5, NFR-2, NFR-3, NFR-4, NFR-5, AC-1, AC-2, AC-3, AC-4
- **Touches:** `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, `Cargo.lock`, `CHANGELOG.md`, `conductor/tech-stack.md`
- **Verification:** `pnpm verify`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `d03d272..37d8d36` (`f9a7584` code + `37d8d36` docs)
- **Evidence:** `conductor/tracks/20261206-release-161/verification/phase-1.md`

- [x] **P1.T1: Bump every shipped version to `1.6.1`** — covers: FR-1, NFR-2, NFR-5, AC-1
  - [x] **P1.T1.1: Update `package.json` and `src-tauri/tauri.conf.json` to `1.6.1`**
  - [x] **P1.T1.2: Update `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, and both `rafiq` / `rafiq-core` entries in `Cargo.lock` to `1.6.1` without altering unrelated dependencies**
  - [x] **P1.T1.3: Confirm all six values agree with `pnpm check:versions` (`ok: true`)**
- [x] **P1.T2: Promote `[Unreleased]` to `1.6.1` in `CHANGELOG.md` and validate note extraction** — covers: FR-2, FR-3, FR-4, NFR-2, NFR-3, NFR-4, AC-2, AC-3
  - [x] **P1.T2.1: Convert `## [Unreleased]` into `## [1.6.1] - 2026-12-06` ("Freshness and Restore Sync") summarizing PR #29 (freshness gaps) and PR #30 (post-restore scheduler/tray sync) with no populated `Unreleased` section remaining**
  - [x] **P1.T2.2: State SQLite stays schema v4, the Tauri contract stays 51 commands, and OS binaries remain unsigned (SmartScreen/Gatekeeper) while updater artifacts remain signed**
  - [x] **P1.T2.3: Validate `[1.6.1]` changelog extraction against `.github/workflows/release.yml` logic and confirm `scripts/release-workflow.test.mjs` passes**
- [x] **P1.T3: Record the dated `1.6.1` shipped baseline note in `conductor/tech-stack.md`** *(primary-owned `conductor/` update applied during Phase 1 acceptance; phase subagent leaves `conductor/tech-stack.md` untouched)* — covers: FR-5, NFR-4, AC-4

## Phase 2: Pre-Release Gate, Coverage, Packaging, and Compatibility

- **Goal:** The `1.6.1` release commit passes the full local static, unit, audit, build, E2E, accessibility, changed-line coverage, unsigned packaging, Windows native smoke, and schema compatibility gates with schema v4 and 51 commands confirmed.
- **Depends on:** Phase 1
- **Covers:** FR-6, FR-7, FR-8, NFR-1, NFR-2, NFR-3, NFR-5, AC-5, AC-6, AC-7
- **Touches:** `conductor/tracks/20261206-release-161/verification/phase-2.md`
- **Verification:** `pnpm verify && pnpm audit:ci && pnpm build && pnpm e2e && pnpm test:a11y && pnpm tauri build --config scripts/tauri-unsigned.json && pnpm native:smoke && pnpm native:compat`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `786fa8b`
- **Evidence:** `conductor/tracks/20261206-release-161/verification/phase-2.md`

- [x] **P2.T1: Run static, unit, audit, build, E2E, and accessibility gates** — covers: FR-6, NFR-1, AC-5
  - [x] **P2.T1.1: Run `pnpm verify` and `pnpm audit:ci` and capture test, audit, and harness totals**
  - [x] **P2.T1.2: Run `pnpm build`, `pnpm e2e`, and `pnpm test:a11y` (`en` + `id` axe gate, zero violations of any impact)**
- [x] **P2.T2: Prove changed-line coverage on the release diff** — covers: FR-7, NFR-1, NFR-2, AC-6
  - [x] **P2.T2.1: Generate frontend lcov (`pnpm test:coverage`) and Rust Cobertura (`cargo llvm-cov --workspace --all-features --cobertura --output-path coverage/cobertura.xml`)**
  - [x] **P2.T2.2: Run `pnpm coverage:diff --base 5ed82d8614a7817f195965b1583aba1cf4ec4a8c` and record the TypeScript/Rust percentages (or zero changed executable lines)**
- [x] **P2.T3: Prove unsigned packaging, native smoke, schema v4, and 51-command contract** — covers: FR-6, FR-8, NFR-3, NFR-5, AC-5, AC-7
  - [x] **P2.T3.1: Build unsigned `1.6.1` desktop bundles with `pnpm tauri build --config scripts/tauri-unsigned.json`**
  - [x] **P2.T3.2: Run `pnpm native:smoke` (v2→v4 migration, Today/IPC, bookmark persistence across restart) and `pnpm native:compat` (v3→v4 migration with legacy rows intact)**
  - [x] **P2.T3.3: Verify `SCHEMA_VERSION == 4` and exactly 51 registered Tauri commands**

## Phase 3: Archive and Open the Release PR

- **Goal:** The release PR is open against `main` with all 11 CI checks green, the track is archived with a real `pr_url`, and `conductor/tracks.md` marks the track `[x]`.
- **Depends on:** Phase 2
- **Covers:** FR-9, NFR-1, NFR-3, NFR-8, AC-8
- **Touches:** `conductor/tracks/20261206-release-161/`, `conductor/archive/20261206-release-161/`, `conductor/tracks.md`
- **Verification:** `gh pr view <release-pr> --json state,mergeable,mergeStateStatus,headRefOid && gh pr checks <release-pr>`
- **Status:** verified
- **Result:** verified (PR #31 open and green 11/11 checks at `8a0bb00`, archived with `[x]`)
- **Checkpoint:** `8a0bb00`
- **Evidence:** `https://github.com/mansyar/rafiq/pull/31`

- [x] **P3.T1: Open the `1.6.1` release PR against `main`** — covers: FR-9, NFR-8, AC-8
  - [x] **P3.T1.1: Write `pr.md` with the 1.6.1 summary, requirements coverage, verification matrix, and rollback note**
  - [x] **P3.T1.2: Push `chore/20261206-release-161` and open the release PR against `main`**
- [x] **P3.T2: Archive the track in a single completion commit** — covers: FR-9, NFR-8, AC-8
  - [x] **P3.T2.1: Move `conductor/tracks/20261206-release-161` to `conductor/archive/20261206-release-161`**
  - [x] **P3.T2.2: Mark `conductor/tracks.md` `[x]`, update archived `metadata.json` (`status: complete`, `pr_url`, `archive_path`), and push the completion commit**
- [x] **P3.T3: Confirm all 11 release PR CI checks are green and mergeable** — covers: FR-9, NFR-1, AC-8
  - [x] **P3.T3.1: Confirm `rust`, `frontend`, `accessibility`, `audit`, `diff-coverage`, 3-OS `e2e`, `native-smoke`, `native-smoke-macos`, and `native-smoke-linux` all pass**

## Phase 4: Merge, Tag `v1.6.1`, Publish, and Verify Installer

- **Goal:** After explicit user approval, the release PR merges into `main` with a merge commit, tag `v1.6.1` publishes all 3-OS installers, `latest.json`, and `.sig` assets, the published Windows NSIS installer reports `Rafiq v1.6.1` on existing schema-v4 data without migration or spurious snapshots, and post-release evidence is committed to the archive.
- **Depends on:** Phase 3
- **Covers:** FR-9, FR-10, FR-11, FR-12, FR-13, NFR-3, NFR-6, NFR-7, NFR-8, AC-8, AC-9, AC-10, AC-11, AC-12
- **Touches:** `conductor/archive/20261206-release-161/verification/phase-4.md`, `conductor/archive/20261206-release-161/metadata.json`
- **Verification:** `gh release view v1.6.1 --json tagName,url,assets`
- **Status:** verified
- **Result:** verified (PR #31 merged at `d56c949`; tag `v1.6.1` run `47760149670` succeeded 3/3 OSes; all 12 assets + `latest.json` + `.sig` verified; published Windows NSIS installer reported `Rafiq v1.6.1` on schema-v4 data without migration or spurious snapshots)
- **Checkpoint:** `d56c9493615f99034bfc5ec6fae9c8090a68a565`
- **Evidence:** `conductor/archive/20261206-release-161/verification/phase-4.md`

- [x] **P4.T1: Merge the release PR after explicit user approval** — covers: FR-9, NFR-8, AC-8
  - [x] **P4.T1.1: Merge with a merge commit, record the merge SHA, sync local `main`, and delete the release branch locally and on `origin`**
- [x] **P4.T2: Tag `v1.6.1` and watch the 3-OS release workflow** — covers: FR-10, NFR-3, NFR-7, AC-9
  - [x] **P4.T2.1: Create annotated tag `v1.6.1` on the merged `main` commit and push the tag to `origin`**
  - [x] **P4.T2.2: Watch `.github/workflows/release.yml` succeed on Windows, macOS, and Linux**
- [x] **P4.T3: Verify published GitHub Release assets and updater manifest** — covers: FR-11, NFR-6, NFR-7, AC-10
  - [x] **P4.T3.1: Confirm Windows NSIS, macOS DMG + `.app.tar.gz`, Linux AppImage/deb/rpm, `latest.json` (`version: "1.6.1"`), and per-platform `.sig` files**
  - [x] **P4.T3.2: Confirm updater artifacts are signed while OS binaries remain unsigned**
- [x] **P4.T4: Smoke the published Windows NSIS installer** — covers: FR-12, AC-11
  - [x] **P4.T4.1: Install from the published `v1.6.1` NSIS asset and confirm `Rafiq v1.6.1` launches cleanly**
  - [x] **P4.T4.2: Confirm an isolated copy of existing schema-v4 data opens and restarts without triggering a migration or creating a snapshot**
- [x] **P4.T5: Record post-release evidence in the archive** — covers: FR-13, NFR-3, AC-12
  - [x] **P4.T5.1: Write `conductor/archive/20261206-release-161/verification/phase-4.md` and update archived `metadata.json` with release URL, merge SHA, tag, workflow run/status, asset list, and installer smoke results**
  - [x] **P4.T5.2: Commit and push the post-release archive evidence to `main`**
