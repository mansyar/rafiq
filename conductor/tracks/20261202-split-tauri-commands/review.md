# Review: Split Tauri Commands by Domain

- **Track:** `20261202-split-tauri-commands`
- **Type:** refactor
- **Branch:** `refactor/20261202-split-tauri-commands`
- **Range:** `2a8eb945e199bf6fd20794aa30b6e44a55b52743..530fbcc`
- **Date:** 2026-12-02
- **Verdict:** PASS WITH FINDINGS

## Summary

The split is behavior-preserving and contract-complete. All 34 Tauri commands
keep their names, registration order, argument names, argument types, return
types, and bodies. The 67 command tests moved intact, and the nine files measure
81/92/178/146/127/99/239/202/10 = 1,174 production lines. One Medium and five
Low findings concern Conductor plan/evidence accuracy, a stale workflow test
count, and two test-maintenance weaknesses. Strict mode requires all six fixed
before the PR.

## Verification

| Check | Result | Notes |
|---|---|---|
| `git diff --name-status 2a8eb94..530fbcc` | pass | Only Conductor docs, `commands.rs`, eight family modules, and `lib.rs`; no deletions, frontend, manifest, schema, or version change. |
| `git diff 2a8eb94..530fbcc -- src-tauri/src/lib.rs` | pass | Only builder rebinding and replacement of the inline handler list with `commands::register(builder)`. Plugin/setup/scheduler/tray/on-window-event order unchanged. |
| Command signature comparison | pass | 34 base / 34 current / 0 mismatches in argument names, argument types, and return types. |
| Test movement | pass | 67 family tests plus fixtures moved; no test deleted, skipped, or weakened. |
| Production-line counts | pass | 81/92/178/146/127/99/239/202/10 = 1,174; all at or below 400. |
| `pnpm verify` | pass | Reported exit 0 at `c8ffbca` and `530fbcc`: 293 Vitest, 303 Rust (173 core + 124 app + 6 integration), Biome one pre-existing warning, rustfmt/Clippy clean. |
| `pnpm build` | pass | Reported exit 0. |
| `pnpm e2e` | pass | Reported 46 Playwright tests passed. |
| Unsigned package | pass | Reported MSI/NSIS built with no updater artifacts. |
| Packaged WebView2 smoke | pass | Reported version, prayers, log, 114 surahs, reader, credits, zero console/page errors. |

## Requirements

| ID | Status | Evidence |
|---|---|---|
| FR-1 | covered | 34 entries in `commands::register()`; contract test. |
| FR-2 | covered | Eight family modules own wrappers, impls, types, and tests. |
| FR-3 | covered | `lib.rs` contains no command list; `register(builder)` is the only registration point. |
| FR-4 | covered | Diff against base confirms identical names, order, argument names/types, return types, and bodies. |
| FR-5 | covered | 67 moved tests and 303 passing Rust tests. |
| FR-6 | covered | Two permanent contract tests freeze names, order, and uniqueness. |
| FR-7 | covered | Permanent size test plus independently recomputed counts. |
| FR-8 | covered | `conductor/product.md` records 34 commands, 81-line root, eight modules, 1,174 lines, 400-line cap. |
| FR-9 | covered | `lib.rs` diff; scheduler and tray runtime untouched and imports resolve. |
| NFR-1 | covered | 46 E2E tests plus packaged smoke. |
| NFR-2 | covered | No manifest or lockfile change. |
| NFR-3 | covered | rustfmt and Clippy clean in the configured gate. |
| NFR-4 | covered | No schema, migration, or database-path change. |
| NFR-5 | covered | All baseline tests present and passing. |
| NFR-6 | partial | Build time was not separately measured; gate completed normally. |
| NFR-7 | covered | Root plus eight family modules and one registration list. |
| NFR-8 | covered | Product and tech-stack documentation accurate. |
| AC-1 | covered | Contract tests. |
| AC-2 | covered | `lib.rs` plus family modules. |
| AC-3 | covered | Nine files at or below 400 production lines; maximum 239. |
| AC-4 | covered | 300 pre-track baseline plus 2 contract tests plus 1 size test = 303. |
| AC-5 | covered | `pnpm verify` exit 0. |
| AC-6 | covered | 46 Playwright tests passed. |
| AC-7 | covered | Unsigned MSI/NSIS plus packaged smoke. |
| AC-8 | covered | `conductor/product.md` updated. |
| AC-9 | covered | Diff scope contains no frontend, dependency, schema, version, or plugin-setup changes. |

## Findings

| ID | Severity | Status | Finding |
|---|---|---|---|
| F1 | Medium | open | `plan.md` leaves P3.T2–P3.T6 unchecked while their subtasks are checked, Phase 3 is verified, and metadata records 17/17 tasks. |
| F2 | Low | open | `workflow.md:134` still states 300 Rust tests (173/121/6); current total is 303 (173/124/6). |
| F3 | Low | open | `verification/integrated.md:26` calls 302 the pre-track baseline; 300 was the baseline, 302 included the two Phase 1 contract tests, and 303 adds the size test. |
| F4 | Low | open | Phase 1 and Phase 2 evidence cite pre-rebase SHAs `1024055` and `d128ca2`; branch heads are `601a623` and `2038c41`. |
| F5 | Low | open | `commands.rs:24-26` re-exports the test-only `quran::get_daily_content_for_date_impl` solely to silence dead-code lint. |
| F6 | Low | open | The size test hard-codes nine sources and truncates at the first raw `#[cfg(test)]`; a new family module could escape the budget. |

## Overrides

None.

## Plan compliance

Three implementation phases are present and functionally complete. Plan task
state is internally inconsistent (F1) and must be corrected. The plan did not
include a review-fix phase; Phase R1 is appended by review.

## Out of scope

Behavior changes, command signature changes, schema or migration changes,
frontend changes, dependency changes, version changes, plugin setup changes,
and release publication.

## Debt

None deferred. Strict mode requires F1–F6 fixed before the PR.

## Doc sync

Pending until the review fixes are recorded.

## History

- 2026-12-02: Review round 1 returned PASS WITH FINDINGS (0 Critical, 0 High,
  1 Medium, 5 Low), completion not permitted until fixed.
- 2026-12-02: Phase R1 closed F1–F6 in code and Conductor evidence; awaiting
  round-2 re-review.
