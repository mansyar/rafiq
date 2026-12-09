# Phase 1 Verification — Guard the production fallback and add regression coverage

- Track: 20261209-fix-installed-baseline — Fix installed-app startup panic and ship 1.7.1
- Phase: 1
- Date: 2026-12-09
- Branch: bugfix/20261209-fix-installed-baseline
- Base commit: 97e6a09
- Head commits: 2fa2219, 94bb351
- Result: verified

## Changes

- `crates/rafiq-core/src/quran/mod.rs`: `load_bundled_surahs` is now
  `#[cfg(any(test, debug_assertions))]`-only, so the `CARGO_MANIFEST_DIR`
  workspace fallback does not exist in production (release) builds. In
  production, `all_surahs()` on an empty store returns an empty
  `Arc<[Surah]>` snapshot without caching it: no workspace filesystem read,
  no panic, and a later `PackManager` seeding via `reload_surahs` (which
  unconditionally overwrites) is still observed. Dev (`tauri dev`,
  `debug_assertions`) and test behavior keep the workspace fallback.
- `src-tauri/src/lib.rs`: the `resolve_bundled_packs_dir` workspace fallback
  is likewise gated to `#[cfg(any(test, debug_assertions))]`; a production
  build with an incomplete resource dir now returns the resolved dir as-is
  and `PackManager` surfaces the failure cleanly instead of reading a
  workspace path.
- `crates/rafiq-core/src/quran/mod.rs` tests: added
  `store_loads_from_pack_outside_workspace_layout` (baseline pack bytes copied
  to a temp dir outside the workspace layout, loaded through the production
  verification/parse path `verify_pack` → `surahs_from_payload` →
  `reload_surahs`, asserting 114 surahs) and
  `workspace_fallback_is_test_or_debug_only` (whitespace-insensitive source
  assertion that every `CARGO_MANIFEST_DIR` use in the non-test Quran load
  path lies inside the cfg-gated loader and the production branch of
  `all_surahs()` exists).

## Commands

| Layer | Command | Exit | Summary |
|---|---|---|---|
| unit | `cargo test -p rafiq-core` | 0 | 301 passed, 0 failed, including both new regression tests |
| build | `cargo check -p rafiq-core --release` | 0 | Production cfg branch compiles with no unused-import warnings |
| build | `cargo check -p rafiq --release` | 0 | `src-tauri` production cfg branch compiles cleanly |
| full | `pnpm verify` | 0 | Passed after one rustfmt fix in the new test code (first run exited 1 at `cargo fmt --all --check` on a single line; fixed and re-ran to exit 0). Includes biome, tsc, vitest (614 tests), clippy `-D warnings`, `cargo test --workspace` (301 rafiq-core + 194 rafiq + 6 storage integration), and all node script suites |
| search | grep `CARGO_MANIFEST_DIR` in `*.rs` | n/a | 7 hits; see reachability report below |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| FR-1 | Production builds never take the `CARGO_MANIFEST_DIR` workspace fallback in the Quran load path | cfg-gate on `load_bundled_surahs`; `workspace_fallback_is_test_or_debug_only` test; release `cargo check` passes | verified |
| FR-2 | Production empty-store path performs no workspace read and cannot panic on a missing workspace pack | `all_surahs()` production branch returns an uncached empty snapshot; `reload_surahs` overwrite semantics preserved | verified |
| FR-3 | Regression tests lock the defect out | `store_loads_from_pack_outside_workspace_layout` loads a pack from a temp dir outside the workspace layout through the production verify/parse path; architecture assertion test | verified |
| AC-1 | Installed-app startup panic at `quran/mod.rs:41` cannot recur from the workspace fallback | Production code path no longer contains the fallback or its `.expect()` | verified |
| AC-2 | The installed app initializes the Quran store from bundled resources | Startup-ordering finding below; regression test exercises the `PackManager` verify/parse/reload path from a non-workspace pack location | verified |
| AC-3 | Phase verification suite passes | `cargo test -p rafiq-core` and `pnpm verify` both exit 0 (commands table above) | verified |

## PackManager startup-ordering finding

`src-tauri/src/lib.rs::run()` setup order is: `storage::init_db` + manage
`AppState`, then `resolve_bundled_packs_dir`, then
`PackManager::new_and_sync_stores` (which seeds the Quran/city/daily stores
via `sync_store` → `reload_surahs`/etc.), manage `PackState`, then
`scheduler::spawn_scheduler`, then `tray::runtime::init`. No setup code calls
a Quran/city reader between `AppState` registration and `PackManager`
seeding, and scheduler/tray spawn only after seeding. The only pre-seed
observer consistent with the v1.7.0 main-thread panic is a frontend IPC
command racing window creation before setup completes. No reordering was
needed: the production empty-store guard makes that race non-fatal, and the
`src-tauri` workspace fallback (which could mask a broken bundle in
production by silently pointing at a nonexistent dev path) is now gated off
in release builds.

## `CARGO_MANIFEST_DIR` grep report (same fallback class)

Post-fix grep over `*.rs` found 7 hits:

| File | Reachable in production? | Notes |
|---|---|---|
| `crates/rafiq-core/src/quran/mod.rs` (loader) | No — fixed this phase | Now `#[cfg(any(test, debug_assertions))]`-only |
| `crates/rafiq-core/src/quran/mod.rs` (test module) | No | Test code only |
| `src-tauri/src/lib.rs` (fallback) | No — fixed this phase | Now gated to test/debug; production returns the resolved resource dir |
| `src-tauri/src/lib.rs` (test module) | No | Test expectation of the dev fallback path |
| `crates/rafiq-core/src/city/mod.rs` (`load_bundled_cities`) | **Yes — same panic class** | Mirrors the Quran defect exactly (`.expect()`s on workspace reads, lazy `all_cities()`). Report-only per brief; recommend a follow-up track applying the same cfg-gate |
| `crates/rafiq-core/src/hijri_events/mod.rs` (`load_initial_daily_hijri`) | Yes, but no panic | Workspace read is `.ok()`-chained with an embedded-asset fallback; wastes a filesystem probe in production but cannot panic. Report-only per brief |
| `crates/rafiq-core/src/recitation/mod.rs` (`try_e2e_fixture_bytes`) | No | Gated on `TAURI_E2E=1`; E2E-only fixture path, unreachable in normal production runs |

## Evidence paths

- This report: `conductor/tracks/20261209-fix-installed-baseline/verification/phase-1.md`
- Implementation: `crates/rafiq-core/src/quran/mod.rs`, `src-tauri/src/lib.rs`

## Deviations

- `src-tauri/src/lib.rs`: also cfg-gated the `resolve_bundled_packs_dir`
  workspace fallback (within the phase's "production startup wiring" touches).
  Production with an incomplete resource dir now fails cleanly through
  `PackManager` instead of silently resolving to a nonexistent workspace path.
- Cities fallback left unfixed per brief (report-only); flagged above as a
  recommended follow-up track since it is the same production-reachable panic
  class.

## Notes

- No schema version change, no Tauri IPC/command contract change, no
  content-pack format change, and no new dependencies (NFR-1).
- Dev/test behavior is unchanged: `debug_assertions` builds and tests keep
  the workspace fallback, so `pnpm tauri:dev` and the test suite behave as
  before.
- A full packaged-binary launch outside the workspace was not run in this
  phase; the Phase 1 verification contract (`cargo test -p rafiq-core` +
  `pnpm verify` + grep) is satisfied. Packaged-install launch verification
  belongs to the later integration/release phase.
- `pnpm verify` needed one rustfmt-only fix in the new test code on its first
  run; the re-run passed with exit 0.
