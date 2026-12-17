# Persist Pre-Prayer Reminder Watermark - Implementation Plan

> **Branch:** `fix/20261218-persist-pre-prayer-reminder-watermark`
> **Base:** `main` @ `cfe5d5ed5c9c653c5fae27cbfe485fe9399b59e8`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Persist the Reminder Watermark Across Restarts

- **Goal:** The scheduler durably records every watermark advance in the
  existing `settings` table, loads it at startup, and upholds at-most-once
  reminders across restart and lead changes, including all specified failure
  paths.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-5, FR-6, FR-7, NFR-1, NFR-2, NFR-3, NFR-4, AC-1, AC-2, AC-3, AC-4, AC-5, AC-6
- **Touches:** `src-tauri/src/scheduler/mod.rs`, `CHANGELOG.md`
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **P1.T1: Add persisted watermark storage and restart regression tests** - covers: FR-1, FR-2, FR-3, FR-6, AC-1, AC-2, AC-3
  - [x] **P1.T1.1: Write failing tests first for watermark load and persistence**
    - Cover valid RFC3339 UTC `reminder_reminded_through` loading into a fresh
      scheduler core, missing row as `None`, and malformed/empty row logged and
      treated as absent.
    - Cover persisting a due within-tolerance reminder and the restart +
      shortened-lead regression (fresh core from the same DB selects no reminder
      for the already handled prayer instant).
    - Cover monotonic writes: an older instant never overwrites a later stored
      or in-memory watermark.
  - [x] **P1.T1.2: Implement watermark persistence and startup/fire integration**
    - Add narrowly scoped scheduler helpers using the existing
      `rafiq_core::storage::SettingsRepo` to read/parse and monotonically
      upsert the RFC3339 UTC value under `reminder_reminded_through`.
    - Initialize the production scheduler from the persisted value and persist
      the advance before showing a due reminder. Keep timing, tolerance,
      notification formatting, and scheduling selection unchanged.
    - Run the targeted scheduler Rust tests and commit the task.

- [x] **P1.T2: Harden stale-drop and persistence-failure paths** - covers: FR-3, FR-4, FR-5, FR-6, NFR-3, AC-2, AC-4, AC-5
  - [x] **P1.T2.1: Write failing tests for stale drops and write failures**
    - Cover persisting a stale-drop (>30 s tolerance) advance and retaining the
      maximum watermark.
    - Use a deterministic persistence-failure seam to assert: a failed write
      before a due notification skips the notification without panic, keeps the
      advanced in-memory guard, and does not re-fire on subsequent ticks; a
      failed stale-drop write logs/continues without panicking or emitting a
      notification.
  - [x] **P1.T2.2: Implement failure-safe persistence handling**
    - Persist stale-drop advances; apply the selected skip-and-continue
      semantics on write failure with no retry burst or tight loop; keep all
      errors logged and non-panicking.
    - Run the targeted scheduler tests and commit the task.

- [x] **P1.T3: Document the fix and confirm invariants** - covers: FR-7, NFR-1, NFR-2, NFR-4, AC-6
  - [x] **P1.T3.1: Add the `[Unreleased]` changelog entry and confirm invariants**
    - Add a `CHANGELOG.md` `Fixed` entry describing persisted pre-prayer
      reminder watermark behavior.
    - Confirm `SCHEMA_VERSION` remains 4 and no Tauri command, frontend,
      dependency, or backup format changes were introduced.
    - Run the relevant checks and commit the task.

**Result:** verified
**Checkpoint:** 41d0f18
**Evidence:** conductor/tracks/20261218-persist-pre-prayer-reminder-watermark/verification/phase-1.md

### Phase R1: Review Fixes (Round 1)

**Goal:** Address review findings F1–F3: evidence the changed-line coverage
gate, run the track-end verification layers, and remove the redundant binding —
without changing the persisted-watermark behavior.

**Covers:** FR-1, FR-2, NFR-4 (finding refs: F1, F2, F3 in `review.md`)

**Touches:**
- `src-tauri/src/scheduler/mod.rs`
- `conductor/tracks/20261218-persist-pre-prayer-reminder-watermark/verification/integrated.md`

**Verification:** `pnpm verify` (plus `pnpm coverage:diff --base origin/main`,
`pnpm audit:ci`, `pnpm build`, `pnpm e2e`, `pnpm native:smoke` recorded as
evidence; see tasks)

- [x] **R1.T1: Cover the remaining watermark branches and extract testable startup/persist helpers** - covers: FR-1, FR-2, NFR-4
  - [x] **R1.T1.1: Add the malformed-stored-value persist test**
    - Call `persist_reminded_through` over an unparseable stored watermark;
      assert the value is replaced and a later advance is retained (covers the
      replacement branch, lines 211–213).
    - Also cover the `load_reminded_through` DB-read error branch (192–194)
      via a settings-less connection.
  - [x] **R1.T1.2: Extract the startup load and persist closure into helpers**
    - Add small helpers taking `&Mutex<Connection>` (the `AppState.conn` type):
      a startup-load helper (lock → `load_reminded_through`, lock error logged,
      `None`) and a persist helper (lock → `persist_reminded_through`, errors
      mapped to `String`).
    - Rewire `spawn_scheduler` to call the helpers (removes the F3 redundant
      binding); behavior unchanged.
    - Test both helpers directly, including a poisoned-mutex error path.
  - [x] **R1.T1.3: Run targeted tests, `pnpm verify`, and the coverage gate**
    - `cargo test -p rafiq --lib watermark` and the new helper tests pass.
    - `pnpm verify` exits 0.
    - Run `pnpm coverage:diff --base origin/main` and record the result
      honestly (local Windows llvm-cov omits app-crate files from Cobertura;
      note it if it persists — CI is authoritative).
    - Commit the task.

- [x] **R1.T2: Run track-end verification layers and correct integrated evidence** - covers: NFR-4
  - [x] **R1.T2.1: Run `pnpm audit:ci`, `pnpm build`, `pnpm e2e`, `pnpm native:smoke`**
    - Run each on the R1 head; record command/exit/summary.
  - [x] **R1.T2.2: Update `verification/integrated.md`**
    - Replace the "no remaining unexecuted layers" claim with the actual
      executed layers and results (including the coverage result from R1.T1.3).
    - Write the phase evidence to `verification/phase-R1.md` and commit.

**Result:** verified
**Checkpoint:** e8514e8
**Evidence:** conductor/tracks/20261218-persist-pre-prayer-reminder-watermark/verification/phase-R1.md

<!--
The primary appends after acceptance:
**Result:** verified
**Checkpoint:** <short-sha>
**Evidence:** conductor/tracks/20261218-persist-pre-prayer-reminder-watermark/verification/phase-R1.md
-->
