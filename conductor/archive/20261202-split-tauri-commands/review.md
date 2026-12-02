# Review: Split Tauri Commands by Domain

- **Track:** `20261202-split-tauri-commands`
- **Type:** refactor
- **Branch:** `refactor/20261202-split-tauri-commands`
- **Range:** `2a8eb945e199bf6fd20794aa30b6e44a55b52743..12bde2a`
- **Date:** 2026-12-02
- **Verdict:** PASS

## Summary

The split is behavior-preserving and contract-complete. All 34 Tauri commands
keep their names, registration order, argument names, argument types, return
types, and bodies. The 67 command tests moved intact, and the nine files measure
81/92/178/146/127/99/239/202/10 = 1,174 production lines. Round 1 raised one
Medium and five Low findings; all six were closed in Phase R1 and independently
confirmed in round 2. No findings remain.

## Verification

| Check | Result | Notes |
|---|---|---|
| `git diff --name-status 2a8eb94..12bde2a` | pass | Only Conductor docs, `commands.rs`, eight family modules, and `lib.rs`; no deletions, frontend, manifest, schema, or version change. |
| `git diff 2a8eb94..12bde2a -- src-tauri/src/lib.rs` | pass | Only builder rebinding and replacement of the inline handler list with `commands::register(builder)`. Plugin/setup/scheduler/tray/on-window-event order unchanged. |
| Command signature comparison | pass | 34 base / 34 current / 0 mismatches in argument names, argument types, and return types. |
| Test movement | pass | 67 family tests plus fixtures moved; no test deleted, skipped, or weakened. |
| Production-line counts | pass | 81/92/178/146/127/99/239/202/10 = 1,174; all at or below 400. |
| `pnpm verify` | pass | Exit 0 at `304ad1c`: 293 Vitest, 303 Rust (173 core + 124 app + 6 integration), Biome one pre-existing warning, rustfmt/Clippy clean. |
| `pnpm build` | pass | Exit 0. |
| `pnpm e2e` | pass | 46 Playwright tests passed. |
| Unsigned package | pass | MSI/NSIS built with no updater artifacts. |
| Packaged WebView2 smoke | pass | Version, prayers, log, 114 surahs, reader, credits, zero console/page errors. |
| `git diff --check` | pass | Clean across the reviewed range. |

## Requirements

| ID | Status | Evidence |
|---|---|---|
| FR-1 | covered | 34 entries in `commands::register()`; contract test. |
| FR-2 | covered | Eight family modules own wrappers, impls, types, and tests. |
| FR-3 | covered | `lib.rs` contains no command list; `register(builder)` is the only registration point. |
| FR-4 | covered | Diff against base confirms identical names, order, argument names/types, return types, and bodies. |
| FR-5 | covered | 67 moved tests and 303 passing Rust tests. |
| FR-6 | covered | Two permanent contract tests freeze names, order, and uniqueness. |
| FR-7 | covered | Permanent size test with declared-module cross-check plus independently recomputed counts. |
| FR-8 | covered | `conductor/product.md` records 34 commands, 81-line root, eight modules, 1,174 lines, 400-line cap. |
| FR-9 | covered | `lib.rs` diff; scheduler and tray runtime untouched and imports resolve. |
| NFR-1 | covered | 46 E2E tests plus packaged smoke. |
| NFR-2 | covered | No manifest or lockfile change. |
| NFR-3 | covered | rustfmt and Clippy clean in the configured gate. |
| NFR-4 | covered | No schema, migration, or database-path change. |
| NFR-5 | covered | All 300 pre-track tests still present and passing. |
| NFR-6 | covered | The full gate completed in the normal budget; the spec sets no quantitative timing threshold. |
| NFR-7 | covered | Root plus eight family modules and one registration list. |
| NFR-8 | covered | Product, tech-stack, and workflow documentation accurate. |
| AC-1 | covered | Contract tests. |
| AC-2 | covered | `lib.rs` plus family modules. |
| AC-3 | covered | Nine files at or below 400 production lines; maximum 239. |
| AC-4 | covered | 300 pre-track + 2 contract + 1 size test = 303. |
| AC-5 | covered | `pnpm verify` exit 0. |
| AC-6 | covered | 46 Playwright tests passed. |
| AC-7 | covered | Unsigned MSI/NSIS plus packaged smoke. |
| AC-8 | covered | `conductor/product.md` updated. |
| AC-9 | covered | Diff scope contains no frontend, dependency, schema, version, or plugin-setup changes. |

## Findings

| ID | Severity | Status | Finding |
|---|---|---|---|
| F1 | Medium | closed | Phase 3 parent task boxes now agree with verified status and metadata (4 phases / 23 tasks). |
| F2 | Low | closed | `workflow.md` now records 303 Rust tests (173/124/6). |
| F3 | Low | closed | Integrated baseline corrected to 300 → 302 contract → 303 size; FR-5/NFR-5/AC-4 aligned. |
| F4 | Low | closed | Phase 1/2 evidence cites branch heads `601a623`/`2038c41` and notes the pre-rebase twins. |
| F5 | Low | closed | Test-only Quran helper is `#[cfg(test)]`; root re-export removed; `NaiveDate` import gated. |
| F6 | Low | closed | Size test derives declared family modules, cross-checks sources both ways, and anchors the test boundary. |

## Overrides

None.

## Plan compliance

All four phases are verified and all 23 tasks are done. Phase R1 was appended by
review and completed.

## Out of scope

Behavior changes, command signature changes, schema or migration changes,
frontend changes, dependency changes, version changes, plugin setup changes,
and release publication.

## Debt

None.

## Doc sync

Updated: `conductor/product.md` records the final layout and metrics;
`conductor/tech-stack.md` records the command boundary; `conductor/workflow.md`
records the current gate counts; integrated evidence was corrected.

## History

- 2026-12-02: Review round 1 returned PASS WITH FINDINGS (0 Critical, 0 High,
  1 Medium, 5 Low).
- 2026-12-02: Phase R1 closed F1–F6.
- 2026-12-02: Review round 2 returned PASS with no findings; completion
  permitted.
