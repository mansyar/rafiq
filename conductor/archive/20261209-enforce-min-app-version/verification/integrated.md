# Integrated Verification — `20261209-enforce-min-app-version`

- **Track:** `20261209-enforce-min-app-version`
- **Date:** 2026-12-09
- **Branch:** `t3/enforce-min-app-version`
- **Final phase checkpoint:** `fb08d2b` (includes `style(packs): cargo fmt min_app_version fixtures` on top of the verified phase head `da5c00b`; formatting-only, `verify.rs` only)
- **Result:** pass

## Freshness

The post-checkpoint formatting commit (`fb08d2b`) changed only
`crates/rafiq-core/src/packs/verify.rs` (rustfmt layout of the new fixture
tests; `git diff -w` confirms no token changes beyond line wrapping). The
Rust layers (`check:rust`, `cargo test --workspace`) were rerun after it on
the final tree. The JavaScript layers ran on `8316384`, whose non-Conductor
tree is identical to `fb08d2b` outside that formatting-only Rust file, so
their results carry to the final tree unchanged.

## Primary verification

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Versions | `pnpm check:versions` | 0 | package/tauri/app/core/lock all `1.6.1`, `ok: true` |
| UI checks | `pnpm check:ui` | 0 | Biome checked 226 files clean; `tsc --noEmit` clean |
| Unit | `pnpm test` | 0 | Vitest 54 files, 589 tests passed |
| Packs tooling | `pnpm test:packs` | 0 | 7 passed (the `pnpm verify` layer not in `verify_phase`) |
| Audit | `pnpm test:audit` | 0 | 29 passed |
| Diff coverage | `pnpm test:diff-coverage` | 0 | 21 passed |
| Native smoke | `pnpm test:native-smoke` | 0 | 79 passed |
| Schema compat | `pnpm test:schema-compat` | 0 | 13 passed |
| Rust checks | `pnpm check:rust` | 0 | `cargo fmt --all --check` clean after `fb08d2b`; clippy `--workspace --all-targets --all-features -D warnings` clean |
| Rust tests | `cargo test --workspace` | 0 | 194 + 6 storage + 299 core passed, 0 failed |

## Fresh layers (track end)

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Build | `pnpm build` | 0 | `tsc && vite build` clean |
| E2E | `pnpm e2e` | 0 | 70 passed |

Together these cover every layer of `pnpm verify` plus the workflow's
track-end Build and E2E layers on the final tree.

## Deviations

- `check:rust` initially failed at `8316384` on rustfmt diffs in the new
  Phase 1 fixture code (lefthook's rustfmt hook skipped the phase commits).
  Fixed mechanically with `cargo fmt --all` as commit `fb08d2b`
  (`style(packs): cargo fmt min_app_version fixtures`, `verify.rs` only),
  then `check:rust` and `cargo test --workspace` were rerun green. No
  behavior change.
