# Review — 20261209-harden-pack-fallbacks

- **Branch:** `bugfix/20261209-harden-pack-fallbacks`
- **Base:** `9ab29e0be1d529530d830c0b5d546ac31881c7bd` (substantive commit `9f5b071`; `16f64d6`/`8ba5a1b`/`adad70c`/`12fbbf2` are conductor bookkeeping)
- **Verdict:** PASS_WITH_FINDINGS (no blocking defects)

## 1. FR-1 correctness — PASS

- **City** (`crates/rafiq-core/src/city/mod.rs:28-58`): `load_bundled_cities`, the `Path` import (line 2), and the `verify_pack` import (line 6) are all `#[cfg(any(test, debug_assertions))]`; its only caller is inside the matching gated block in `all_cities()` (lines 46-50). The production branch (lines 51-58) returns a fresh, uncached empty `Arc` — it does not write the `RwLock`, so a later `PackManager` seeding via `reload_cities` (lines 62-64, unconditional overwrite) is still observed. This mirrors the accepted Quran pattern (`quran/mod.rs:42-72`) exactly. No `.expect()` on a workspace read remains production-reachable.
- **Daily-hijri** (`crates/rafiq-core/src/hijri_events/mod.rs:155-177`): the workspace read/verify/`pack_id` filter lives only in the `#[cfg(any(test, debug_assertions))]` arm (lines 158-170); production resolves `resolve_daily_hijri(None)` (lines 171-174), i.e. the embedded `include_str!` fallback, with no panic path and no workspace touch. The `OnceLock` (`INITIAL_DAILY_HIJRI`) caching wrapper is unchanged, and `PackManager::reload_daily_hijri` still overwrites all four live stores after startup seeding. A pre-seeding reader in production would cache the embedded snapshot in a live store, which the later reload then replaces — same semantics as before, minus the workspace probe.
- No other production-reachable workspace path or panic was found in either loader.

## 2. FR-2 completeness — PASS

Independently re-grepped `CARGO_MANIFEST_DIR` over `crates/` + `src-tauri/` (`*.rs`): exactly 7 hits, matching the Phase 1 disposition table at the same post-change lines — `city/mod.rs:30` (gated this track), `hijri_events/mod.rs:160` (gated this track), `quran/mod.rs:44` (already gated, PR #41), `quran/mod.rs:447` (inside `#[cfg(test)]`), `recitation/mod.rs:126` (early-returns `None` unless `TAURI_E2E=1` and `global_ayah == 1`, lines 109-112; best-effort `.ok()`-style reads, no panic, falls through to network — justified as dispositioned), `src-tauri/src/lib.rs:35` (already gated, lines 33-43), `src-tauri/src/lib.rs:144` (inside `#[cfg(test)]`). No ungated production-reachable site remains.

## 3. FR-3 test quality — PASS with findings

- `pack_startup_seeding.rs` **genuinely proves PackManager seeding for Quran and cities**: both stores are reset to explicit `Some(empty)` snapshots (lines 53-56), which blocks the test/dev lazy fallbacks, so the post-seeding lengths (Quran 114; cities exactly 2 with ids `["jakarta", "surabaya"]`, lines 75-78) can only come from the bundled fixture payloads, not from the ≥3000-row workspace baseline. A no-op `sync_store` for Quran/cities would fail this test.
- The **daily-hijri assertions are weak discriminators** (finding F1 below): counts 8/8/40/365 match the embedded baseline and the workspace pack by construction, and all four accessors lazy-init through `load_initial_daily_hijri()` (which in the test profile reads the workspace pack), so a broken DailyHijri `sync_store` arm would still pass. Impact is benign — the embedded fallback is content-identical to the baseline pack, and ptr-change on live reload is covered by the existing manager test — hence minor, not blocking.
- **Architecture guards are meaningful, mirroring the accepted Quran guard.** Both strip whitespace and scan the non-test source; the hijri guard additionally asserts the lookup exists (`found`) and sits behind the gate after the loader start. Residual brittleness is minor (finding F2).

## 4. NFR compliance — PASS

`git diff 9ab29e0..HEAD --name-only` touches only the three declared code/test files plus conductor artifacts. `package.json`, all `Cargo.toml` files, and `tauri.conf.json` are untouched by the diff: no version bump, no new dependencies, no schema/Tauri-contract/pack-format change. Dev/test ergonomics unchanged (`cargo test` profile still compiles the gated fallbacks).

## 5. Evidence honesty (AC-1 limitation) — ACCEPTABLE

`phase-1.md` states plainly that the production branch is proven by cfg structure + `cargo check --release` compilation, not executed in the test binary (which always has `cfg(test)`). This is accurate and proportionate: the test profile cannot execute the `#[cfg(not(any(test, debug_assertions)))]` arm by construction, the guards pin the structure against regression, and the packaged `pnpm verify` native-smoke chain (run green per integrated evidence) exercises the release startup path end-to-end. No fake coverage is claimed. Accepted as-is; no finding.

Reviewer-run checks: `cargo test -p rafiq-core workspace_fallback_is_test_or_debug_only` → 3 passed; `cargo test -p rafiq-core --test pack_startup_seeding` → 1 passed.

## Findings

### F1 (minor) — Daily-hijri seeding assertions do not discriminate PackManager seeding from the lazy fallback
- **Location:** `crates/rafiq-core/tests/pack_startup_seeding.rs:84-94`
- **Issue:** The 8/8/40/365 counts equal both the fixture payload and the embedded/workspace baseline, and `all_event_defs`/`all_hadiths`/etc. lazy-init via `load_initial_daily_hijri()` when a store is unset. If `apply_loaded_to_stores()` skipped the DailyHijri arm, these assertions would still pass (in the test profile via the workspace pack read). The comment at lines 84-86 acknowledges the counts match the embedded baseline, but the bundled-status assertion ties the *manager's* loaded pack to the bundled source, not the *live stores* to the payload. Cities/Quran sections do not have this weakness. User impact of the hypothetical regression is nil (embedded == baseline content), so this does not block merge.
- **Recommendation:** Make the daily section discriminating, e.g. pre-load sentinel daily data via `reload_daily_hijri` with distinct counts/content before `apply_loaded_to_stores()` and assert the sentinel is replaced (or assert pointer identity changes), mirroring the cities fixture trick.

### F2 (nit) — City architecture guard can pass vacuously on the needle loop; gate check is window-brittle
- **Location:** `crates/rafiq-core/src/city/mod.rs:789-794` (and gate window at lines 772-779)
- **Issue:** Unlike the hijri guard (which asserts `found`), the city guard's `CARGO_MANIFEST_DIR` loop passes trivially if the lookup disappears entirely; and the gate assertion only searches an 80-char window before `fn load_bundled_cities`, so inserting documentation between the `#[cfg]` attribute and the function could false-fail (or a comment containing the gate string could false-pass). Both guards mirror the pre-existing Quran guard, so the pattern is consistent with the codebase.
- **Recommendation:** Add a `found` assertion to the city guard for parity with the hijri guard when next touching these tests; no action required for this merge.

## Fix round 1 (primary agent triage)

Both findings accepted and fixed by the primary agent (small, test-only):

- **F1 fixed:** `pack_startup_seeding.rs` now captures the four lazy-initialized daily-hijri slice pointers before `apply_loaded_to_stores()` and asserts all four pointers change after seeding (plus existing 8/8/40/365 counts and bundled-status assertions). A no-op DailyHijri sync arm would now fail this test.
- **F2 fixed:** city guard gained the `found` assertion for parity with the hijri guard, and the 80-char gate window was replaced with a last-gate-before-loader search that also asserts no intervening `fn` item.

Re-verification after fixes: `cargo test -p rafiq-core` exit 0 (303 unit + 1 integration passed); `cargo fmt --all -- --check` exit 0. No production code changed in this round (guard is `#[cfg(test)]`; test file only), so integrated evidence remains valid.

```json
{"verdict": "PASS_WITH_FINDINGS", "findings": [{"severity": "minor", "location": "crates/rafiq-core/tests/pack_startup_seeding.rs:84-94", "issue": "Daily-hijri seeding assertions (8/8/40/365) do not discriminate PackManager seeding from the lazy load_initial_daily_hijri fallback: counts match the embedded/workspace baseline by construction and all four accessors lazy-init on first read, so a no-op DailyHijri sync_store arm would still pass. Cities (exactly 2 fixture cities vs >=3000 workspace rows) and Quran (114 vs Some(empty)) sections do discriminate genuinely. Benign impact because embedded fallback is content-identical to the baseline pack.", "recommendation": "Pre-load sentinel daily data with distinct counts/content via reload_daily_hijri before apply_loaded_to_stores() and assert it is replaced, or assert slice pointer changes across seeding."}, {"severity": "nit", "location": "crates/rafiq-core/src/city/mod.rs:789-794", "issue": "City architecture guard's CARGO_MANIFEST_DIR loop passes vacuously if the lookup is removed (no found assertion, unlike the hijri guard), and its 80-char gate window before fn load_bundled_cities is brittle to intervening documentation. Mirrors the accepted Quran guard pattern, so consistent with codebase.", "recommendation": "Add a found assertion for parity with hijri_events guard; optional cleanup, not required for merge."}], "summary": "FR-1 production branches are correct: city returns an uncached empty Arc with no workspace read or panic and later reload_cities seeding is still observed; hijri resolves resolve_daily_hijri(None) inside the unchanged OnceLock cache. FR-2 independently verified: exactly 7 CARGO_MANIFEST_DIR hits in crates/+src-tauri *.rs, all matching the evidence disposition table (2 gated this track, 2 already gated, 2 test-only, 1 justified e2e fixture). NFRs hold: diff touches only the 3 declared code/test files, no version/schema/Tauri/format/dependency changes. Evidence honesty on the non-executed production branch (cfg structure + release compilation + guards + packaged verify smoke) is accurate and acceptable for AC-1. Non-blocking findings only: daily-hijri test assertions do not by themselves prove PackManager seeding (cities/Quran sections do), and the city guard lacks the hijri guard's found assertion."}
```
