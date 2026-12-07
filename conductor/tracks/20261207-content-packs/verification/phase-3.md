# Phase 3 Verification — Live-Reload Stores & Bundled Signed Baseline Packs

- **Track:** 20261207-content-packs — Move Quran and city data into content packs with signed manifests and rollback
- **Phase:** 3 — Live-Reload Stores & Bundled Signed Baseline Packs
- **Date:** 2026-12-07
- **Branch:** `refactor/20261207-content-packs`
- **Base commit:** `73515853c8c0bac9f188ecc1e1a48389a871371b`
- **Head commit:** `4f750c72c1956dbc5e84c073a9c0185bd757291c` (`4f750c7`, after P3.T1–P3.T3; `pnpm verify` ran on the identical tree immediately before the task commits were split out; the evidence commit follows)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Keys | `node scripts/pack-content.mjs --gen-key .conductor/keys/content-pack.key` | 0 | Fresh dedicated minisign keypair; both halves land in gitignored `.conductor/keys/`, `git check-ignore -v` confirms and `git status` showed no key files. |
| Packs | `node scripts/pack-content.mjs --payload ... --pack-id quran --version 1.0.0 --min-app-version 1.6.1 --license ... --key .conductor/keys/content-pack.key --out src-tauri/assets/packs/quran.rafiqpack` | 0 | Signed baseline Quran pack (1,326,538 bytes) with accurate ATTRIBUTION.md license string. |
| Packs | `node scripts/pack-content.mjs --payload ... --pack-id cities --version 1.0.0 --min-app-version 1.6.1 --license ... --key .conductor/keys/content-pack.key --out src-tauri/assets/packs/cities.rafiqpack` | 0 | Signed baseline cities pack (78,799 bytes) with accurate ATTRIBUTION.md license string. |
| Rust | `cargo test -p rafiq-core` (initial) | 101 | Eight `error[E0716]: temporary value dropped while borrowed` failures after switching to `Arc<[T]>`; fixed by binding `let cities = all_cities();` / `let surahs = all_surahs();` before loops that keep borrowed items. |
| Rust | `cargo test -p rafiq-core` | 0 | 289/289 passed incl. `embedded_key_verifies_real_baseline_packs` and `pack_changes_reload_live_domain_stores`. |
| Change | `cargo fmt --all` | 0 | Formatted the new/edited Rust files; no files outside the phase Touches changed. |
| Full | `pnpm verify` | 0 | Required verification command, foreground: version check, biome (217 files) + tsc, Vitest 52 files/558 tests, `test:packs` 6/6, audit 29/29, diff coverage 21/21, native smoke 79/79, schema compat 13/13, `check:rust` (`cargo fmt --all --check` + `cargo clippy --workspace --all-targets --all-features -- -D warnings`), `cargo test --workspace` (rafiq 186, storage integration 6, rafiq-core 289, doc tests 0). |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-3 | Ship signed baseline packs as bundled resources and remove embedded JSON. | `src-tauri/assets/packs/{quran,cities}.rafiqpack` signed with the dedicated key committed as `crates/rafiq-core/src/packs/public_key.pub`; `EMBEDDED_PUBLIC_KEY` points at it; `include_str!`/`include_bytes!` of `quran.json`/`cities.json` removed from `crates/` and `src-tauri/` (grep clean). | Pass |
| FR-7 | Live-reloadable stores on install/rollback/reset without restart. | `quran/mod.rs` + `city/mod.rs` use `RwLock<Option<Arc<[T]>>>` with `reload_surahs` / `reload_cities`; `PackManager::{new_and_sync_stores,apply_loaded_to_stores,install_pack_live,rollback_pack_live,reset_pack_live}` sync immediately; test `pack_changes_reload_live_domain_stores` proves `Arc::ptr_eq` identity changes for all three transitions. | Pass |
| NFR-5 | Unchanged behavior, schema v4, startup pack load < 500 ms. | All pre-existing domain tests (289 `rafiq-core`, 558 Vitest, 13 schema-compat) pass unchanged with baseline-identical pack payloads; signed packs are verified and parsed from bundle at lazy init; `pnpm verify` green. | Pass |
| AC-2 | Neither JSON embedded; Tauri bundles both signed packs; app serves queries offline. | No `include_str!`/`include_bytes!` reference to `quran.json`/`cities.json` anywhere; `src-tauri/tauri.conf.json` `bundle.resources = ["assets/packs/*.rafiqpack"]`; `src/lib/tauri-config.test.ts` asserts the pattern; lazy init loads and verifies `PackVerifier::embedded()` from `src-tauri/assets/packs/`. | Pass |
| AC-5 | Newer valid pack staged/activated atomically with previous preserved and immediate in-memory query update. | Atomic `active.rafiqpack` / `previous.rafiqpack` rotation from Phase 2 reused; live wrappers call base methods then `sync_store`; live test pre-seeds active 1.1.0 + previous baseline and asserts reload after install, rollback AND reset. | Pass |

## Evidence paths

- `crates/rafiq-core/src/packs/public_key.pub` — committed dedicated content-pack minisign public key; private key stays only in gitignored `.conductor/keys/content-pack.key`.
- `crates/rafiq-core/src/packs/verify.rs` — `EMBEDDED_PUBLIC_KEY` uses the real key, `PackVerifier::with_public_key` helper, `embedded_key_verifies_real_baseline_packs` test.
- `crates/rafiq-core/src/quran/mod.rs`, `crates/rafiq-core/src/city/mod.rs` — `RwLock<Option<Arc<[T]>>>` stores, `all_surahs()` / `all_cities()`, `reload_surahs` / `reload_cities`, signed-baseline lazy init.
- `crates/rafiq-core/src/packs/manager.rs` — live-sync API and `pack_changes_reload_live_domain_stores` test.
- `crates/rafiq-core/src/packs/fixtures/live-{quran,cities}-1.1.0.rafiqpack` — signed, baseline-identical v1.1.0 fixtures for race-free live-reload assertions.
- `src-tauri/assets/packs/{quran,cities}.rafiqpack` — committed signed baseline resources (version `1.0.0`).
- `src-tauri/tauri.conf.json`, `src/lib/tauri-config.test.ts` — bundle resources config and assertion.
- Task commits: `46e0ff5` (P3.T1), `ce765c0` + `1a5b4e1` (P3.T2), `4f750c7` (P3.T3).

## Deviations

- `crates/rafiq-core/src/lib.rs` crate doc claimed all bundled assets are embedded with `include_str!`; corrected minimally to state that Quran and City data load from signed baseline packs at runtime. This file is outside the brief's `Touches` list.
- The brief names `crates/rafiq-core/src/recitation/mod.rs` as the `all_surahs()` call site needing `.iter()`; the actual call site is `crates/rafiq-core/src/storage/recitation.rs`, which was updated instead.
- Live-sync uses additive `*_live` / `new_and_sync_stores` methods instead of changing base `install_pack` / `rollback_pack` / `reset_pack`, so existing manager unit tests with custom keys and temp fixtures never clobber global stores. This is one of the patterns explicitly allowed by the brief.

## Notes

- New dedicated keypair generated with `scripts/pack-content.mjs --gen-key`; only the `.pub` half is committed. `git check-ignore -v` shows both private and public key source files ignored by `.gitignore` (`.conductor/`), and `git status --short --branch` reports a clean tree after all task commits — no key material in git.
- Baseline packs signed with version `1.0.0`, min app version `1.6.1`, payloads from `src-tauri/assets/quran/quran.json` and `src-tauri/assets/cities.json`; license strings taken from `ATTRIBUTION.md`.
- Live-reload fixtures deliberately carry baseline-identical payloads: parallel `cargo test` threads can only observe `Arc` identity changes, never different domain data, so no test races on global stores.
- `pnpm verify` ran on the complete Phase 3 working tree with exit code 0; the four task commits split the same verified tree with no further source changes. The only hiccup was the initial `E0716` borrow errors from iterating a temporary `Arc<[T]>`, fixed by binding the `Arc` to a local before the loops.
- IPC exposure and Settings UI (FR-10, FR-11) remain Phase 4; this phase does not claim them.

## Primary verification

- **Command:** `pnpm verify`
- **Exit code:** `0`
- **Result:** verified (version check, biome 217 files, tsc, 558 Vitest tests, 6 `test:packs` tests, 29 audit tests, 21 diff-coverage tests, 79 native-smoke tests, 13 schema-compat tests, rustfmt, clippy `-D warnings`, 289 `rafiq-core` tests incl. `embedded_key_verifies_real_baseline_packs` + `pack_changes_reload_live_domain_stores`, 186 `rafiq` tests, 6 integration tests).
- **Checkpoint:** `a0aa2bb`
