# Harden CI, Security Gates, and Native Smoke — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

This track makes Rafiq's CI prove the product, not only the mocked web UI. It
refreshes the dependency graph to remove high and critical advisories, adds
enforced dependency audits and Dependabot, enforces 80% coverage on changed
executable lines in both TypeScript and Rust, and adds a real Windows native
smoke that exercises Tauri IPC and a SQLite schema migration. It does not change
user-facing behavior and does not cut a 1.4.0 release.

## Problem / Motivation

Today CI proves that the Vite UI works against a mocked Tauri backend. The Rust
job produces coverage but has no threshold; the frontend job runs tests without
coverage; there is no `cargo audit`, no `pnpm audit`, and no Dependabot. The
80% new-code rule is documented but not enforced. A broken IPC handler, a bad
SQLite migration, or a dependency advisory can merge without CI noticing.

The baseline is already red:

- `pnpm audit --prod --audit-level high` reports 3 high `react-router`
  advisories; the full graph also has 2 critical dev-only advisories through
  `shadcn`.
- `cargo audit` reports 22 vulnerabilities, including critical `zip` through
  `tauri-plugin-updater` and high `quinn-proto`/`rustls`.
- A trial compatible update (`tauri 2.13`, updater `2.14.1`, `zip 9.9`,
  `quinn-proto 0.11.19`, `rustls 0.23.46`) leaves 0 high/critical Rust
  advisories and one medium (`libsqlite3-sys`).

Without this track, the CI gates cannot be enforced honestly and the next
feature release inherits an unverified native boundary and an unmanaged
dependency surface.

## Goals & Success Metrics

- **Goal:** CI blocks high/critical dependency regressions, uncovered changed
  lines, and a real Windows IPC/SQLite regression.
- **Metric:** the CI jobs fail on seeded negative controls and pass on the
  clean tree; `cargo audit` and `pnpm audit` report 0 high/critical advisories;
  changed-line coverage is at least 80%; the native smoke migrates a v2 database
  to v3 and preserves a written prayer log across restart.

## Scope

### In Scope

- Rust dependency refresh to the latest compatible Tauri 2 stack and transitive
  fixes, with full workspace tests and packaged smoke.
- Frontend dependency refresh to remove high/critical advisories while
  preserving the current UI and test behavior.
- A repository-owned Cargo audit wrapper that fails on high/critical and
  reports medium/low without failing.
- `pnpm audit --audit-level high` as a blocking CI check.
- Dependabot for npm, Cargo, and GitHub Actions.
- Diff coverage for TypeScript (Vitest lcov) and Rust (llvm-cov Cobertura),
  computed against the PR base; 80% minimum on changed executable lines.
- CI workflow hygiene: least-privilege permissions, PR concurrency
  cancellation, and job timeouts.
- A Windows native smoke job that builds the real app, seeds a v2 SQLite
  database, proves migration to v3, exercises real Tauri IPC, and proves a
  prayer-log write survives restart.
- Negative-control evidence proving the diff gate and native smoke actually
  fail when the product regresses.
- Documentation updates for commands, CI layers, security exceptions, and the
  manual tray boundary.

### Out of Scope

- Any user-facing feature, UI redesign, or product behavior change.
- SQLite schema changes beyond the test fixture used to prove the existing v2→v3
  migration.
- Tray automation in CI; tray behavior remains a documented manual exception.
- Code signing, notarization, or certificate procurement.
- Replacing or removing the existing mocked Playwright matrix.
- A global 80% coverage threshold.
- Releasing 1.4.0; foundation work rolls into the next feature release.
- Mobile, cloud, telemetry, or new runtime services.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Update the Rust workspace lockfile to current compatible Tauri/plugin and transitive versions so no high or critical Rust advisory remains, without changing command or product behavior. | must |
| FR-2 | Update frontend dependencies and overrides so no high or critical npm advisory remains in the installed graph, without changing rendered behavior. | must |
| FR-3 | Add a Cargo audit gate that fails on high/critical advisories, reports medium/low, and treats unknown severity as high. | must |
| FR-4 | Add a blocking `pnpm audit --audit-level high` CI check. | must |
| FR-5 | Add Dependabot coverage for npm, Cargo, and GitHub Actions with grouped minor/patch updates. | must |
| FR-6 | Enforce 80% coverage on changed TypeScript executable lines using Vitest lcov against the PR base. | must |
| FR-7 | Enforce 80% coverage on changed Rust executable lines using llvm-cov Cobertura against the PR base. | must |
| FR-8 | Add a Windows native smoke that builds the real app, seeds a schema-v2 database, launches the app, and proves schema v3, real IPC, Today/prayer rendering, and prayer-log persistence across restart. | must |
| FR-9 | Add least-privilege `permissions`, PR concurrency cancellation, and job timeouts to the CI workflows. | must |
| FR-10 | Provide local commands and tests for the audit and diff-coverage gates so they are reproducible outside CI. | must |
| FR-11 | Record negative-control evidence: an uncovered changed line fails the diff gate and a seeded persistence regression fails the native smoke. | must |
| FR-12 | Document the new commands, CI layers, audit policy, native-smoke boundary, and the manual tray exception. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | No product behavior change: the 34 commands, command order, schema version 3, stored UTC prayer values, and existing UI flows remain unchanged. |
| NFR-2 | The clean-tree CI path is deterministic; audits and coverage use pinned tool versions or repository scripts, not floating local installs. |
| NFR-3 | Dependency refresh must pass `pnpm verify`, `pnpm build`, `pnpm e2e`, unsigned packaging, and the packaged smoke before acceptance. |
| NFR-4 | The native smoke is Windows-only, uses the unsigned packaging config, cleans up its process tree, and leaves no app data in the repository. |
| NFR-5 | Diff coverage ignores deleted, renamed-without-content-change, test-only, and non-code files; no changed executable line is silently skipped. |
| NFR-6 | Audit/coverage failures emit actionable output and preserve diagnostic artifacts; no secret, token, or local path is committed. |
| NFR-7 | CI jobs use read-only repository permissions by default; only the release workflow keeps `contents: write`. |
| NFR-8 | The new checks stay within a reasonable PR budget: native Windows smoke under 20 minutes, audit job under 5 minutes, diff-coverage job under 5 minutes. |
| NFR-9 | No new runtime dependency is added; audit and coverage tooling is dev/CI-only. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | On the refreshed lockfile, the Cargo audit wrapper exits 0 with 0 high/critical; a fixture with a high advisory exits non-zero. | FR-1, FR-3 |
| AC-2 | `pnpm audit --audit-level high` exits 0 on the refreshed graph; a fixture or known advisory at high exits non-zero. | FR-2, FR-4 |
| AC-3 | Dependabot config parses and declares npm, cargo, and github-actions ecosystems. | FR-5 |
| AC-4 | An uncovered changed TypeScript line blocks the diff gate; a covered changed line passes. | FR-6 |
| AC-5 | An uncovered changed Rust line blocks the diff gate; a covered changed line passes. | FR-7 |
| AC-6 | The native smoke migrates a seeded v2 database to v3, resolves a stored city, renders prayer times through real IPC, writes a log entry, restarts, and reads the entry back. | FR-8 |
| AC-7 | A seeded persistence regression makes the native smoke fail; removing the regression restores a pass. | FR-8, FR-11 |
| AC-8 | CI workflows parse, use read-only permissions, cancel superseded PR runs, and define timeouts. | FR-9 |
| AC-9 | `pnpm verify`, `pnpm build`, `pnpm e2e`, unsigned packaging, and the packaged WebView2 smoke pass after the dependency refresh. | NFR-1, NFR-3 |
| AC-10 | The diff gate and native smoke are runnable locally with documented commands and have unit tests for their parsers/decision logic. | FR-10 |
| AC-11 | README/workflow/tech-stack/changelog describe the new gates and the manual tray exception; no stale “mock-only CI” claim remains. | FR-12 |
| AC-12 | The track does not bump the app version or cut 1.4.0; package and Tauri stay 1.3.0. | Scope |

## Edge Cases

- No changed executable lines: diff coverage passes with an explicit “no
  coverage-relevant changes” message.
- Renamed files with no content change: ignored; renamed files with changed
  lines: evaluated under the new path.
- Non-code changes (Markdown, JSON, workflows): ignored by diff coverage.
- New files with zero executed lines: fail unless the file is non-executable or
  explicitly excluded by type.
- Cargo audit JSON with an advisory missing severity: treat as high.
- Audit registry unavailable: fail the job rather than silently pass.
- Native app fails to start within the timeout: retry once, then fail with
  WebView2 logs and a screenshot.
- Seeded v2 database is corrupted: fail with a diagnostic, do not “repair” it.
- App data directory collision: use a fresh temporary directory per run.
- Windows runner leaves the app or WebView2 process alive: kill only the
  launched process tree and fail if cleanup cannot be confirmed.
- Dependency upgrade changes a public Tauri API: fix the adapter, do not weaken
  the contract tests.

## Dependencies

- **Tracks:** none; `20261202-split-tauri-commands`, `20261202-release-hygiene`,
  and `20261202-release-130` are complete.
- **External:** GitHub Actions hosted runners (Ubuntu, Windows, macOS), RustSec
  advisory database, npm registry, crates.io, WebView2 on Windows. No
  credentials or signing keys.

## Open Questions & Assumptions

- **Assumption:** A compatible `cargo update` to Tauri 2.13/updater 2.14.1 and
  current transitive versions is API-compatible; if not, the smallest adapter
  change is allowed and must be recorded.
- **Assumption:** The existing v2→v3 migration can be exercised with a seeded
  SQLite fixture derived from the v1.2.0 schema; no production migration code
  changes are needed.
- **Assumption:** Tray automation is not reliable on hosted Windows runners and
  remains manual per `workflow.md`.
- **Assumption:** High/critical npm advisories that exist only in dev tooling
  still block the gate unless the user explicitly approves a documented
  exception; the refresh is expected to remove them via updates or overrides.
- **Question:** none blocking.

## References

- `conductor/product.md` 1.4.0 item 5 (CI hardening)
- `conductor/workflow.md` verification strategy and quality gates
- `.github/workflows/ci.yml`, `.github/workflows/e2e.yml`,
  `.github/workflows/release.yml`
- Local audit baselines: `pnpm audit` (45 high, 2 critical), `cargo audit`
  (22 vulnerabilities, 1 critical `zip`, 3 high)
- `e2e/README.md`, `playwright.config.ts`, `scripts/tauri-unsigned.json`
