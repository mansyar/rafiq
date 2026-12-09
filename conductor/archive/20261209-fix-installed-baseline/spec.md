# Fix installed-app startup panic and ship 1.7.1

## Overview

The published v1.7.0 release (PR #40) is **broken in the installed app**: on
startup it panics at `crates/rafiq-core/src/quran/mod.rs:41`
(`committed quran.rafiqpack baseline must be readable: Os { code: 3, kind:
NotFound }`, exit 101), reproduced with both isolated and plain launches of
the published Windows installer. The GitHub release has been drafted by the
control tower (verified `isDraft=true`) so the updater no longer offers
1.7.0; the tag is retained as history and must not be mutated or re-published.

**Root cause:** `all_surahs()` lazily calls `load_bundled_surahs()` whenever
the live store is empty. That fallback resolves the committed baseline pack
through the compile-time `CARGO_MANIFEST_DIR`
(`../../src-tauri/assets/packs`), a path that exists only in the dev
workspace. The packs are correctly bundled as Tauri resources in the install
(`assets/packs/*.rafiqpack` present) and production is documented to
initialize through `PackManager`, but nothing enforces that ordering — the
fallback is reachable during startup in the installed app and panics. Dev/CI
workspace builds mask the defect because the workspace path exists there.

This track fixes the fallback so production can never take the workspace
path, adds a regression test that proves startup works without workspace
packs, and ships the correction as **1.7.1** through the standard release
flow, including a published-installer smoke gate.

Evidence: `conductor/archive/20261209-release-170/verification/phase-4.md`.

## Requirements

### Functional Requirements

- **FR-1 (production fallback guard):** The `CARGO_MANIFEST_DIR` workspace
  fallback in `load_bundled_surahs` must not be reachable in production
  builds. Gate it to test/dev compilation (`#[cfg(test)]` and/or
  `debug_assertions`); the production empty-store path in `all_surahs()`
  must never perform a workspace filesystem read and must never panic on a
  missing workspace pack.
- **FR-2 (startup via resources):** Production startup initializes the live
  Quran store from the bundled resource pack through `PackManager` (from
  the Tauri `resource_dir`/bundled assets) before any reader call can
  observe an empty store. Dev/test behavior is unchanged.
- **FR-3 (regression coverage):** Automated tests prove the installed-app
  shape: the store loads successfully when the workspace pack path does not
  exist (cfg-gate/architecture assertion plus a resource-path load test),
  so this defect cannot silently return behind green workspace CI.
- **FR-4 (ship 1.7.1):** Bump all shipped version values to `1.7.1`, add a
  dated `CHANGELOG.md` `[1.7.1]` section noting the withdrawn/drafted
  v1.7.0, pass the full local and CI gates, merge the release PR only after
  explicit user approval, push annotated tag `v1.7.1`, verify all published
  assets, and pass the published Windows installer smoke (launch + Quran
  content visible) before declaring the release done.

### Non-Functional Requirements

- **NFR-1:** No schema version change, no Tauri contract (command/IPC)
  change, no content-pack format change, no new dependencies.
- **NFR-2:** The `v1.7.0` tag must not be moved or deleted and the drafted
  release must not be re-published; 1.7.1 is a fresh tag/release.
- **NFR-3:** Accessibility contract unchanged (EN+ID axe gate still green);
  Quran reader presentation unchanged.
- **NFR-4:** Real user data must remain untouched during smoke testing
  (isolated app-data copies only, per release-170 evidence practice).

### Acceptance Criteria

- **AC-1:** Production builds contain no reachable `CARGO_MANIFEST_DIR`
  filesystem fallback in the Quran load path (code inspection + FR-3 tests).
- **AC-2:** `cargo test -p rafiq-core` (and workspace test gates) pass,
  including the new regression tests.
- **AC-3:** A locally built release binary launched outside the workspace
  layout (no `src-tauri/assets/packs` beside it) starts and shows Quran
  content without panicking.
- **AC-4:** All version values read `1.7.1`; `CHANGELOG.md` has a dated
  `[1.7.1]` section recording the 1.7.0 withdrawal.
- **AC-5:** Release PR merges only on explicit user approval; annotated tag
  `v1.7.1` pushed; GitHub release published with all expected assets and a
  valid `latest.json` at `1.7.0`→`1.7.1` (8 platforms, signatures intact).
- **AC-6:** Published Windows installer smoke passes: installs, launches on
  an isolated schema-v4 data copy, Quran pages render, process stays alive.

## Technical Context

- `crates/rafiq-core/src/quran/mod.rs`: `load_bundled_surahs()` (lines
  38-44) and `all_surahs()` (48-57) — the defect site.
- `PackManager` startup wiring in `src-tauri` (resource_dir pack loading,
  baseline install/verify) — production initialization FR-2 builds on.
- Installed layout reference: `%LOCALAPPDATA%\Rafiq\assets\packs\*.rafiqpack`
  (also macOS/Linux resource equivalents).

## Out of Scope

- Auditing other packs (cities/daily-hijri) for the same fallback class
  beyond a quick grep check reported in Phase 1 evidence (separate track if
  found).
- Re-publishing, re-tagging, or deleting anything under `v1.7.0`.
- New features; RM-16 (dependency cadence) remains on the roadmap.

## Dependencies

- `20261209-release-170` (completed; drafted release is the reason this
  track exists). No code dependency beyond current `main` @ `e5d6595`.
