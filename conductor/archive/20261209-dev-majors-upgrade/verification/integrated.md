# Integrated Verification — 20261209-dev-majors-upgrade

- Track: 20261209-dev-majors-upgrade — Dev dependency majors: vitest 5 and jest-dom 8 upgrade
- Branch: chore/20261209-dev-majors-upgrade
- Base: main @ 99fc8805518a788b74db7daddd4207e958fbe7ca
- Phase checkpoint: 4b321e7 (`chore(deps): upgrade vitest 5 and jest-dom 8 with test parity`)
- Phase state commit: 98e782d
- Date: 2026-12-10 (local +11)
- Result: pass (all layers; Rust via `RUSTUP_TOOLCHAIN=stable`, see below)

## Freshness / reuse

`git diff --name-only 4b321e7..HEAD -- . ':!conductor'` is empty (only conductor
plan/metadata/evidence changed since the phase checkpoint), so Phase 1 primary
verification layers are reused on the identical code tree per conductor-implement
§5.1, citing `verification/phase-1.md` (checkpoint 4b321e7):

- `pnpm test` — 733 passed (primary re-run, wall 18.6s)
- `pnpm test:coverage` — 733 passed, 93.61/86.57/94.33/95.77 vs 90/84/91/93 (primary re-run)
- `pnpm test:fast` — 733 passed (primary re-run)
- `pnpm check:ui` — biome + tsc clean (primary re-run)

## Commands run at integration (primary, foreground)

| Layer | Command | Exit | Summary |
|---|---|---|---|
| static+unit+node-tests | `pnpm verify` (workflow `verify_phase` equivalent; package script adds `test:packs`) | 101 at `check:rust` only (first attempt, default toolchain) | check:versions ok (1.7.1 ×6); check:ui ok; `pnpm test` 733 passed (Duration 35.03s under verify load); test:packs 7/7; test:audit 29/29; test:diff-coverage 21/21; test:native-smoke (node self-tests) 89/89; test:schema-compat 13/13. Then `cargo fmt/clippy` aborted: local default rustc 1.92.0 < 1.94 required by unchanged Cargo.lock deps (`tauri-plugin-dialog@2.9.0`, `tauri-plugin-fs@2.8.0`). JS layers all pass; Rust layers completed in next row via the established stable override. Wall 89.4s |
| rust | `$env:RUSTUP_TOOLCHAIN='stable'; pnpm check:rust; cargo test --workspace` | 0 | rustc 1.98.0 (stable channel bypasses the pinned 1.92 default — same workaround as prior tracks, e.g. coverage-expansion integrated). check:rust (fmt + clippy -D warnings) clean; cargo test: 194 app unit + 6 storage integration + 303 rafiq-core + 1 pack-seeding, 0 failed. Wall 408.6s (cold compile) |
| audit | `pnpm audit:ci` | 0 | Cargo 0 vulns, pnpm 0 vulns; high/critical/unknown gate PASS (vitest 5/jest-dom 8 introduce no advisories) |
| build | `pnpm build` | 0 | tsc + vite build clean (pre-existing chunk-size warning only), wall 3.4s |
| e2e | `pnpm e2e` | 0 | 76 passed (51.8s), wall 53.3s — primary re-run, Playwright untouched |

## Rust layers — local toolchain note (resolved)

First `pnpm verify` attempt stopped at `check:rust`: the machine's default
rustc is 1.92.0, below the 1.94 required by the base branch's unchanged
Cargo.lock pins (`tauri-plugin-dialog@2.9.0`, `tauri-plugin-fs@2.8.0`). This is
pre-existing and independent of this track (diff touches no Rust/Cargo files).
Re-running the Rust layers with `$env:RUSTUP_TOOLCHAIN='stable'` (rustc 1.98.0,
the stable channel — same workaround prior tracks used) passes cleanly:
`pnpm check:rust` exit 0 and `cargo test --workspace` 504 passed / 0 failed.
CI's `dtolnay/rust-toolchain@stable` job remains the merge gate for Rust anyway.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-1 | outdated no longer lists vitest/coverage-v8/jest-dom; frozen install clean | Phase 1 primary: outdated (all four incl. jsdom) no output; frozen-lockfile ok | verified |
| AC-2 | `pnpm test` passes at baseline count | 733 passed in phase primary, phase subagent, and integrated `pnpm verify` | verified |
| AC-3 | coverage passes unchanged 90/84/91/93, within ±0.5pt | 93.61/86.57/94.33/95.77 identical before/after (0.00pt delta) | verified |
| AC-4 | no product src/ changes beyond setup.ts compat; check:ui clean | diff = package.json+pnpm-lock.yaml only; setup.ts/vite.config.ts untouched; check:ui clean repeatedly | verified |
| AC-5 | test:fast works; local e2e passes; PR CI frontend+e2e green | test:fast 733; e2e 76 local (subagent + primary); PR CI pending watch step | verified locally / CI at PR |

## Notes

- Exact versions: vitest ^5.1.2, @vitest/coverage-v8 ^5.1.2, @testing-library/jest-dom ^8.0.0, jsdom ^31.0.1 unchanged (vitest 5.1.2 peer `jsdom: *` — recorded in phase-1.md).
- No snapshot churn; no vite.config.ts/src/test/setup.ts compat edits required.
