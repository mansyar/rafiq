# Review: Persist Pre-Prayer Reminder Watermark

- **Track:** `20261218-persist-pre-prayer-reminder-watermark`
- **Type:** bug
- **Branch:** `fix/20261218-persist-pre-prayer-reminder-watermark`
- **Range:** `cfe5d5ed5c9c653c5fae27cbfe485fe9399b59e8..8edca1e`
- **Date:** 2026-12-18
- **Verdict:** `PASS` (round 1 delta re-review; F1–F3 validated-fixed)

## Summary

The watermark persistence fix is correct and tightly scoped: the reminder
watermark is persisted monotonically in the existing `settings` table, seeded
into `SchedulerCore` at startup, persisted before a due reminder may fire, and
best-effort persisted on stale drops with the specified skip-and-continue
failure semantics. All FR/AC behavior is implemented with deterministic tests.
No Critical or High findings. Under `review.strict: true`, the two Medium
findings (F1 changed-line coverage evidence, F2 missing track-end verification
layers) and the Low nit (F3) must be fixed in review-fix round R1 before the PR.
Primary validation note on F1: locally on Windows, `cargo llvm-cov
--workspace` omits the app crate from its Cobertura report (only `rafiq-core`
files appear; `pnpm coverage:diff --base origin/main` reports Rust 0/142), so
the local percentage cannot be measured directly — CI (Ubuntu) generates the
app coverage. The underlying uncovered production lines are real regardless.
Fix round R1 (checkpoint `e8514e8`) extracted the locked startup/persist
helpers, added deterministic tests for the previously uncovered branches, and
ran all track-end layers. Delta re-review round 1: `PASS` — F1, F2, and F3 are
validated-fixed; no new findings in the R1 delta.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `pnpm verify` | pass | `verification/phase-1.md`, `verification/integrated.md` @ `8edca1e` (10/10, reused: no non-`conductor/` diff since checkpoint `41d0f18`) |
| unit | `cargo test -p rafiq --lib watermark` | pass | `verification/phase-1.md` (13 tests) |
| coverage | `pnpm coverage:diff --base origin/main` | fail (local tooling) | Primary R1 re-run: `Rust: 0/156` — Windows llvm-cov omits the app crate locally; CI Ubuntu authoritative; all previously uncovered branches now test-covered (F1 validated-fixed) |
| audit | `pnpm audit:ci` | pass | R1 primary run: 0 Cargo/npm vulnerabilities (`verification/integrated.md`) |
| build | `pnpm build` | pass | R1 run: exit 0, 2496 modules (`verification/phase-R1.md`) |
| e2e | `pnpm e2e` | pass | R1 primary run: 87 passed |
| native | `pnpm native:smoke` | pass | R1 primary run: all packaged-app assertions passed |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1.2 | `watermark_persistence_is_monotonic`, `due_reminder_persists_watermark_before_it_may_fire` | covered |
| FR-2 | P1.T1.2 | `watermark_loads_valid_missing_malformed_and_empty_values`, `watermark_survives_restart_with_a_shortened_lead` | covered |
| FR-3 | P1.T1.2/P1.T2.2 | `due_reminder_persists_watermark_before_it_may_fire` | covered |
| FR-4 | P1.T2.2 | `watermark_persistence_failure_skips_due_reminder_and_keeps_guard` | covered |
| FR-5 | P1.T2.2 | `stale_reminder_drop_persists_watermark`, `watermark_persistence_failure_on_stale_drop_keeps_guard_and_usable` | covered |
| FR-6 | P1.T1.2 | `watermark_survives_restart_with_a_shortened_lead` | covered |
| FR-7 | P1.T3.1 | `CHANGELOG.md` `[Unreleased]` Fixed; schema-compat + 58-command contract in `pnpm verify` | covered |
| NFR-1 | P1.T1.2 | diff (no schema/backup change); `test:schema-compat` | covered |
| NFR-2 | P1.T1.2 | diff (no command/frontend/dep change); contract tests | covered |
| NFR-3 | P1.T1.2/P1.T2.2 | code review; failure-seam tests | covered |
| NFR-4 | P1.T1.2/P1.T2.2/P1.T3.1, R1 | `pnpm verify` 10/10, audit/build/e2e/native pass on R1 head; coverage gate CI-authoritative (local tooling caveat) | covered |
| AC-1 | P1.T1.2 | `watermark_loads_valid_missing_malformed_and_empty_values` | covered |
| AC-2 | P1.T1.2/P1.T2.2 | `due_reminder_persists_watermark_before_it_may_fire`, `stale_reminder_drop_persists_watermark`, `watermark_persistence_is_monotonic` | covered |
| AC-3 | P1.T1.2 | `watermark_survives_restart_with_a_shortened_lead` | covered |
| AC-4 | P1.T2.2 | `watermark_persistence_failure_skips_due_reminder_and_keeps_guard` | covered |
| AC-5 | P1.T2.2 | `watermark_persistence_failure_on_stale_drop_keeps_guard_and_usable` | covered |
| AC-6 | P1.T3.1 | `pnpm verify` exit 0; `SCHEMA_VERSION` 4; 58 commands | covered |

## Findings

Dispositions after R1 delta re-review: F1 validated-fixed, F2 validated-fixed,
F3 validated-fixed. Original findings retained below for the record.

### Critical

- <none>

### High

- <none>

### Medium

- **F1 — Changed-line coverage gate not evidenced; new production lines uncovered**
  - **File:** `src-tauri/src/scheduler/mod.rs:192-194, 211-213, 674-769`
  - **What:** Changed-line coverage was never measured. `pnpm verify` excludes `pnpm coverage:diff` (`test:diff-coverage` only self-tests the parser). Uncovered added production lines: the `spawn_scheduler` startup load + persist closure + `DropStaleReminder` arm (~674–769), the `load_reminded_through` DB-read error branch (192–194), and the `persist_reminded_through` unparseable-replacement branch (211–213). Primary re-run locally: `pnpm coverage:diff --base origin/main` → `Rust: 0/142 covered (0.0%)`, exit 1 (Windows llvm-cov omits app-crate files locally, but the uncovered lines are real). Reviewer estimate ~72% on a correctly generated report.
  - **Why:** The 80% changed-line coverage gate (`conductor/workflow.md` lines 279, 309–315, 349–353) and the PR `diff-coverage` CI job are at risk; NFR-4 is unverified.
  - **Fix:** Add a test persisting an advance over a malformed stored value (covers 211–213; assert replaced and later retained). Cover the load error branch (192–194) via a settings-less connection. Extract the startup load and persist-closure bodies from `spawn_scheduler` into small testable helpers taking `&Mutex<Connection>` (the `AppState.conn` field type) so the real path is exercised without spawning the loop, including a poisoned-mutex error-path test. Re-run targeted tests, `pnpm verify`, and `pnpm coverage:diff --base origin/main`; record results in `verification/phase-R1.md` (and note the Windows llvm-cov app-crate omission honestly if it persists locally).
  - **Requirement:** NFR-4
  - **Test gap:** Malformed-stored-value persist test; load-error and locked-helper error-path tests.

- **F2 — Track-end verification layers missing from integrated verification**
  - **File:** `conductor/tracks/20261218-persist-pre-prayer-reminder-watermark/verification/integrated.md:15-17`
  - **What:** `integrated.md` claims no configured layers remain beyond `pnpm verify`, but `conductor/workflow.md` Definition of Done (lines 472–474) and command table (lines 279–283) require `pnpm audit:ci`, `pnpm build`, `pnpm e2e`, and (Windows) `pnpm native:smoke` at track end. None are recorded.
  - **Why:** Definition of Done item 2 is unsatisfied as written; the packaged Windows startup path this change touches is only exercised by `native:smoke`.
  - **Fix:** In R1, run `pnpm audit:ci`, `pnpm build`, `pnpm e2e`, and `pnpm native:smoke` on the final head; record each command/exit/summary in `verification/phase-R1.md` and update `verification/integrated.md` to replace the "no remaining unexecuted layers" claim.
  - **Requirement:** NFR-4
  - **Test gap:** none (verification evidence gap).

### Low

- **F3 — Redundant binding around the startup load match**
  - **File:** `src-tauri/src/scheduler/mod.rs:676-684`
  - **What:** `let loaded = match ...; loaded` binds a temporary to an immediately returned name.
  - **Why:** Readability nit in new code.
  - **Fix:** Return the match directly (`let loaded_watermark = match state.conn.lock() { ... };`) — subsumed by the F1 helper extraction.
  - **Requirement:** none
  - **Test gap:** none

## Overrides

- <none>

## Plan compliance

Single-phase plan: Phase 1 `verified`, tasks P1.T1–P1.T3 all `[x]`, Result /
Checkpoint `41d0f18` / Evidence present. Final code diff (excluding
`conductor/`) is exactly the `Touches` union (`src-tauri/src/scheduler/mod.rs`,
`CHANGELOG.md`); the only additional committed file is the planned evidence
`verification/phase-1.md`. No task silently dropped. Volume strategy: Large
(399 changed non-conductor lines) — Phase 1 checkpoint diff reviewed, single
phase so no separate cross-phase surface.

## Out of scope

- Local Windows `cargo llvm-cov` omitting the app crate from Cobertura output
  is a tooling/environment observation, not a track defect; CI (Ubuntu) is the
  authoritative coverage report. Noted here so R1 does not chase a local-only
  artifact. If CI's `diff-coverage` job fails after the PR opens, that is
  handled by the CI watch, not by expanding this track's scope.

## Debt

- <none — strict mode: F1/F2/F3 all fixed in R1>

## Doc sync

No documentation changes required (post-review sync assessed):

- `conductor/product.md` already describes the optional pre-prayer reminder
  generically; persisted-watermark behavior is an internal correctness fix with
  no user-visible behavior change beyond the duplicate-reminder bug fix.
- `conductor/tech-stack.md` and `conductor/workflow.md`: no stack, command,
  gate, or convention change (schema stays v4; 58-command contract unchanged).
- User-facing note already shipped in the track: `CHANGELOG.md` `[Unreleased]`
  Fixed entry (P1.T3.1).

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 2 | 1 | 0 |
| 1 (delta) | PASS | 0 | 0 | 0 | 0 | 3 |
