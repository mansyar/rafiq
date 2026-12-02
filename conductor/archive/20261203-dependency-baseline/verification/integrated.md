# Integrated Verification — 20261203-dependency-baseline

- **Branch:** `chore/20261203-dependency-baseline`
- **Base:** `main` @ `a1f19a69c682b67d414ca6fa8d1db9bd219754d3`
- **Verified code HEAD:** `f9ee0697376f01648ee4e41762cf3c376ad4916b` (dependency, workflow, and docs changes)
- **Accepted state HEAD:** `b3e0e55462bfea00bf86e8d2d95c31c710c3fe4c` (evidence and plan/metadata only)
- **Date:** 2026-12-03

## Full gate

The configured final chain was run after Phase 3. The first parent shell was capped at
180 seconds and was terminated during the second Tauri release compile, after verify,
build, E2E, and audit had already exited 0. The remaining steps were rerun in a second
consecutive segment at `f9ee069`, with no code changes in between.

| Command | Exit | Evidence |
| --- | --- | --- |
| `pnpm verify` | 0 | `.conductor/evidence/phase-3-primary-gate.log` |
| `pnpm build` | 0 | `.conductor/evidence/phase-3-primary-gate.log` |
| `pnpm e2e` | 0 | `.conductor/evidence/phase-3-primary-gate.log` |
| `pnpm audit:ci` | 0 | `.conductor/evidence/phase-3-primary-gate.log` |
| `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | `.conductor/evidence/phase-3-primary-gate-2.log` |
| `pnpm native:smoke` | 0 | `.conductor/evidence/phase-3-primary-gate-2.log` |
| `git diff --check` | 0 | `.conductor/evidence/phase-3-primary-gate-2.log` |

Totals:

- Biome 160 files; `tsc --noEmit` clean; rustfmt and workspace Clippy `-D warnings` clean.
- Vitest 293 tests in 36 files.
- Audit self-tests 25, diff-coverage tests 21, native-smoke tests 18.
- Rust 303 tests (124 app + 6 integration + 173 `rafiq-core`), 0 failed.
- Playwright 46 tests.
- `pnpm audit:ci`: 0 Cargo advisories and 0 npm vulnerabilities, including no high,
  critical, or unknown findings.
- Unsigned packaging: MSI `Rafiq_1.4.0_x64_en-US.msi` 10,543,104 bytes; NSIS
  `Rafiq_1.4.0_x64-setup.exe` 7,875,500 bytes; no `.sig` and no updater artifacts.
- Native smoke `.conductor/evidence/native-smoke-2026-12-02T15-47-55-895Z`: `ok: true`,
  schema 2 -> 3, `Rafiq v1.4.0`, six Today rows, real Tauri IPC, prayer-log write,
  restart read-back, zero console/page errors, temp data deleted.

## Contract and version proof

- `pnpm check:versions` -> all six sources report `1.4.0`, `ok: true`.
- `cargo test -p rafiq registration_list_matches_the_command_contract` -> 1 passed,
  0 failed; `EXPECTED_COMMANDS` remains `[&str; 34]`.
- `crates/rafiq-core/src/storage/db.rs` -> `pub const SCHEMA_VERSION: i64 = 3;`.
- No product source, UI, command signature, schema, or version change is present in the
  branch diff; changes are dependency manifests/lockfiles, one CI action version, two CI
  Dependabot ignores, and documentation.

## Requirement coverage

| Requirement | Status | Evidence |
| --- | --- | --- |
| FR-1 | pass | Both download steps in `.github/workflows/ci.yml` use `actions/download-artifact@v8`; no `@v7` reference remains. |
| FR-2 | pass | `cargo tree -i rusqlite` reports 0.43.0; `cargo test --workspace` and native migration pass. |
| FR-3 | pass | `i18next 27.2.10`; 293 Vitest tests including EN/ID catalog parity and interpolation. |
| FR-4 | pass | `wait-on 9.5.1`, `jsdom 31.0.1`; Vitest, 46 Playwright tests, and native startup pass. |
| FR-5 | pass | `.github/dependabot.yml` ignores Cargo `jiff >=1.0.0` with the `adhaan 0.3.0` comment. |
| FR-6 | pass | `.github/dependabot.yml` ignores `tauri-apps/tauri-action >=1` with the 1.5.0 release-only comment. |
| FR-7 | pass | PRs #8–#14 are `CLOSED`; comments record the consolidated baseline commit or the deferral reason. |
| FR-8 | pass | `conductor/tech-stack.md` has the 2026-12-03 baseline note; `CHANGELOG.md` has an Unreleased Changed entry. |
| FR-9 | pass | Version 1.4.0, schema 3, and the 34-command contract are proven above. |
| FR-10 | pass | `pnpm audit:ci` exit 0 with zero Cargo/npm vulnerabilities. |
| NFR-1 | pass | Only the listed upgrades and their transitive updates are present. |
| NFR-2 | pass | `package.json`, `pnpm-lock.yaml`, `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, and `Cargo.lock` are consistent and verified by the gate. |
| NFR-3 | pass | No secrets, installer artifacts, or local data are tracked; `git status` is clean and `git diff --check` passes. |
| NFR-4 | pass | Dependency-only changes exercise the existing coverage/diff gates; no new uncovered production lines. |
| NFR-5 | pass | Full chain passes on Windows; workflows remain valid with existing least-privilege permissions. |
| NFR-6 | pass | Native smoke proves schema 2 -> 3, real IPC, prayer-log write, restart read-back, and clean teardown. |
| AC-1 | pass | No `download-artifact@v7` remains; both steps use v8. |
| AC-2 | pass | `cargo tree -i rusqlite` reports 0.43.0; workspace tests and native smoke pass. |
| AC-3 | pass | `i18next` 27.2.10; catalog parity/interpolation and UI tests pass. |
| AC-4 | pass | `wait-on` 9.5.1 and `jsdom` 31.0.1; tests, E2E, native startup pass. |
| AC-5 | pass | Two documented Dependabot ignore entries exist. |
| AC-6 | pass | `cargo tree -i jiff@1.1.0` prints nothing; `release.yml` still uses `tauri-action@v0`. |
| AC-7 | pass | PRs #8–#14 are closed with recorded comments; `gh pr list --state open` returns zero. |
| AC-8 | pass | Tech-stack and changelog record the baseline and deferrals. |
| AC-9 | pass | Six version sources report 1.4.0; 34-command contract test passes; schema remains 3. |
| AC-10 | pass | All configured final-gate commands exit 0. |

## Deviations

- `crates/rafiq-core/Cargo.toml` was updated from `rusqlite 0.40` to `0.43` in addition to
  the app manifest. Leaving the domain crate behind would resolve two rusqlite majors and
  keep the storage layer on the old version.
- AC-6 was clarified to “no workspace crate resolves jiff 1.x.” `Cargo.lock` already had an
  inactive optional `jiff 1.1.0` entry from `serde_with` at the base; it remains unselected.
- The parent verification was split into two shell segments because of a shell timeout, not
  a code or gate failure. The first segment fully passed verify/build/E2E/audit; the second
  passed packaging/native smoke/diff check.

## Post-review verification

- **Verified code HEAD:** `f9ee0697376f01648ee4e41762cf3c376ad4916b` (unchanged since the
  full gate; review fixes `f220cb1`, plan normalization `385de7a`, and review/metadata
  records `16c3f9b` are documentation-only).
- **Whitespace:** `git diff --check a1f19a6..HEAD` exits 0 after normalizing
  `verification/phase-3.md` and the plan ending.
- **Tests:** `pnpm verify` was rerun after the review fixes (`f220cb1`) and exited 0:
  160 Biome files, tsc clean, 293 Vitest, 25 audit tests, 21 diff-coverage tests, 18
  native-smoke tests, 303 Rust tests, rustfmt/Clippy clean. No product source, dependency,
  workflow, schema, command, or version file changed after `f9ee069`.
- **Review:** round 1 `PASS WITH FINDINGS` (0/0/0/2) → Phase R1 fixed the tech-stack advisory
  wording and the evidence/plan whitespace defects → round 2 `PASS WITH FINDINGS` (0/0/0/1,
  metadata-bookkeeping) → metadata/review corrected → round 3 `PASS` (0 findings). No
  overrides.
- **Doc sync:** `metadata.doc_sync = updated`; `conductor/tech-stack.md` and
  `CHANGELOG.md` carry the baseline, and no product/guideline document required a change.

## Result


**Pass.** The consolidated dependency baseline is complete, the Dependabot queue is closed,
and no product behavior, schema, command contract, or version changed.
