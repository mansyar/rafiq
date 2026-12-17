# Persist Pre-Prayer Reminder Watermark - Specification

## Overview

Persist the scheduler's pre-prayer reminder watermark (`reminded_through`) in
SQLite so the at-most-once reminder guarantee survives application restarts and
immediate reminder-lead changes. This closes the accepted limitation recorded
in the 20261212-pre-prayer-reminder review without changing schema version,
Tauri commands, UI, notification formatting, or scheduling policy.

## Problem / Motivation

Today `SchedulerCore` initializes `reminded_through` to `None` in memory. If a
reminder fires for prayer instant T with lead 15 minutes, the app restarts at
T-10 minutes, and the user shortens the lead to 5 minutes, the fresh core has
no memory of T and can schedule a second reminder for the same prayer at T-5.
Users relying on pre-prayer notifications can receive duplicates for the same
prayer, violating the intended at-most-once behavior and reducing trust in
reminders. Leaving this unfixed preserves a known correctness debt in the
shipped reminder feature.

## Goals & Success Metrics

- **Goal:** Every watermark advance is durably recorded in existing SQLite
  `settings` and loaded when the scheduler initializes; restart plus lead
  shortening cannot re-remind an already handled prayer instant.
- **Metric:** Regression tests prove (a) a fresh scheduler initialized from the
  same database suppresses a reminder at or below the persisted watermark after
  the restart-and-shorten scenario, and (b) both fired and stale-dropped
  advances update the persisted value. `pnpm verify` passes; schema stays v4;
  command contract stays at 58 commands.

## Scope

### In Scope

- Persist the scheduler watermark in the existing `settings` table under the
  key `reminder_reminded_through` as an RFC3339 UTC timestamp.
- Load the stored watermark when the production scheduler initializes and
  treat it as the initial `SchedulerCore` watermark.
- Persist every watermark advance: when a reminder fires within tolerance and
  when a stale retained reminder is dropped beyond tolerance.
- Keep the watermark monotonic across writes (never replace a later stored
  instant with an earlier one).
- Follow the selected failure handling: persistence error before a reminder
  logs and skips the notification while retaining the in-memory guard; a
  persistence error on a stale drop logs and keeps the in-memory guard; the
  scheduler continues without crashing or tight-looping.
- Add regression/unit tests covering startup loading, persistence on each
  advance, monotonic updates, invalid stored values, and persistence failures.
- Add a `CHANGELOG.md` entry under `[Unreleased]` describing the bug fix.

### Out of Scope

- No SQLite schema migration or version bump (stays schema v4), no new table.
- No new Tauri command (contract stays at 58), no frontend/UI/i18n or route
  changes.
- No change to reminder lead rules, timing tolerance, notification text,
  notification/adhan channels, prayer gating, or scheduling selection order.
- No UI or setting to clear/edit the watermark; no pruning/expiry policy for
  old watermark values.
- No filtering of the settings row from backup/restore; it travels with the
  existing local database snapshot as an ordinary settings row.
- No retry loop that blocks the scheduler on storage failure.

## Bug Details

- **Reproduction steps:**
  1. Run the scheduler with a location, an enabled prayer, and reminder lead
     set to 15 minutes.
  2. Allow the pre-prayer reminder for prayer instant T to fire at T-15.
  3. Restart the app while T is still in the future (for example at T-10).
  4. Before the next tick, shorten the reminder lead to 5 minutes so the new
     reminder time T-5 is still in the future.
- **Expected behavior:** No second reminder is scheduled or shown for prayer
  instant T because its reminder was already handled.
- **Actual behavior:** The fresh process starts with no watermark and can
  schedule a second reminder for T at T-5, or re-offer a stale retained target
  after a lead change.
- **Root-cause hypothesis:** `spawn_scheduler` creates
  `SchedulerCore::default()` with `reminded_through: None`; the watermark is
  only updated in memory in `SchedulerCore::on_tick` and is never read from or
  written to SQLite.
- **Regression test:** Seed/advance a database through a first scheduler core
  that processes reminder instant T (persisting T), then create a fresh core
  initialized from the same database with `now = T-10m`, lead 5 minutes, and
  upcoming prayer T; assert no reminder target is selected for T. This fails
  against the current in-memory-only code and passes after the fix. Additional
  tests prove stale-drop persistence and monotonic writes.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | The scheduler stores its monotonic UTC watermark in the `settings` table under key `reminder_reminded_through` using an RFC3339 timestamp, and never lowers an existing later value when advancing. | must |
| FR-2 | On scheduler initialization, a valid stored timestamp initializes the watermark; a missing value yields no watermark; an unparseable/empty value is logged and treated as absent without stopping the scheduler. | must |
| FR-3 | When a retained reminder reaches its scheduled instant within the 30-second tolerance (or is already due but not stale), the scheduler advances the watermark and successfully persists it before showing the reminder notification. | must |
| FR-4 | If that persistence fails before notification, the scheduler logs the error, does not show that reminder, retains the advanced in-memory watermark so it is not retried as a new reminder, and keeps running; it does not crash or tight-loop. | must |
| FR-5 | When a retained reminder is older than the reminder tolerance and is dropped as stale, the scheduler advances the watermark and attempts to persist it; if persistence fails it logs and keeps the in-memory guard, with no notification emitted. | must |
| FR-6 | Changing reminder lead (including to 0 and back, or shortening it), changing other settings, or restarting the loop does not clear or reduce the persisted watermark; the persisted value is used on the next startup. | must |
| FR-7 | The fix adds a `CHANGELOG.md` entry under `[Unreleased]` while preserving schema v4 and the existing 58-command Tauri contract. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | No schema migration, table change, or backup-envelope format change; only the optional settings key is added at runtime. |
| NFR-2 | No new Tauri commands, frontend code, dependencies, network access, or telemetry; all data stays in local SQLite. |
| NFR-3 | Persistence uses the existing scheduler database connection path, adds at most one settings upsert per watermark advance (not per tick), and never panics on lock, I/O, or parse errors. |
| NFR-4 | Existing scheduler tests and all configured verification layers remain green; the regression test is meaningful and not timing-dependent through wall-clock sleeps. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | With `reminder_reminded_through` seeded to valid RFC3339 T in an in-memory/test SQLite DB, initializing a scheduler core loads T; with the row absent it loads none; with malformed/empty text it logs/ignores and still produces a valid scheduler core. | FR-1, FR-2 |
| AC-2 | Driving a due within-tolerance reminder stores T in the settings row; driving a stale-drop advance stores T; advancing with an older instant when a later stored/in-memory value exists leaves the later value intact. | FR-1, FR-3, FR-5 |
| AC-3 | Regression: after the first core handles reminder T and persists it, a fresh core initialized from the same DB at `now = T-10m` with lead 5 minutes selects no reminder for T; the test fails on the old in-memory-only implementation and passes after the fix. | FR-2, FR-6 |
| AC-4 | With a persistence failure injected before a due reminder's notification, no notification is emitted, the call does not panic, the in-memory watermark remains advanced, and subsequent ticks do not re-fire T as a new reminder. | FR-3, FR-4 |
| AC-5 | With a persistence failure injected during a stale drop, no notification is emitted, the in-memory watermark remains advanced, and the scheduler remains usable for later targets. | FR-5 |
| AC-6 | `pnpm verify` passes; `SCHEMA_VERSION` remains 4 and the command-contract guard remains 58; `CHANGELOG.md` contains an `[Unreleased]` entry for the duplicate-reminder fix. | FR-7 |

## Edge Cases

- Missing settings row (fresh install/restore) starts with no watermark.
- Empty, truncated, or non-RFC3339 stored value: log and treat as absent; do
  not delete the row or crash.
- Repeated advances with older instants: keep the maximum timestamp.
- Persistence errors from a locked/unavailable DB: log and continue; fire path
  skips notification; no retry burst.
- Reminder lead set to 0 (off): does not create a watermark; setting a positive
  lead later uses the persisted watermark and does not clear it.
- Timezone/DST/location recomputation: watermark is an absolute UTC instant and
  remains effective across schedule recomputation.
- Restored backup or an old settings snapshot may carry an older watermark;
  the scheduler accepts it as the starting value in that snapshot.
- Clock moved backward or a stored future timestamp: the monotonic watermark is
  treated as authoritative; reminders at or before it are suppressed until a
  later instant is selected. No automatic expiry/repair is added.

## Dependencies

- **Tracks:** none
- **External:** none

## Open Questions & Assumptions

- No unresolved interview questions.
- **Assumption:** The scheduler thread is the sole normal writer of
  `reminder_reminded_through`; external settings edits or restore operations
  are snapshots handled as ordinary settings rows.
- **Assumption:** Including the key in local backup/restore (already true for
  all `settings` rows) is acceptable without a special filter.
- **Assumption:** Existing scheduler DB locking and the existing in-memory
  tick design are sufficient; no new thread, channel, or transaction boundary
  is needed.
- **Assumption:** Actual OS notification display remains covered by existing
  manual/native verification; deterministic unit tests cover the scheduler
  decision and persistence boundary.

## References

- `conductor/archive/20261212-pre-prayer-reminder/review.md` (Finding 5)
- `conductor/archive/20261212-pre-prayer-reminder/spec.md`
- `src-tauri/src/scheduler/mod.rs` (`SchedulerCore`, `spawn_scheduler`,
  `fire_reminder`, `REMINDER_TICK_TOLERANCE`)
- `crates/rafiq-core/src/storage/settings.rs`
- `crates/rafiq-core/src/storage/backup.rs`
- `conductor/workflow.md`
