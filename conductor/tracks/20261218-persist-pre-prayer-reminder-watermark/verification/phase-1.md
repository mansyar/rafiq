# Phase 1 Verification — Persist the Reminder Watermark Across Restarts

- **Track:** `20261218-persist-pre-prayer-reminder-watermark` (Persist Pre-Prayer Reminder Watermark)
- **Phase:** 1 — Persist the Reminder Watermark Across Restarts
- **Date:** 2026-12-18
- **Branch:** `fix/20261218-persist-pre-prayer-reminder-watermark`
- **Base commit:** `d1fc469819217639a2d727e04e2d0d8fafc3402b`
- **Head commit (code):** `e31d9b5bc00eefecb99815eb7cb43f842feb6e3a`
- **Result:** verified

Task commits:

| Task | Commit | Summary |
| --- | --- | --- |
| P1.T1 | `27ba620` | `fix(scheduler): persist pre-prayer reminder watermark` |
| P1.T2 | `feabf45` | `fix(scheduler): harden stale-drop watermark persistence` |
| P1.T3 | `e31d9b5` | `docs(scheduler): note persisted reminder watermark fix` |

## What changed

- `src-tauri/src/scheduler/mod.rs` (only code file touched):
  - `REMINDER_REMINDED_THROUGH_KEY = "reminder_reminded_through"` in the existing `settings` table via `rafiq_core::storage::SettingsRepo`; values are RFC3339 UTC (`...Z`).
  - `load_reminded_through`: valid value loads; missing row yields `None`; empty/unparseable values are logged (`eprintln!`) and treated as absent without deleting the row or stopping the scheduler.
  - `persist_reminded_through`: monotonic upsert — a later stored instant is never lowered by an older advance; an unparseable stored value counts as absent and is replaced on the next advance.
  - `SchedulerCore::with_reminded_through` seeds the core; `spawn_scheduler` loads the persisted watermark under the DB lock at startup (lock failure logs and starts unseeded).
  - `Tick::DropStaleReminder { instant }` marks a retained reminder dropped past the 30-second tolerance (previously a bare `Tick::Skip`).
  - `SchedulerCore::on_tick_with_persistence` is the production tick used by the loop: a due reminder returns `Tick::FireReminder` only after the persist closure succeeds, so the loop can only reach `fire_reminder` with a durable record; on failure it logs and degrades to `Tick::Skip` with the advanced in-memory watermark retained. A stale drop attempts one best-effort persist, logs on failure, keeps the guard, and never notifies. At most one settings write per watermark advance; no retry loop.
- `CHANGELOG.md`: `[Unreleased]` → `Fixed` entry describing the duplicate-reminder fix.

No schema migration (`SCHEMA_VERSION` stays 4), no new Tauri command (contract stays 58), no frontend, dependency, or backup-format changes.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (targeted, red) | `cargo test -p rafiq --lib watermark` | 1 | T1 tests written first failed to compile against the old in-memory-only code (missing `REMINDER_REMINDED_THROUGH_KEY`, `load_reminded_through`, `persist_reminded_through`, `with_reminded_through`, `on_tick_with_persistence`), confirming the regression tests fail pre-fix. |
| unit (targeted, red) | `cargo test -p rafiq --lib watermark` | 1 | T2 tests written first failed to compile (`Tick::DropStaleReminder` not found) before the stale-drop implementation. |
| unit (targeted) | `cargo test -p rafiq --lib watermark` | 0 | 13 watermark-named tests pass (10 after T1, 13 after T2). |
| unit (targeted) | `cargo test -p rafiq --lib scheduler::` | 0 | All scheduler tests pass: 67 after T1, 70 after T2. |
| static + unit + audit (phase gate) | `pnpm verify` | 0 | 10/10 steps passed in 147.66s: `check:versions`, `check:ui` (Biome 270 files + `tsc --noEmit`), Vitest (67 files / 816 tests), `test:packs` (7), `test:audit` (38), `test:diff-coverage` (21), `test:native-smoke` (89), `test:schema-compat` (13), `check:rust` (`cargo fmt --all --check` + workspace Clippy `-D warnings`), `cargo test --workspace` (221 app unit incl. the 58-command contract tests, 6 storage integration, 321 `rafiq-core`, 1 pack-startup seeding). |

Formatting was applied with `cargo fmt --all` between edits (`cargo fmt --all --check` passes inside `pnpm verify`).

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Valid RFC3339 `reminder_reminded_through` loads into a fresh core; missing row loads `None`; malformed/empty loads as absent and still yields a valid core. | `watermark_loads_valid_missing_malformed_and_empty_values` in `src-tauri/src/scheduler/mod.rs` (also asserts the malformed row is left in place). | pass |
| AC-2 | Due within-tolerance fire stores T; stale-drop advance stores T; an older advance never lowers a later stored/in-memory watermark. | `due_reminder_persists_watermark_before_it_may_fire`, `stale_reminder_drop_persists_watermark` (incl. later-value retention), `watermark_persistence_is_monotonic`, pre-existing `mark_reminded_never_moves_the_watermark_backward`. | pass |
| AC-3 | Restart + shortened lead regression: first core handles T and persists it; fresh core from the same DB at `now = T-10m` with a 5-minute lead selects no reminder for T. | `watermark_survives_restart_with_a_shortened_lead` (lead 15 fires at T-15, restart at T-10, lead 5 → `select_next_target` yields only the prayer stage). Written first; failed against old code, passes after. | pass |
| AC-4 | Persistence failure before a due notification: no notification, no panic, in-memory watermark remains advanced, subsequent ticks do not re-fire T. | `watermark_persistence_failure_skips_due_reminder_and_keeps_guard` (deterministic seams: a connection with no `settings` table so the real `persist_reminded_through` errors, plus a bare failing closure). The production wrapper returns `FireReminder` only after a successful persist, and the loop calls `fire_reminder` only on that variant. | pass |
| AC-5 | Persistence failure during a stale drop: no notification, in-memory watermark remains advanced, scheduler stays usable for later targets. | `watermark_persistence_failure_on_stale_drop_keeps_guard_and_usable` (later Asr target still waits and fires). | pass |
| AC-6 | `pnpm verify` passes; `SCHEMA_VERSION` remains 4; command-contract guard remains 58; `CHANGELOG.md` has an `[Unreleased]` entry. | `pnpm verify` exit 0 (10/10, incl. contract tests); `crates/rafiq-core/src/storage/db.rs:10` `pub const SCHEMA_VERSION: i64 = 4;`; `src-tauri/src/commands.rs:169` `EXPECTED_COMMANDS: [&str; 58]`; `CHANGELOG.md` `[Unreleased]` → `Fixed` entry. | pass |

## Evidence paths

- This report: `conductor/tracks/20261218-persist-pre-prayer-reminder-watermark/verification/phase-1.md`
- Code: `src-tauri/src/scheduler/mod.rs`
- Changelog: `CHANGELOG.md` (`[Unreleased]` → `Fixed`)

## Deviations

None. Only the two `Touches` files were changed for code/docs, plus this evidence file.

## Notes

- Failure semantics implemented exactly as specified: persist-before-notify on due fire (failure → log, skip notification, in-memory guard retained, scheduler continues, no tight loop because the target is cleared and the watermark suppresses re-selection); stale drop persists best-effort (failure → log, guard retained, no notification).
- Actual OS notification display remains a manual/native verification exception (per `conductor/workflow.md`); the deterministic unit tests cover the scheduler decision and persistence boundary, including the mock-app fire-path test already in the module.
- One pre-existing scheduler test (`reminder_resumed_late_is_skipped_never_fired_late`) was updated to expect the new internal `Tick::DropStaleReminder` variant from the pure `on_tick`; its observable behavior (never fired late, at-time prayer still fires) is unchanged and still asserted.
