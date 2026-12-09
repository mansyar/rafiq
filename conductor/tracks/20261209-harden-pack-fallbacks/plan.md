# Plan: Harden pack fallbacks (cities/daily-hijri workspace paths)

## Phase 1: Gate sibling fallbacks, audit remaining sites, extend tests

- **Goal:** Eliminate the `CARGO_MANIFEST_DIR` lazy-fallback panic class
  from the cities and daily-hijri loaders, disposition every remaining
  `CARGO_MANIFEST_DIR` site, and lock the behavior with regression tests.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, AC-1, AC-2, AC-3
- **Touches:**
  - `crates/rafiq-core/src/city/mod.rs` (cfg-gate fallback, mirror PR #41
    Quran pattern)
  - `crates/rafiq-core/src/hijri_events/mod.rs` (cfg-gate fallback)
  - `crates/rafiq-core/tests/pack_startup_seeding.rs` (extend to
    cities/daily-hijri) and/or adjacent unit tests
  - any other site FR-2 finds production-reachable (disposition in
    evidence; gate only if reachable)
- **Tasks:**
  - [x] P1.T1: Cfg-gate the `city/mod.rs:25` and `hijri_events/mod.rs:155`
    fallbacks to test/dev; production empty-store paths panic-free without
    workspace files. covers: FR-1
  - [x] P1.T2: Audit all `CARGO_MANIFEST_DIR` sites in `crates/` +
    `src-tauri/` (`quran/mod.rs:44/447`, `recitation/mod.rs:126`,
    `src-tauri/src/lib.rs:35/144`); gate any production-reachable site;
    record the disposition table in Phase 1 evidence. covers: FR-2
  - [x] P1.T3: Extend startup-seeding regression tests to prove
    cities/daily-hijri stores load without workspace packs and assert the
    fallbacks are test/dev-only. covers: FR-3
- **Verification:** `cargo test -p rafiq-core`; `pnpm verify`; grep proof
  for AC-1.
- **Status:** pending
