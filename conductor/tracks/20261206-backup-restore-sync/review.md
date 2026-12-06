# Review: Reschedule reminders and refresh tray immediately after backup or snapshot restore

- **Track:** `20261206-backup-restore-sync`
- **Type:** `bug`
- **Branch:** `fix/20261206-backup-restore-sync`
- **Range:** `41349cefacd18b3d13de64bf599e5745feb4a4ef..43c3e2ff173ac15696cf38044fb54cab4d0fa1d9` (code head `43c3e2f`)
- **Date:** `2026-12-06`
- **Verdict:** `PASS`
- **Volume strategy:** Small/medium (`3 files changed, 248 insertions(+), 11 deletions(-)` excluding `conductor/`, single-pass review)

## Summary

Post-restore scheduler rescheduling (`scheduler::request_reschedule()`) and tray refresh (`tray::runtime::refresh_once(&app)`) execute cleanly after releasing both `AppState::conn` and `BACKUP_LOCK`, strictly before emitting `backup:restored`. All requirements (`FR-1`..`FR-4`, `NFR-1`..`NFR-4`, `AC-1`..`AC-5`) and quality gates pass with zero Critical, High, or Medium findings; one Low test-isolation nit (`F1`) was identified at `src-tauri/src/commands/backup.rs:945`.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static & unit | `pnpm verify` | pass | `verification/phase-1.md`, `verification/integrated.md` (Biome 215 files, `tsc`, 52 Vitest files / 557 tests, 29+21+79+13 script tests, `cargo fmt` + Clippy `-D warnings`, 452 Rust tests) |
| audit | `pnpm audit:ci` | pass | `verification/integrated.md` (0 Cargo / 0 npm advisories) |
| build | `pnpm build` | pass | `verification/integrated.md` (2459 modules) |
| e2e | `pnpm e2e` | pass | `verification/integrated.md` (62/62 Chromium) |
| accessibility | `pnpm test:a11y` | pass | `verification/integrated.md` (13/13 `en` + `id`, 0 violations) |
| coverage | `cargo llvm-cov --workspace --all-features --cobertura --output-path coverage/cobertura.xml && pnpm coverage:diff --base 41349cefacd18b3d13de64bf599e5745feb4a4ef` | pass | `verification/integrated.md` (Rust 30/30 = 100.0%; `src-tauri/src/tray/runtime.rs` excluded by documented policy) |
| native smoke | `pnpm native:smoke` | pass | `.conductor/evidence/native-smoke-2026-12-06T11-02-22-022Z` |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 | `restore_backup_with_sync_runs_hook_after_locks_are_released`, `restore_snapshot_with_sync_runs_hook_after_locks_are_released`, `restore_commands_roundtrip_over_mock_ipc` | covered |
| FR-2 | P1.T1 | `restore_backup_with_sync_skips_hook_on_bad_checksum`, `restore_snapshot_with_sync_skips_hook_on_missing_snapshot`, `poisoned_conn_skips_both_restore_sync_hooks`, `restore_commands_roundtrip_over_mock_ipc`, `swap_database_reports_a_reopen_failure_after_restoring` | covered |
| FR-3 | P1.T1, P1.T2 | `restore_backup_with_sync_runs_hook_after_locks_are_released`, `restore_snapshot_with_sync_runs_hook_after_locks_are_released`, `restore_commands_roundtrip_over_mock_ipc` | covered |
| FR-4 | P1.T3 | `src-tauri/src/tray/runtime.rs:142-146`, `CHANGELOG.md:8-12` | covered |
| NFR-1 | P1.T1, P1.T2 | `schema_version_is_four`, `registration_list_matches_the_command_contract` (51 commands), `command_modules_stay_within_the_production_line_budget` (`backup.rs` 382 <= 400 lines), `restore_commands_roundtrip_over_mock_ipc` | covered |
| NFR-2 | P1.T1, P1.T2, P1.T3 | Zero dependency, lockfile, network, or i18n changes | covered |
| NFR-3 | P1.T1, P1.T2 | `pnpm coverage:diff` (Rust 30/30 = 100.0%; `tray/runtime.rs` excluded by policy) | covered |
| NFR-4 | P1.T1, P1.T2, P1.T3 | `verification/integrated.md` | covered |
| AC-1 | P1.T1 | `restore_backup_with_sync_runs_hook_after_locks_are_released`, `restore_snapshot_with_sync_runs_hook_after_locks_are_released` | covered |
| AC-2 | P1.T1 | `restore_backup_with_sync_skips_hook_on_bad_checksum`, `restore_snapshot_with_sync_skips_hook_on_missing_snapshot`, `poisoned_conn_skips_both_restore_sync_hooks` | covered |
| AC-3 | P1.T2 | `restore_commands_roundtrip_over_mock_ipc` | covered |
| AC-4 | P1.T3 | `src-tauri/src/tray/runtime.rs:142-146`, `CHANGELOG.md:8-12` | covered |
| AC-5 | P1.T1, P1.T2, P1.T3 | `verification/integrated.md` | covered |

## Findings

### Critical

- None.

### High

- None.

### Medium

- None.

### Low

- **F1 (Closed) — `restore_commands_roundtrip_over_mock_ipc` uses a CWD-relative missing-snapshot path**
  - **File:** `src-tauri/src/commands/backup.rs:945-945`
  - **What:** `restore_commands_roundtrip_over_mock_ipc` passed a working-directory-relative `Path::new("absent.db")` to `restore_snapshot` instead of a path under the test's isolated temp directory.
  - **Resolution (`43c3e2f`):** Replaced `Path::new("absent.db")` with `&dir.join("absent.db")` via Trivial-Fix Fast Path (evidence: `verification/phase-R1.md`); `pnpm verify` and `pnpm coverage:diff` (Rust 30/30 = 100.0%) passed.

## Overrides

- None.

## Plan compliance

Phase 1 is `verified` with all 3 tasks (9 checklist items) marked `[x]`, checkpoint `d51beff`, and committed evidence (`verification/phase-1.md`, `verification/integrated.md`) staying strictly within `Touches`.

## Out of scope

- None.

## Debt

- None (strict mode: `F1` resolved).

## Doc sync

`none` — Review fix R1 only isolated a missing-snapshot test path inside `#[cfg(test)]`; no production code, spec contract, stack note, or product guideline changed.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | PASS WITH FINDINGS | 0 | 0 | 0 | 1 | 0 |
| 1 (post-fix R1) | PASS | 0 | 0 | 0 | 0 | 1 |
