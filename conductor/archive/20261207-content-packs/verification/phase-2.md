# Phase 2 Verification — Local Pack Manager, Atomic Install, Rollback & Startup Recovery

- **Track:** 20261207-content-packs — Move Quran and city data into content packs with signed manifests and rollback
- **Phase:** 2 — Local Pack Manager, Atomic Install, Rollback & Startup Recovery
- **Date:** 2026-12-07
- **Branch:** `refactor/20261207-content-packs`
- **Base commit:** `aeb509cc990142d93d7da9beda0384f14bc1a619`
- **Head commit at verification:** `f9dc02199c1cdb624c0c9a01f34cbf0acd5c0b2e` (`f9dc021`, after P2.T1–P2.T4; the evidence commit follows)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Change | `cargo fmt --all` | 0 | Formatted the new/edited `packs/*.rs` files; no files outside the phase Touches changed. |
| Rust | `cargo fmt --all --check` | 0 | Format clean after the formatting fix (initial run failed on `error.rs`, `manager.rs`, `mod.rs`). |
| Rust | `cargo clippy --workspace --all-targets --all-features -- -D warnings` | 0 | Clippy clean across workspace, all targets, all features; an unused bundled-dir field was removed before this run. |
| Rust | `cargo test -p rafiq-core packs::manager -- --nocapture` | 0 | 9/9 manager tests passed (install/rotation, downgrade, rollback, reset, both fallback paths, invalid import, restart persistence). |
| Full | `pnpm verify` | 0 | Required verification command, foreground: version check, biome + tsc, Vitest 52 files/557 tests, `test:packs` 6/6, audit 29/29, diff coverage 21/21, native smoke 79/79, schema compat 13/13, `check:rust` (fmt + clippy), `cargo test --workspace` (rafiq 186, storage 6, rafiq-core 287 including all 9 `packs::manager` tests, doc tests). |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-5 / AC-4 | Reject import with `version <=` active version via a typed error; leave active untouched. | `packs/error.rs` `PackError::Downgrade { requested, active }` (message directs user to rollback/reset); `install_pack` checks `compare_versions` before any disk mutation; test `downgrade_is_rejected_and_active_is_unchanged`. | Pass |
| FR-6 / AC-5 (storage half) | Atomically stage/activate under `<app_data_dir>/content-packs/<pack_id>/`, keep active + previous + bundled, failed import leaves active untouched. | `packs/manager.rs`: `CONTENT_PACKS_DIR`, `active.rafiqpack` / `previous.rafiqpack` / `state.json`, `apply_changes` snapshot + reverse-order rollback, `write_atomic` sibling-temp swap; tests `install_advances_version_and_rotates_previous`, `invalid_import_never_mutates_the_active_pack`, `installed_state_survives_a_restart`. Live in-memory store reload is FR-7 / Phase 3. | Pass (Phase 2 scope) |
| FR-8 / AC-6 (lifecycle half) | 1-step rollback to previous; reset to bundled clearing installed overrides; both verified before activation. | `rollback_pack` verifies previous before swapping and errors with `PackError::NoPrevious` when absent; `reset_pack` clears installed active/previous and re-verifies bundled; tests `rollback_restores_previous_and_can_be_repeated`, `rollback_without_previous_is_a_clean_error`, `reset_clears_installed_overrides_and_restores_bundled`. Live query update is FR-7 / Phase 3. | Pass (Phase 2 scope) |
| FR-9 / AC-7 | Startup verifies active → previous → bundled, auto-falls back on corruption/tampering, records a structured recovery notice. | `PackManager::new` verification chain; `RecoveryNotice { reason, failed_source, failed_version, fallback_source, fallback_version, at }` in `PackStatus`; tests `startup_falls_back_to_previous_when_active_is_corrupt`, `startup_falls_back_to_bundled_when_installed_packs_are_invalid`. IPC exposure of the notice is Phase 4. | Pass |
| NFR-2 | Tauri-free core: pack lifecycle logic in `rafiq-core`, zero new dependencies. | All Phase 2 code in `crates/rafiq-core/src/packs/**`; no `tauri` reference, no `Cargo.toml` change, no `quran/mod.rs` / `city/mod.rs` change; `pnpm verify` workspace build green. | Pass |
| NFR-3 | Hardening: reject tampered/signature-invalid/oversized/unexpected archives; never commit private keys. | All installed/imported packs go through `PackVerifier::verify` (minisign, SHA-256, byte count, zip allowlist, domain validators); `read_optional_raw` rejects symlinks/non-regular files, `MAX_PACK_FILE_BYTES` bounds raw reads; only `manager.pub` + five signed `.rafiqpack` fixtures committed (ephemeral private key kept in a temp dir outside git). | Pass |

## Evidence paths

- `crates/rafiq-core/src/packs/{mod.rs,error.rs,manager.rs}` — public API, typed errors, lifecycle implementation.
- `crates/rafiq-core/src/packs/fixtures/{manager.pub,manager-quran-1.0.0.rafiqpack,manager-quran-1.1.0.rafiqpack,manager-quran-1.2.0.rafiqpack,manager-cities-1.0.0.rafiqpack,manager-cities-1.1.0.rafiqpack}` — signed multi-version test fixtures; no private key committed.
- `crates/rafiq-core/src/packs/manager.rs::tests` — 9 unit tests for P2.T2–P2.T4.
- Task commit: `f9dc021` (`feat(packs): add local pack manager with atomic install and rollback`).

## Deviations

- None. Phase 2 touched only `crates/rafiq-core/src/packs/**` and this evidence file.

## Notes

- The public API is designed for Phase 3/4: `PackManager::new(bundled_dir, data_dir, verifier)` returns loaded, verified payloads via `loaded_packs()` so live `RwLock<Arc<...>>` stores can be seeded directly; `list_statuses()`, `inspect_pack`, `install_pack`, `rollback_pack`, `reset_pack` return serializable `PackStatus` / `PackInspection`.
- `state.json` records active/previous metadata but on-disk files are authoritative; a tampered or missing installed pack is treated as absent and triggers the documented fallback chain.
- Windows-safe replacement uses sibling `.new` / `.old` temp files because `std::fs::rename` cannot overwrite an existing destination on Windows.
- Live in-memory query refresh (FR-7) and Tauri IPC / Settings UI (FR-10, FR-11) remain Phase 3 and Phase 4; Phase 2 does not claim them.
- The only pre-final verification hiccup was `cargo fmt --all --check` failing on the newly edited files; fixed with `cargo fmt --all`. The final required `pnpm verify` passed with exit code 0.


## Primary verification

- **Command:** `pnpm verify`
- **Exit code:** `0`
- **Result:** verified (version check, biome, tsc, 557 Vitest tests, 6 `test:packs` tests, 29 audit tests, 21 diff-coverage tests, 79 native-smoke tests, 13 schema-compat tests, rustfmt, clippy `-D warnings`, 287 `rafiq-core` tests including all 9 `packs::manager` tests + 186 `rafiq` tests + 6 integration tests).
- **Checkpoint:** `1137a97`
