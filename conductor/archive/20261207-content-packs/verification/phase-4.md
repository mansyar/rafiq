# Phase 4 Verification — Tauri IPC Commands, App Startup Wiring & MockRuntime Tests

- **Track:** `20261207-content-packs`
- **Phase:** 4 — Tauri IPC Commands, App Startup Wiring & MockRuntime Tests
- **Date:** 2026-12-07
- **Branch:** `refactor/20261207-content-packs`
- **Base commit:** `c07db4de8d23afd56ce0fde47a568d0c4606dedc`
- **Implementation head:** `843b5e073e7cf3a55175e92f0661c0dd052c5470`
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Versions | `pnpm check:versions` | 0 | 1.6.1 aligned across manifest/Tauri/Cargo. |
| UI | `pnpm check:ui` (`pnpm check` + `pnpm exec tsc --noEmit`) | 0 | Biome clean on 217 files; TypeScript clean. |
| Unit | `pnpm test` | 0 | 52 files, 558 tests passed. |
| Content packs | `pnpm test:packs` | 0 | 6 tests passed. |
| Audit | `pnpm test:audit` | 0 | 29 tests passed. |
| Diff coverage | `pnpm test:diff-coverage` | 0 | 21 tests passed. |
| Native smoke | `pnpm test:native-smoke` | 0 | 79 tests passed. |
| Schema compat | `pnpm test:schema-compat` | 0 | 13 tests passed. |
| Rust | `pnpm check:rust` (`cargo fmt --all --check` + `cargo clippy --workspace --all-targets --all-features -- -D warnings`) | 0 | Formatting and clippy clean. |
| Rust | `cargo test --workspace` | 0 | 194 `rafiq` lib tests (8 new Phase 4 tests), 6 storage integration tests, 289 `rafiq-core` tests, 0 doc tests; `rafiq_lib`/`rafiq` bin 0 tests. |
| Full | `pnpm verify` | 0 | Whole chain green; all counts above reproduced. |

Targeted checks made while fixing compilation, all synchronous and green:

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Rust | `cargo check --workspace --all-targets --all-features` | 0 | All targets compile. |
| Rust | `cargo fmt --all --check` | 0 | No formatting diffs. |
| Rust | `cargo clippy --workspace --all-targets --all-features -- -D warnings` | 0 | No warnings. |
| Rust | `cargo test -p rafiq --lib` | 0 | 194/194 passed. |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-10 | Five content-pack IPC commands exposed (`list_content_packs`, `inspect_content_pack`, `install_content_pack`, `rollback_content_pack`, `reset_content_pack`) | `src-tauri/src/commands/packs.rs` handlers; `src-tauri/src/commands.rs` `register()` and `contract_tests` (56 commands, exact list asserted); `cargo test -p rafiq --lib` | verified |
| NFR-5 | Existing behavior unchanged; SQLite stays schema v4; startup pack load fast | `src-tauri/src/lib.rs` preserves existing state/plugins/scheduler/tray wiring; `pnpm test`, `pnpm test:schema-compat` (13), `pnpm test:audit` (29), `pnpm test:native-smoke` (79) | verified |
| AC-2 | No `include_str!`/`include_bytes!` of `quran.json`/`cities.json`; bundled signed packs resolved as resources and serve queries offline | `src-tauri/src/lib.rs::resolve_bundled_packs_dir` + two unit tests; resource-dir resolution with dev fallback; `pnpm test:packs`, `pnpm verify` | verified (backend scope; packaged-app offline smoke is Phase 5) |
| AC-5 | Import valid signed newer pack stages/activates atomically, preserves previous, reloads live stores | `install_content_pack` → `install_pack_live`; MockRuntime IPC install test using signed 1.1.0 fixtures; `Arc::ptr_eq` live-store assertions; `cargo test -p rafiq --lib` | verified |
| AC-6 | Rollback restores previous live; reset restores bundled live and clears overrides | `rollback_content_pack`/`reset_content_pack` → `rollback_pack_live`/`reset_pack_live`; MockRuntime IPC tests incl. no-previous error; live-store assertions; `cargo test -p rafiq --lib` | verified |
| AC-7 | Corrupt/tampered active pack falls back at startup and reports `recovery_notice` via `list_content_packs` | `PackManager::new_and_sync_stores` at setup; MockRuntime IPC test asserting `recovery_notice` from `list_content_packs`; `cargo test -p rafiq --lib` | verified |

## Evidence paths

- `src-tauri/src/lib.rs` — bundled-pack resource resolution helper (with dev fallback), startup `PackManager` initialization, `PackState` in managed state, two resolver unit tests.
- `src-tauri/src/commands.rs` — `mod packs;`, five command registrations, `PackState`, command contract updated 51 → 56, size-test sources updated 11 → 12.
- `src-tauri/src/commands/packs.rs` — five `#[tauri::command]` handlers, stable `E_*` error code mapping, poisoned-lock recovery, six MockRuntime IPC/unit tests (~115 production lines, under the 400-line budget).
- `conductor/tracks/20261207-content-packs/verification/phase-3.md` — prior phase baseline (command contract 51).

## Deviations

- None affecting the final tree. All changes stayed inside the phase Touches (`src-tauri/src/lib.rs`, `src-tauri/src/commands.rs`, `src-tauri/src/commands/packs.rs`); `src-tauri/tests/**` was not needed because the MockRuntime tests live in `commands/packs.rs` alongside backup.rs's test pattern. No files outside Touches were changed except this evidence file.
- IPC payloads use camelCase `packId` because tauri-macros defaults command argument names to camelCase; the Rust-side handler argument remains `pack_id`.

## Notes

- `pnpm verify` was run five times. The first run failed only on `cargo fmt --all --check` diffs, fixed with `cargo fmt --all`. The second failed to compile `packs.rs` with E0106 (missing lifetime specifier on `manager()`), fixed by making the guard lifetime explicit: `fn manager<'a>(state: &'a State<'a, PackState>) -> MutexGuard<'a, PackManager>`. The third run hit three pre-existing backup tests reporting `E_BUSY` under parallel load (they pass in isolation; no code change made). The fourth run hit Vitest worker timeouts under heavy machine load (again unrelated to this change). The fifth and final run passed with exit 0 with no code changes between the fourth and fifth runs.
- Tests that mutate global Quran/City stores are serialized by a test mutex; install/rollback/reset fixtures are baseline-identical signed packs, so live-reload reachability is asserted with `Arc::ptr_eq`.
- Startup corruption recovery uses an on-disk pre-seed of active 1.1.0 + previous 1.0.0 packs because no embedded-key 1.2.0 fixture exists.


## Primary verification

- **Command:** `pnpm verify`
- **Exit code:** `0`
- **Result:** verified (version check, biome, tsc, 558 Vitest tests, 6 `test:packs` tests, 29 audit tests, 21 diff-coverage tests, 79 native-smoke tests, 13 schema-compat tests, rustfmt, clippy `-D warnings`, 194 `rafiq` lib tests including 8 new Phase 4 tests, 6 storage integration tests, 289 `rafiq-core` tests).
- **Checkpoint:** `8ba1cd6`
