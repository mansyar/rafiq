# Reschedule reminders and refresh tray immediately after backup or snapshot restore — Implementation Plan

> **Branch:** `fix/20261206-backup-restore-sync`
> **Base:** `main` @ `41349cefacd18b3d13de64bf599e5745feb4a4ef`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Post-Restore Scheduler/Tray Sync, IPC Tests, and Changelog

- **Goal:** Successful `restore_backup` and `restore_snapshot` commands immediately reschedule reminders and refresh the system tray with both `AppState::conn` and `BACKUP_LOCK` unlocked, verified by unit tests, `MockRuntime` IPC tests, updated docs/changelog, and `pnpm verify`.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, NFR-1, NFR-2, NFR-3, NFR-4, AC-1, AC-2, AC-3, AC-4, AC-5
- **Touches:** `src-tauri/src/commands/backup.rs`, `src-tauri/src/tray/runtime.rs`, `CHANGELOG.md`
- **Verification:** `pnpm verify`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `d51beff`
- **Evidence:** `conductor/tracks/20261206-backup-restore-sync/verification/phase-1.md`

- [x] **P1.T1: Add lock-free post-restore sync seams and wire `restore_backup` / `restore_snapshot`** — covers: FR-1, FR-2, FR-3, NFR-1, NFR-2, AC-1, AC-2
  - [x] **P1.T1.1: Write failing Rust unit tests in `src-tauri/src/commands/backup.rs` proving `restore_backup_with_sync` and `restore_snapshot_with_sync` invoke `on_sync` once on success with `AppState::conn` and `BACKUP_LOCK` released, and skip `on_sync` on bad checksum, missing snapshot, or poisoned `AppState::conn`**
  - [x] **P1.T1.2: Implement `restore_backup_with_sync` and `restore_snapshot_with_sync` in `src-tauri/src/commands/backup.rs` within the 400-line production budget**
  - [x] **P1.T1.3: Generalize `restore_backup<R: Runtime>` and `restore_snapshot<R: Runtime>` to call `crate::scheduler::request_reschedule()` and `crate::tray::runtime::refresh_once(&app)` via the sync seam before emitting `backup:restored`**
- [x] **P1.T2: Add `MockRuntime` IPC roundtrip tests for `restore_backup` and `restore_snapshot`** — covers: FR-1, FR-2, FR-3, NFR-1, NFR-3, AC-3
  - [x] **P1.T2.1: Add `MockRuntime` IPC tests in `src-tauri/src/commands/backup.rs` proving `restore_backup` and `restore_snapshot` keep their `{ path }` signature, run production sync hooks safely without `TrayHandles`/scheduler, emit `backup:restored` on success, and omit the event on failure**
- [x] **P1.T3: Update tray runtime doc comment and `CHANGELOG.md` Unreleased entry** — covers: FR-4, NFR-2, NFR-3, NFR-4, AC-4, AC-5
  - [x] **P1.T3.1: Update `refresh_once` doc comment in `src-tauri/src/tray/runtime.rs` to include backup and snapshot restores**
  - [x] **P1.T3.2: Record the post-restore reminder rescheduling and tray refresh fix under `## [Unreleased]` → `### Fixed` in `CHANGELOG.md`**
