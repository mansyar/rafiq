# Triage the Dependabot Queue and Pin the Dependency Baseline - Implementation Plan

> **Branch:** `chore/20261203-dependency-baseline`
> **Base:** `main` @ `a1f19a69c682b67d414ca6fa8d1db9bd219754d3`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Adopt the Safe Dependency Upgrades

- **Goal:** Upgrade `download-artifact` to v8, `i18next` to 27.x, `wait-on` to 9.5.x, `jsdom` to 31.x, and `rusqlite` to 0.43.x in one branch while leaving `jiff` on 0.2 and `tauri-action` on v0.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-9, NFR-1, NFR-2, AC-1, AC-2, AC-3, AC-4, AC-9
- **Touches:** `.github/workflows/ci.yml`, `package.json`, `pnpm-lock.yaml`, `src-tauri/Cargo.toml`, `Cargo.lock`, `src/i18n/**`, `src/lib/locale.test.ts`, `src/**/*.test.tsx`
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **P1.T1: Capture the current dependency and action baseline** - covers: FR-1, FR-2, FR-3, FR-4
  - [x] **P1.T1.1:** Record current `download-artifact`, `i18next`, `wait-on`, `jsdom`, `rusqlite`, `jiff`, and `tauri-action` versions.
  - [x] **P1.T1.2:** Confirm `jiff 0.2.46` is still required by `adhaan 0.3.0` and record the deferral evidence.
- [x] **P1.T2: Update the CI artifact actions to v8** - covers: FR-1, AC-1
  - [x] **P1.T2.1:** Replace both `actions/download-artifact@v7` references with `@v8`.
- [x] **P1.T3: Update the frontend dependencies** - covers: FR-3, FR-4, AC-3, AC-4
  - [x] **P1.T3.1:** Update `i18next` to `27.2.10`, `wait-on` to `9.5.1`, and `jsdom` to `31.0.1` in `package.json`.
  - [x] **P1.T3.2:** Refresh `pnpm-lock.yaml` and confirm the installed versions.
  - [x] **P1.T3.3:** Run the EN/ID catalog parity and interpolation tests.
- [x] **P1.T4: Update rusqlite** - covers: FR-2, AC-2
  - [x] **P1.T4.1:** Set the workspace `rusqlite` requirement to `0.43`.
  - [x] **P1.T4.2:** Refresh `Cargo.lock` and confirm `cargo tree -i rusqlite` reports 0.43.x.
- [x] **P1.T5: Resolve upgrade-only compatibility fallout** - covers: FR-3, FR-4, FR-9
  - [x] **P1.T5.1:** Fix only compile, type, or test breakage caused by these upgrades.
  - [x] **P1.T5.2:** Preserve the 34-command contract, schema version 3, and app version 1.4.0.
- [x] **P1.T6: Verify the upgraded dependency set** - covers: AC-1, AC-2, AC-3, AC-4, AC-9
  - [x] **P1.T6.1:** Run `pnpm verify` and record the exact versions.
  - [x] **P1.T6.2:** Confirm no workflow still references `download-artifact@v7`.
  - [x] **P1.T6.3:** Confirm no `jiff 1.x` or `tauri-action@v1` is present.

## Phase 2: Record the Deferrals in Dependabot

- **Goal:** Make Dependabot stop proposing the two unsafe majors until their upstream or release prerequisites are ready.
- **Depends on:** Phase 1
- **Covers:** FR-5, FR-6, AC-5, AC-6
- **Touches:** `.github/dependabot.yml`
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **P2.T1: Ignore the jiff major** - covers: FR-5, AC-5
  - [x] **P2.T1.1:** Add a Cargo `ignore` rule for `jiff` major updates.
  - [x] **P2.T1.2:** Comment that `adhaan 0.3.0` still requires jiff 0.2 and the app uses `jiff::Zoned`.
- [x] **P2.T2: Ignore the tauri-action major** - covers: FR-6, AC-5
  - [x] **P2.T2.1:** Add a GitHub Actions `ignore` rule for `tauri-apps/tauri-action` major updates.
  - [x] **P2.T2.2:** Comment that v1 is deferred to the 1.5.0 release track because its breaking changes are release-only.
- [x] **P2.T3: Validate the Dependabot configuration** - covers: FR-5, FR-6
  - [x] **P2.T3.1:** Confirm the YAML parses and the ignore rules are scoped to the intended packages and majors.
  - [x] **P2.T3.2:** Confirm the existing npm, Cargo, and Actions groups and weekly schedule are unchanged.

## Phase 3: Prove the Baseline, Document It, and Close the Queue

- **Goal:** Pass the full verification chain, record the baseline and deferrals, and resolve all seven open Dependabot PRs.
- **Depends on:** Phase 2
- **Covers:** FR-7, FR-8, FR-10, NFR-3, NFR-4, NFR-5, NFR-6, AC-7, AC-8, AC-10
- **Touches:** `conductor/tech-stack.md`, `CHANGELOG.md`, `conductor/tracks/20261203-dependency-baseline/verification/**`
- **Verification:** `pnpm verify && pnpm build && pnpm e2e && pnpm audit:ci && pnpm tauri build --config scripts/tauri-unsigned.json && pnpm native:smoke && git diff --check`
- **Status:** verified

- [x] **P3.T1: Run the full verification chain** - covers: FR-10, NFR-5, NFR-6, AC-10
  - [x] **P3.T1.1:** Run `pnpm verify`, `pnpm build`, `pnpm e2e`, and `pnpm audit:ci`.
  - [x] **P3.T1.2:** Build unsigned MSI/NSIS and confirm no updater artifacts or `.sig` files are produced locally.
  - [x] **P3.T1.3:** Run `pnpm native:smoke` and confirm schema 2 -> 3, real IPC, prayer-log write, restart read-back, and clean teardown.
- [x] **P3.T2: Update the baseline documentation** - covers: FR-8, AC-8
  - [x] **P3.T2.1:** Record the adopted versions and the two deferrals in `conductor/tech-stack.md`.
  - [x] **P3.T2.2:** Add an Unreleased Changed entry to `CHANGELOG.md`; do not bump the version.
- [x] **P3.T3: Close the superseded Dependabot PRs** - covers: FR-7, AC-7
  - [x] **P3.T3.1:** Close #9, #11, #12, #13, and #14 with a comment linking the consolidated baseline.
  - [x] **P3.T3.2:** Close #8 and #10 with their recorded deferral reasons and the condition for revisiting.
- [x] **P3.T4: Record final contract and version proof** - covers: FR-9, NFR-3, NFR-4, AC-9
  - [x] **P3.T4.1:** Confirm `pnpm check:versions` reports 1.4.0 for all six sources.
  - [x] **P3.T4.2:** Confirm the command-contract test still reports 34 commands and `SCHEMA_VERSION` remains 3.
  - [x] **P3.T4.3:** Confirm no secrets, installers, or local data are tracked; `git diff --check` passes.

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1 and F2.
- **Depends on:** Phase 3
- **Covers:** F1, F2
- **Touches:** `conductor/tech-stack.md`, `conductor/tracks/20261203-dependency-baseline/verification/phase-3.md`, `conductor/tracks/20261203-dependency-baseline/verification/phase-R1.md`
- **Verification:** `pnpm verify && git diff --check a1f19a6..HEAD`
- **Status:** in_progress

- [ ] **R1.T1: Correct the tech-stack advisory record** — covers: F1
  - [ ] **R1.T1.1:** Mark the 2026-12-02 advisory as historical and record that the 2026-12-03 bump cleared RUSTSEC-2026-0459.
- [ ] **R1.T2: Normalize Phase 3 evidence and record the ranged check** — covers: F2
  - [ ] **R1.T2.1:** Ensure `verification/phase-3.md` ends with one newline and record `git diff --check a1f19a6..HEAD` as passing.
- [ ] **R1.T3: Run the review verification and record Phase R1 evidence** — covers: F1, F2
  - [ ] **R1.T3.1:** Run `pnpm verify` and the ranged whitespace check.
  - [ ] **R1.T3.2:** Write `verification/phase-R1.md` with the finding-to-fix mapping and command results.

