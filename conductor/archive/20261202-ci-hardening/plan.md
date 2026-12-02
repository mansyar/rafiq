# Implementation Plan: Harden CI, Security Gates, and Native Smoke

## Phase 1: Dependency Security Refresh

### Goal

Refresh the Rust and frontend dependency graphs to remove all high and critical
advisories while preserving the 34-command contract, schema version 3, and all
user-visible behavior.

### Depends on

None.

### Covers

FR-1, FR-2, NFR-1, NFR-3, AC-1 (audit result), AC-2, AC-9, AC-12.

### Touches

- `Cargo.lock`
- `package.json`
- `pnpm-lock.yaml`
- `src-tauri/Cargo.toml` (only if a compatible upgrade requires it)
- `vite.config.ts` (only if a Vite upgrade requires it)
- Minimal adapter files under `src/` or `src-tauri/src/` only if an upgrade
  changes a public API
- `conductor/tracks/20261202-ci-hardening/verification/phase-1.md`

### Verification

- `pnpm verify`
- `pnpm build`
- `pnpm e2e`
- `pnpm tauri build --config scripts/tauri-unsigned.json`
- Record `cargo audit --json` and `pnpm audit --json` before/after summaries.
- Record a packaged WebView2 smoke pass (`Rafiq v1.3.0`, Today, five prayer
  rows, Quran reader, Settings credits, zero console/page errors).

### Status

`verified`

### Tasks

- [x] **P1.T1: Capture the dependency baseline and upgrade the Rust workspace lockfile** — covers: FR-1
  Run `cargo update`, confirm Tauri/updater/zip/quinn/rustls versions, and
  record the before/after `cargo audit` high/critical counts.
- [x] **P1.T2: Refresh frontend dependencies and overrides** — covers: FR-2
  Update patch/minor versions and resolve `react-router` and dev-only critical
  advisories without changing rendered behavior.
- [x] **P1.T3: Resolve compile, test, and API fallout from the upgrades** — covers: FR-1, FR-2, NFR-1
  Keep changes minimal, preserve the command contract and schema, and record
  any adapter change with its reason.
- [x] **P1.T4: Prove the refreshed graph with the full gate and packaged smoke** — covers: NFR-3, AC-9, AC-12
  Run the full gate, packaging, and WebView2 smoke; verify 1.3.0 did not change
  and high/critical counts are zero.

## Phase 2: Audit Gates, Dependabot, and Workflow Hygiene

### Goal

Make dependency and workflow regressions fail CI: Cargo and npm audit severity
gates, Dependabot coverage, least-privilege permissions, PR concurrency, and
job timeouts.

### Depends on

Phase 1.

### Covers

FR-3, FR-4, FR-5, FR-9, NFR-2, NFR-6, NFR-7, AC-1, AC-2, AC-3, AC-8.

### Touches

- `scripts/audit-cargo.mjs`
- `scripts/audit-pnpm.mjs`
- `scripts/audit-cargo.test.mjs`
- `scripts/audit-pnpm.test.mjs`
- `package.json`
- `.github/dependabot.yml`
- `.github/workflows/ci.yml`
- `.github/workflows/e2e.yml`
- `conductor/tracks/20261202-ci-hardening/verification/phase-2.md`

### Verification

- `pnpm verify`
- `pnpm test:audit`
- `pnpm audit:ci`
- Parse both workflows with PyYAML and assert permissions, concurrency, and
  timeouts are present.
- Negative fixture tests prove high severity fails and unknown severity fails
  closed.

### Status

`verified`

### Tasks

- [x] **P2.T1: Implement and test the Cargo audit severity gate** — covers: FR-3, AC-1
  Parse `cargo audit --json`, fail high/critical and unknown severity, report
  medium/low, and keep output actionable.
- [x] **P2.T2: Implement and test the npm audit severity gate** — covers: FR-4, AC-2
  Wrap `pnpm audit --json`, fail high/critical across the installed graph, and
  report lower severities.
- [x] **P2.T3: Add Dependabot for npm, Cargo, and Actions** — covers: FR-5, AC-3
  Weekly grouped minor/patch updates with separate security updates.
- [x] **P2.T4: Harden CI and E2E workflow permissions, concurrency, and timeouts** — covers: FR-9, NFR-7, AC-8
  Read-only defaults, cancel superseded PR runs, explicit job timeouts, and a
  blocking audit job. Leave release `contents: write` unchanged.
- [x] **P2.T5: Verify the clean path and seeded high-severity failures** — covers: FR-3, FR-4, NFR-2, NFR-6, AC-1, AC-2
  Run `pnpm audit:ci`, the Node tests, and document both pass and failure
  evidence.

## Phase 3: Changed-Line Coverage Gates

### Goal

Enforce 80% coverage on changed executable lines in both TypeScript and Rust,
using Vitest lcov and llvm-cov Cobertura against the PR base.

### Depends on

Phase 2.

### Covers

FR-6, FR-7, FR-10, NFR-5, AC-4, AC-5, AC-10.

### Touches

- `scripts/diff-coverage.mjs`
- `scripts/diff-coverage.test.mjs`
- `package.json`
- `vite.config.ts`
- `.github/workflows/ci.yml`
- `conductor/tracks/20261202-ci-hardening/verification/phase-3.md`

### Verification

- `pnpm verify`
- `pnpm test:ci`
- Fixture tests cover lcov, Cobertura, added lines, renames, deletions,
  no-change diffs, and uncovered changed lines.
- Record a local negative control where an uncovered changed line fails and a
  covered change passes.

### Status

`verified`

### Tasks

- [x] **P3.T1: Implement the diff and coverage parsers with tests** — covers: FR-6, FR-7, NFR-5, AC-10
  Parse lcov and Cobertura, map changed added lines from Git hunks, ignore
  deletions/tests/non-code, and compute per-language changed-line coverage.
- [x] **P3.T2: Add the local `coverage:diff` command** — covers: FR-10, AC-10
  Accept an explicit base ref and fail with a concise file/line report below
  80%.
- [x] **P3.T3: Emit lcov and Cobertura artifacts in CI** — covers: FR-6, FR-7
  Run Vitest coverage once and keep the existing Rust llvm-cov Cobertura; upload
  both with the correct retention.
- [x] **P3.T4: Add the changed-line coverage job** — covers: FR-6, FR-7, AC-4, AC-5, AC-8
  Checkout with history, download both reports, compare against the PR base,
  and fail the job below threshold or on missing reports.
- [x] **P3.T5: Prove both negative controls** — covers: FR-6, FR-7, AC-4, AC-5
  Record an uncovered TypeScript change and an uncovered Rust change each
  failing, then remove them.

## Phase 4: Windows Native IPC and Migration Smoke

### Goal

Prove the real Windows app: seed a schema-v2 SQLite database, launch the built
app, migrate to v3, exercise real Tauri IPC, render Today/prayer times, and
persist a prayer-log entry across restart.

### Depends on

Phase 3.

### Covers

FR-8, FR-11, NFR-4, NFR-8, AC-6, AC-7.

### Touches

- `scripts/native-smoke.mjs`
- `scripts/native-smoke.test.mjs`
- `scripts/fixtures/schema-v2.sql`
- `scripts/seed-v2-db.mjs`
- `package.json`
- `.github/workflows/ci.yml`
- `conductor/tracks/20261202-ci-hardening/verification/phase-4.md`

### Verification

- `pnpm verify`
- `pnpm test:native-smoke`
- `pnpm native:smoke`
- The smoke proves schema 3, real IPC, Today/prayer rows, a written log entry,
  restart, and read-back; it cleans up its process tree and temp app data.
- Record a seeded persistence regression that fails the smoke, then revert it.

### Status

`verified`

### Tasks

- [x] **P4.T1: Build the schema-v2 fixture and seeding helper** — covers: FR-8, NFR-1
  Derive the v2 schema from tag `v1.2.0`, seed onboarding, location, and a
  known baseline row set.
- [x] **P4.T2: Implement the native smoke harness** — covers: FR-8, NFR-4, AC-6
  Build with `scripts/tauri-unsigned.json --no-bundle`, launch with a temp
  `TAURI_E2E_APP_DATA_DIR` and CDP, assert migration and real IPC/UI.
- [x] **P4.T3: Prove prayer-log persistence across restart** — covers: FR-8, AC-6
  Write through the real command/UI, stop the app, relaunch against the same
  data dir, read the entry back, and assert schema remains 3.
- [x] **P4.T4: Add the Windows native CI job** — covers: FR-8, NFR-8, AC-8
  Run on `windows-latest` with a 30-minute timeout, upload logs/screenshots,
  and keep the tray boundary manual.
- [x] **P4.T5: Prove the seeded persistence regression fails** — covers: FR-11, AC-7
  Temporarily suppress the persisted write, confirm failure, restore, and
  record both runs without committing the regression.

## Phase 5: Documentation and Final Proof

### Goal

Document the new commands and CI layers, record all negative controls, confirm
no version bump, and run the complete final gate.

### Depends on

Phase 4.

### Covers

FR-12, NFR-3, NFR-8, AC-9, AC-11, AC-12.

### Touches

- `README.md`
- `conductor/workflow.md`
- `conductor/tech-stack.md`
- `CHANGELOG.md`
- `e2e/README.md`
- `conductor/tracks/20261202-ci-hardening/verification/phase-5.md`

### Verification

- `pnpm verify`
- `pnpm build`
- `pnpm e2e`
- `pnpm audit:ci`
- `pnpm tauri build --config scripts/tauri-unsigned.json`
- `pnpm native:smoke`
- `git diff --check`
- Version proof prints `1.3.0 1.3.0`; no 1.4.0 release metadata.

### Status

`verified`

### Tasks

- [x] **P5.T1: Document commands, CI layers, and the audit policy** — covers: FR-12, AC-11
  Add `test:ci`, `audit:ci`, `coverage:diff`, and `native:smoke`; explain the
  manual tray exception and the dev-only advisory policy.
- [x] **P5.T2: Update tech stack, workflow, E2E notes, and changelog** — covers: FR-12, AC-11
  Remove mock-only claims, record the native Windows coverage, and add an
  Unreleased entry with no version bump.
- [x] **P5.T3: Record final negative-control and gate evidence** — covers: FR-11, NFR-3, AC-9, AC-12
  Attach diff-gate and persistence failure evidence, then run the full final
  gate and confirm 1.3.0 remains the shipped version.

## Phase R1: Review Fixes

### Goal

Close the round-1 review findings so the changed-line gate and audit gate fail
closed without silently skipping production code or misclassifying severity,
and the native smoke meets its documented startup contract.

### Depends on

Phase 5

### Covers

F1, F2, F3, F4, F5; FR-4, FR-7, FR-8, FR-12, NFR-5, AC-5, AC-11

### Touches

- `scripts/diff-coverage.mjs`
- `scripts/diff-coverage.test.mjs`
- `scripts/audit-pnpm.mjs`
- `scripts/audit-pnpm.test.mjs`
- `scripts/native-smoke.mjs`
- `scripts/native-smoke.test.mjs`
- `e2e/README.md`
- `conductor/tracks/20261202-ci-hardening/verification/phase-R1.md`

### Verification

- `pnpm verify`
- `pnpm audit:ci`
- `pnpm test:ci`
- `pnpm native:smoke`
- `git diff --check`

### Status

`verified`

### Tasks

- [x] **R1.T1: Restrict test-module detection to `#[cfg(test)] mod`** - covers: F1, FR-7, NFR-5, AC-5
  Skip trivia and attributes, require an immediately following `mod ... {`, and
  otherwise exclude only the attributed item. Add a regression test with a
  test-only `use`, live production function, and a later tests module.
- [x] **R1.T2: Fail closed on unrecognised pnpm audit reports** - covers: F2, FR-4
  Require a recognised advisories/vulnerabilities/metadata shape; test `{}`
  fails and a recognised empty report passes.
- [x] **R1.T3: Retry native startup once before failing** - covers: F3, FR-8
  Kill and relaunch with a fresh port after a CDP startup failure, record both
  attempts, retain app logs, and document the post-CDP screenshot limitation.
- [x] **R1.T4: Assert native console errors and align E2E docs** - covers: F4, AC-11
  Add the console-error assertion with a validation test and correct the
  screenshot wording.
- [x] **R1.T5: Ignore npm `total` metadata and add regression test** - covers: F5, FR-4
  Cross-check only severity keys so a medium-only report is non-blocking, and
  add the npm v7 fixture.
- [x] **R1.T6: Run the gate and record Phase R1 evidence** - covers: F1-F5, AC-12
  Run the full phase gate, re-prove the F1 production-line case, and record the
  commands, exits, and files changed.

## Notes

- Review-fix phases are appended by the review workflow, not planned here.
- The local phase gate is `pnpm verify`; phases that change packaging or CI
  additionally run build, E2E, audits, and native smoke.
- `scripts/**` is exercised by the Node test runner, not by the app coverage
  reports; diff coverage applies to `src/**` and Rust workspace code.

## Phase R2: Final Review Fixes

### Goal

Close the round-2 fail-open in the pnpm audit metadata handling and the three
documentation/harness gaps, then re-review.

### Depends on

Phase R1

### Covers

R2-F1, R2-F2, R2-F3, R2-F4; FR-4, FR-8, FR-12, AC-2, AC-6, AC-11

### Touches

- `scripts/audit-pnpm.mjs`
- `scripts/audit-pnpm.test.mjs`
- `scripts/native-smoke.mjs`
- `scripts/native-smoke.test.mjs`
- `e2e/README.md`
- `conductor/tracks/20261202-ci-hardening/verification/phase-R2.md`

### Verification

- `pnpm verify`
- `pnpm audit:ci`
- `pnpm test:ci`
- `pnpm native:smoke`
- `git diff --check`

### Status

`in_progress`

### Tasks

- [x] **R2.T1: Fail closed on positive metadata-only audit totals** - covers: R2-F1, FR-4, AC-2
  When no advisory map is present, reject any positive metadata counter,
  including `total`; keep zero counts and parsed medium-only reports passing.
- [x] **R2.T2: Correct E2E native-smoke diagnostics** - covers: R2-F2, FR-12, AC-11
  Distinguish pre-attach startup/migration failures from post-attach IPC
  failures, remove the failure-screenshot promise, and list restart logs.
- [x] **R2.T3: Capture initial-load console errors** - covers: R2-F3, FR-8, AC-6
  Attach collectors before the first observed load (reload after attach when
  needed), add a harness test, and keep console/page-error assertions accurate.
- [x] **R2.T4: Restore the v2 seed before a retry** - covers: R2-F4, FR-8
  Re-seed or restore the v2 database before a second launch and prove the retry
  path starts at schema 2.
- [x] **R2.T5: Run the gate and record Phase R2 evidence** - covers: R2-F1-R2-F4
  Run the full phase gate, record the commands and results, and keep no product,
  schema, command, UI, version, or dependency changes.
