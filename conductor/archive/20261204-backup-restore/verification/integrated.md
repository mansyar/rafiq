# Integrated verification — Backup & Restore

- **Track:** 20261204-backup-restore
- **Branch:** feat/20261204-backup-restore
- **Base:** 902b19b (`main` at branch cut)
- **Head verified:** f6538f3 (code identical to 57d7488; later commits are conductor state only)
- **Date:** 2026-12-04

## Scope

39 files changed, +5841 / -29 across five layers:

| Layer | Files |
| --- | --- |
| Core storage | `backup.rs`, `restore.rs`, `snapshot.rs`, `db.rs`, `mod.rs`, `Cargo.toml` |
| Tauri IPC | `commands/backup.rs`, `commands.rs`, `lib.rs`, `capabilities/default.json`, `Cargo.toml` |
| Frontend | `components/backup/{data-backup-section,confirm-dialog,messages}.tsx`, `lib/ipc.ts`, `pages/settings.tsx`, locale files |
| Tooling | `e2e/backup-restore.spec.ts`, `e2e/helpers/mock-tauri.ts`, `scripts/native-smoke.mjs`, `scripts/schema-compat.mjs` |
| Docs | `conductor/tech-stack.md` |

## Gate results (final tree)

| Command | Exit | Evidence |
| --- | --- | --- |
| `pnpm check:versions` | 0 | all manifests at 1.5.0 |
| `pnpm check:ui` | 0 | Biome 185 files, `tsc --noEmit` clean |
| `pnpm test` | 0 | 44 files, 439 tests |
| `pnpm test:audit` | 0 | dependency audit |
| `pnpm test:diff-coverage` | 0 | changed-line coverage above the 80% gate |
| `pnpm test:native-smoke` | 0 | smoke harness unit tests |
| `pnpm check:rust` | 0 | rustfmt + clippy `-D warnings` |
| `cargo test --workspace` | 0 | 253 + 161 + 6 passing, 0 failed |
| `pnpm test:schema-compat` | 0 | includes the snapshot slug assertion |
| `pnpm exec playwright test` | 0 | 61 passed |
| `pnpm verify` | 0 | the composed gate above |

Measured NFR-3: `exporting_ten_thousand_prayer_log_rows_stays_under_one_second`
passes (observed ~107.5 ms against a 1000 ms budget).

## Acceptance criteria

| AC | Verdict | Evidence |
| --- | --- | --- |
| AC-1 | met | `envelope_counts_match_select_count_star_for_every_table`; `empty_database_exports_a_valid_zero_row_backup` |
| AC-2 | met | `export_clear_restore_reproduces_every_row` (all seven tables, value-level) |
| AC-3 | partial | `a_truncated_edited_or_non_json_file_never_reaches_the_database`, `read_backup_file_reports_parse_failures_as_e_parse`, `validate_rejects_an_edited_payload_with_e_checksum`; DB byte-identical after each. Truncated and non-JSON share `E_PARSE` — see the recorded override in `review.md` |
| AC-4 | met | `validate_rejects_foreign_formats_and_newer_schemas`; `a_pre_migration_snapshot_restores_and_reopens_at_the_current_schema` |
| AC-5 | met | `a_rows_that_violate_the_schema_leave_the_database_and_snapshots_untouched` |
| AC-6 | met | `retention_keeps_the_five_newest_snapshots` |
| AC-7 | met | `a_pre_migration_snapshot_restores_and_reopens_at_the_current_schema`; `scripts/schema-compat.mjs` asserts the written `pre-migration-v3-to-v4` slug |
| AC-8 | met | `data-backup-section.test.tsx` summary/confirm tests; `confirm-dialog` cancel path |
| AC-9 | met | 450 keys in both `en.json` and `id.json`, zero drift |
| AC-10 | partial | `restore_snapshot_returns_the_database_to_the_snapshotted_state` and the component test that the Settings list calls `restoreSnapshot` and reloads; no packaged-UI or E2E snapshot restore — see the recorded override in `review.md` |

FR-9 refresh: `restore_backup`/`restore_snapshot` reopen the database through
`init_db` on success and on error, and emit `backup:restored` only after a
successful reopen; the UI subscribes, reloads, and unsubscribes on unmount.

## Cross-layer integration checks

- **Contract count:** the five new commands move the IPC contract from 46 to 51; the
  contract assertions, size-test source list, and `tech-stack.md` agree.
- **Error codes:** the eight `BackupError` codes plus `E_IO` (filesystem write
  failures at the command layer) all resolve to localized messages, and
  `backupErrorMessage` strips a raw `E_XXX:` prefix so codes never render.
- **Concurrency:** one process-wide `BACKUP_LOCK` guards export/restore; a second
  caller waits up to 2 s and then receives `E_BUSY`.
- **Atomicity:** staging database, integrity and count gates, snapshot of the live
  file, rename swap with rollback, prune only after success.
- **End to end:** the Playwright spec drives export → inspect → confirm restore →
  snapshot restore against the shared Tauri mock, plus the corrupt-file path.

## Deviations accepted

1. Restore is path-based in core (`restore_envelope(db_path, ...)`) because a
   `rusqlite::Connection` cannot be closed by the callee; the Tauri layer drops the
   handle before calling. Documented on both functions.
2. `run_migrations(&mut Connection)` is `#[cfg(test)]`; `init_db` always supplies a
   snapshot store, so the snapshot-less production path was dead code.
3. `tauri-plugin-dialog` pinned to `2.8.4` with `default-features = false,
   features = ["xdg-portal"]`: 2.9 requires rustc 1.94 and the gtk3 default clashes
   with tauri 2.13 on this toolchain.
4. `E_IO` added at the command layer for serialize/write failures beyond
   `BackupError`.
5. The E2E mock lives in `e2e/helpers/mock-tauri.ts` (existing convention) and now
   installs `__TAURI_EVENT_PLUGIN_INTERNALS__.unregisterListener`, without which
   every `listen()` cleanup threw.
6. The schema-compat fixture is v3→v4, so the asserted slug is
   `pre-migration-v3-to-v4`.

## Residual risk

- A packaged Windows run of the new native-smoke export/wipe/restore phases has not
  been executed locally; `pnpm test:native-smoke` covers the harness, and the
  packaged run happens in CI on this PR. macOS/Linux packaged smoke remains the
  separately tracked RM-12.
- Snapshot retention and restore are reasoned-about under a single process; a
  second app instance holding the database is reported as `E_BUSY` rather than
  coordinated.

## Changed-line coverage gate

The first CI run of PR #24 failed `Changed-line coverage (80%)` with Rust at
781/1043 (74.9%). The gap was closed with behavioural tests, not exclusions:

- `crates/rafiq-core/src/storage/restore.rs`: every stable error code, unreadable
  and symlinked inputs, a non-snapshot path, a missing schema version, a swap that
  cannot clear its old copy, and staging siblings beside the database.
- `crates/rafiq-core/src/storage/snapshot.rs`: a reason with no alphanumerics.
- `src-tauri/src/commands/backup.rs`: the command bodies moved into
  `export_to` / `apply_backup_file` / `apply_snapshot` so they can be exercised
  without an `AppHandle`; tests cover a readable export, an unwritable
  destination, a replace-all restore with counts, a checksum refusal that leaves
  the live database usable, a snapshot restore, a poisoned connection lock, and a
  reopen failure.
- `src/lib/ipc.test.ts` and `src/components/backup/messages.test.ts` cover the
  typed wrappers and every localized error code.

Local measurement (`cargo llvm-cov --workspace --all-features --cobertura` plus
`pnpm test:coverage`, then `node scripts/diff-coverage.mjs --base origin/main`):
TypeScript 131/144 (91.0%), Rust 887/1030 (86.1%) — PASS. CI then reported
`Changed-line coverage (80%) — pass`. Commit `4c69926`.
