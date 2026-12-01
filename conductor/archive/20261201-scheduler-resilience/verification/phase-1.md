# Phase 1 Verification — Pure reconciliation engine

| Field | Value |
| --- | --- |
| Track | `20261201-scheduler-resilience` — Make the prayer scheduler resilient to sleep and clock changes |
| Phase | 1 — Pure reconciliation engine |
| Date | 2026-12-02 |
| Branch | `fix/20261201-scheduler-resilience` |
| Phase base | `2c50cb6fb12a28c9e63c277831a2e8cd5780e59b` |
| Phase head | `127bb7a5488e26f56214b4cbe85827499fd37388` |
| Result | **verified** |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static (UI) | `pnpm check:ui` (via phase gate) | 0 | Biome checked 142 files with one pre-existing warning in `e2e/recitation.spec.ts` (unused `page`), non-blocking; `tsc --noEmit` clean |
| unit (frontend) | `pnpm test` (via phase gate) | 0 | 30 files, 276 tests passed |
| static (Rust) | `pnpm check:rust` (via phase gate) | 0 | `cargo fmt --all --check` clean; workspace Clippy `-D warnings` clean |
| unit (Rust) | `cargo test --workspace` (via phase gate) | 0 | 173 `rafiq-core` + 110 app unit + 6 integration tests passed, 0 failed; includes 16 new `scheduler::reconcile` tests |
| gate | `pnpm check:ui && pnpm test && pnpm check:rust && cargo test --workspace` | 0 | Full exact phase command passed end to end |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | A simulated resume 5 minutes after a prayer produces exactly one `Fire`, and one subsequent scheduler tick produces none. | `fires_inside_the_inclusive_grace_window` (+5 min → `Fire`); `second_decision_for_the_same_target_skips_without_moving_the_watermark`; `repeated_ticks_during_grace_fire_only_once` | pass |
| AC-2 | A resume at exactly 10 minutes still fires; at 10 minutes and 1 second it returns `Skip` and emits no reminder. | `fires_inside_the_inclusive_grace_window` (600 s → `Fire`); `skips_one_second_past_the_grace_window` (601 s → `Skip`, watermark stays `None`) | pass |
| AC-4 | A forward clock jump across multiple prayers skips all stale prayers, waits for the next future one, and does not cascade reminders. | `forward_jump_skips_every_stale_target_without_cascading`; `next_target_after_a_skip_waits_from_the_watermark_aware_anchor` | pass |
| AC-5 | A backward clock jump after a prayer fired does not fire it again and does not produce an early reminder. | `backward_clock_cannot_refire_an_handled_target`; `anchor_uses_now_without_a_watermark_and_the_watermark_with_a_backward_clock` | pass |
| AC-7 | While the target is hours away, each wait is capped at 30 seconds and heartbeat ticks do not lock the database. | Decision layer: `waits_for_a_target_hours_away_at_the_heartbeat_cap`, `waits_are_always_positive_and_bounded_for_future_targets`, `sub_millisecond_remainders_round_up_to_one_millisecond`. The database-lock property belongs to the runtime loop in Phase 2 | pass (phase scope) |

## Functional Requirements Covered

| ID | Requirement | Evidence | Status |
| --- | --- | --- | --- |
| FR-1 | Reconcile at least every 30 seconds regardless of target distance. | `MAX_WAIT` = 30 s; every `Wait` is capped and positive in `waits_are_always_positive_and_bounded_for_future_targets` | pass (decision layer) |
| FR-2 | Pure decision function classifies `Wait`, `Fire`, or `Skip` from injected instants. | `ReconcileState::decide(now, scheduled)` in `reconcile.rs`; no clock, I/O, or OS calls | pass |
| FR-3 | `Fire` when `0 <= now - instant <= 600 s` and not already fired. | `fires_at_the_exact_target`, `fires_inside_the_inclusive_grace_window` | pass |
| FR-4 | `Skip` when age > 600 s. | `skips_one_second_past_the_grace_window`, `skips_long_suspends` | pass |
| FR-5 | Last-fired watermark blocks re-firing at or before it. | `second_decision_for_the_same_target_skips_without_moving_the_watermark`, `skip_does_not_move_the_watermark`, `backward_clock_cannot_refire_an_handled_target` | pass |
| FR-6 | Forward jump fires once inside grace and skips older; backward jump never fires early or re-fires. | Forward-jump and backward-clock tests above; anchor tests | pass |
| FR-10 | No spin, negative sleep, or repeated fire while catching up. | All waits are positive and <= 30 s; repeated ticks during grace return `Skip`; stale targets skip without a cascade | pass (decision layer) |

## Tasks

| Task | Status | Evidence |
| --- | --- | --- |
| P1.T1 — Add the reconciliation module and state contract | done | `127bb7a` — `Reconcile`, `GRACE` = 600 s, `MAX_WAIT` = 30 s, `ReconcileState::decide`, `anchor` |
| P1.T2 — Test grace and wait boundaries | done | Exact target, +5 min, +10 min, +10 min 1 s, +30 min, +2 h; positive/bounded wait assertions |
| P1.T3 — Test the last-fired watermark | done | Same-target re-decision, repeated ticks, backward clock |
| P1.T4 — Test forward jumps and multiple stale prayers | done | Five stale targets skipped; next future target waits from the anchor |

## Files Changed

- `src-tauri/src/scheduler/reconcile.rs` (new module and unit tests)
- `src-tauri/src/scheduler/mod.rs` (`pub mod reconcile;` declaration only)
- `conductor/tracks/20261201-scheduler-resilience/verification/phase-1.md` (this report)

## Deviations

None. No change outside the phase `Touches`, no new dependency, no production loop change, and no Conductor state edit.

## Notes

- The module is pure: it takes `now`, `scheduled`, and a stored watermark, and returns `Wait(Duration)`, `Fire`, or `Skip`. It does not call `Utc::now()`, sleep, touch SQLite, or depend on Tauri.
- `GRACE` is compared inclusively as a `std::time::Duration`, so exactly 600 s fires and 600.001 s skips without integer-second truncation.
- A future remainder is rounded up to whole milliseconds with `div_ceil`, then clamped to `[1 ms, 30 s]`, so a sub-millisecond remainder can never produce a zero-length wait.
- The watermark check runs before the grace check, so a target at or before `last_fired` is `Skip` even when its age would otherwise qualify for `Fire`. `Skip` never mutates the watermark.
- The phase gate was run twice: the first run failed only on `cargo fmt --all --check` formatting in the new module; formatting was applied and the second run passed. No behavior changed between runs.
- Biome's single warning in `e2e/recitation.spec.ts:285` is pre-existing, outside this phase's `Touches`, and does not fail `pnpm check:ui`.
- Test totals after this phase: 289 Rust tests (173 `rafiq-core` + 110 app unit + 6 integration) and 276 Vitest tests in 30 files. The app unit count includes the 16 new reconciliation tests.
- The evidence file is committed separately from the code commit; the phase head above identifies the implementation commit.

## Primary verification

Verified independently by the primary agent at code head `767d6e6` on `fix/20261201-scheduler-resilience`.

- `git diff --name-only 2c50cb6..HEAD` listed exactly the three reported files: `reconcile.rs`, `scheduler/mod.rs`, and this evidence file. No unreported file changed; the worktree was clean.
- The exact phase gate `pnpm check:ui && pnpm test && pnpm check:rust && cargo test --workspace` exited 0.
- Biome checked 142 files with only the pre-existing `e2e/recitation.spec.ts:285` warning; `tsc --noEmit` was clean.
- Vitest passed 30 files / 276 tests.
- Workspace rustfmt and Clippy `-D warnings` were clean.
- Rust tests passed 289 total: 173 `rafiq-core`, 110 app unit (16 reconciliation tests), 6 storage integration, 0 failed. This matches the corrected evidence count.
- The implementation is pure: `reconcile.rs` imports only `chrono` and `std::time::Duration`; it performs no clock read, sleep, Tauri, or SQLite access. `scheduler/mod.rs` adds only the module declaration.
- Boundary review confirmed inclusive 600-second grace, 601-second skip, positive waits capped at 30 seconds, watermark-before-grace ordering, a `Skip` that does not move the watermark, and an anchor of `max(now, last_fired)`.
- No deviation was required.
