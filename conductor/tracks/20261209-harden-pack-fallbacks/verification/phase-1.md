# Phase 1 Verification — Harden pack fallbacks

- **Track:** `20261209-harden-pack-fallbacks`
- **Phase:** 1 — Gate sibling lazy fallbacks + full audit + regression tests
- **Date:** 2026-12-09
- **Branch:** `bugfix/20261209-harden-pack-fallbacks`
- **Base commit:** `8ba5a1bca5bc5db3dfdeebf8bd5cbc1fa33b166d`
- **Head commits:** `ae05fa553afe199e50579372d2dacea398addfb8` (P1.T1), `6a91113facb1f55767e7f27b73725fe130d409c4` (P1.T3)
- **Result:** PASS

## Summary

The `CARGO_MANIFEST_DIR` lazy-fallback panic class is eliminated from the cities and daily-hijri loaders by mirroring the PR #41 Quran pattern exactly. In release (non-test, non-debug) builds the workspace-pack read no longer exists: `city::all_cities()` on an unseeded store returns an uncached empty snapshot (no workspace read, no panic, later `PackManager` seeding still observed), and `hijri_events::load_initial_daily_hijri()` resolves from the embedded fallback via the existing `resolve_daily_hijri(None)`. Test/debug ergonomics are unchanged. Every remaining `CARGO_MANIFEST_DIR` site in `crates/` + `src-tauri/` is dispositioned below; none is production-reachable. Regression coverage proves `PackManager` startup seeding populates the cities and daily-hijri stores from bundled payloads, and architecture-guard tests pin the cfg-gating structure for both loaders (mirroring the existing Quran guard).

## Commands run

All verification ran synchronously in the foreground on the final tree.

| Command | Exit code | Result |
| --- | --- | --- |
| `cargo test -p rafiq-core` | 0 | 303 unit tests passed; 1 integration test (`pack_startup_seeding`) passed; 0 failed |
| `pnpm verify` | 0 | Full verify chain passed (versions, UI, unit tests, audit, diff coverage, native smoke, schema compat, rust checks, workspace tests) |
| `cargo check -p rafiq-core --release` | 0 | Release profile compiles — exercises the production `#[cfg(not(any(test, debug_assertions)))]` branches |
| `cargo fmt --all -- --check` | 0 | Formatting clean |
| `cargo test -p rafiq-core --test pack_startup_seeding` | 0 | 1 passed (also covered by the full run above) |
| `cargo test -p rafiq-core workspace_fallback_is_test_or_debug_only` | 0 | 3 passed (quran, city, hijri_events guards; also covered by the full run above) |
| `grep CARGO_MANIFEST_DIR` over `crates/` + `src-tauri/` (`*.rs`) | n/a | 7 production-code hits, all dispositioned below; no ungated production-reachable workspace read remains |

Notes on exit codes: shell wrappers reported `EXIT:0` for the cargo test and `pnpm verify` runs. Two intermediate targeted runs failed during development (a borrow error and a seeding-order assertion) and were fixed before the final runs; the failures are recorded in the phase notes, not hidden.

## Acceptance criteria

| ID | Criterion | Evidence | Result |
| --- | --- | --- | --- |
| AC-1 | Production (release, non-test) builds contain no reachable `CARGO_MANIFEST_DIR` workspace read in the cities or daily-hijri load paths; an unseeded cities/daily-hijri store read in a production-shaped call does not panic and does not touch the workspace tree | `city::load_bundled_cities` and its `Path`/`verify_pack` imports are `#[cfg(any(test, debug_assertions))]`; the production branch of `all_cities()` returns an uncached empty `Arc` (mirroring Quran). The workspace read in `load_initial_daily_hijri` is inside the test/dev branch; production resolves `resolve_daily_hijri(None)` (embedded assets). `cargo check -p rafiq-core --release` compiles the production branches. Architecture guards `workspace_fallback_is_test_or_debug_only` in both modules assert the gated structure. Honest limitation: the production branch is proven by cfg structure + release compilation, not executed inside the test binary (which always has `cfg(test)`); no fake coverage is claimed. | PASS |
| AC-2 | Cities and daily-hijri stores seed/load without the workspace pack path (via `PackManager` seeding with bundled payloads) | Extended `crates/rafiq-core/tests/pack_startup_seeding.rs`: cities store is reset to an explicit empty snapshot and asserted empty before the manager runs (blocking the test-only workspace fallback), then `PackManager::apply_loaded_to_stores()` (the production `new_and_sync_stores` path) seeds it from the bundled fixture payload — asserted exactly 2 cities with ids `["jakarta", "surabaya"]` (distinct from the ≥3000-row workspace baseline), cities status bundled 1.0.0, hijri defs/content 8/8, daily hadiths/ayahs 40/365, daily-hijri status bundled 1.0.0. Quran 114-surah assertions unchanged. | PASS |
| AC-3 | Every remaining `CARGO_MANIFEST_DIR` site in `crates/` + `src-tauri/` is dispositioned (gated or justified) | FR-2 disposition table below covers all 7 hits. | PASS |

## FR-2 disposition — every `CARGO_MANIFEST_DIR` site

Line numbers are post-change, counted at verification time.

| # | Site | Disposition |
| --- | --- | --- |
| 1 | `crates/rafiq-core/src/city/mod.rs:30` — `load_bundled_cities` workspace pack read | **Gated (this phase).** Function and its `Path`/`verify_pack` imports are `#[cfg(any(test, debug_assertions))]`. Production `all_cities()` returns an uncached empty snapshot. Guard test pins the structure. |
| 2 | `crates/rafiq-core/src/hijri_events/mod.rs:160` — workspace pack read in `load_initial_daily_hijri` | **Gated (this phase).** Read+verify+`pack_id` filter live only in the `#[cfg(any(test, debug_assertions))]` branch; production resolves from `None` (embedded fallback). `OnceLock` caching semantics unchanged. Guard test pins the structure. |
| 3 | `crates/rafiq-core/src/quran/mod.rs:44` — `load_bundled_surahs` workspace pack read | **Already gated (PR #41).** Left unchanged; existing guard test still passes. |
| 4 | `crates/rafiq-core/src/quran/mod.rs:447` — test `store_loads_from_pack_outside_workspace_layout` | **Test-only.** Inside `#[cfg(test)]`. Left unchanged. |
| 5 | `crates/rafiq-core/src/recitation/mod.rs:126` — `try_e2e_fixture_bytes` fixture probe | **Justified, left ungated.** Returns `None` unless `TAURI_E2E=1` is set in the environment (set only by the e2e harness/CI) and `global_ayah == 1`; then probes `TAURI_E2E_FIXTURE_PATH`, the manifest fixture path, then CWD candidates. No panic; falls back to network download. Unreachable in normal production (same disposition as the prior track's evidence). |
| 6 | `src-tauri/src/lib.rs:35` — `resolve_bundled_packs_dir` workspace fallback | **Already gated (PR #41).** The `CARGO_MANIFEST_DIR` fallback is `#[cfg(any(test, debug_assertions))]`; production returns the resolved resource dir as-is so `PackManager` fails cleanly on a broken bundle. Left unchanged. |
| 7 | `src-tauri/src/lib.rs:144` — test expecting the fallback path | **Test-only.** Inside `#[cfg(test)]`. Left unchanged. |

## Evidence paths

- `crates/rafiq-core/tests/pack_startup_seeding.rs` — extended single-test startup-seeding regression (own binary/process by design, since it resets global stores).
- `crates/rafiq-core/src/city/mod.rs` — gated loader + `workspace_fallback_is_test_or_debug_only` guard test.
- `crates/rafiq-core/src/hijri_events/mod.rs` — gated workspace-read block + `workspace_fallback_is_test_or_debug_only` guard test.
- Commits: `ae05fa5` `fix(core): gate cities and daily-hijri workspace fallbacks out of release builds`; `6a91113` `test(core): lock pack fallback gating with startup seeding and guards`.

## Deviations

- None from the brief. P1.T2 produced no code change: the audit found no additional production-reachable site beyond the two gated in P1.T1, so its outcome is recorded here as the disposition table (per FR-2/AC-3) rather than a commit.
- One implementation note surfaced during testing: `PackManager::new` syncs only the Quran store internally; cities/daily-hijri seeding happens in `apply_loaded_to_stores()` (the production `new_and_sync_stores` path). The regression test calls `apply_loaded_to_stores()` before asserting cities/daily-hijri seeding, matching production startup in `src-tauri`.

## Constraints honored

- No schema, Tauri contract, or pack-format change; no new dependencies.
- No version bump anywhere (`package.json`, `Cargo.toml`, `tauri.conf.json` untouched).
- Dev/test ergonomics unchanged under `cargo test` (303 existing unit tests pass unmodified in behavior).
- No push, amend, or branch switch; work stayed on `bugfix/20261209-harden-pack-fallbacks` from base `8ba5a1b`.

## Primary verification

Independent re-verification by the primary agent on the subagent's final tree (head `0281327`):

- **Phase guard:** not available — no `phase_guard.py` exists anywhere in this repository (glob `**/phase_guard.py` found nothing). Scope was audited manually instead.
- **Working tree:** clean (`git status --porcelain` empty) before verification.
- **Scope audit:** `git diff --name-only 8ba5a1b..HEAD` = exactly the 4 declared files (3 Touches code/test files + this evidence file). No version files, no schema/Tauri/format changes.
- **Code inspection:** both module diffs mirror the PR #41 Quran pattern — fallback-only imports and loaders under `#[cfg(any(test, debug_assertions))]`; city production branch returns an uncached empty `Arc` (no panic, later seeding observed); hijri production branch resolves `resolve_daily_hijri(None)` with `OnceLock` caching unchanged. Architecture guard tests present in both modules.
- **`cargo test -p rafiq-core`:** exit 0 — 303 unit tests passed, 1 integration test (`pack_startup_seeding`) passed, 0 failed. Matches the subagent report.
- **`cargo check -p rafiq-core --release`:** exit 0 — production cfg branches compile.
- **AC-1 grep proof (independent):** `CARGO_MANIFEST_DIR` over `crates/` + `src-tauri/src/` (`*.rs`) returns exactly the 7 hits in the FR-2 table, at the same line numbers — city:30 and hijri_events:160 now inside cfg-gated blocks (verified in diff).

Verdict: PASS. Phase accepted for squash.
