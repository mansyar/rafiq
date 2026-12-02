# Phase R1: Review Fixes

- **Phase:** R1
- **Track:** `20261202-split-tauri-commands`
- **Base:** `530fbcc`
- **Date:** 2026-12-02
- **Status:** verified

## Goal

Close all six round-1 review findings without changing command behavior,
registration order, command signatures, schema, frontend, dependencies, or
plugin setup.

## Findings and closure

| ID | Severity | Fix | Evidence |
|---|---|---|---|
| F1 | Medium | Checked the five Phase 3 parent tasks (P3.T2–P3.T6) now that their subtasks, phase status, and metadata all record completion. | `plan.md` Phase 3 |
| F2 | Low | Updated `conductor/workflow.md` from 300 Rust tests (173/121/6) to 303 (173/124/6). | `conductor/workflow.md` gate paragraph |
| F3 | Low | Corrected the integrated baseline: 300 pre-track → 302 after two Phase 1 contract tests → 303 after the module-size test. Aligned FR-5, NFR-5, AC-4, and deviations. | `verification/integrated.md` |
| F4 | Low | Replaced pre-rebase SHAs with branch heads `601a623` and `2038c41`, noting the identical pre-rebase twins. | `verification/phase-1.md`, `phase-2.md` |
| F5 | Low | Marked `get_daily_content_for_date_impl` as `#[cfg(test)]` and removed its root re-export. Moved the now-test-only `chrono::NaiveDate` import under the same gate. | `src-tauri/src/commands/quran.rs`, `src-tauri/src/commands.rs` |
| F6 | Low | The budget test now derives declared family modules from the production `mod` declarations and asserts they match the budget sources in both directions. The test boundary now only stops at a `#[cfg(test)]` attribute followed by a module, so an earlier test-only item cannot truncate a count. | `src-tauri/src/commands.rs` `size_tests` |

## Behavior preservation

- Command names, registration order, argument names, argument types, return
  types, and bodies are unchanged. The two contract tests still pass.
- No frontend, dependency, manifest, lockfile, schema, migration, version, or
  plugin-setup change.
- The only production-code change is removing the test-only re-export and the
  test-only import gate; no runtime path changes.

## Verification

Command: `pnpm verify`

Result: exit 0.

| Check | Result |
|---|---|
| `pnpm check:versions` | Six version values at 1.3.0 |
| Biome | 154 files checked; one pre-existing warning at `e2e/recitation.spec.ts:285` |
| `tsc --noEmit` | Clean |
| Vitest | 36 files / 293 tests passed |
| `cargo fmt --all --check` | Clean |
| Workspace Clippy `-D warnings` | Clean |
| `cargo test --workspace` | 303 passed / 0 failed: 173 `rafiq-core` + 124 app unit + 6 integration |
| Module budget test | Passes with the new module-list cross-check |
| `git diff --check` | Clean |

Log: `.conductor/evidence/phase-R1-verify.log`

## Deviations

- The first verification attempt failed rustfmt formatting in the new test, and
  the second failed on the now-unused production `NaiveDate` import. Both were
  fixed; the final run is clean.
- The cross-check was folded into the existing module-size test rather than
  adding a tenth test, so the expected total remains 303.

## Files changed

- `src-tauri/src/commands.rs`
- `src-tauri/src/commands/quran.rs`
- `conductor/workflow.md`
- `conductor/tracks/20261202-split-tauri-commands/plan.md`
- `conductor/tracks/20261202-split-tauri-commands/metadata.json`
- `conductor/tracks/20261202-split-tauri-commands/verification/phase-1.md`
- `conductor/tracks/20261202-split-tauri-commands/verification/phase-2.md`
- `conductor/tracks/20261202-split-tauri-commands/verification/integrated.md`
- `conductor/tracks/20261202-split-tauri-commands/verification/phase-R1.md`

## Primary verification

The Conductor primary reran the exact phase gate `pnpm verify` at the Phase R1
code head and it exited 0 with the counts above. `git diff --check` passed. The
working tree contained only the files listed here plus the review artifact.
