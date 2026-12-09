# Integrated Verification — Harden pack fallbacks

- **Track:** `20261209-harden-pack-fallbacks`
- **Date:** 2026-12-09
- **Branch:** `bugfix/20261209-harden-pack-fallbacks`
- **Base:** `main @ 9ab29e0be1d529530d830c0b5d546ac31881c7bd`
- **Head at verification:** `adad70c` (phase squash `9f5b071` + conductor state)
- **Result:** PASS

## Commands run (final tree, synchronous)

| Command | Exit code | Result |
| --- | --- | --- |
| `pnpm verify` | 0 | Full chain passed: version check, UI check, unit tests, audit, diff coverage, native smoke, schema compat, rust checks, `cargo test --workspace` (303 `rafiq-core` unit tests + `pack_startup_seeding` integration test + doc-tests, 0 failed) |
| `cargo test -p rafiq-core` (primary verification) | 0 | 303 unit + 1 integration passed |
| `cargo check -p rafiq-core --release` (primary verification) | 0 | Production cfg branches compile |

## Acceptance criteria

| ID | Criterion | Result |
| --- | --- | --- |
| AC-1 | No production-reachable `CARGO_MANIFEST_DIR` workspace read in cities/daily-hijri paths; unseeded production-shaped read does not panic or touch workspace tree | PASS — see phase-1.md (cfg structure + release compilation + independent grep proof of all 7 sites) |
| AC-2 | `cargo test -p rafiq-core` passes | PASS — 303 unit + 1 integration, 0 failed |
| AC-3 | `pnpm verify` passes | PASS — exit 0 on final tree |

## Doc sync

No documentation updates required: dev/test behavior is unchanged, no public API, Tauri contract, schema, or pack format changed. The production behavior change (no workspace-path read in release builds) is a bugfix recorded in the spec/evidence for this track.

## Verdict

PASS — ready for review.
