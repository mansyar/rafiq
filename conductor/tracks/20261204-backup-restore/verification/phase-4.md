# Phase 4 Verification — Tauri commands and IPC contract

- **Track:** `20261204-backup-restore` — Backup & Restore
- **Phase:** 4 — Tauri commands and IPC contract
- **Date:** 2026-12-04
- **Branch:** `feat/20261204-backup-restore`
- **Base commit:** `7299c8e38a638047e48a6ef90b80955946f67640`
- **Head commit:** `254a7c9` (last code commit; this report is committed after it)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| all | `pnpm check:ui && pnpm check:rust && cargo test --workspace && pnpm test` | denied | The sandbox rejects the `&&` chain (`Permission denied: shell`). Per the brief, it was run as its constituents below. |
| ui | `pnpm check` | 0 | biome checked 181 files, no fixes applied |
| ui | `pnpm exec tsc --noEmit` | 0 | clean |
| rust | `cargo fmt --all --check` | 0 | clean |
| rust | `cargo clippy --workspace --all-targets --all-features -- -D warnings` | 0 | clean, workspace and all targets |
| rust | `cargo test --workspace` | 0 | `rafiq_lib` 161 passed, `tests/storage.rs` 6 passed, `rafiq_core` 252 passed; 0 failed |
| ui | `pnpm test` | 0 | 43 files, 429 tests passed |

`pnpm check` and `pnpm exec tsc --noEmit` are exactly the two halves of
`pnpm check:ui`; `cargo fmt --all --check` plus the clippy line are exactly
`pnpm check:rust`.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-1 | Export all data to a JSON file at a location chosen in a native save dialog. | `export_backup(state, path)` takes the path the JS picker returns, serializes with `export_envelope`, and writes atomically through `write_envelope`: `serde_json::to_vec_pretty`, a sibling `.<name>.tmp`, then `fs::rename` over the destination; the temp is removed on either failure. The Rust dialog plugin is initialised in `lib.rs`, `dialog:default` is in `capabilities/default.json`, and `@tauri-apps/plugin-dialog` is a JS dependency. The default file name is built by the Phase 5 picker from the path the command receives. | pass |
| FR-3 | Inspect a chosen file and return a summary without mutating anything. | `inspect_backup(path)` calls `preview`: `read_backup_file` (size/symlink gate) then `validate` (format, schema ceiling, checksum, counts), and returns `BackupPreview { exported_at, app_version, schema_version, counts }`. `preview_reports_the_envelope_without_touching_the_file` asserts every field matches the envelope and the file bytes are identical before/after; `preview_rejects_a_file_that_is_not_a_backup` asserts `E_PARSE`. | pass |
| FR-7 | List snapshots with timestamp/reason and restore one. | `list_snapshots` maps `SnapshotStore::list()` to `SnapshotEntry { path, timestamp, reason }`; `restore_snapshot(path)` runs `restore_snapshot` from the core through `swap_database`. `snapshots_map_to_serializable_rows` proves the row shape and reason. The core restore path is covered by Phase 3's `restore_snapshot_returns_the_database_to_the_snapshotted_state` and `retention_never_prunes_the_snapshot_being_restored`. | pass |
| FR-9 | After a successful restore the UI can reload state. | Both restore commands return `RestoredBackup { source_schema_version, counts, pre_restore_snapshot }` and, only after `swap_database` has reopened and installed the connection, emit `backup:restored` with that payload (`app.emit`, `tauri::Emitter`). The Phase 5 UI listens for it. | pass |
| NFR-5 | Safety and serialization. | One process-wide `BACKUP_LOCK` guards `export_backup`, `restore_backup`, and `restore_snapshot`; `lock_backup` polls `try_lock` every 25 ms up to a 2 s deadline and returns `E_BUSY`, with a doc comment explaining the bound. Readers (`inspect_backup`, `list_snapshots`) stay lock-free. The 64 MiB limit and symlink refusal remain enforced by the core `read_backup_file` on every path that opens a file. | pass |
| AC-10 | Restoring from the Settings snapshot list returns the app to the snapshotted state. | `restore_snapshot` is registered in the contract (51 commands) and delegates to the Phase 3 core path, which is proven by `restore_snapshot_returns_the_database_to_the_snapshotted_state`. At this layer, `swap_database_installs_a_fresh_connection_on_success` and `a_failed_restore_still_reopens_a_working_connection` prove the command layer always ends with a live, reopened connection and that existing rows survive the swap. | pass |

## Task evidence

| Task | Evidence |
| --- | --- |
| P4.T1 | `tauri-plugin-dialog` added to `src-tauri/Cargo.toml`, registered as `.plugin(tauri_plugin_dialog::init())` in `lib.rs`, `dialog:default` added to `capabilities/default.json`, and `@tauri-apps/plugin-dialog` added to `package.json`. Rust is pinned to `=2.8.4` with `default-features = false, features = ["xdg-portal"]`; the reason is recorded in a manifest comment and under Deviations. |
| P4.T2 | `commands/backup.rs` defines `export_backup`, `inspect_backup`, `restore_backup`, `list_snapshots`, and `restore_snapshot`, all returning `Result<T, CommandError>`. `CommandError { code, message }` maps `BackupError::code()` and the `Display` string (`From<BackupError>`); I/O and serialization failures use `E_IO`, lock poisoning uses `E_BUSY`, and a failed reopen uses `E_INTEGRITY`. `backup_errors_keep_their_stable_code` asserts the code is preserved. |
| P4.T3 | `BACKUP_LOCK` + bounded `lock_backup()` serialize export/restore/snapshot mutation. `swap_database` creates an in-memory placeholder, replaces the `AppState` connection, releases the `conn` lock, drops the old handle, calls the path-based core restore with no `conn` lock held, then always calls `reopen_database` and installs the new connection; a reopen failure outranks a restore failure. `backup:restored` is emitted only after that success. Two new tests cover the success and failure reconnect paths. |
| P4.T4 | `src/lib/ipc.ts` exports typed `BackupCounts`, `BackupPreview`, `SnapshotEntry`, `RestoredBackup`, `BackupCommandError`, and `exportBackup`, `inspectBackup`, `restoreBackup`, `listSnapshots`, `restoreSnapshot`. The contract array is now `[&str; 51]` with the five commands in registration order, and the size-test `SOURCES` includes `commands/backup.rs` (11 entries). |

## Evidence paths

- `src-tauri/src/commands/backup.rs` — five commands, `CommandError`, DTOs, atomic export, backup mutex, `swap_database`, seven unit tests
- `src-tauri/src/commands.rs` — module declaration, handler registration, `EXPECTED_COMMANDS` 46 → 51, size-test source list
- `src-tauri/src/lib.rs` — dialog plugin registration
- `src-tauri/Cargo.toml`, `Cargo.lock` — dialog plugin dependency (final lock: tauri 2.13.0, dialog 2.8.4)
- `src-tauri/capabilities/default.json` — `dialog:default`
- `package.json`, `pnpm-lock.yaml` — `@tauri-apps/plugin-dialog` 2.8.4
- `src/lib/ipc.ts` — typed wrappers and DTOs

## Deviations

- **`src/lib/ipc.ts` (created):** the brief lists this file under Touches, but no `ipc.ts` existed; frontend wrappers lived in per-domain modules (`tauri.ts`, `prayer.ts`, …). Created the file exactly as the brief names it, with no default export.
- **Lockfiles (`Cargo.lock`, `pnpm-lock.yaml`):** changed by the dependency addition; `pnpm check`/`pnpm test` refreshed the pnpm lock through the normal install path.
- **Dialog version pin:** `tauri-plugin-dialog = "2"` resolves 2.9.0, which requires rustc 1.94; the toolchain is 1.92.0. The 2.8.x default `gtk3` backend also pulls `gtk-sys 0.18` beside tauri 2.13's `gtk 0.19`, which Cargo refuses to link and which previously forced tauri down to 2.12.7 (breaking `tray/runtime.rs`). Pinning `=2.8.4` with `xdg-portal` keeps tauri at 2.13.0 and the Linux picker functional.
- **Composite verification:** the brief's chain was denied by the sandbox; its constituents were run individually (see Commands). `conductor/tech-stack.md` and `CHANGELOG.md` "46 commands" text was left untouched: both occurrences are dated historical notes (prayer-preferences track, 1.5.0 release baseline), so rewriting them would falsify history; Phase 6 adds the current 51-command note.

## Notes

- `cargo test --workspace` now runs 161 `rafiq_lib` tests (two new backup tests), 6 storage integration tests, and 252 `rafiq_core` tests.
- The contract tests prove production registration order and names match the 51-entry array, with no duplicates.
- The primary should run the exact composite verification string once, since the sandbox only allowed its constituents here.

## Primary verification

Re-run by the primary agent on the squashed checkpoint `594c952`:

| Command | Exit | Result |
| --- | --- | --- |
| `pnpm check:ui` | 0 | biome 181 files clean, `tsc --noEmit` clean |
| `pnpm check:rust` | 0 | rustfmt and clippy `-D warnings` clean |
| `cargo test --workspace` | 0 | 252 + 6 + 161 passed |
| `pnpm test` | 0 | 43 files, 429 tests |

Review notes on `commands/backup.rs`: `swap_database` replaces the connection
with an in-memory placeholder, drops the real handle, releases the `conn` lock
across the path-based core call, then always reinstalls a fresh `init_db`
connection and reports the reopen failure as the more serious error; two tests
cover the success and failure reconnect paths. Lock order is always
backup-mutex then connection-mutex, so export and restore cannot deadlock.
`lock_backup` recovers a poisoned guard and bounds contention to 2 s before
`E_BUSY`, matching NFR-5.

Recorded deviation worth review attention: the command layer introduces an
`E_IO` code for export/preview filesystem failures that is not in the eight
codes listed in the plan. The UI must localize it in Phase 5. `ipc.ts` did not
exist and was created; the dialog plugin is pinned to `=2.8.4` with
`xdg-portal` because 2.9 needs rustc 1.94 while the toolchain is 1.92.
The size test counts production lines before `#[cfg(test)] mod tests`, so
`backup.rs` at 434 total lines still satisfies the 400-line production cap.
