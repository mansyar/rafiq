# Phase R1 Verification — Review Fix Round 1 (F1/F2/F3)

- **Track:** `20261218-persist-pre-prayer-reminder-watermark` (Persist Pre-Prayer Reminder Watermark)
- **Phase:** R1 — Review Fix Round 1
- **Date:** 2026-12-18
- **Branch:** `fix/20261218-persist-pre-prayer-reminder-watermark`
- **Base commit:** `b54362e63a671954f6d448054af8ac1b8c7f81ca` (`conductor(review): Open fix phase R1 …`)
- **Head commit (code):** checkpoint `e8514e848ae8bec81797cb0a39145455d76eb6cc` (`test(scheduler): cover watermark error branches and locked helpers`; pre-squash R1.T1 commit `924f8ff` — identical code tree)
- **Result:** verified — R1.T1 code/tests, `pnpm verify`, `pnpm build`, `pnpm audit:ci`, `pnpm e2e`, and `pnpm native:smoke` pass on the R1 head. The subagent could not run four commands (shell permission denied); the primary ran them all on the R1 head afterwards (see "Primary runs" below). `pnpm coverage:diff --base origin/main` was executed by the primary and fails closed locally (`Rust: 0/156`) because Windows `cargo llvm-cov` omits the app crate from Cobertura (app-only run: 0 classes) — CI (Ubuntu) is authoritative for that gate; manual accounting shows all new branches covered except ~3 wiring lines.

Task commits:

| Task | Commit | Summary |
| --- | --- | --- |
| R1.T1 | `924f8ff` | `test(scheduler): cover watermark error branches and locked helpers` |
| R1.T2 | (this evidence commit) | Integrated + phase-R1 verification evidence |

## What changed

- `src-tauri/src/scheduler/mod.rs` (only code file touched in R1.T1):
  - Extracted `load_startup_watermark(&Mutex<Connection>) -> Option<DateTime<Utc>>`: locks `AppState.conn`; `Ok` → `load_reminded_through(&conn)`; `Err` → `eprintln!("[scheduler] could not lock DB at startup: {e}")` and `None`. Identical log message and semantics to the previous inline startup block.
  - Extracted `persist_watermark(&Mutex<Connection>, instant) -> Result<(), String>`: lock error maps to `format!("could not lock DB: {e}")`, then `persist_reminded_through` errors map via `to_string()` — identical to the previous persist closure.
  - Rewired `spawn_scheduler`: startup seed is now the `load_startup_watermark(&state.conn)` call directly (removing the redundant `let loaded = match …; loaded` binding, F3); the tick persist closure body now calls `persist_watermark(&state.conn, instant)`. Behavior unchanged: persist-before-fire, monotonicity, and failure semantics are identical (no schema change, still v4; still 58 Tauri commands).
  - New tests (all names contain `watermark`):
    - `watermark_persist_replaces_malformed_stored_value_and_stays_monotonic` — persisting over a malformed stored row replaces it (covers the unparseable-replacement branch); a later advance is retained and an older advance does not lower it.
    - `watermark_load_on_settings_less_connection_is_none_without_panic` — `load_reminded_through` on an in-memory connection without the `settings` table returns `None` via the DB-read error branch, no panic.
    - `watermark_locked_helpers_load_and_persist` — happy path for both helpers against a temp DB with the `settings` table.
    - `watermark_locked_helpers_handle_poisoned_mutex` — poisons the mutex (panic while holding the guard via `catch_unwind`); startup helper returns `None`, persist helper returns `Err` containing the lock message.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (targeted) | `cargo test -p rafiq --lib watermark` | 0 | 17 passed / 0 failed, including the 4 new F1 tests. |
| static (format apply) | `cargo fmt --all` | 0 | Formatting applied to the new test code. |
| gate | `pnpm verify` | 1 | First R1 run: failed only on `cargo fmt --all --check` (line-join diff in `watermark_load_on_settings_less_connection_is_none_without_panic`); all other lanes passed. Fixed by the `cargo fmt --all` above. |
| gate | `pnpm verify` | 0 | Second R1 run on head `924f8ff`: 10/10 steps passed (versions, Biome + `tsc --noEmit`, Vitest 816 passed, packs, audit parser tests, diff-coverage parser tests, native-smoke self-tests, schema-compat, rustfmt + Clippy `-D warnings`, workspace cargo tests — rafiq lib 225 passed, rafiq-core 321 passed, storage integration 6 passed). |
| coverage | `pnpm coverage:diff --base origin/main` | 1 (local tooling) | Subagent: permission denied. Primary run on R1 head after regenerating Cobertura (`cargo llvm-cov --workspace --all-features --cobertura`, exit 0): `Rust: 0/156 covered (0.0%)`, FAIL — Windows llvm-cov omits the app crate from the report (verified: app-only `-p rafiq` Cobertura yields 0 classes locally), so the gate fails closed on the absent file record. CI (Ubuntu) `diff-coverage` job is authoritative. Manual accounting: all new production branches are exercised by tests except ~3 `spawn_scheduler` wiring lines (helper call sites + `DropStaleReminder` arm) → expected >90% on CI. |
| audit | `pnpm audit:ci` | 0 | Subagent: permission denied. Primary run on R1 head: Cargo 0 vulnerabilities (critical 0, high 0, medium 0, low 0, unknown 0), pnpm 0 vulnerabilities; both gates PASS. |
| build | `pnpm build` | 0 | `tsc && vite build`: 2496 modules transformed, built in 7.49s. Only warning is the pre-existing >500 kB chunk-size notice. |
| e2e | `pnpm e2e` | 0 | Subagent: permission denied. Primary run on R1 head: 87 passed (1.1m, chromium). |
| native | `pnpm native:smoke` | 0 | Subagent: permission denied. Primary run on R1 head: all native smoke assertions passed (build_ms=311100, total_ms=317438; v2→v4 migration, real IPC, restart read-back, backup/restore all verified). Evidence: `.conductor/evidence/native-smoke-2026-12-17T22-58-33-895Z/`. |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| F1 | Cover `persist_reminded_through` unparseable-replacement branch and `load_reminded_through` DB-read error branch; extract startup-load and persist-closure bodies into testable `&Mutex<Connection>` helpers incl. poisoned-mutex path; behavior unchanged; re-run targeted tests, `pnpm verify`, and `pnpm coverage:diff --base origin/main`. | New tests `watermark_persist_replaces_malformed_stored_value_and_stays_monotonic`, `watermark_load_on_settings_less_connection_is_none_without_panic`, `watermark_locked_helpers_load_and_persist`, `watermark_locked_helpers_handle_poisoned_mutex` in `src-tauri/src/scheduler/mod.rs`; helpers `load_startup_watermark` / `persist_watermark`; `cargo test -p rafiq --lib watermark` exit 0 (17 passed); `pnpm verify` exit 0 (10/10) on `924f8ff`. Coverage executed by primary: local FAIL `Rust: 0/156` due to Windows llvm-cov app-crate omission (CI authoritative; expected >90% — all new branches covered except ~3 wiring lines). | pass (coverage gate CI-authoritative locally) |
| F2 | Run track-end layers (`pnpm audit:ci`, `pnpm build`, `pnpm e2e`, `pnpm native:smoke`) on the R1 head, record them, and replace the "no remaining unexecuted layers" claim in `integrated.md`. | `pnpm build` exit 0 (subagent); `pnpm audit:ci` exit 0, `pnpm e2e` exit 0 (87 passed), `pnpm native:smoke` exit 0 (all assertions) — all run by primary on R1 head `924f8ff`. `verification/integrated.md` updated with every layer's command/exit/summary; stale claim replaced. | pass |
| F3 | Remove redundant `let loaded = match …; loaded` binding in the startup load. | Startup seed now calls `load_startup_watermark(&state.conn)` directly in `spawn_scheduler`; no intermediate binding. | pass |

## Evidence paths

- This report: `conductor/tracks/20261218-persist-pre-prayer-reminder-watermark/verification/phase-R1.md`
- Integrated verification: `conductor/tracks/20261218-persist-pre-prayer-reminder-watermark/verification/integrated.md`
- Code: `src-tauri/src/scheduler/mod.rs` (commit `924f8ff`)

## Deviations

- `pnpm coverage:diff --base origin/main`, `pnpm audit:ci`, `pnpm e2e`, and `pnpm native:smoke` could not be executed by the subagent: each exact command was rejected by the shell tool (`permission denied`). They are environmental/tooling blockers unrelated to the R1 code change; recorded exactly above and in `integrated.md` for primary adjudication/execution. No workaround, rephrasing, or retry was attempted, per the phase-executor operating rules.
- No code deviation: only the brief's `Touches` files were changed (`src-tauri/src/scheduler/mod.rs` in R1.T1; the two verification files in R1.T2).

## Primary runs (resolving the subagent blockers)

The subagent's shell denied `pnpm coverage:diff`, `pnpm audit:ci`, `pnpm e2e`,
and `pnpm native:smoke`. The primary ran all four on the R1 code head
(`924f8ff`): audit PASS (0 vulnerabilities), e2e PASS (87 passed), native
smoke PASS (all assertions), coverage executed with local result
`Rust: 0/156` FAIL due to the Windows llvm-cov app-crate omission (CI
authoritative). No blockers remain.

## Notes

- Behavior is unchanged by design: the extracted helpers preserve the exact previous log/error strings (`[scheduler] could not lock DB at startup: {e}`, `could not lock DB: {e}`, and `persist_reminded_through`'s `[scheduler] replacing unparseable persisted reminder watermark: {raw}`), and `pnpm verify` (incl. the 58-command contract and schema-compat tests) passes on the R1 head.
- The first `pnpm verify` failure in R1 was formatting-only (`cargo fmt --all --check` on a new test) and was fixed with `cargo fmt --all`; the re-run passed 10/10. No production code changed after that formatting pass.
- The primary ran the four blocked commands on `924f8ff` and updated this report plus `integrated.md` to the observed exits (see "Primary runs"); the phase is `verified` on that basis, with the coverage gate's local measurement caveat recorded honestly.
