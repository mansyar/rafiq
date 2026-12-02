# Review — CI Hardening

- **Track:** `20261202-ci-hardening`
- **Type:** chore
- **Branch:** `chore/20261202-ci-hardening`
- **Range:** `a3eb47d634f905edbe0a5e5ea519f96844142677..6069ea7b6ab3362db21347a251d07b12213b03bf`
- **Date:** 2026-12-02T20:05:00+11:00
- **Verdict:** BLOCK

## Summary

The five phases, gate scripts, CI jobs, native smoke, documentation, and
integrated evidence are present, and the configured gate is green. The review
blocks on one High finding: the new Rust changed-line parser treats any
`#[cfg(test)]` attribute as the start of a test module and searches forward for
the next `mod`, silently excluding production lines in files that contain a
test-only `use` or helper function. Four additional robustness/documentation
findings must also be fixed under strict mode.

## Verification

Reviewer was read-only. Primary checks supplied:

| Check | Result |
| --- | --- |
| `pnpm verify` | pass — 293 Vitest, 303 Rust, audit 20/20, diff-coverage 19/19, native-smoke 13/13 |
| `pnpm test:ci` | pass |
| `pnpm build` | pass |
| `pnpm e2e` | pass — 46 |
| `pnpm audit:ci` | pass — one medium `libsqlite3-sys` advisory |
| `pnpm tauri build --config scripts/tauri-unsigned.json` | pass |
| `pnpm native:smoke` | pass — v2→v3, IPC, restart read-back |
| `git diff --check` | pass |

Confirmed independently by the reviewer:

- Native seed is verbatim schema v2 and asserts no `recitation` table before launch.
- The worktree/untracked union is a local convenience; CI sees a clean checkout.
- The documented tray exclusion is an acceptable manual boundary.
- CI upload/download artifact paths align and action majors are consistent.
- `scripts/audit-pnpm.mjs` executes a real audit and blocks high/critical/unknown.

## Requirements

| Requirement | Status | Evidence |
| --- | --- | --- |
| FR-1, FR-2 | covered | `verification/phase-1.md` |
| FR-3, FR-4 | covered (F2/F5 robustness) | `audit-*`, `verification/phase-2.md` |
| FR-5 | covered | `.github/dependabot.yml` |
| FR-6 | covered | `diff-coverage` tests |
| FR-7 | partial — F1 | `verification/phase-3.md` |
| FR-8 | covered (F3 edge case) | `verification/phase-4.md` |
| FR-9 | covered | workflows |
| FR-10 | covered | `package.json`, README |
| FR-11 | covered | phases 2–4 negative controls |
| FR-12 | covered | docs |
| NFR-1..NFR-4 | covered | phases 1–5 |
| NFR-5 | partial — F1 | `verification/phase-5.md` |
| NFR-6..NFR-9 | covered | phases 2–5 |
| AC-1..AC-4 | covered | phases 1–3 |
| AC-5 | partial — F1 | `verification/phase-3.md` |
| AC-6..AC-10 | covered | phases 2–4 |
| AC-11 | partial — F4 | docs |
| AC-12 | covered | `verification/phase-5.md` |

## Findings

### F1 — High — Rust parser silently excludes production lines

`scripts/diff-coverage.mjs:322-333`

`rustTestLines` treats every `#[cfg(test)]` attribute as a module marker and
searches forward for the next `mod`. In `crates/rafiq-core/src/storage/db.rs`
the test-only `fn env_guard` at line 67 makes lines through `mod tests` at line
138 test-only, including `init_db`, `run_migrations`, and `schema_version`.
Likewise `src-tauri/src/commands/quran.rs:4` excludes live command impls through
the tests module at line 132. Confirmed: production line 100 is classified as
test-only.

Fix: after the attribute, skip only whitespace, blank lines, doc comments, and
further attributes; enter module mode only when the next item is
`mod <ident> {`. Otherwise exclude only that attributed item. Add a regression
test with `#[cfg(test)] use`, a live function, and a later `mod tests`.

### F2 — Medium — Empty audit report passes

`scripts/audit-pnpm.mjs:124-166`

`evaluatePnpmAudit({})` returns `ok: true`, so a valid-but-unrecognised report
greens the gate. Require one recognised shape (`advisories`, `vulnerabilities`,
or a metadata vulnerability record) and throw otherwise. Test `{}` fails and a
recognised empty report passes.

### F3 — Medium — Native smoke has no startup retry

`scripts/native-smoke.mjs:446-449`, `waitForCdp` at 223-245

The spec requires retry-once when the app fails to start within the timeout,
then failure with WebView2 logs and a screenshot. Extract launch+connect, kill
and relaunch once on failure, and record both attempts. Note that a screenshot
is only possible after CDP attaches; keep `app.log` in every case.

### F4 — Low — E2E README overstates native assertions

`e2e/README.md:65-67`

The README claims console errors fail the smoke and failures surface a
screenshot. `validateSmokeResult` asserts only uncaught page errors, and
pre-CDP failures cannot screenshot. Either assert console errors and test it, or
reword the documentation. Preferred: assert console errors and update the
screenshot wording.

### F5 — Low — npm v7 metadata `total` blocks medium-only reports

`scripts/audit-pnpm.mjs:111-118`

`metadata.vulnerabilities.total` normalises to `unknown` and becomes blocking,
so a medium-only report fails. Skip non-severity keys such as `total` and add a
medium-only npm v7 fixture test.

## Overrides

None.

## Plan Compliance

All 5 planned phases and 22 tasks are implemented and verified. Review-fix
Phase R1 has been appended for F1–F5; completion is not permitted until it is
verified and re-reviewed.

## Out of Scope

No product behavior, schema, command, UI, signing, mobile, or 1.4.0 release
changes were found. No new runtime dependency was added.

## Debt

None recorded beyond the review findings.

## Doc Sync

Documentation changes already landed in Phase 5. F4 requires one E2E README
correction (or code assertion) during Phase R1; post-review sync will confirm
no other drift.

## History

| Round | Verdict | Findings |
| --- | --- | --- |
| 1 | BLOCK | 0 Critical, 1 High, 2 Medium, 2 Low |
