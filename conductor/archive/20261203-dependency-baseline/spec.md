# Triage the Dependabot Queue and Pin the Dependency Baseline - Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Consolidate the open Dependabot upgrades into one reviewed dependency baseline so the project starts the 1.5.0 feature work from a clean, audited, reproducible dependency set. Adopt the safe CI, runtime, and test-tool upgrades; explicitly defer the two upgrades that cannot be validated safely now; close the superseded PRs; and document the resulting baseline.

## Problem / Motivation

Seven Dependabot PRs are open. Six report green checks, but green CI does not prove every upgrade is safe. `tauri-action@v1` changes release-only asset naming and input names that CI never exercises, and `jiff@1.0` no longer compiles because the app uses `jiff::Zoned` while `adhaan 0.3.0` still requires `jiff 0.2`. Merging the remaining PRs one by one causes repeated lockfile conflicts and produces no single verified baseline. Leaving the queue untouched lets major upgrades age and obscures the dependency state before 1.5.0.

## Goals & Success Metrics

- **Goal:** One consolidated commit set that adopts the safe upgrades, records the two deliberate deferrals, and leaves `main` on a verified dependency baseline.
- **Metric:** Zero high/critical advisories; full verification chain green; all seven open Dependabot PRs resolved or explicitly deferred with a recorded reason.

## Scope

### In Scope

- `actions/download-artifact` v7 -> v8 in CI.
- `rusqlite` 0.40.2 -> 0.43.0.
- `i18next` 26.7.2 -> 27.2.10.
- `wait-on` 8.0.5 -> 9.5.1.
- `jsdom` 30.1.3 -> 31.0.1.
- Dependabot ignore rules for the deferred `jiff` and `tauri-action` majors, with comments explaining when to revisit them.
- Closing superseded Dependabot PRs with links to the consolidated baseline.
- Baseline documentation in `conductor/tech-stack.md` and an Unreleased changelog entry.
- Full verification including unsigned packaging and the native migration/IPC smoke.

### Out of Scope

- Upgrading `tauri-action` to v1. Deferred to the 1.5.0 release track because its breaking changes only surface during a real tagged release.
- Upgrading `jiff` to 1.0. Deferred until `adhaan` supports jiff 1 or a dedicated adapter is designed.
- Application version bump, new features, schema changes, command-contract changes, UI changes, and release publication.
- Replacing Dependabot groups or changing the weekly schedule.
- OS code signing.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | CI workflows use `actions/download-artifact@v8`; no workflow still references v7. | must |
| FR-2 | The workspace resolves `rusqlite` 0.43.x and the storage layer, migrations, and native smoke pass unchanged. | must |
| FR-3 | The frontend resolves `i18next` 27.x; EN/ID catalog parity, interpolation, and the existing UI flows pass without missing-key or plural regressions. | must |
| FR-4 | The frontend resolves `wait-on` 9.5.x and `jsdom` 31.x; Vitest, Playwright, and native-E2E startup still work. | must |
| FR-5 | `.github/dependabot.yml` ignores the `jiff` major with a comment naming `adhaan 0.3.0` as the blocker. | must |
| FR-6 | `.github/dependabot.yml` ignores the `tauri-apps/tauri-action` major until the 1.5.0 release track, with a comment naming the release-only breaking changes. | must |
| FR-7 | Superseded Dependabot PRs #8, #9, #10, #11, #12, #13, and #14 are closed with a comment linking the consolidated commit/PR or the deferral reason. | should |
| FR-8 | `conductor/tech-stack.md` records the resulting versions and the two deferrals; `CHANGELOG.md` gains an Unreleased Changed entry. | must |
| FR-9 | Product behavior, schema version 3, the 34-command contract, and app version 1.4.0 are unchanged. | must |
| FR-10 | `pnpm audit:ci` reports zero high/critical/unknown findings and at most the existing medium `libsqlite3-sys` advisory. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | No new runtime dependency is introduced beyond the listed upgrades. |
| NFR-2 | `package.json`, `pnpm-lock.yaml`, `src-tauri/Cargo.toml`, and `Cargo.lock` remain mutually consistent and reproducible from a clean install. |
| NFR-3 | No secrets, credentials, generated installers, or local data are committed. |
| NFR-4 | All changed lines remain covered by the existing changed-line coverage gate or add targeted tests where behavior could regress. |
| NFR-5 | The full verification chain passes on Windows, and the CI workflows remain valid YAML with least-privilege permissions. |
| NFR-6 | The native smoke proves schema 2 -> 3 migration, real IPC, prayer-log write, restart read-back, and clean teardown after the upgrade. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `rg "download-artifact@v7" .github/workflows` returns no matches and both download steps use v8. | FR-1 |
| AC-2 | `cargo tree -i rusqlite` reports 0.43.x; `cargo test --workspace` and the native smoke pass. | FR-2 |
| AC-3 | `pnpm list i18next` reports 27.x; `pnpm test` passes all catalog and UI tests; a targeted EN/ID smoke shows no missing keys. | FR-3 |
| AC-4 | `pnpm list wait-on jsdom` reports 9.5.x and 31.x; `pnpm test`, `pnpm e2e`, and native startup pass. | FR-4 |
| AC-5 | `.github/dependabot.yml` contains documented ignore entries for `jiff` major and `tauri-apps/tauri-action` major. | FR-5, FR-6 |
| AC-6 | No workspace crate resolves `jiff 1.x`; `Cargo.lock` may retain an inactive optional entry, which `cargo tree -i jiff@1.1.0` must show as unselected. `.github/workflows/release.yml` still uses `tauri-action@v0`. | FR-5, FR-6 |
| AC-7 | PRs #8-#14 are closed with a recorded baseline or deferral reason. | FR-7 |
| AC-8 | `conductor/tech-stack.md` and `CHANGELOG.md` describe the new baseline and deferrals. | FR-8 |
| AC-9 | `pnpm check:versions` reports 1.4.0 for all six sources; the command-contract test still reports exactly 34 commands; schema version remains 3. | FR-9 |
| AC-10 | `pnpm audit:ci`, `pnpm verify`, `pnpm build`, `pnpm e2e`, unsigned packaging, and `pnpm native:smoke` all exit 0. | FR-10, NFR-5, NFR-6 |

## Edge Cases

- An upgraded package changes transitive types or engine requirements; the gate fails and the upgrade is corrected or explicitly deferred.
- A Dependabot PR is already closed or superseded; closure records the actual state without failing the track.
- The native smoke needs a fresh build after the Rust upgrade; stale bundles must not be reused as evidence.
- Dependabot may reopen an ignored major; the ignore rule must be syntactically valid and scoped to the major only.
- CI action v8 requires a hosted-runner version; GitHub-hosted runners satisfy it, but self-hosted users are not covered.
- `i18next` 27 may alter plural or fallback behavior even though the current catalog has no plural keys; locale tests and E2E must still pass.

## Dependencies

- **Tracks:** none. RM-5 is independent; RM-16 depends on it.
- **External:** GitHub-hosted Actions runners for `download-artifact@v8`; `adhaan 0.3.0` remains the jiff 0.2 consumer until upstream support exists.

## Open Questions & Assumptions

- **Assumption:** `i18next` 27 is compatible with `react-i18next` 17.1.13 and the current catalog; the full test suite and EN/ID parity checks will prove it.
- **Assumption:** `rusqlite` 0.43 preserves the bundled SQLite API used by the storage layer; the migration and native smoke will prove it.
- **Assumption:** The 1.5.0 release track will remove the temporary `tauri-action` major ignore and validate v1 with a real tag.
- **Assumption:** Closing the seven Dependabot PRs after the consolidated baseline is acceptable; the work is preserved in Git history and the baseline commit.
- **Question:** None blocking implementation.

## References

- Open Dependabot PRs: #8, #9, #10, #11, #12, #13, #14.
- `.github/dependabot.yml`
- `.github/workflows/ci.yml`
- `package.json`, `pnpm-lock.yaml`, `src-tauri/Cargo.toml`, `Cargo.lock`
- `conductor/roadmap.md` RM-5, RM-16
- jiff failure: `cannot find type Zoned in crate jiff`; `adhaan 0.3.0` depends on `jiff 0.2.46`
- tauri-action v1 release notes: renamed inputs, versioned `.app.tar.gz` names, GitHub download URLs in `latest.json`
