# Phase 1 Verification — Post-Restore Scheduler/Tray Sync, IPC Tests, and Changelog

- **Track:** `20261206-backup-restore-sync`
- **Phase:** 1
- **Date:** 2026-12-06
- **Branch:** `fix/20261206-backup-restore-sync`
- **Base commit:** `be40694629e410062638a609ea8a0104e29e8e78`
- **Head commit:** `95d76392e48d873c2d7e2216b4951ae120f96498`
- **Result:** verified (phase scope)

## Commands

| Layer | Command | Exit | Summary |
|-------|---------|------|---------|
| Test-first proof | `cargo test -p rafiq --lib commands::backup::tests::restore_backup_with_sync_runs_hook_after_locks_are_released -- --exact --nocapture` (with `on_sync()` temporarily disabled in the seam) | 1 | Failed as intended: `assertion left == right failed: on_sync must run exactly once on success; left: 0, right: 1`. Hook restored immediately afterwards. |
| Targeted Rust tests | `cargo test -p rafiq --lib commands::backup::tests:: -- --nocapture` | 0 | 21/21 backup tests passed, including the five new sync/IPC tests. |
| Production budget | `production_lines=383 (limit 400)` via PowerShell line count of `src-tauri/src/commands/backup.rs` before `#[cfg(test)]` | 0 | 383 production lines, 17 lines under the 400-line cap; the budget test also passes in `pnpm verify`. |
| Phase verification (attempt 1) | `pnpm verify` | 1 | All JS/TS checks passed; stopped at `cargo fmt --all --check`, which reported an unformatted new test block in `src-tauri/src/commands/backup.rs`. |
| Formatting fix | `cargo fmt --all` | 0 | rustfmt reformatted only `src-tauri/src/commands/backup.rs` (9 insertions, 7 deletions) in the test module. |
| Phase verification (attempt 2) | `pnpm verify` | 0 | All nine chained checks passed: `check:versions`, `check:ui` (Biome + `tsc --noEmit`), `test` (52 files / 557 tests), `test:audit` (29 tests), `test:diff-coverage` (21 tests), `test:native-smoke` (79 tests), `test:schema-compat` (13 tests), `check:rust` (`cargo fmt --all --check` + `cargo clippy --workspace --all-targets --all-features -- -D warnings`), and `cargo test --workspace` (186 rafiq lib, 6 storage, 260 rafiq_core, 0 failures). |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|----|-----------|----------|--------|
| AC-1 | `restore_backup_with_sync` and `restore_snapshot_with_sync` invoke `on_sync` exactly once on success with `AppState::conn` unlocked (`try_lock().is_ok()`) and `BACKUP_LOCK` unlocked (`lock_backup().is_ok()`) | `restore_backup_with_sync_runs_hook_after_locks_are_released`, `restore_snapshot_with_sync_runs_hook_after_locks_are_released` in `src-tauri/src/commands/backup.rs`; both assert `calls == 1` inside the hook; 21/21 backup tests and 186 lib tests pass | verified |
| AC-2 | Both seams skip `on_sync` on bad checksum (`E_CHECKSUM`), missing snapshot (`E_PARSE`), or poisoned `AppState::conn` (`E_BUSY`) | `restore_backup_with_sync_skips_hook_on_bad_checksum`, `restore_snapshot_with_sync_skips_hook_on_missing_snapshot`, `poisoned_conn_skips_both_restore_sync_hooks` (all passing) | verified |
| AC-3 | `MockRuntime` IPC tests invoke both commands with `{ "path": ... }`, run production sync hooks without tray/scheduler, emit `backup:restored` on success and omit it on error | `restore_commands_roundtrip_over_mock_ipc` uses `mock_builder()`, `generate_handler![restore_backup, restore_snapshot]`, `tauri::Listener` + `mpsc`; success events received for both commands, `try_recv().is_err()` after both failures | verified |
| AC-4 | `refresh_once` doc comment mentions backup/snapshot restores and `CHANGELOG.md` records the fix under Unreleased → Fixed | `src-tauri/src/tray/runtime.rs` doc comment and `CHANGELOG.md` diff in commit `258e9ba` | verified |
| AC-5 | Full track gate suite (`pnpm verify`, `audit:ci`, `build`, `e2e`, `test:a11y`, `coverage:diff`, `native:smoke`) exits 0 with schema v4, 51 commands, ≤400 production lines | Phase gate `pnpm verify` exited 0 with all sub-checks; contract test (`registration_list_matches_the_command_contract`) and production-line budget test pass; 383 production lines. `audit:ci`, `build`, `e2e`, `test:a11y`, `coverage:diff`, `native:smoke` are track-integration gates per `conductor/workflow.md` and are deferred to the track review | partial (phase scope) |

## Evidence paths

- `conductor/tracks/20261206-backup-restore-sync/verification/phase-1.md` (this report)
- `src-tauri/src/commands/backup.rs` — sync seams, generic command wrappers, unit and MockRuntime IPC tests
- `src-tauri/src/tray/runtime.rs` — updated `refresh_once` doc comment
- `CHANGELOG.md` — Unreleased → Fixed entry
- Commits: `258e9ba` `fix(backup): sync reminders and tray immediately after restores`; `95d7639` `style(backup): format post-restore sync tests`

## Deviations

None. All changes stayed within the phase `Touches`; no forbidden files were edited.

## Notes

- First `pnpm verify` exited 1 only because rustfmt flagged the newly added test block; `cargo fmt --all` fixed it and the second `pnpm verify` exited 0. This is the single allowed retry.
- The test-first proof temporarily replaced `on_sync();` with `let _ = &on_sync;` in `restore_backup_with_sync`; the targeted test failed with `0` vs `1` calls, then the hook was restored before the passing run.
- `pnpm verify` was run exactly as written, synchronously in the foreground, both times.
- Schema remains v4 and the Tauri command contract remains 51 commands; no dependencies or i18n files changed.

## Primary verification

- **Command:** `pnpm verify`
- **Exit code:** `0`
- **Result:** `verified`
- **Summary:** Independently verified at `95d7639`: `check:versions` (`1.6.0`, `ok: true`), Biome (215 files clean), `tsc --noEmit` (clean), Vitest (52 files / 557 tests passed), `test:audit` (29 passed), `test:diff-coverage` (21 passed), `test:native-smoke` (79 passed), `test:schema-compat` (13 passed), `cargo fmt --all --check` + Clippy `-D warnings` (clean), and `cargo test --workspace` (452 passed: 186 `rafiq_lib` + 6 `storage` integration + 260 `rafiq_core`, 0 failed).

