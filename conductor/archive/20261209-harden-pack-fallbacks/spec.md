# Harden pack fallbacks: gate cities/daily-hijri workspace paths

## Overview

Follow-up to review finding **F2** from `20261209-fix-installed-baseline`
(the track that fixed the installed-app startup panic shipped in v1.7.0 and
released as 1.7.1, PR #41). That fix cfg-gated the Quran baseline's
`CARGO_MANIFEST_DIR` workspace fallback to test/dev builds. The same
lazy-fallback panic class still exists in two sibling loaders:

- `crates/rafiq-core/src/city/mod.rs:25` — cities pack lazy load via
  `CARGO_MANIFEST_DIR/../../src-tauri/assets/packs`
- `crates/rafiq-core/src/hijri_events/mod.rs:155` — daily-hijri pack lazy
  load via `CARGO_MANIFEST_DIR`

Both are currently unreachable in the installed app because startup seeding
loads all pack stores before any reader call (verified by the 1.7.1 review
and by `crates/rafiq-core/tests/pack_startup_seeding.rs`). They are latent
landmines: any future seeding-order change reintroduces the exact panic
that broke 1.7.0. This track eliminates the class.

## Requirements

### Functional Requirements

- **FR-1 (gate sibling fallbacks):** Cfg-gate the `CARGO_MANIFEST_DIR`
  workspace fallbacks in `city/mod.rs` and `hijri_events/mod.rs` to
  test/dev builds, mirroring the Quran fix from PR #41. Production
  empty-store paths must never read the workspace tree and must never panic
  on a missing workspace pack.
- **FR-2 (full audit):** Audit every remaining `CARGO_MANIFEST_DIR` use in
  `crates/` and `src-tauri/` and disposition each one in the Phase 1
  evidence: production-reachable (gate it in this track) or test/dev-only
  (justify and leave). Known sites at track creation:
  `quran/mod.rs:44` (post-fix; confirm gating), `quran/mod.rs:447` (test),
  `recitation/mod.rs:126` (e2e fixture), `src-tauri/src/lib.rs:35` and
  `:144` (packs dir / test expectation).
- **FR-3 (regression coverage):** Extend the startup-seeding regression
  coverage (pattern: `crates/rafiq-core/tests/pack_startup_seeding.rs`) so
  cities and daily-hijri stores are proven to seed/load without any
  workspace pack path, and the cfg-gating of their fallbacks is asserted.

### Non-Functional Requirements

- **NFR-1:** No schema version change, no Tauri contract change, no
  content-pack format change, no new dependencies.
- **NFR-2:** No version bump in this track; the fix rides the next release.
- **NFR-3:** Dev/test ergonomics unchanged — workspace fallbacks keep
  working under `cargo test` exactly as before.

### Acceptance Criteria

- **AC-1:** `grep CARGO_MANIFEST_DIR` over `crates/` + `src-tauri/` shows
  no production-reachable workspace reads; each remaining site is
  cfg(test/dev)-only or justified in evidence.
- **AC-2:** `cargo test -p rafiq-core` passes, including the extended
  startup-seeding/regression tests for cities and daily-hijri.
- **AC-3:** `pnpm verify` passes with no behavior change to pack loading in
  dev or installed layouts.

## Out of Scope

- Version bump / release (rides the next release track).
- Changes to pack formats, `PackManager`, or startup seeding order.
- The drafted `v1.7.0` release (untouched; remains history).

## Dependencies

- `20261209-fix-installed-baseline` (complete; provides the cfg-gate
  pattern and `pack_startup_seeding.rs`). No code dependency beyond current
  `main` @ `9ab29e0`.
