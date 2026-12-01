## Summary

Prayer reminders now reconcile with the wall clock every 30 seconds instead of sleeping until one far-future instant. A reminder missed during sleep, resume, or a clock change fires exactly once inside an inclusive 10-minute grace window, skips silently when stale, and cannot double-fire after a backward clock correction. Rescheduling still wakes the scheduler immediately without firing an unrelated overdue prayer.

## Track

- **ID:** `20261201-scheduler-resilience`
- **Type:** `bug`
- **Spec:** [`conductor/archive/20261201-scheduler-resilience/spec.md`](conductor/archive/20261201-scheduler-resilience/spec.md)
- **Plan:** [`conductor/archive/20261201-scheduler-resilience/plan.md`](conductor/archive/20261201-scheduler-resilience/plan.md)
- **Review:** [`conductor/archive/20261201-scheduler-resilience/review.md`](conductor/archive/20261201-scheduler-resilience/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Pure reconciliation engine | Decide `Wait`/`Fire`/`Skip` from injected time, target, watermark, and grace | verified | `e773740` | 600 s inclusive grace, 30 s maximum wait, positive sub-millisecond waits rounded up to 1 ms |
| 2: Resilient runtime loop and parity | Retain the target, heartbeat every 30 s, clear on fire/skip, recompute from the watermark-aware anchor | verified | `60f7109` | Removed the post-fire sleep; no database work on heartbeat; `fire_prayer` untouched |
| R1: Review fixes | Close one Medium and two Low test gaps | verified | `73fc33e` | Tests plus one clarifying comment; no production behaviour change |

## Requirements

- [x] `FR-1` — Reconcile with the wall clock at least every 30 seconds (`src-tauri/src/scheduler/reconcile.rs`, `src-tauri/src/scheduler/mod.rs`)
- [x] `FR-2` — Pure decision returns `Wait`, `Fire`, or `Skip` from now, target, watermark, and grace
- [x] `FR-3` — Fire only when the target is 0–600 seconds old and not already fired
- [x] `FR-4` — Targets older than 600 seconds emit no notification, adhan, or `prayer-fired`
- [x] `FR-5` — Record a last-fired watermark and never fire at or below it
- [x] `FR-6` — Forward jumps fire once inside grace; backward jumps neither fire early nor re-fire
- [x] `FR-7` — Recompute the next future prayer after fire or skip, including the UTC day boundary
- [x] `FR-8` — `request_reschedule()` wakes immediately without firing an unrelated overdue prayer
- [x] `FR-9` — Notification title/body, timezone, adhan payload, `prayer-fired` payload, and independent toggles unchanged
- [x] `FR-10` — No spin, negative sleep, or repeated catch-up firing
- [x] `NFR-1` — Portable `std`/`chrono` only; no OS power APIs or new dependencies
- [x] `NFR-2` — Sleep and clock changes detected within the next 30-second heartbeat
- [x] `NFR-3` — Heartbeat does not acquire SQLite or recompute prayer times
- [x] `NFR-4` — No network, telemetry, or new persisted data
- [x] `NFR-5` — Deterministic injected-instant tests with no real sleeps
- [x] `NFR-6` — No changes to prayer calculations, command signatures, schema, or non-reminder UI
- [x] `AC-1` — Five minutes late fires once; the next tick produces none
- [x] `AC-2` — Exactly ten minutes fires; ten minutes one second skips
- [x] `AC-3` — Thirty minutes or two hours late skips and schedules the next prayer without signals
- [x] `AC-4` — A forward jump across multiple prayers skips stale targets without cascading
- [x] `AC-5` — A backward jump after a fire neither refires nor fires early
- [x] `AC-6` — Reschedule wakes immediately without firing the retained overdue prayer
- [x] `AC-7` — Waits are capped at 30 seconds; heartbeats do not lock the database
- [x] `AC-8` — Existing notification, timezone, toggle, payload, and prayer-selection tests pass unchanged
- [x] `AC-9` — Configured phase and full workflow gates pass; frontend tests unchanged

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| unit | `pnpm test` / `cargo test --workspace` | pass — 276 Vitest, 300 Rust (121 app + 6 integration + 173 core) | `conductor/archive/20261201-scheduler-resilience/verification/integrated.md` |
| static | `pnpm check:ui` / `pnpm check:rust` | pass — tsc, Biome (one pre-existing warning), rustfmt, Clippy `-D warnings` | `conductor/archive/20261201-scheduler-resilience/verification/integrated.md` |
| integration | `pnpm e2e` | pass — 46 Playwright tests | `conductor/archive/20261201-scheduler-resilience/verification/integrated.md` |
| build | `pnpm build` | pass | `conductor/archive/20261201-scheduler-resilience/verification/integrated.md` |
| package | unsigned `pnpm tauri build` | pass — release binary, MSI, NSIS | `conductor/archive/20261201-scheduler-resilience/verification/integrated.md` |

## Review

- **Verdict:** `PASS`
- **Rounds:** 2
- **Fixed:** 3 findings
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- Desktop packaging used `.conductor/evidence/tauri-unsigned.json` to disable updater artifact creation. Exact signed packaging needs an interactive password for the encrypted updater key and is reserved for release work.
- A backward clock correction after a delivered fire suppresses prayers at or before the watermark until wall time passes it. This is the specified watermark behaviour, not a defect.
- The pre-existing Biome warning in `e2e/recitation.spec.ts:285` remains unchanged and non-blocking.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No schema, persisted-data, or settings migration is involved; reverting restores the previous single-sleep scheduling loop.
