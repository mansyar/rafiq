## Summary

Reschedules the background prayer scheduler (`scheduler::request_reschedule()`) and refreshes the system tray countdown/tooltip (`tray::runtime::refresh_once(&app)`) immediately after a successful `restore_backup` or `restore_snapshot`, strictly after both `AppState::conn` and `BACKUP_LOCK` are released and before emitting `backup:restored`. Adds unit tests via `restore_backup_with_sync` / `restore_snapshot_with_sync` and `MockRuntime` IPC tests, updates the `refresh_once` doc comment, and records the fix under `## [Unreleased]` in `CHANGELOG.md`.

## Track

- **ID:** `20261206-backup-restore-sync`
- **Type:** `bug`
- **Spec:** [`conductor/archive/20261206-backup-restore-sync/spec.md`](conductor/archive/20261206-backup-restore-sync/spec.md)
- **Plan:** [`conductor/archive/20261206-backup-restore-sync/plan.md`](conductor/archive/20261206-backup-restore-sync/plan.md)
- **Review:** [`conductor/archive/20261206-backup-restore-sync/review.md`](conductor/archive/20261206-backup-restore-sync/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Post-Restore Scheduler/Tray Sync, IPC Tests, and Changelog | Reschedule reminders and refresh tray immediately on successful backup/snapshot restores with both locks released, verified by unit + `MockRuntime` IPC tests and docs | verified | `d51beff` | `backup.rs` stays at 382 production lines (<= 400 cap); schema v4 & 51-command contract intact |
| R1: Review Fixes (Trivial-Fix Fast Path) | Resolve Low finding `F1` (`src-tauri/src/commands/backup.rs:945` missing-snapshot test path isolation) | verified | `43c3e2f` | Replaced `Path::new("absent.db")` with `&dir.join("absent.db")`; re-ran `pnpm verify` + `pnpm coverage:diff` |

## Requirements

- [x] `FR-1` — Successful `restore_backup` and `restore_snapshot` trigger `request_reschedule()` and `refresh_once(&app)` after dropping `AppState::conn` and `BACKUP_LOCK`, before emitting `backup:restored` (test: `src-tauri/src/commands/backup.rs`)
- [x] `FR-2` — Failed `restore_backup` and `restore_snapshot` operations never invoke sync or emit `backup:restored` (test: `src-tauri/src/commands/backup.rs`)
- [x] `FR-3` — Expose `restore_backup_with_sync` / `restore_snapshot_with_sync` seams and generalize `restore_backup<R: Runtime>` / `restore_snapshot<R: Runtime>` (test: `src-tauri/src/commands/backup.rs`)
- [x] `FR-4` — Update `refresh_once` doc comment in `src-tauri/src/tray/runtime.rs` and `## [Unreleased]` → `### Fixed` in `CHANGELOG.md`
- [x] `NFR-1` — SQLite schema remains v4, 51-command contract and `{ path }` IPC args unchanged, `backup.rs` <= 400 production lines (382 lines)
- [x] `NFR-2` — Zero new dependencies, network calls, or i18n changes
- [x] `NFR-3` — Rust changed-line coverage 100.0% (30/30 >= 80%; `src-tauri/src/tray/runtime.rs` excluded by documented manual-tray policy)
- [x] `NFR-4` — Full configured quality gates pass (`verify`, `audit:ci`, `build`, `e2e`, `test:a11y`, `coverage:diff`, `native:smoke`)
- [x] `AC-1`..`AC-5` — Covered across unit, `MockRuntime` IPC, static, coverage, E2E, a11y, and Windows packaged smoke gates

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static & unit | `pnpm verify` | pass | `conductor/archive/20261206-backup-restore-sync/verification/integrated.md` |
| audit | `pnpm audit:ci` | pass | `conductor/archive/20261206-backup-restore-sync/verification/integrated.md` |
| build | `pnpm build` | pass | `conductor/archive/20261206-backup-restore-sync/verification/integrated.md` |
| e2e | `pnpm e2e` | pass | `conductor/archive/20261206-backup-restore-sync/verification/integrated.md` |
| accessibility | `pnpm test:a11y` | pass | `conductor/archive/20261206-backup-restore-sync/verification/integrated.md` |
| coverage | `cargo llvm-cov --workspace --all-features --cobertura --output-path coverage/cobertura.xml && pnpm coverage:diff --base 41349cefacd18b3d13de64bf599e5745feb4a4ef` | pass | `conductor/archive/20261206-backup-restore-sync/verification/integrated.md` (Rust 30/30 = 100.0%) |
| native smoke | `pnpm native:smoke` | pass | `.conductor/evidence/native-smoke-2026-12-06T11-02-22-022Z` |

## Review

- **Verdict:** `PASS`
- **Rounds:** 1 (plus R1 Trivial-Fix Fast Path)
- **Fixed:** 1 finding (`F1`, Low)
- **Accepted/deferred:** 0 (strict mode: all findings resolved)

## Deviations and risks

- None.

## Follow-ups

- None (retires `RM-19`).

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No SQLite schema migration or IPC contract change is introduced (`SCHEMA_VERSION = 4`, 51 commands unchanged); reverting leaves data intact.
