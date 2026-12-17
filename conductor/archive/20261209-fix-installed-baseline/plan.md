# Plan: Fix installed-app startup panic and ship 1.7.1

## Phase 1: Guard the production fallback and add regression coverage

- **Goal:** Production builds never take the `CARGO_MANIFEST_DIR` workspace
  fallback; the installed app initializes the Quran store from bundled
  resources; regression tests lock the defect out.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, AC-1, AC-2, AC-3
- **Touches:**
  - `crates/rafiq-core/src/quran/mod.rs` (cfg-gate the fallback; production
    empty-store path cannot panic on a missing workspace pack)
  - production startup wiring in `src-tauri` as needed so `PackManager`
    loads the bundled baseline before reader calls
  - tests in `crates/rafiq-core` (regression: store loads without workspace
    packs; architecture assertion that the fallback is cfg(test/dev)-only)
- **Tasks:**
  - [x] P1.T1: cfg-gate `load_bundled_surahs` to test/dev builds; make the
    production `all_surahs()` path workspace-free and panic-free; verify
    `PackManager` resource initialization precedes reader calls in startup.
    covers: FR-1, FR-2
  - [x] P1.T2: Add regression tests (installed-layout load without
    workspace packs; fallback reachability assertion) and a grep check for
    the same fallback class in cities/daily-hijri paths, reported in
    evidence. covers: FR-3
- **Verification:** `cargo test -p rafiq-core`; `pnpm verify`; quick grep
  for `CARGO_MANIFEST_DIR` in the Quran load path shows test/dev-only use.
- **Status:** verified

## Phase 2: Ship 1.7.1

- **Goal:** Release 1.7.1 through the standard flow with the
  published-installer smoke gate that caught the 1.7.0 defect.
- **Depends on:** Phase 1
- **Covers:** FR-4, AC-3, AC-4, AC-5, AC-6
- **Touches:** the six shipped version values (`package.json`,
  `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`,
  `crates/rafiq-core/Cargo.toml`, both `Cargo.lock` entries),
  `CHANGELOG.md` (`[1.7.1]` section noting the v1.7.0 withdrawal),
  `conductor/tech-stack.md` (dated baseline note, applied by primary agent)
- **Tasks:**
  - [x] P2.T1: Bump versions to `1.7.1`; write the `[1.7.1]` changelog
    section (fix summary + v1.7.0 withdrawn/drafted note); confirm the
    `v1.7.0` release remains drafted and the tag untouched. covers: FR-4
  - [x] P2.T2: Full local gate (`pnpm verify`, `pnpm audit:ci`, `pnpm
    build`, `pnpm e2e`, `pnpm test:a11y`, ≥80% changed-line coverage,
    unsigned packaging + `pnpm native:smoke` + `native:compat`); archive
    track; open release PR; on explicit user approval merge, push annotated
    tag `v1.7.1`, verify all release assets + `latest.json`, smoke the
    published Windows installer on an isolated schema-v4 copy; record
    post-release evidence. covers: FR-4, AC-5, AC-6
- **Verification:** all CI checks green on the release PR; published
  installer launches and renders Quran content (AC-6); release assets
  complete with valid signatures.
- **Status:** verified
- Local preparation note: archive/PR/tag/published-installer smoke were
  post-merge steps pending explicit approval; PR #41 is merged and the track
  is complete (see `verification/phase-2.md`).
