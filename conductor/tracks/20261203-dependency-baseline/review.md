# Review: Triage the Dependabot Queue and Pin the Dependency Baseline

- **Track:** `20261203-dependency-baseline`
- **Type:** `chore`
- **Branch:** `chore/20261203-dependency-baseline`
- **Range:** `a1f19a69c682b67d414ca6fa8d1db9bd219754d3..0a1aeec307bd6e8317f56b4934e5c570ba01f7d1`
- **Date:** `2026-12-03T03:07:22+11:00`
- **Verdict:** `PASS WITH FINDINGS`

## Summary

The consolidated dependency baseline is complete and matches the spec: five safe upgrades,
two documented deferrals, seven closed Dependabot PRs, and no product, schema, command, or
version change. The reviewer found no Critical, High, or Medium defect. Two Low findings
remain: the durable tech-stack note still implies the medium `libsqlite3-sys` advisory is
current, and the new Phase 3 evidence file has an extra blank line at EOF that the ranged
whitespace check exposes. Both are mechanical and are fixed in Phase R1.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `pnpm verify` | pass | 293 Vitest, 303 Rust, 25 audit, 21 diff-coverage, 18 native-smoke; `.conductor/evidence/phase-3-primary-gate.log` |
| coverage | `pnpm test:ci` | pass | 293 tests, 21/21 parser tests; global 56.12% statements / 58.65% lines; no changed `src/**` lines |
| lint | `pnpm check:ui` / `pnpm check:rust` | pass | Biome 160 files, tsc clean, rustfmt and Clippy `-D warnings` clean |
| typecheck | `tsc --noEmit` | pass | included in `pnpm verify` |
| build | `pnpm build` | pass | `.conductor/evidence/phase-3-primary-gate.log` |
| e2e | `pnpm e2e` | pass | 46 tests |
| audit | `pnpm audit:ci` | pass | 0 Cargo and 0 npm findings |
| packaging | `pnpm tauri build --config scripts/tauri-unsigned.json` | pass | MSI 10,543,104 B; NSIS 7,875,500 B; no signatures/updater artifacts |
| native | `pnpm native:smoke` | pass | schema 2->3, IPC, prayer log, restart read-back, clean teardown |
| whitespace | `git diff --check a1f19a6..0a1aeec` | fail | `verification/phase-3.md:123: new blank line at EOF` |

Reviewer-requested checks:

- `cargo tree --locked -i rusqlite` -> single `rusqlite v0.43.0`, used by `rafiq` and
  `rafiq-core`.
- `cargo tree --locked -i jiff@1.1.0` -> `warning: nothing to print` (inactive entry).
- `pnpm list i18next wait-on jsdom --depth 0` -> `27.2.10`, `9.5.1`, `31.0.1`.
- `pnpm install --frozen-lockfile --ignore-scripts` -> exit 0, lockfile unchanged.

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T2 | `ci.yml:128,133` use `download-artifact@v8`; no `@v7` | covered |
| FR-2 | P1.T4 | single `rusqlite 0.43.0`; workspace tests and native smoke | covered |
| FR-3 | P1.T3 | `i18next 27.2.10`; catalog parity/interpolation and UI tests | covered |
| FR-4 | P1.T3 | `wait-on 9.5.1`, `jsdom 31.0.1`; tests, E2E, native startup | covered |
| FR-5 | P2.T1 | `dependabot.yml` ignores `jiff >=1.0.0` with blocker comment | covered |
| FR-6 | P2.T2 | `dependabot.yml` ignores `tauri-apps/tauri-action >=1`; release stays v0 | covered |
| FR-7 | P3.T3 | PRs #8-#14 closed with baseline/deferral comments | covered |
| FR-8 | P3.T2 | tech-stack note and changelog entry | covered |
| FR-9 | P1.T5, P3.T4 | 1.4.0 x6, 34 commands, schema 3, no source changes | covered |
| FR-10 | P3.T1 | `audit:ci` zero findings | covered |
| NFR-1 | P1.T3, P1.T4 | only listed upgrades and transitives | covered |
| NFR-2 | P1.T3.2, P1.T4.2 | frozen install and lockfile consistency | covered |
| NFR-3 | P3.T4 | clean tree; no secrets/installers/data | covered |
| NFR-4 | P1.T5, P3.T1 | no changed `src/**` lines; diff-coverage tests | covered |
| NFR-5 | P1.T2, P2.T3, P3.T1 | workflows valid; full Windows chain | covered |
| NFR-6 | P3.T1 | native smoke migration/read-back/teardown | covered |
| AC-1 | P1.T2 | no `download-artifact@v7`; both steps v8 | covered |
| AC-2 | P1.T4 | `rusqlite 0.43.0`; tests and native smoke | covered |
| AC-3 | P1.T3 | i18next 27; parity/interpolation tests | covered |
| AC-4 | P1.T3 | wait-on/jsdom versions; tests/E2E/native | covered |
| AC-5 | P2.T1, P2.T2 | both documented ignores | covered |
| AC-6 | P2.T1, P2.T2 | inactive jiff 1.1.0; `tauri-action@v0` | covered |
| AC-7 | P3.T3 | PRs #8-#14 closed; zero open | covered |
| AC-8 | P3.T2 | tech-stack and changelog entries | covered |
| AC-9 | P3.T4 | six versions, 34 commands, schema 3 | covered |
| AC-10 | P3.T1 | full final gate exit 0 | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- none

### Low

- **F1 — Tech-stack note still implies the medium advisory remains**
  - **File:** `conductor/tech-stack.md:151-155`
  - **What:** The 2026-12-02 note says the medium `libsqlite3-sys`
    RUSTSEC-2026-0459 advisory is the remaining Rust advisory, but this track bumps
    `libsqlite3-sys` 0.38.2 -> 0.40.0 and `audit:ci` now reports zero Cargo advisories.
  - **Why:** The durable stack record misstates the current security posture.
  - **Fix:** Mark the old statement as historical and record that the bump cleared the
    advisory.
  - **Requirement:** AC-8
  - **Test gap:** none.

- **F2 — Phase 3 evidence has an extra blank line at EOF**
  - **File:** `conductor/tracks/20261203-dependency-baseline/verification/phase-3.md:123`
  - **What:** The committed file ends with an extra blank line; the un-ranged
    `git diff --check` could not see it on a clean tree.
  - **Why:** The track's whitespace proof was overstated.
  - **Fix:** Normalize the file to one trailing newline and record the ranged
    `git diff --check a1f19a6..HEAD` in the evidence.
  - **Requirement:** none
  - **Test gap:** add the ranged whitespace command to the evidence.

## Overrides

- none

## Plan compliance

All three planned phases are `verified`; 13/13 top-level tasks are checked. The final diff
stays within the planned Touches plus the reported `crates/rafiq-core/Cargo.toml` deviation
and Conductor evidence. No task was silently dropped.

## Out of scope

- Executing the deferred `jiff 1.x` and `tauri-action v1` upgrades.
- Release publication or OS signing.

## Debt

- none; both Low findings are fixed in Phase R1 under strict mode.

## Doc sync

`pending` — Phase R1 updates the tech-stack note and Phase 3 evidence; post-review sync
then records the final state.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 0 | 2 | 0 |
