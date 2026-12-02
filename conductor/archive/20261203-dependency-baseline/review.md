# Review: Triage the Dependabot Queue and Pin the Dependency Baseline

- **Track:** `20261203-dependency-baseline`
- **Type:** `chore`
- **Branch:** `chore/20261203-dependency-baseline`
- **Range:** `a1f19a69c682b67d414ca6fa8d1db9bd219754d3..267d34ab4dd524756878768fb96832a5562a8357`
- **Date:** `2026-12-03T03:26:00+11:00`
- **Verdict:** `PASS`

## Summary

Round 2 confirms the consolidated dependency baseline and closes both round-1 Low findings:
the durable tech-stack note now records the medium `libsqlite3-sys` advisory as historical
and cleared, and the Phase 3 evidence/plan endings no longer fail the full-range whitespace
check. The fix delta is documentation-only. One new Low bookkeeping finding remains: the
track metadata still records `BLOCK` while this review records `PASS WITH FINDINGS` with
zero blocking findings; it is corrected with this record. No Critical, High, or Medium
defect was found at any round. Round 3 confirms the corrected metadata and review record:
all findings are closed, completion is permitted, and the verdict is `PASS`.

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
| whitespace | `git diff --check a1f19a6..267d34a` | pass | clean after Phase R1 normalization; round-1 `phase-3.md:123` finding closed |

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

- **F1 - Tech-stack note still implies the medium advisory remains** — **closed**
  - **File:** `conductor/tech-stack.md:151-155`
  - **What:** The 2026-12-02 note said the medium `libsqlite3-sys`
    RUSTSEC-2026-0459 advisory was the remaining Rust advisory, but this track bumped
    `libsqlite3-sys` 0.38.2 -> 0.40.0 and `audit:ci` now reports zero Cargo advisories.
  - **Fix applied:** The old statement is marked historical and the 2026-12-03 note records
    that the bump cleared the advisory (`f220cb1`; verified at `267d34a`).
  - **Requirement:** AC-8
  - **Test gap:** none.

- **F2 - Phase 3 evidence has an extra blank line at EOF** — **closed**
  - **File:** `conductor/tracks/20261203-dependency-baseline/verification/phase-3.md:123`
  - **What:** The committed file ended with an extra blank line; the un-ranged
    `git diff --check` could not see it on a clean tree.
  - **Fix applied:** The evidence and `plan.md` were normalized to one trailing newline, and
    the evidence records `git diff --check a1f19a6..HEAD` (`f220cb1`, `385de7a`). The ranged
    check exits 0 at `267d34a`.
  - **Requirement:** none
  - **Test gap:** none; the ranged command is now recorded.

- **F3 - Metadata verdict contradicted this review** — **fixed with this record**
  - **File:** `conductor/tracks/20261203-dependency-baseline/metadata.json:22`
  - **What:** `review_verdict` was `BLOCK` and `review_rounds` was 1 while this file recorded
    `PASS WITH FINDINGS` with zero blocking findings.
  - **Why:** Status readers would misreport a completed review as blocked.
  - **Fix applied:** `review_verdict` is set to the recorded verdict and `review_rounds` to
    the round count, together with this updated review artifact.
  - **Requirement:** none
  - **Test gap:** none.

## Overrides

- none

## Plan compliance

All four phases (three planned plus Phase R1) are `verified`; 16/16 top-level tasks are
checked. The final diff stays within the planned Touches plus the reported
`crates/rafiq-core/Cargo.toml` deviation and Conductor evidence. No task was silently
dropped.

## Out of scope

- Executing the deferred `jiff 1.x` and `tauri-action v1` upgrades.
- Release publication or OS signing.

## Debt

- none; all three Low findings are closed by document/metadata corrections.

## Doc sync

`updated` - the tech-stack note, Phase 3 evidence, Phase R1 evidence, plan, and this review
record are synchronized; no product or guideline document required a change.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 0 | 2 | 0 |
| 2 | PASS WITH FINDINGS | 0 | 0 | 0 | 1 | 2 |
| 3 | PASS | 0 | 0 | 0 | 0 | 1 |

Round 2 closes F1 and F2 and records F3 (metadata bookkeeping); F3 was corrected with the
round-2 record. Round 3 confirms `metadata.json` and this artifact agree, all findings are
closed, and completion is permitted. Requirements remain covered and no code changed in any
fix or confirmation delta.
