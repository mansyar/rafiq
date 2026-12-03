# Review — Release 1.4.1 - Security Baseline

- **Track:** `20261203-release-141`
- **Type:** chore
- **Branch:** `chore/20261203-release-141`
- **Range:** `2b596597f9379ab9e3dec0c7f922c8c894273925..b91f35b`
- **Date:** 2026-12-03T11:06:00+11:00
- **Verdict:** PASS

## Summary

The pre-release implementation is correct and in scope: all six shipped version values are 1.4.1, the changelog is a clean dated Security Baseline section, the lockfile changes are limited to the two application packages, and no product, schema, command, UI, or behaviour source changed. Round 1's two Low evidence/reproducibility findings (F1, F2), round 2's fail-open driver/whitespace findings (F3, F4), and round 3's metadata progress defect (F5) are all closed. Final confirmation at `b91f35b` found no remaining findings: metadata reports 4/6 verified phases and 16/25 tasks with Phases 3-4 pending, matching the plan and review, and no code changed after the verified F3/F4 fix.

Phases 3-4 are intentionally post-review/post-merge release operations (archive, PR, merge, tag, workflow, assets, installer smoke, archived evidence). Their pending state is by design and is not a defect at this stage.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| versions | `pnpm check:versions` | pass | all six values 1.4.1, `ok:true`. |
| gate | `pnpm verify` | pass | 161 Biome files, tsc clean, 293 Vitest, 25 audit, 21 diff-coverage, 18 native-smoke self-tests, 303 Rust (173 core + 124 app + 6 integration), rustfmt/Clippy clean. |
| build | `pnpm build` | pass | production bundle. |
| e2e | `pnpm e2e` | pass | 46 Playwright tests. |
| audit | `pnpm audit:ci` | pass | zero Cargo and npm vulnerabilities. |
| packaging | unsigned Tauri build | pass | MSI 10,547,200 bytes; NSIS 7,872,610 bytes. |
| native | `pnpm native:smoke` | pass | schema 2→3, real IPC, six rows, restart read-back, zero errors. |
| compatibility | copied 1.4.0 data under 1.4.1 | pass | schema 3 before/after, 4 prayer/11 settings rows unchanged. |
| whitespace | `git diff --check` | pass | clean. |

## Requirements

| ID | Status | Evidence |
| --- | --- | --- |
| FR-1 | covered | six version sources 1.4.1. |
| FR-2 | covered | dated `[1.4.1]` changelog section. |
| FR-3 | covered | dependency summary and deferrals, no stale 1.4.0 wording. |
| FR-4 | covered | release-notes extraction boundary reproduced. |
| FR-5 | covered | full pre-release gate. |
| FR-6 | pending Phase 3 | archive and release PR. |
| FR-7 | pending Phase 4 | tag `v1.4.1` guard and workflow. |
| FR-8 | pending Phase 4 | release assets and signatures. |
| FR-9 | partial | unsigned local binaries proven; signed release artifacts pending Phase 4. |
| FR-10 | pending Phase 4 | published installer smoke. |
| FR-11 | covered | schema 3 unchanged; 1.4.0 data opened without migration. |
| FR-12 | pending Phase 4 | archived release evidence. |
| NFR-1 | covered | no warnings beyond the pre-existing warning surface. |
| NFR-2 | partial | F1/F2 reduce reproducibility. |
| NFR-3 | covered | no secrets introduced. |
| NFR-4 | covered | changelog claims match shipped changes. |
| NFR-5 | covered | no product/schema/command/UI change. |
| NFR-6 | partial | rollback section is produced with `pr.md` in Phase 3. |
| NFR-7 | partial | ordering is planned and executed in Phases 3–4. |
| AC-1 | covered | six values 1.4.1. |
| AC-2 | covered | changelog proof. |
| AC-3 | partial | extraction proven; tag guard runs in Phase 4. |
| AC-4 | covered | full gate. |
| AC-5 | pending Phase 3/merge | registry, archive, merge commit. |
| AC-6 | pending Phase 4 | three-OS workflow. |
| AC-7 | pending Phase 4 | asset/signature inventory. |
| AC-8 | pending Phase 4 | published installer. |
| AC-9 | covered | schema compatibility run. |
| AC-10 | pending Phase 4 | post-release evidence. |

## Findings

### F1 — Low — stale pre-squash commit references

- **File:** `conductor/tracks/20261203-release-141/verification/phase-1.md`
- **What:** Phase 1 evidence named pre-squash commits and called one of them the head; the shipped checkpoint is `480e552`, and the work commits are not reachable from `git log --all`.
- **Why:** A fresh clone cannot follow the release audit trail; this repeats the prior release track's evidence defect.
- **Fix:** Cite `56f4af7..480e552`, state that the work commits were folded into `480e552`, and describe the seventh file as the evidence file rather than claiming all seven are implementation files.
- **Requirement:** NFR-2.

### F2 — Low — compatibility driver only under `.conductor/`

- **File:** `conductor/tracks/20261203-release-141/verification/phase-2.md`
- **What:** The only executable 1.4.0 compatibility proof lived in `.conductor/evidence/schema-compat-141.mjs`, which is gitignored.
- **Why:** AC-9's proof cannot be rerun from the release PR after cloning or cleaning local evidence.
- **Fix:** Add a tracked `scripts/schema-compat.mjs` plus a `pnpm native:compat` script, run it, and reference the tracked command in Phase 2 evidence.
- **Requirement:** NFR-2 / AC-9.
- **Status:** closed in `9c140a7`; residual assertion gap recorded as F3.

### F3 - Medium - compatibility driver can pass without proving the app started

- **File:** `scripts/schema-compat.mjs`
- **What:** The driver launches the executable detached, waits a fixed 8 s, and computes `ok` only from before/after database metadata plus the executable file's `ProductVersion`. A crash, missing WebView2 runtime, or cold start longer than the wait leaves the database unchanged and still exits 0.
- **Why:** The tracked gate cannot distinguish "the 1.4.1 app opened the 1.4.0 data" from "the binary never ran", so it can certify a broken executable.
- **Fix:** Require a startup side effect before killing the process and fail when it is absent: assert the child is still running and the isolated WebView2 profile directory was created, with a bounded poll; add a negative control that forces no startup evidence and must exit non-zero.
- **Requirement:** AC-9 / NFR-2.

### F4 - Low - branch whitespace gate fails in plan.md

- **File:** `conductor/tracks/20261203-release-141/plan.md`
- **What:** The plan ends with a blank line at EOF, so `git diff --check 2b59659..HEAD` exits 1. Phase R1 recorded `git diff --check` without a range, which only sees the worktree and cannot detect the committed defect.
- **Why:** The branch-level whitespace gate is red and Phase R1 evidence overstates the gate.
- **Fix:** Normalize `plan.md` to one trailing newline and record the ranged whitespace check in the R2 gate.
- **Status:** closed in `1ea3ea2`; ranged check exits 0.

### F5 - Medium - metadata reported false 100% completion

- **File:** `conductor/tracks/20261203-release-141/metadata.json`
- **What:** Progress was set to 6/6 phases and 25/25 tasks while Phase 3 (4 tasks) and Phase 4 (5 tasks) remain pending. Only Phases 1, 2, R1, and R2 are verified, totaling 16 of 25 top-level tasks.
- **Why:** Status, archive, and PR tooling read this field; claiming 100% while release operations are pending misrepresents the track.
- **Fix:** Set `phases_verified: 4` and `tasks_done: 16`, keeping totals 6/25 and status `in_progress` through Phase 4.
- **Status:** closed in `b91f35b`; final confirmation PASS.

## Overrides

None.

## Plan Compliance

Phases 1-2, Phase R1, and Phase R2 are verified with evidence and checkpoints. Phases 3-4 remain pending by the approved release plan; they execute after review and merge. Counts are 6 total phases / 4 verified and 25 tasks / 16 done before the F5 bookkeeping correction.

## Out of Scope

Dependabot upgrades, OS code signing/notarization, new features, schema/command/UI changes, and 1.5.0 work.

## Debt

None at review time.

## Doc Sync

Pending; set after fixes.

## History

| Round | Verdict | Counts | Fixed |
| --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 Critical / 0 High / 0 Medium / 2 Low | 0 |
| 2 | PASS WITH FINDINGS | 0 Critical / 0 High / 1 Medium / 1 Low | 2 (F1, F2 closed; F3, F4 open) |
| 3 | PASS WITH FINDINGS | 0 Critical / 0 High / 1 Medium / 0 Low | 2 (F3, F4 closed; F5 open) |
| 4 | PASS | 0 Critical / 0 High / 0 Medium / 0 Low | 1 (F5 closed; final confirmation) |
