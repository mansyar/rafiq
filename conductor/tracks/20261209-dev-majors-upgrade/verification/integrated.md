# Integrated Verification — 20261209-dev-majors-upgrade

- Track: 20261209-dev-majors-upgrade — Dev dependency majors: vitest 5 and jest-dom 8 upgrade
- Branch: chore/20261209-dev-majors-upgrade
- Base: main @ 99fc8805518a788b74db7daddd4207e958fbe7ca
- Phase checkpoint: 4b321e7 (`chore(deps): upgrade vitest 5 and jest-dom 8 with test parity`)
- Phase state commit: 98e782d
- Date: 2026-12-10 (local +11)
- Result: pass for all in-scope layers; Rust layers deferred to PR CI (see Exception)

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
| static+unit+node-tests | `pnpm verify` (workflow `verify_phase` equivalent; package script adds `test:packs`) | 101 at `check:rust` only | check:versions ok (1.7.1 ×6); check:ui ok; `pnpm test` 733 passed (Duration 35.03s under verify load); test:packs 7/7; test:audit 29/29; test:diff-coverage 21/21; test:native-smoke (node self-tests) 89/89; test:schema-compat 13/13. Then `cargo fmt/clippy` aborted: local rustc 1.92.0 < 1.94 required by unchanged Cargo.lock deps (`tauri-plugin-dialog@2.9.0`, `tauri-plugin-fs@2.8.0`). `cargo test --workspace` not reached. Wall 89.4s |
| audit | `pnpm audit:ci` | 0 | Cargo 0 vulns, pnpm 0 vulns; high/critical/unknown gate PASS (vitest 5/jest-dom 8 introduce no advisories) |
| build | `pnpm build` | 0 | tsc + vite build clean (pre-existing chunk-size warning only), wall 3.4s |
| e2e | `pnpm e2e` | 0 | 76 passed (51.8s), wall 53.3s — primary re-run, Playwright untouched |

## Exception — Rust layers local toolchain

`pnpm verify` could not complete `check:rust` / `cargo test --workspace` on this
machine: installed rustc is 1.92.0 (stable-x86_64-pc-windows-msvc), while the
base branch's Cargo.lock already pins `tauri-plugin-dialog@2.9.0` /
`tauri-plugin-fs@2.8.0` requiring rustc 1.94. This failure exists independent of
this track: the diff touches no Rust source, Cargo.toml, or Cargo.lock
(`git diff 99fc880..HEAD --name-only` = package.json, pnpm-lock.yaml, conductor
artifacts only, plus phase state). CI installs `dtolnay/rust-toolchain@stable`
(`.github/workflows/ci.yml` rust job) which satisfies the requirement; the PR
`rust` job (fmt, clippy, test, coverage) is the authoritative proof for the
unchanged Rust layers and must be green before merge (AC-5 / watch step).
Local toolchain was not upgraded mid-run to avoid mutating the shared dev
machine toolchain other tracks depend on.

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
