# Review - CI Hardening

- **Track:** `20261202-ci-hardening`
- **Type:** chore
- **Branch:** `chore/20261202-ci-hardening`
- **Range:** `a3eb47d634f905edbe0a5e5ea519f96844142677..0a9d1ee`
- **Date:** 2026-12-02T21:05:00+11:00
- **Verdict:** PASS

## Summary

Round 3 closes the final review-fix delta. All nine findings raised across the
three rounds are resolved with matching code, tests, or documentation. The
round-1 High defect in the Rust changed-line parser was fixed and proven with
real probes; the npm audit wrapper now fails closed on unrecognised or positive
metadata-only reports; the native smoke attaches error collectors before the
observed load, retries once with retained logs, and restores the schema-v2 seed
before a first-phase retry. No product behaviour, command, schema, UI, version,
or runtime dependency changed.

The reviewer verdict is `PASS` with `completion_permitted: true` and no
overrides.

## Verification

The reviewer was read-only. Primary evidence at code head `db618eb` and accepted
state `0a9d1ee`:

| Check | Result |
| --- | --- |
| `pnpm verify` | pass - 293 Vitest, 303 Rust (124 app + 6 integration + 173 core), audit 25/25, diff-coverage 21/21, native-smoke 18/18 |
| `pnpm audit:ci` | pass - Cargo one medium `libsqlite3-sys` (`RUSTSEC-2026-0459`), npm 0 |
| `pnpm test:ci` | pass - 293 Vitest with coverage, 21/21 parser tests |
| `pnpm native:smoke` | pass - real app, seed schema 2 to 3, first attempt seed 2, restart seed 3, console 0, page errors 0, cleanup true |
| Focused Node suites | pass - 33/33 (audit 15, native-smoke 18) |
| `git diff --check` | pass |
| Version and contract | pass - `1.3.0` x6, schema 3, 34 commands |

The reviewer could not confirm the hosted `actions/download-artifact@v7` tag
because outbound Git access was unavailable in its session; this is verified by
the PR CI run rather than treated as a code finding.

## Requirements

| ID | Status | Evidence |
| --- | --- | --- |
| FR-1 | covered | Rust refresh to 0 high/critical; `pnpm audit:ci` |
| FR-2 | covered | npm refresh to 0 advisories; `pnpm audit:ci` |
| FR-3 | covered | Cargo severity wrapper and negative controls |
| FR-4 | covered | pnpm severity wrapper, fail-closed tests |
| FR-5 | covered | Dependabot npm/Cargo/Actions groups |
| FR-6 | covered | lcov and Cobertura parsers, parser tests |
| FR-7 | covered | 80% changed-line gate for TypeScript and Rust |
| FR-8 | covered | Windows native IPC, migration, and persistence smoke |
| FR-9 | covered | read-only permissions, PR concurrency, timeouts |
| FR-10 | covered | `test:ci`, `audit:ci`, `native:smoke` commands |
| FR-11 | covered | recorded TS, Rust, audit, and native negative controls |
| FR-12 | covered | README, workflow, tech-stack, E2E docs, changelog |
| NFR-1 | covered | 34-command contract, schema 3, version 1.3.0 preserved |
| NFR-2 | covered | pinned audit and coverage tooling |
| NFR-3 | covered | full gate, packaged build, native smoke |
| NFR-4 | covered | temp data isolation, retry seed restore, cleanup assertions |
| NFR-5 | covered | coverage parsers tested against real and synthetic reports |
| NFR-6 | covered | severity policy and metadata-only fail-closed tests |
| NFR-7 | covered | workflow `contents: read` |
| NFR-8 | covered | explicit job timeouts |
| NFR-9 | covered | no new runtime dependency |
| AC-1 | covered | Cargo high/unknown negative control |
| AC-2 | covered | pnpm high and metadata-only negative controls |
| AC-3 | covered | Dependabot configuration parsed |
| AC-4 | covered | uncovered changed TypeScript line fails at 0.0% |
| AC-5 | covered | uncovered changed Rust lines fail at 0.0% |
| AC-6 | covered | real WebView2 launch, IPC, rendering, write, restart |
| AC-7 | covered | suppressed insert fails native smoke |
| AC-8 | covered | workflow hygiene assertions |
| AC-9 | covered | full final gate and packaged smoke |
| AC-10 | covered | local diff-coverage commands and tests |
| AC-11 | covered | documentation matches implementation |
| AC-12 | covered | version 1.3.0 and schema 3 unchanged |

## Findings

### Resolved

| ID | Severity | Round | Resolution |
| --- | --- | --- | --- |
| F1 | High | 1 | Rust `#[cfg(test)]` parser now excludes only the attributed item; real `db.rs` and `quran.rs` probes classify production lines correctly |
| F2 | Medium | 1 | `evaluatePnpmAudit({})` throws; recognised report shapes only |
| F3 | Medium | 1 | Native startup retries once on a fresh port with retained logs |
| F4 | Low | 1 | E2E README corrected; console errors fail smoke validation |
| F5 | Low | 1 | Medium-only npm v7 report passes; metadata counters no longer block |
| R2-F1 | Medium | 2 | Positive metadata-only totals throw; zero-only and parsed medium-only reports still pass |
| R2-F2 | Low | 2 | E2E README separates pre-attach and post-attach failures and removes the failure-screenshot promise |
| R2-F3 | Low | 2 | Collectors attach before the observed load; reload replay with de-duplication |
| R2-F4 | Low | 2 | Post-seed v2 backup restored before first-phase retry; restart retries keep v3 |

Open findings: none.

## Overrides

None.

## Plan compliance

- Phases verified: 7/7 (Phases 1-5, R1, R2).
- Tasks complete: 33/33.
- Every phase has evidence under `verification/`.
- The R1 and R2 phases were appended by review rather than planned.

## Out of scope

Confirmed absent from the diff: product behaviour, UI, Tauri command contract,
schema, migrations, app version, signing, mobile, and the 1.4.0 release.

## Debt

None raised. Hosted action-tag confirmation and the replay-based initial-load
error limitation are CI/runtime verification notes, not deferred code debt.

## Doc sync

`updated` - README, `conductor/workflow.md`, `conductor/tech-stack.md`,
`e2e/README.md`, and `CHANGELOG.md` were reconciled in Phase 5 and R1/R2.

## History

| Round | Date | Verdict | Findings |
| --- | --- | --- | --- |
| 1 | 2026-12-02 | BLOCK | 1 High, 2 Medium, 2 Low |
| 2 | 2026-12-02 | PASS WITH FINDINGS | 1 Medium, 3 Low |
| 3 | 2026-12-02 | PASS | none |
