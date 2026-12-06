# Reschedule Reminders and Refresh Tray Immediately After Backup or Snapshot Restore — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Close `RM-19` (captured as a follow-up from `20261206-freshness-gaps`): after a
successful `restore_backup` or `restore_snapshot` command swaps and reopens the
SQLite database—and releases both `AppState::conn` and `BACKUP_LOCK`—immediately
wake the background prayer scheduler via `scheduler::request_reschedule()` and
refresh the system tray countdown/tooltip via `tray::runtime::refresh_once(&app)`
before emitting `backup:restored`.

## Problem / Motivation

- **Stale reminder schedule after restore:** `restore_backup` and
  `restore_snapshot` in `src-tauri/src/commands/backup.rs` swap the database and
  emit `backup:restored` to reload the webview, but never call
  `scheduler::request_reschedule()`. Because `SchedulerCore` retains its
  pre-restore target across 30-second heartbeats until that target fires,
  expires, or is cleared by a reschedule signal, restoring a backup or snapshot
  with a different location, calculation method, timezone override,
  high-latitude rule, or per-prayer reminder switches leaves the scheduler
  waiting on the pre-restore schedule.
- **Tray countdown lag after restore:** Neither restore command calls
  `tray::runtime::refresh_once(&app)`, leaving the tray info row and tooltip
  stale until the 30-second background tick or a subsequent webview
  `set_tray_labels` call.

## Goals & Success Metrics

- **Goal:** Successful `restore_backup` and `restore_snapshot` operations
  immediately reschedule reminders and refresh the system tray with both
  `AppState::conn` and `BACKUP_LOCK` released, while failed restores leave the
  scheduler, tray, and `backup:restored` event untouched.
- **Metric:** New Rust unit and `MockRuntime` IPC regression tests fail before
  the fix and pass after; `pnpm verify`, `pnpm audit:ci`, `pnpm build`,
  `pnpm e2e`, `pnpm test:a11y`, `pnpm coverage:diff --base 41349cefacd18b3d13de64bf599e5745feb4a4ef`
  (`>= 80%`), and `pnpm native:smoke` all exit `0` with SQLite schema v4, 51
  Tauri commands, and `commands/backup.rs` ≤ 400 production lines.

## Scope

### In Scope

- Add testable post-restore sync seams (`restore_backup_with_sync` and
  `restore_snapshot_with_sync`) in `src-tauri/src/commands/backup.rs` that run
  `on_sync` only on `Ok` after both `AppState::conn` and `BACKUP_LOCK` are
  dropped.
- Generalize `restore_backup<R: Runtime>` and `restore_snapshot<R: Runtime>` to
  call `crate::scheduler::request_reschedule()` and
  `crate::tray::runtime::refresh_once(&app)` through the sync seam before
  emitting `backup:restored`.
- Add Rust unit tests and `MockRuntime` IPC tests covering success, lock-free
  sync execution, failure non-invocation, and `backup:restored` emission.
- Update the `refresh_once` doc comment in `src-tauri/src/tray/runtime.rs` to
  include backup and snapshot restores.
- Record the fix under `## [Unreleased]` in `CHANGELOG.md`.

### Out of Scope

- Changing scheduler watermark (`ReconcileState::last_fired`) semantics or
  re-firing already-handled prayer instants.
- Frontend changes (`DataBackupSection` already reloads on `backup:restored`,
  and `resolvedLocationQueryOptions()` already uses `staleTime: 0`).
- Post-1.6.0 documentation hygiene (`README.md`, `conductor/workflow.md` CI
  table, `.github/workflows/release.yml` example tag, `RM-14` dependency note).
- SQLite schema migrations (stays v4), Tauri command contract changes (stays 51
  commands), new dependencies, or i18n changes.
- Automated OS-level tray UI clicking (`src-tauri/src/tray/runtime.rs` keeps its
  documented manual-tray coverage exclusion).

## Bug Details

- **Reproduction steps:**
  1. Configure a city/preferences so the prayer scheduler retains an upcoming
     prayer target and the tray displays that countdown.
  2. Restore a backup file (`restore_backup`) or pre-restore snapshot
     (`restore_snapshot`) containing a different city, calculation method,
     timezone override, high-latitude rule, or reminder toggle state.
  3. Inspect the scheduler wake channel and system tray immediately after the
     restore completes.
- **Expected behavior:** Both `restore_backup` and `restore_snapshot` trigger
  `scheduler::request_reschedule()` and `tray::runtime::refresh_once(&app)`
  immediately after unlocking SQLite and `BACKUP_LOCK`, before emitting
  `backup:restored`.
- **Actual behavior:** Only `backup:restored` is emitted; the scheduler keeps
  its retained pre-restore target and the tray waits for the next tick or
  webview reload.
- **Root-cause hypothesis:** `restore_backup` and `restore_snapshot` in
  `src-tauri/src/commands/backup.rs:326-352` call `apply_backup_file` /
  `apply_snapshot` and emit `backup:restored` directly without invoking the
  post-mutation scheduler/tray sync path established for settings/location/
  preferences in `20261206-freshness-gaps`.
- **Regression test:** Rust unit tests in `src-tauri/src/commands/backup.rs`
  proving `restore_backup_with_sync` and `restore_snapshot_with_sync` invoke
  `on_sync` once with `AppState::conn` and `BACKUP_LOCK` unlocked on success and
  never invoke `on_sync` on error, plus `MockRuntime` IPC tests exercising both
  production `#[tauri::command]` wrappers.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Successful `restore_backup` and `restore_snapshot` commands trigger `crate::scheduler::request_reschedule()` and `crate::tray::runtime::refresh_once(&app)` after dropping both `AppState::conn` and `BACKUP_LOCK`, and before emitting `backup:restored`. | must |
| FR-2 | Failed `restore_backup` and `restore_snapshot` operations (validation/checksum error, missing snapshot, poisoned `AppState::conn`, or reopen failure) must not invoke scheduler rescheduling, tray refresh, or emit `backup:restored`. | must |
| FR-3 | `restore_backup_with_sync` and `restore_snapshot_with_sync` expose testable sync seams in `src-tauri/src/commands/backup.rs`, and `restore_backup` / `restore_snapshot` accept generic `R: Runtime` so `MockRuntime` IPC tests exercise the production wrappers. | must |
| FR-4 | `src-tauri/src/tray/runtime.rs`'s `refresh_once` doc comment and `CHANGELOG.md` (`## [Unreleased]` → `### Fixed`) accurately document backup and snapshot restore sync. | should |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | SQLite remains `SCHEMA_VERSION = 4`, the Tauri command contract remains exactly 51 commands in unchanged order with identical JS-facing `{ path }` IPC arguments, and `src-tauri/src/commands/backup.rs` stays ≤ 400 production lines. |
| NFR-2 | Zero new runtime or dev dependencies, zero new network calls, and zero i18n changes. |
| NFR-3 | Changed-line coverage is `>= 80%` for Rust (`src-tauri/src/tray/runtime.rs` retains its documented manual-tray exclusion). |
| NFR-4 | Full configured quality gates (`verify`, `audit:ci`, `build`, `e2e`, `test:a11y`, `coverage:diff`, `native:smoke`) pass with zero warnings or regressions. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Rust unit tests prove `restore_backup_with_sync` and `restore_snapshot_with_sync` invoke `on_sync` exactly once on success with `AppState::conn` unlocked (`try_lock().is_ok()`) and `BACKUP_LOCK` unlocked (`lock_backup().is_ok()`). | FR-1, FR-3 |
| AC-2 | Rust unit tests prove `restore_backup_with_sync` and `restore_snapshot_with_sync` do not invoke `on_sync` on invalid backup (`E_CHECKSUM`), missing snapshot, or poisoned `AppState::conn` (`E_BUSY`). | FR-2, FR-3 |
| AC-3 | `MockRuntime` IPC tests invoke `restore_backup` and `restore_snapshot` with `{ "path": ... }`, proving both succeed without panicking or deadlocking when no tray/scheduler is attached, emit `backup:restored` on success, and omit the event on error. | FR-1, FR-2, FR-3, NFR-1 |
| AC-4 | `src-tauri/src/tray/runtime.rs` `refresh_once` doc comment mentions backup/snapshot restores and `CHANGELOG.md` records the fix under `## [Unreleased]` → `### Fixed`. | FR-4 |
| AC-5 | `pnpm verify`, `pnpm audit:ci`, `pnpm build`, `pnpm e2e`, `pnpm test:a11y`, `pnpm coverage:diff --base 41349cefacd18b3d13de64bf599e5745feb4a4ef` (`>= 80%`), and `pnpm native:smoke` all exit `0` with schema v4, 51 commands, and `commands/backup.rs` ≤ 400 production lines. | NFR-1, NFR-2, NFR-3, NFR-4 |

## Edge Cases

- Calling `tray::runtime::refresh_once(&app)` when `TrayHandles` is not managed
  (e.g., headless/`MockRuntime` tests) safely no-ops via `app.try_state::<TrayHandles>()`.
- Calling `scheduler::request_reschedule()` when no scheduler thread is spawned
  safely no-ops.
- Because `BACKUP_LOCK` is a process-wide static mutex shared across parallel
  `cargo test` threads, lock-release tests use `lock_backup().is_ok()` (which
  waits briefly for sibling tests but returns `E_BUSY` on same-thread deadlock)
  instead of a flaky raw `BACKUP_LOCK.try_lock()`.
- Holding `AppState::conn` across `refresh_once(&app)` would self-deadlock;
  both `apply_backup_file` and `apply_snapshot` drop `AppState::conn` inside
  `swap_database` and drop `BACKUP_LOCK` before returning.

## Dependencies

- **Tracks:** `20261206-freshness-gaps` (complete and merged into `main`).
- **External:** none.

## Open Questions & Assumptions

- **Assumption:** Keeping existing `request_reschedule()` watermark behavior
  matches `set_location` and `set_prayer_preferences` and avoids double-firing
  already-handled prayer instants.
- **Assumption:** Generalizing `app: tauri::AppHandle<R>` with `R: Runtime` is
  transparent to `commands::register()` (`tauri::Wry`) and frontend IPC callers.

## References

- `conductor/roadmap.md` — `RM-19`.
- `conductor/archive/20261206-freshness-gaps/spec.md` — out-of-scope follow-up.
- `src-tauri/src/commands/backup.rs`, `src-tauri/src/commands/settings.rs`,
  `src-tauri/src/tray/runtime.rs`, `src-tauri/src/scheduler/mod.rs`.
