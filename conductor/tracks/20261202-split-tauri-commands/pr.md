# refactor: Split Tauri commands into domain modules

## Summary

Splits the 2,156-line `src-tauri/src/commands.rs` monolith into a small root and
eight domain modules while preserving the complete 34-command IPC contract. This
is a behavior-preserving refactor: command names, registration order, argument
names and types, return types, and bodies are unchanged.

The command root now owns shared state, module declarations, the single
`register()` function, and root-level contract/budget tests. Every family owns
its wrappers, `_impl` functions, constants, types, and colocated tests.

## Track

- **Track:** `20261202-split-tauri-commands`
- **Type:** refactor
- **Spec:** `conductor/archive/20261202-split-tauri-commands/spec.md`
- **Plan:** `conductor/archive/20261202-split-tauri-commands/plan.md`
- **Review:** `conductor/archive/20261202-split-tauri-commands/review.md`

## What happened

| Phase | Outcome |
| --- | --- |
| Command contract and registration skeleton | Added the permanent 34-command contract tests and moved the only `generate_handler!` list into `commands::register()`. |
| Read and content families | Extracted settings, location, prayer, quran, and hijri modules with their tests. |
| Stateful families and finalization | Extracted log, recitation, and tray; reduced the root to 81 production lines; added the module budget test; corrected product metrics. |
| Review fixes | Reconciled plan state, corrected evidence counts and SHAs, made the test-only Quran helper `#[cfg(test)]`, and made the budget test derive and cross-check declared modules. |

## Requirements

- 34 commands keep their exact names, order, argument names/types, return types, and behavior.
- Eight domain modules: settings, location, prayer, quran, hijri, log, recitation, tray.
- One `commands::register()` registration point wired from `lib.rs`.
- Tests colocated per module; no baseline test removed or weakened.
- 400-production-line cap per file, excluding `#[cfg(test)]`.
- Product documentation records the real command count and layout.
- No schema, frontend, dependency, migration, or product-behavior changes.

## Verification

| Layer | Command | Result |
| --- | --- | --- |
| Phase/static/unit | `pnpm verify` | 0 — 293 Vitest, 303 Rust (173 core + 124 app + 6 integration), rustfmt/Clippy clean |
| Build | `pnpm build` | 0 |
| E2E | `pnpm e2e` | 0 — 46 Playwright tests |
| Coverage | `pnpm exec vitest run --coverage` | 0 — 77.52% statements, 73.17% branches, 70.60% functions, 78.70% lines |
| Package | `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 — unsigned MSI and NSIS, no updater artifacts |
| Whitespace | `git diff --check` | 0 |
| Packaged smoke | WebView2 CDP | version, five prayer rows, log, 114 surahs, Quran reader, credits, zero console/page errors |

Command parity was also checked independently against the base commit: 34
commands in both trees and 0 signature mismatches.

## Review

- **Verdict:** PASS
- **Rounds:** 2
- **Findings:** 0 Critical, 0 High, 1 Medium, 5 Low in round 1; all six fixed and independently confirmed closed in round 2.
- **Overrides:** none.

## Deviations and risks

- `commands::register()` is specialized to `tauri::Wry` because `trigger_test_prayer` and `set_tray_labels` take `AppHandle<Wry>`. Making it generic would require changing tray runtime code outside the track scope.
- Root `Location` remains re-exported because its test-only constructors otherwise trip Clippy `dead-code` under `-D warnings`. The Quran test helper was moved under `#[cfg(test)]` and is no longer re-exported.
- The module-budget test derives the family module list from the root and cross-checks it against the budget sources, so a future module must be added to both.
- No runtime behavior change and no data migration; rollback is a normal revert.

## Follow-ups

- `ci-hardening` remains the next 1.4.0 track.
- No deferred review findings.

## Rollback

Revert the merge commit. The refactor changes no schema, persisted data, commands, or user-visible behavior.
