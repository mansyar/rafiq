# Integrated Verification

- **Track:** `20261130-rust-dx-build-performance`
- **Branch:** `refactor/20261130-rust-dx-build-performance`
- **Verified code HEAD:** `2b1fbfb` (all 8 phases accepted; review PASS recorded at `bab976f`)
- **Date:** 2026-12-01
- **Command:** `pnpm verify && pnpm build && pnpm e2e && pnpm tauri build --config .conductor/evidence/tauri-unsigned.json`
- **Exit code:** 0
- **Total elapsed:** 504.74 s (8:24.74), including the optional unsigned desktop package build

## Configured checks

| Layer | Command | Result |
| --- | --- | --- |
| Static UI | `pnpm check` (Biome) | 139 files checked; 1 pre-existing warning at `e2e/recitation.spec.ts:285`, non-blocking |
| Types | `pnpm exec tsc --noEmit` | clean |
| Frontend unit | `pnpm test` (Vitest) | 29 files / 259 tests passed |
| Rust static | workspace `cargo fmt --all --check` and Clippy `-D warnings` | clean |
| Rust unit/integration | `cargo test --workspace` | 251 passed, 0 failed: 78 app + 6 integration + 167 `rafiq-core` + 0 main |
| Production build | `pnpm build` | exit 0; Vite production build succeeded |
| E2E | `pnpm e2e` | 45 Playwright tests passed in 2.8 min |
| Desktop package | `pnpm tauri build --config .conductor/evidence/tauri-unsigned.json` | exit 0; release exe, MSI, and NSIS produced |

`pnpm verify` alone took 232.39 s in the immediately preceding final-gate run, below the AC-4 eight-minute bound. The integrated total above includes packaging, which is not part of AC-4.

## Post-review verification

After the mandatory review and Phase R1 fixes, the configured integration chain was rerun over the reviewed code:

- **Command:** `pnpm verify` then `pnpm build` then `pnpm e2e`
- **Code HEAD under test:** `2b1fbfb`
- **Exit codes:** verify 0, build 0, e2e 0
- **Elapsed:** 231.72 s from start to log close
- **Results:** Biome 139 files with the same non-blocking warning, tsc clean, 259 Vitest tests, workspace fmt/Clippy clean, 251 Rust tests (78 app + 6 integration + 167 core), production build succeeded, and 45 Playwright tests passed in 2.6 min.
- **Concurrency note:** the review-record commit `bab976f` was created while the gate was running. It changes only `review.md` and `metadata.json`; no code, build, test, workflow, or manifest file changed after `2b1fbfb`. The gate log records `SUMMARY verify=0 build=0 e2e=0`.
- **Evidence log:** `.conductor/evidence/integrated-post-review.log`

`git diff --check 83aa51d..HEAD` and `git diff --check` both exit 0 at the accepted state.

## Packaged artifacts

| Artifact | Size |
| --- | --- |
| `src-tauri/target/release/bundle/msi/Rafiq_1.2.0_x64_en-US.msi` | 9.4 MiB |
| `src-tauri/target/release/bundle/nsis/Rafiq_1.2.0_x64-setup.exe` | 7.1 MiB |
| `src-tauri/target` after package | 11,930.8 MiB (11.65 GiB); debug 10,038.3 MiB, release 1,892.6 MiB |

The target remains below the 20 GiB budget (NFR-1 / AC-2).

## Acceptance criteria

| ID | Evidence | Status |
| --- | --- | --- |
| AC-1 | `verification/phase-1.md` records machine, toolchain, commands, and baseline timings | passed |
| AC-2 | Final target 11,930.8 MiB, below 20 GiB | passed |
| AC-3 | Core check 2.28 s vs 117.23 s (−98.1%); core test 3.47 s vs 22.14 s (−84.3%) | passed |
| AC-4 | `pnpm verify` 232.39 s / 75.86 s measured, below 480 s | passed |
| AC-5 | `cargo build` during phases and `pnpm tauri build` above both exit 0; MSI + NSIS produced | passed |
| AC-6 | `cargo tree -p rafiq-core` lists no Tauri dependency; inverted Tauri query finds no core package | passed |
| AC-7 | 251 Rust tests, unchanged from baseline | passed |
| AC-8 | `pnpm verify` remains the phase gate and exits 0 | passed |
| AC-9 | CI has one `cargo llvm-cov` step, zero `cargo test` and zero tarpaulin steps; Cobertura uploaded | passed |
| AC-10 | 259 Vitest and 45 Playwright tests pass; only the earlier clock-freeze test fix | passed |
| AC-11 | README, workflow, tech stack, and changelog updated in Phase 7 | passed |
| AC-12 | Storage files byte-identical to pre-extraction; 34 command names and order unchanged | passed |

## Deviations and limits

- The exact `pnpm tauri build` requires the encrypted updater signing password and exits 1 at the password prompt when no credential is provided. Packaging was therefore proven with `.conductor/evidence/tauri-unsigned.json`, which disables only `bundle.createUpdaterArtifacts`. This is a credential/environment limitation, not a code failure; signed updater artifacts remain the release workflow's responsibility.
- `pnpm e2e` required a test-only fixed clock in `e2e/log.spec.ts` because the page reads the real clock while fixture data is pinned to 2026-08-25. Assertions and test count are unchanged.
- CI's workspace `cargo llvm-cov` step was statically validated with PyYAML in Phase 6; the hosted GitHub Actions run is outside this local verification.
