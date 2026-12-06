# Phase 1 Verification — Backend Tray and Scheduler Freshness

- Track: `20261206-freshness-gaps` — Close Residual Location-Cache, Log-Range, and Tray-Label Freshness Gaps
- Phase: 1 — Backend Tray and Scheduler Freshness
- Date: 2026-12-06
- Branch: `fix/20261206-freshness-gaps`
- Phase base: `4654e856488319a378ebd44c6132ec237d17588a`
- Head (this phase): `8b1d149` (code commits `4490eb0`, `8b1d149`)
- Result: **verified** (scoped phase contract met; see AC-5 note on the out-of-scope changelog entry)

## Commands

| Layer | Command | Exit | Summary |
|-------|---------|------|---------|
| format | `cargo fmt --all --check` (inside `pnpm check:rust`) | 0 | All Rust sources formatted. |
| lint | `cargo clippy --workspace --all-targets --all-features -- -D warnings` (inside `pnpm check:rust`) | 0 | No warnings. |
| rust unit | `cargo test --workspace` | 0 | `src-tauri` lib 180/180, `src-tauri` main 0/0, `tests/storage.rs` 6/6, `rafiq_core` lib 260/260, doc tests 0/0; 0 failures. |
| phase gate | `pnpm check:rust && cargo test --workspace` | 0 | Final run of the exact brief command passed end-to-end. |
| coverage report | `cargo llvm-cov --workspace --all-features --cobertura --output-path .conductor/evidence/phase-1-cobertura.xml` | 0 | Cobertura report generated; same 452 tests passed under instrumentation. |
| changed-line gate | `pnpm coverage:diff --base HEAD --cobertura .conductor/evidence/phase-1-cobertura.xml` | 0 | Rust 75/75 changed executable lines covered (100.0%), above the 80% threshold; `src-tauri/src/tray/runtime.rs` excluded by documented policy. |

The gate was run three times: attempt 1 failed `cargo fmt --all --check`, fixed with `cargo fmt --all`; attempt 2 failed Clippy `-D warnings` for an unnecessary `mut` on test `conn` bindings, fixed by removing `mut`; attempt 3 exited 0. This stays within the brief's two-retry limit.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|----|-----------|----------|--------|
| FR-1 | Successful location, preference, and schedule-affecting setting writes reschedule and refresh the tray after dropping `conn` | `mutate_then_sync` scopes the guard; production hooks call `request_reschedule()` then `refresh_once(&app)` in all three commands; `set_location_sync_hook_runs_with_conn_unlocked`, `set_prayer_preferences_sync_hook_runs_with_conn_unlocked`, `schedule_affecting_setting_sync_runs_with_conn_unlocked`, `every_schedule_affecting_setting_key_syncs` | pass |
| FR-2 | Failed writes and unrelated setting keys do not sync; no hook runs while `conn` is held | `failed_location_write_does_not_sync`, `failed_prayer_preferences_write_does_not_sync`, `unrelated_setting_write_does_not_sync`, `failed_setting_write_does_not_sync`, `failed_setting_db_write_does_not_sync`, `poisoned_conn_does_not_sync`; each hook asserts `state.conn.try_lock().is_ok()` | pass |
| FR-6 | `countdown_row` doc comment describes the supplied display offset | `src-tauri/src/tray/mod.rs` now documents the supplied `offset` (resolved location zone, else device offset); commit `8b1d149` | pass |
| NFR-1 | SQLite schema v4 and 51-command IPC contract with unchanged JS arguments | `schema_version_is_four`; `registration_list_matches_the_command_contract` and `registration_list_has_no_duplicate_commands`; `preferences_roundtrip_over_mock_ipc` now invokes `set_location`, `set_setting`, `get_setting` and the two preference commands with unchanged JS-facing argument names on `MockRuntime` | pass |
| NFR-3 | Changed-line coverage >= 80% for Rust with tray-runtime policy exclusion | `pnpm coverage:diff --base HEAD --cobertura ...` → 100.0% (75/75); report at `.conductor/evidence/phase-1-cobertura.xml` | pass |
| AC-1 | Tests prove unlocked-conn sync on success and no sync on error/unrelated keys | Sync-hook unit tests listed under FR-1/FR-2, all passing in the final `cargo test --workspace` run | pass |
| AC-5 | Doc comment accurate and `CHANGELOG.md` records fixes under `## [Unreleased]` | Doc comment fixed (`8b1d149`); `CHANGELOG.md` is a product doc outside this phase's `Touches` and has no `## [Unreleased]` section, so the changelog portion is left to the primary/state phase | partial (scoped portion pass) |

## Evidence paths

- `.conductor/evidence/phase-1-cobertura.xml` — Rust Cobertura report for the changed-line gate.
- `src-tauri/src/commands/settings.rs` — `mutate_then_sync`, `SCHEDULE_AFFECTING_SETTING_KEYS`, `set_setting_with_sync` and settings sync tests.
- `src-tauri/src/commands/location.rs` — `set_location_with_sync` and location sync tests.
- `src-tauri/src/commands/prayer.rs` — `set_prayer_preferences_with_sync`, preference sync tests, and extended `preferences_roundtrip_over_mock_ipc`.
- `src-tauri/src/tray/mod.rs` — corrected `countdown_row` doc comment.
- `src-tauri/src/tray/runtime.rs` — generic `refresh_once<R: Runtime>` (deviation below).
- Commits: `4490eb0` (T1/T2 code and tests), `8b1d149` (T3 doc comment).

## Deviations

| File | Reason |
|------|--------|
| `src-tauri/src/tray/runtime.rs` | One-line signature change (`refresh_once<R: Runtime>(app: &AppHandle<R>)`) plus the `Runtime` import. Required so the three generic `#[tauri::command]` functions compile with both `Wry` in production and `MockRuntime` in the existing IPC test; the body is unchanged. This file is excluded from changed-line coverage by documented policy. |

## Notes

- The deadlock guard is centralised in `mutate_then_sync`: it locks `AppState::conn` only for the mutation, drops the guard, and invokes the hook only on `Ok`. The tray refresh re-locks `conn`, so the hook can never run under a live guard.
- `set_setting` syncs for exactly the five schedule/location-affecting keys (`prayer_calculation_method`, `notification_enabled`, `adhan_enabled`, `prayer_location`, `locale`); other keys persist without side effects.
- `AppHandle<R>` is injected by Tauri as a command argument, so no JS-facing parameter, command name, or command count changed; the 51-command contract test passes.
- No product docs or conductor metadata were edited; the changelog entry required by the broader AC-5 is outside this phase's write scope.

## Primary verification

- **Date:** 2026-12-06
- **Checkpoint:** `4631557` (squashed from `4490eb0`, `8b1d149`)
- **Command:** `pnpm check:rust && cargo test --workspace && pnpm verify`
- **Exit code:** `0`
- **Result:** `verified` — workspace `rustfmt`, Clippy `-D warnings`, 446 Rust tests (180 app lib + 6 integration + 260 `rafiq-core`), 552 Vitest tests, and all script harness tests passed. Accepted minimal deviation in `src-tauri/src/tray/runtime.rs` (`refresh_once<R: Runtime>`).
