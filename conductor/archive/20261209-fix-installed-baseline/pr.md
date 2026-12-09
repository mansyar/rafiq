## Summary

Fixes the installed-app startup panic that withdrew v1.7.0 and prepares **1.7.1**:

- **Quran workspace fallback gated to test/dev** (`crates/rafiq-core/src/quran/mod.rs`): `load_bundled_surahs` (the `CARGO_MANIFEST_DIR/../../src-tauri/assets/packs` read with `.expect()` panics) is now `#[cfg(any(test, debug_assertions))]`-only. Production `all_surahs()` on an empty store returns an uncached empty snapshot — no workspace read, no panic, and a later `PackManager` seeding is still observed. Same gate for `src-tauri`'s `resolve_bundled_packs_dir` fallback.
- **Startup seeding order fixed** (`crates/rafiq-core/src/packs/manager.rs`): `PackManager::new` seeds the live Quran store from the active Quran payload immediately after loading it, before cities/daily-hijri. Daily-hijri ayahs are validated via `global_ayah` against the live store, which was empty in production until after `new()` returned — the packaged app panicked in setup (`ayah daily-001 (1:1) does not resolve against the Quran`). Found by the packaged native smoke; regression-locked by `crates/rafiq-core/tests/pack_startup_seeding.rs` (fails pre-fix with the exact production error). Manager fixtures regenerated under a new throwaway keypair (real baseline payload; no secret material in the diff).
- **Version 1.7.1** across all six shipped values (`package.json`, `tauri.conf.json`, both Cargo.tomls, both `Cargo.lock` entries; lockfile diff is only the two version lines) plus a `[1.7.1]` CHANGELOG section. **v1.7.0 was published on 2026-12-09 and withdrawn (drafted) the same day; its tag is untouched — this PR does not modify the v1.7.0 release.**

## Verification

- `pnpm verify` — exit 0 (614 vitest, 301 rafiq-core + 194 rafiq + 6 storage tests, clippy `-D warnings`, fmt clean)
- `cargo test -p rafiq-core` — 301 unit + 1 integration seeding test
- `pnpm audit:ci`, `pnpm build`, `pnpm e2e` (76), `pnpm test:a11y` (21), frontend coverage 80.19% statements, `coverage:diff` PASS
- Unsigned `tauri build` — `Rafiq_1.7.1` MSI + NSIS produced
- `pnpm native:smoke` — **exit 0**: packaged 1.7.1 launches, Today UI renders, prayer log + Quran bookmark persist across restart/backup/restore
- `native:compat` — **exit 0** (`ok: true`, v3→v4 snapshot + preserved rows) using a v3 source derived from the live v4 DB (drop the three v4 Quran tables, `schema_version=3`), since this host's live DB is already v4
- Review: PASS WITH FINDINGS; F1/F3/F4 fixed in `c65eb79` (see `review.md` in the archived track)

## Follow-up (not in this PR)

- **Cities/daily-hijri fallback class (review F2):** `city/mod.rs` `load_bundled_cities` keeps the same ungated `CARGO_MANIFEST_DIR` + `.expect()` lazy fallback (report-only per this track's spec; current startup seeds all stores before any reader exists, so it does not block 1.7.1). Needs a follow-up track mirroring the Quran cfg-gate + architecture tests before the next release touching cities/daily-hijri.
- Post-merge (on approval): merge, annotated tag `v1.7.1`, release assets/signatures, published-installer smoke on an isolated schema-v4 copy.

No schema change (SQLite stays v4), no Tauri IPC change (56 commands), no pack-format change, no new dependencies.
