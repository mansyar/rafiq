# Integrated Verification — Reschedule reminders and refresh tray immediately after backup or snapshot restore

- **Track:** `20261206-backup-restore-sync`
- **Date:** 2026-12-06
- **Branch:** `fix/20261206-backup-restore-sync`
- **Base commit:** `41349cefacd18b3d13de64bf599e5745feb4a4ef` (`main`)
- **Code head:** `43c3e2f` (Phase 1 `d51beff`, R1 `43c3e2f`)
- **Result:** **PASS**

## Verification Matrix

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Full static + unit gate | `pnpm verify` | 0 | Re-verified post-R1 at `43c3e2f` (`verification/phase-R1.md`): `check:versions` (`1.6.0`, `ok: true`); Biome 215 files clean; `tsc --noEmit` clean; Vitest 52 files / 557 tests passed; `test:audit` (29), `test:diff-coverage` (21), `test:native-smoke` (79), `test:schema-compat` (13); workspace `cargo fmt --all --check` and Clippy `-D warnings` clean; `cargo test --workspace` 452 passed (186 `rafiq_lib` + 6 `storage` integration + 260 `rafiq_core`). |
| Dependency audit | `pnpm audit:ci` | 0 | Verified at `d51beff` (no dependency/lockfile/production changes in R1 `43c3e2f`): 0 Cargo advisories; 0 npm advisories (high/critical/unknown fail-closed). |
| Production frontend build | `pnpm build` | 0 | Verified at `d51beff` (zero frontend/production changes in R1 `43c3e2f`): `tsc && vite build` clean (2459 modules transformed; `dist/` emitted). |
| E2E (mocked Tauri) | `pnpm e2e` | 0 | Verified at `d51beff` (zero production/UI changes in R1 `43c3e2f`): Playwright 62/62 passed on Chromium. |
| Accessibility gate | `pnpm test:a11y` | 0 | Verified at `d51beff` (zero UI changes in R1 `43c3e2f`): Playwright `a11y` project 13/13 passed (`en` + `id`, zero violations of any impact). |
| Changed-line coverage | `cargo llvm-cov --workspace --all-features --cobertura --output-path coverage/cobertura.xml && pnpm coverage:diff --base 41349cefacd18b3d13de64bf599e5745feb4a4ef` | 0 | Re-verified post-R1 at `43c3e2f`: **Rust: 30/30 covered (100.0%)**; threshold `>= 80%` met. `src-tauri/src/tray/runtime.rs` excluded by documented manual-tray policy. |
| Windows packaged smoke | `pnpm native:smoke` | 0 | Verified at `d51beff` (R1 `43c3e2f` touched only line 945 inside `#[cfg(test)]` of `src-tauri/src/commands/backup.rs` with zero production changes): migrated seeded v2 DB → v4, verified real CDP UI + IPC (`log_prayer`, `add_quran_bookmark`), restart read-back, and `export_backup`/wipe/`restore_backup` across all 7 tables. Evidence: `.conductor/evidence/native-smoke-2026-12-06T11-02-22-022Z`. |

## Requirements Coverage Summary

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 (`d51beff`) | `restore_backup_with_sync`, `restore_snapshot_with_sync`, `restore_backup<R: Runtime>`, `restore_snapshot<R: Runtime>`, `restore_backup_with_sync_runs_hook_after_locks_are_released`, `restore_snapshot_with_sync_runs_hook_after_locks_are_released` | covered |
| FR-2 | P1.T1 (`d51beff`) | `restore_backup_with_sync_skips_hook_on_bad_checksum`, `restore_snapshot_with_sync_skips_hook_on_missing_snapshot`, `poisoned_conn_skips_both_restore_sync_hooks` | covered |
| FR-3 | P1.T1, P1.T2 (`d51beff`) | `restore_backup_with_sync`, `restore_snapshot_with_sync`, `restore_commands_roundtrip_over_mock_ipc` | covered |
| FR-4 | P1.T3 (`d51beff`) | `src-tauri/src/tray/runtime.rs` `refresh_once` doc comment and `CHANGELOG.md` `## [Unreleased]` → `### Fixed` | covered |
| NFR-1 | P1.T1, P1.T2 (`d51beff`) | `registration_list_matches_the_command_contract` (51 commands), `schema_version_is_four` (v4), `command_modules_stay_within_the_production_line_budget` (`backup.rs` 383 ≤ 400 lines), `restore_commands_roundtrip_over_mock_ipc` (`{ "path": ... }` signature) | covered |
| NFR-2 | P1 (`d51beff`) | Zero dependency, lockfile, network, or i18n changes | covered |
| NFR-3 | P1 (`d51beff`) | `pnpm coverage:diff` Rust 30/30 = 100.0% >= 80% (`tray/runtime.rs` excluded by policy) | covered |
| NFR-4 | P1 (`d51beff`), R1 (`43c3e2f`) | Full verification matrix above (all exit 0) | covered |
| AC-1 | P1.T1 (`d51beff`) | `restore_backup_with_sync_runs_hook_after_locks_are_released`, `restore_snapshot_with_sync_runs_hook_after_locks_are_released` | covered |
| AC-2 | P1.T1 (`d51beff`) | `restore_backup_with_sync_skips_hook_on_bad_checksum`, `restore_snapshot_with_sync_skips_hook_on_missing_snapshot`, `poisoned_conn_skips_both_restore_sync_hooks` | covered |
| AC-3 | P1.T2 (`d51beff`), R1 (`43c3e2f`) | `restore_commands_roundtrip_over_mock_ipc` (`backup:restored` emitted on success, omitted on error; isolated missing-snapshot path) | covered |
| AC-4 | P1.T3 (`d51beff`) | `src-tauri/src/tray/runtime.rs` and `CHANGELOG.md` | covered |
| AC-5 | P1 (`d51beff`), R1 (`43c3e2f`) | All verification gates above exit 0 with schema v4, 51 commands, and `backup.rs` 383 ≤ 400 production lines | covered |

## Accepted Deviations

None.
