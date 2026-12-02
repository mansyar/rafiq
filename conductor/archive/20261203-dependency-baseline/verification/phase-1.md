# Phase 1 Verification — Adopt the Safe Dependency Upgrades

- **Track:** `20261203-dependency-baseline` — Triage the Dependabot Queue and Pin the Dependency Baseline
- **Phase:** 1 — Adopt the Safe Dependency Upgrades
- **Date:** 2026-12-03
- **Branch:** `chore/20261203-dependency-baseline`
- **Base commit:** `bd68a0cc2ddccf7b69d5673a82f634e9ca11416e`
- **Head commit (code):** `02c4825d0babc1c998fb529aaa77fa4adb4d7cc3`
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static | `pnpm check:versions` | 0 | All six sources report 1.4.0; lock entries 1.4.0/1.4.0 |
| static | `pnpm check:ui` | 0 | Biome clean (160 files); `tsc --noEmit` clean |
| unit | `pnpm test` | 0 | Vitest 36 files / 293 tests passed |
| unit | `pnpm test:audit` | 0 | 25 audit-parser tests passed |
| unit | `pnpm test:diff-coverage` | 0 | 21 diff-coverage parser tests passed |
| unit | `pnpm test:native-smoke` | 0 | 18 native-smoke self-tests passed |
| static | `pnpm check:rust` | 0 | Workspace `cargo fmt --all --check` + Clippy `-D warnings` clean |
| unit | `cargo test --workspace` | 0 | 303 tests passed: 124 app unit, 6 integration, 173 `rafiq-core` |
| gate | `pnpm verify` | 0 | Full chain above passed end to end |
| unit | `pnpm exec vitest run src/lib/locale.test.ts` | 0 | 6 tests passed (EN/ID key-path and placeholder parity) |
| static | `pnpm up i18next@27.2.10 wait-on@9.5.1 jsdom@31.0.1` | 0 | Manifest ranges and lockfile refreshed |
| static | `cargo update -p rusqlite --precise 0.43.0` | 0 | `rusqlite` 0.40.2 -> 0.43.0; `libsqlite3-sys` 0.38.2 -> 0.40.0 |
| static | `cargo tree -i rusqlite` | 0 | Single resolved `rusqlite v0.43.0` for `rafiq` and `rafiq-core` |
| static | `rg "download-artifact@v7" .github/workflows` | 1 | No matches (expected); both download steps use v8 |
| static | `cargo check --workspace --all-targets --all-features` | 0 | No compile or type fallout from the upgrades |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | No workflow references `download-artifact@v7`; both download steps use v8 | `rg` returned no v7 matches; `ci.yml` lines 128 and 133 use `actions/download-artifact@v8` | pass |
| AC-2 | `cargo tree -i rusqlite` reports 0.43.x; `cargo test --workspace` passes | `rusqlite v0.43.0` resolved for both consumers; 303 workspace tests passed. The packaged native smoke is a Phase 3/AC-10 gate. | pass (phase scope) |
| AC-3 | `pnpm list i18next` reports 27.x; catalog/UI tests pass; targeted EN/ID smoke shows no missing keys | `i18next 27.2.10`; 293 Vitest tests and 6 `locale.test.ts` tests passed | pass |
| AC-4 | `pnpm list wait-on jsdom` reports 9.5.x and 31.x; tests pass | `wait-on 9.5.1`, `jsdom 31.0.1`; 293 Vitest tests passed. Playwright E2E and native startup are Phase 3/AC-10 gates. | pass (phase scope) |
| AC-9 | `pnpm check:versions` reports 1.4.0 for all six sources; contract has 34 commands; schema stays 3 | Version check `ok: true`; `EXPECTED_COMMANDS: [&str; 34]` contract test passed; storage schema-v3 tests passed | pass |

## Exact Versions

| Dependency | Before | After |
| --- | --- | --- |
| `actions/download-artifact` | v7 | v8 |
| `i18next` | 26.7.2 | 27.2.10 |
| `wait-on` | 8.0.5 | 9.5.1 |
| `jsdom` | 30.1.3 | 31.0.1 |
| `rusqlite` | 0.40.2 (requirement `0.40`) | 0.43.0 (requirement `0.43`) |
| `libsqlite3-sys` | 0.38.2 | 0.40.0 |
| `jiff` | 0.2.46 | 0.2.46 (unchanged) |
| `adhaan` | 0.3.0 | 0.3.0 (unchanged) |
| `tauri-apps/tauri-action` | v0 | v0 (unchanged) |

## Evidence Paths

- `conductor/tracks/20261203-dependency-baseline/verification/phase-1.md` (this report)
- `.conductor/evidence/dependency-baseline-2026-12-03/phase-1-versions.txt` (baseline, final versions, deferral evidence, verify counts)

## Deviations

- `crates/rafiq-core/Cargo.toml` — outside `Touches`. The domain crate owns the storage layer and independently required `rusqlite = "0.40"`. Leaving it would have resolved two `rusqlite` majors and left the storage layer on 0.40, so the requirement was raised to `0.43` with the same `bundled` feature. No other content changed.

## Notes

- **jiff deferral confirmed:** `cargo tree -i jiff@0.2.46` shows `adhaan v0.3.0` and both workspace crates consuming `jiff v0.2.46`. `adhaan 0.3.0` requires jiff 0.2, so `jiff` stayed on `0.2`.
- **Pre-existing lockfile entry:** `Cargo.lock` contains `jiff 1.1.0` solely as an inactive optional dependency of `serde_with 3.25.0`; it was present at the base commit. `cargo tree -i jiff@1.1.0` (default features and `--target all`) prints nothing, and no workspace crate uses it. The active build resolves only `jiff 0.2.46`. AC-6's literal "no `jiff 1.x` in `Cargo.lock`" should be interpreted against the active graph or revisited in Phase 2/3.
- **tauri-action untouched:** `.github/workflows/release.yml` still uses `tauri-apps/tauri-action@v0`.
- **No compatibility fallout:** `cargo check --workspace --all-targets --all-features` and the full `pnpm verify` chain passed without source or test edits.
- **Contract preserved:** 34-command registration test, schema version 3 tests, and app version 1.4.0 all passed unchanged.

## Primary verification

- **Date:** 2026-12-03
- **Independent gate:** `pnpm verify` exited 0 at code head `02c4825`, evidence head `4c97051`; log `.conductor/evidence/phase-1-primary-gate.log`.
- **Totals:** Biome checked 160 files with no fixes; tsc clean; Vitest 36 files / 293 tests; Rust 303 tests (124 app + 6 integration + 173 `rafiq-core`). The audit, diff-coverage, and native-smoke self-tests ran inside the same chain with 25, 21, and 18 tests respectively.
- **Diff scope:** `bd68a0c..HEAD` changed only `.github/workflows/ci.yml`, `Cargo.lock`, `crates/rafiq-core/Cargo.toml`, `package.json`, `pnpm-lock.yaml`, `src-tauri/Cargo.toml`, and this evidence file. The `rafiq-core` manifest is an accepted, necessary deviation: it owns the storage layer and had to move with `rusqlite` to avoid two majors.
- **Exact versions:** `i18next 27.2.10`, `wait-on 9.5.1`, `jsdom 31.0.1`, `rusqlite 0.43.0` (`libsqlite3-sys 0.40.0`). `actions/download-artifact@v8` appears at `ci.yml:128` and `:133`; no `@v7` reference remains. `tauri-action@v0` is unchanged.
- **jiff:** `cargo tree -i jiff@0.2.46` reports `adhaan 0.3.0` and both workspace crates on 0.2.46. `cargo tree -i jiff@1.1.0` prints `warning: nothing to print`, so no workspace crate selects it.
- **AC-6 clarification:** The base `Cargo.lock` already contained `jiff 1.1.0` as an inactive optional dependency of `serde_with`; this is a lockfile metadata record, not an active resolution. AC-6 was clarified on 2026-12-03 to require no workspace-crate resolution plus the unchanged `tauri-action@v0`, preserving the approved deferral intent without an impossible lockfile deletion.
- **Contract checks:** `pnpm check:versions` reported 1.4.0 for all six sources; the command-contract test still asserts exactly 34 commands; schema remains 3.

Result: **accepted**.
