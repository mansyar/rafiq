# Review — Release 1.4.1 - Security Baseline

- **Track:** `20261203-release-141`
- **Type:** chore
- **Branch:** `chore/20261203-release-141`
- **Range:** `2b596597f9379ab9e3dec0c7f922c8c894273925..5631a18`
- **Date:** 2026-12-03T10:29:12+11:00
- **Verdict:** PASS WITH FINDINGS

## Summary

The pre-release implementation is correct and in scope: all six shipped version values are 1.4.1, the changelog is a clean dated Security Baseline section, the lockfile changes are limited to the two application packages, and no product, schema, command, UI, or behaviour source changed. Two Low evidence-accuracy findings remain: stale pre-squash commit references in Phase 1 evidence, and the 1.4.0 compatibility proof driver existing only under the gitignored `.conductor/` directory. Strict mode requires both fixed before the PR.

Phases 3–4 are intentionally post-review/post-merge release operations (archive, PR, merge, tag, workflow, assets, installer smoke, archived evidence). Their pending state is by design and is not a defect at this stage.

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

## Overrides

None.

## Plan Compliance

Phases 1–2 verified with evidence and checkpoints. Phases 3–4 pending by the approved release plan; they execute after review and merge. Task counts match (2/4 phases, 9/18 tasks before Phase R1).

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
