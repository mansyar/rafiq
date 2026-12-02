# Review - CI Hardening

- **Track:** `20261202-ci-hardening`
- **Type:** chore
- **Branch:** `chore/20261202-ci-hardening`
- **Range:** `a3eb47d634f905edbe0a5e5ea519f96844142677..e13ea21`
- **Date:** 2026-12-02T20:15:00+11:00
- **Verdict:** PASS WITH FINDINGS

## Summary

Round 2 confirms that the round-1 High finding is closed and that F2-F5 are
closed as scoped. The Rust changed-line parser no longer swallows production
code after a test-only attribute, the native smoke retries once with retained
logs, console errors fail validation, and medium-only npm reports no longer
trip the severity counter.

Strict mode still blocks completion on one Medium fail-open and three Low
documentation/harness gaps. That fail-open is closed in Phase R2, and the
remaining items are documentation or retry-harness fidelity.

## Verification

Reviewer was read-only. Independent primary reruns at code head `a2e2a44`:

| Check | Result |
| --- | --- |
| `pnpm verify` | pass - 293 Vitest, 303 Rust, audit 23/23, diff-coverage 21/21, native-smoke 16/16 |
| `pnpm test:ci` | pass |
| `pnpm build` | pass |
| `pnpm e2e` | pass - 46 |
| `pnpm audit:ci` | pass - one medium `libsqlite3-sys` advisory, npm 0 |
| `pnpm tauri build --config scripts/tauri-unsigned.json` | pass |
| `pnpm native:smoke` | pass - attempt 1, v2 to v3, real IPC, restart read-back, console 0, page errors 0 |
| `git diff --check` | pass |

The reviewer could not execute `git ls-remote` to confirm the new
`actions/download-artifact@v7` tag; the other action majors predate this branch
and the repository CI is expected to prove the tag on the PR.

## Requirements

| Requirement | Status |
| --- | --- |
| FR-1, FR-2, FR-3 | covered |
| FR-4 | partial - R2-F1 |
| FR-5, FR-6, FR-7 | covered |
| FR-8 | covered, with R2-F3/R2-F4 harness gaps |
| FR-9, FR-10, FR-11 | covered |
| FR-12 | partial - R2-F2 |
| NFR-1 through NFR-9 | covered |
| AC-1, AC-3, AC-4, AC-5, AC-7, AC-8, AC-9, AC-10, AC-12 | covered |
| AC-2 | partial - R2-F1 |
| AC-6 | covered, with R2-F3/R2-F4 harness gaps |
| AC-11 | partial - R2-F2 |

## Findings

### R2-F1 - Medium - fail-open on a positive metadata-only total

`scripts/audit-pnpm.mjs:167-172` treats any non-empty metadata record as a
recognised report, and `metadataGapCount` skips `total`. A truncated report such
as `{ metadata: { vulnerabilities: { total: 5 } } }` therefore passes. Phase R2
must reject positive metadata counters when no advisory map is present, while
keeping zero counts and parsed medium-only reports passing.

### R2-F2 - Low - native-smoke diagnostics are inaccurate

`e2e/README.md:68-70` describes IPC as a pre-CDP failure and promises a failure
screenshot after attach; IPC runs after attach and the harness captures no
failure screenshot. Restart log names are also omitted.

### R2-F3 - Low - initial-load console errors are missed

`scripts/native-smoke.mjs:546-548` attaches the console listener after
`connectToApp` has already waited for `domcontentloaded`, so startup console
errors can escape the assertion.

### R2-F4 - Low - retry does not re-prove the v2 seed

The retry reuses the same data directory. If the first attempt migrated the
seed before failing, the second attempt starts at v3 and the migration
assertion is not re-proven for the retry path.

### Closed in round 2

- F1 High - Rust changed-line parser no longer swallows production lines;
  focused probes report `db.rs:100` and `quran.rs:50` as production.
- F2 Medium - unrecognised audit reports throw.
- F3 Medium - native startup retries once with retained logs.
- F4 Low - console errors fail validation and E2E wording was corrected.
- F5 Low - npm `total` no longer blocks a parsed medium-only report.

## Overrides

None.

## Plan compliance

5/5 original phases and 22/22 original tasks were verified before review. Phase
R1 added six tasks; Phase R2 adds five for the round-2 findings. No product,
schema, command, UI, version, or dependency change is in scope.

## Out of scope

Tray automation, signing, mobile, a 1.4.0 release, global coverage thresholds,
and changes to product behavior remain excluded.

## Debt

None recorded.

## Doc sync

Updated in Phase 5; Phase R2 corrects the remaining E2E native-smoke wording.

## History

- Round 1 - BLOCK - 0 Critical, 1 High, 2 Medium, 2 Low - Phase R1.
- Round 2 - PASS WITH FINDINGS - 0 Critical, 0 High, 1 Medium, 3 Low - Phase R2.
