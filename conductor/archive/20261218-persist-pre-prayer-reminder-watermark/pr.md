## Summary

Pre-prayer reminders could fire twice for the same prayer when the app was restarted (or the reminder lead was shortened) after the first reminder: the "already reminded up to" watermark lived only in memory. This change persists that watermark monotonically in the existing SQLite `settings` table (`reminder_reminded_through`, RFC3339 UTC), loads it at scheduler startup, and persists it before a due reminder may fire — so at-most-once reminder delivery survives restarts. Schema stays v4 and the 58-command Tauri contract is unchanged.

## Track

- **ID:** `20261218-persist-pre-prayer-reminder-watermark`
- **Type:** `bug`
- **Spec:** [`conductor/archive/20261218-persist-pre-prayer-reminder-watermark/spec.md`](conductor/archive/20261218-persist-pre-prayer-reminder-watermark/spec.md)
- **Plan:** [`conductor/archive/20261218-persist-pre-prayer-reminder-watermark/plan.md`](conductor/archive/20261218-persist-pre-prayer-reminder-watermark/plan.md)
- **Review:** [`conductor/archive/20261218-persist-pre-prayer-reminder-watermark/review.md`](conductor/archive/20261218-persist-pre-prayer-reminder-watermark/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Persist the Reminder Watermark Across Restarts | Durably record watermark advances in `settings`, load at startup, at-most-once across restart/lead changes | verified | `41d0f18` | Tests written first (red), then implementation; one pre-existing pure-tick test updated for the new `Tick::DropStaleReminder` variant |
| R1 (review fix): Cover watermark error branches | F1 branch coverage via locked helpers, F2 track-end layers, F3 binding cleanup | verified | `e8514e8` | Behavior-preserving helper extraction; `pnpm verify`/audit/build/e2e/native:smoke all pass on R1 head |

## Requirements

- [x] `FR-1` — Watermark persisted as RFC3339 UTC in `settings.reminder_reminded_through`, monotonic (test: `watermark_persistence_is_monotonic`)
- [x] `FR-2` — Startup loads the persisted watermark; missing row → none; malformed/empty → logged and treated as absent (test: `watermark_loads_valid_missing_malformed_and_empty_values`)
- [x] `FR-3` — Advance persisted before a due reminder may fire (test: `due_reminder_persists_watermark_before_it_may_fire`)
- [x] `FR-4` — Persist failure before firing: log, skip notification, keep in-memory guard, no panic/retry burst (test: `watermark_persistence_failure_skips_due_reminder_and_keeps_guard`)
- [x] `FR-5` — Stale-drop advance persisted best-effort; failure logs and continues with no notification (tests: `stale_reminder_drop_persists_watermark`, `watermark_persistence_failure_on_stale_drop_keeps_guard_and_usable`)
- [x] `FR-6` — Lead changes/restarts never clear or reduce the watermark (test: `watermark_survives_restart_with_a_shortened_lead`)
- [x] `FR-7` — `CHANGELOG.md` `[Unreleased]` entry; schema v4 and 58-command contract preserved
- [x] `NFR-1` — No schema/table/backup change; only the optional settings key at runtime
- [x] `NFR-2` — No new commands, frontend, dependencies, network, or telemetry
- [x] `NFR-3` — Existing DB connection path; at most one upsert per advance; never panics on lock/IO/parse errors
- [x] `NFR-4` — All configured verification layers green; deterministic tests, no wall-clock sleeps
- [x] `AC-1`–`AC-6` — Covered by the tests above plus `pnpm verify` (see `review.md` requirements table)

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `pnpm verify` | pass (10/10) | `verification/phase-1.md`, `verification/integrated.md` |
| unit | `cargo test -p rafiq --lib watermark` | pass (17 tests) | `verification/phase-R1.md` |
| audit | `pnpm audit:ci` | pass (0 vulnerabilities) | `verification/integrated.md` |
| build | `pnpm build` | pass | `verification/phase-R1.md` |
| e2e | `pnpm e2e` | pass (87) | `verification/integrated.md` |
| native | `pnpm native:smoke` | pass | `verification/integrated.md` |
| coverage | `pnpm coverage:diff --base origin/main` | CI-authoritative | Local Windows `cargo llvm-cov` omits the app crate from Cobertura (`Rust: 0/156` locally); all previously uncovered branches are now test-covered — see `review.md` F1 disposition |

## Review

- **Verdict:** `PASS`
- **Rounds:** 1 (+ R1 delta re-review)
- **Fixed:** 3 findings (F1 Medium coverage, F2 Medium track-end layers, F3 Low binding nit)
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- R1 extracted `load_startup_watermark`/`persist_watermark` locked helpers (behavior-preserving; exact log/error strings kept and asserted by tests) so the startup/persist error branches are deterministically testable.
- Risk: the ~3 `spawn_scheduler` wiring lines remain uncovered by unit tests by design (`spawn_scheduler` never runs under `cargo test`); all decision/error logic lives in the tested helpers, and the CI changed-line coverage gate is authoritative.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No migration or data rollback needed: existing databases simply stop writing the `reminder_reminded_through` settings key; schema v4 is untouched.
