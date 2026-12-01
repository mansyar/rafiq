# Phase R1 Verification — Review fixes

| Field | Value |
| --- | --- |
| Track | `20261201-scheduler-resilience` — Make the prayer scheduler resilient to sleep and clock changes |
| Phase | R1 — Review fixes (F1–F3) |
| Date | 2026-12-02 |
| Branch | `fix/20261201-scheduler-resilience` |
| Phase base | `e61c65f54483743f2d333b0e79de263ad27d4522` |
| Result | **verified** |

## Finding-to-fix

| ID | Severity | Finding | Fix | Status |
| --- | --- | --- | --- | --- |
| F1 | Medium | The reschedule test retained a far-future `asr` target, so a reschedule while an overdue, in-grace target is retained (AC-6) was untested; the intentional drop at `Ok(_) => core.clear_target()` was undocumented. | Added `reschedule_drops_an_overdue_in_grace_target_without_firing`: a control core shows the retained `dhuhr` `12:00` target fires at `12:05` (inside 600 s grace), the reschedule path (`clear_target`) instead returns `NeedTarget`, selection from the anchor moves to `isha` `13:00` → `Wait(MAX_WAIT)`, and re-offering `dhuhr` `12:00` past grace returns `Skip`. Kept the far-future `reschedule_during_a_wait_needs_a_target_instead_of_firing`. Extended the `Ok(_)` arm comment to document the intentional drop. | done |
| F2 | Low | `heartbeat_ticks_never_fire_a_far_target` used one constant instant for 120 ticks, proving only the negative case (AC-7). | Kept that negative test and added `heartbeat_progression_fires_exactly_once_at_the_target`: `11:59:40` → `Wait(20 s)`, `11:59:59` → `Wait(1 s)`, `12:00:00` → `Fire { dhuhr, 12:00Z }`, then `NeedTarget`. | done |
| F3 | Low | `next_day_target_waits_at_the_cap_after_a_stale_skip` hand-set tomorrow's Fajr instead of exercising the selection path (FR-7). | After the stale `isha` skip the test now calls `next_prayer_including_tomorrow(&day("2026-12-01"), &day("2026-12-02"), core.anchor(now))`, asserts `("fajr", 2026-12-02T02:00:00Z)`, feeds that pair into `set_target`, and asserts `Wait(MAX_WAIT)`. Added a small `day(date)` fixture so selection crosses midnight with the test's 2026 instants. | done |

## Commands

Run after the edits on branch `fix/20261201-scheduler-resilience` at 2026-12-02, from the repository root.

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static (UI) | `pnpm check:ui` | 0 | Biome checked 142 files with the one pre-existing `e2e/recitation.spec.ts:285` unused-parameter warning (outside this phase); `tsc --noEmit` clean |
| unit (frontend) | `pnpm test` | 0 | 30 files, 276 tests passed |
| static (Rust) | `pnpm check:rust` | 0 | `cargo fmt --all --check` clean; workspace Clippy `--all-targets --all-features -- -D warnings` clean |
| unit (Rust) | `cargo test --workspace` | 0 | 300 passed, 0 failed (121 app unit + 0 main + 6 integration + 173 `rafiq-core` + 0 doc-tests) |
| gate | `pnpm check:ui && pnpm test && pnpm check:rust && cargo test --workspace` | 0 | Full exact phase command passed end to end |

## Rust test totals

| Suite | Passed | Failed |
| --- | --- | --- |
| `rafiq` app unit tests | 121 | 0 |
| `rafiq` main | 0 | 0 |
| integration tests | 6 | 0 |
| `rafiq-core` | 173 | 0 |
| doc-tests | 0 | 0 |
| **Total** | **300** | **0** |

The app unit count grew from 119 to 121 because two tests were added (F1 and F2); F3 extends an existing test in place. The scheduler unit module now runs 24 tests (`scheduler::tests::*`) plus 16 `scheduler::reconcile::tests::*`, 40 in total, all passing.

## Test-first check

The new assertions were written against the old test shapes first:

- F1: no prior test cleared a retained target that was already due; the new control assertion proves the retained `12:00` target fires at `12:05`, so the reschedule's `NeedTarget` is the behaviour under test rather than a vacuous empty-target tick.
- F2: the old test never advanced its injected clock to the target instant, so it could only observe `Wait(MAX_WAIT)`; the new sequence observes the below-cap remainder, the final second, the single `Fire`, and the following `NeedTarget`.
- F3: the old test wrote `("fajr", 2026-12-02T02:00:00Z)` directly; the new test derives that pair from `next_prayer_including_tomorrow` (selection at the anchor), so the assertion fails if cross-midnight selection regresses.

All new assertions pass against current production code; no production behaviour was changed other than the F1 comment.

## Deviations

1. **F1 step 5 tick instant.** The brief asked to re-offer the same `dhuhr` `12:00` instant at `now = 12:05` and assert `Skip`. That is impossible without a production change: `12:05 − 12:00 = 300 s ≤ GRACE (600 s)`, so `ReconcileState::decide` returns `Fire`, and `clear_target()` deliberately does not advance the watermark. Asserting `Skip` at `12:05` would require advancing the watermark on a reschedule drop, which this phase forbids. The test therefore proves the drop at `12:05` (control fires, rescheduled core is `NeedTarget`, selection moves to `isha`) and asserts the literal `Skip` for the same prayer/instant once its grace window has expired, at `12:11` (661 s past `12:00`). Production selection starts strictly after the `12:05` anchor, so the dropped instant is never re-offered inside grace; the post-grace re-offer proves it is treated as stale if it ever is.
2. **F2 final wait value.** The brief wrote `Wait(MAX_WAIT)` at `11:59:59` but also allowed "assert the exact 1-second wait if preferred". The test asserts `Wait(Duration::from_secs(1))`, which is the actual, correct remainder; `Wait(MAX_WAIT)` would be 30 s and false.
3. **New fixture.** The F3 brief anticipated existing fixtures might not produce the stated result; `simple_day()`/`simple_tomorrow()` use 2025 instants and the scenario uses 2026, so `day(date)` was added. Existing fixtures and tests are unchanged.

No dependency, schema, command, frontend, or product change. Only `src-tauri/src/scheduler/mod.rs` and this evidence file were modified; `git diff --check` exited 0.

## Notes

- The reschedule comment now records that a settings change intentionally discards a retained target even when it is already due but not yet fired, and that recomputation selects strictly after the watermark-aware anchor, so the dropped instant is never re-offered.
- `cargo test -p rafiq --lib "scheduler::tests::"` reports 24 passed after the edits.
- Vitest and the Biome warning are unchanged from Phase 2; no frontend file was touched.

## Primary verification

Run independently by the primary agent at `ff4829f` on 2026-12-02 after inspecting the complete diff against `e61c65f`.

```text
pnpm check:ui && pnpm test && pnpm check:rust && cargo test --workspace
```

| Layer | Exit | Result |
| --- | --- | --- |
| `pnpm check:ui` | 0 | 142 files checked; only the pre-existing `e2e/recitation.spec.ts:285` warning. tsc clean. |
| `pnpm test` | 0 | 30 files / 276 tests. |
| `pnpm check:rust` | 0 | fmt clean; workspace Clippy `-D warnings` clean. |
| `cargo test --workspace` | 0 | 300 passed, 0 failed: 121 app + 0 main + 6 integration + 173 core. |

`git diff --check e61c65f..HEAD` exited 0. The range contained only `src-tauri/src/scheduler/mod.rs` and this evidence file. The diff adds tests and one comment; no production logic changed. The F1 control proves a retained overdue-in-grace target would fire, the reschedule path yields `NeedTarget`, and selection moves to the next future prayer. The F2 sequence observes 20 s, 1 s, one `Fire`, then `NeedTarget`. F3 derives tomorrow's Fajr through `next_prayer_including_tomorrow`.

Result: **accepted** with the three documented deviations.

