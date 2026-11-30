## Summary

Cuts Rafiq's Rust build footprint and feedback loop without changing product behavior. The track splits the Tauri-free domain into a workspace `rafiq-core` crate, reduces debug artifacts to line tables, builds the desktop app as `rlib` only, adds fast UI/Rust loops, and consolidates CI into one coverage compile. `src-tauri/target` fell from 46,814.9 MiB to 11,930.8 MiB (−74.5%), core check/test loops improved by 98.1%/84.3%, and full verification remains under eight minutes.

## Track

- **ID:** `20261130-rust-dx-build-performance`
- **Type:** `refactor`
- **Spec:** [`conductor/archive/20261130-rust-dx-build-performance/spec.md`](conductor/archive/20261130-rust-dx-build-performance/spec.md)
- **Plan:** [`conductor/archive/20261130-rust-dx-build-performance/plan.md`](conductor/archive/20261130-rust-dx-build-performance/plan.md)
- **Review:** [`conductor/archive/20261130-rust-dx-build-performance/review.md`](conductor/archive/20261130-rust-dx-build-performance/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Baseline and Guardrails | Record disk, timing, and test baselines | verified | `20e27a7` | Original target 46,814.9 MiB; 251 Rust / 259 Vitest tests |
| 2: Cargo Artifact Diet | Reduce debug output and unused crate types | verified | `befee55` | `debug = 1`; `rlib` only; target 10,786.5 MiB |
| 3: Core Crate and Pure Domain Extraction | Move Tauri-free modules into `rafiq-core` | verified | `a27e8f1` | Nine modules moved; core graph has no Tauri |
| 4: Core Test and Behavior Parity | Prove schema, commands, and tests unchanged | verified | `a8c2a7e` | 251 Rust tests; storage byte-identical; 34 commands; test-only clock freeze |
| 5: Fast and Full Verification Workflow | Add fast loops while keeping the full gate | verified | `9463577` | `check:ui` 12.22 s; `check:rust` 8.38 s; `verify` 79.41 s |
| 6: CI Compile Consolidation | Replace test+tarpaulin with one coverage compile | verified | `27b60c4` | One `cargo llvm-cov`; no full-target cache |
| 7: Documentation and Final Measurement | Document workflow and record final measurements | verified | `d0bf4c1` | Target 11,930.8 MiB; core check 2.28 s; core test 3.47 s |
| R1: Review Fixes | Resolve four low hygiene findings | verified | `d5e17f3` | EOF whitespace, stale comments, lefthook root, release cache |

## Requirements

| ID | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| FR-1 | Measurable baseline before changes | covered | `verification/phase-1.md` |
| FR-2 | Reduced debug information in development/test profiles | covered | `Cargo.toml`; `verification/phase-2.md` |
| FR-3 | Desktop crate builds no unused library variants | covered | `src-tauri/Cargo.toml`; `verification/integrated.md` |
| FR-4 | Tauri-free domain crate | covered | `crates/rafiq-core/**`; `verification/phase-3.md` |
| FR-5 | Separate fast checks from the full gate | covered | `package.json`; `conductor/workflow.md` |
| FR-6 | One Rust test/coverage compile in CI | covered | `.github/workflows/ci.yml`; `verification/phase-6.md` |
| FR-7 | CI uses the workspace root and avoids a full target cache | covered | `.github/workflows/ci.yml`; `verification/phase-6.md` |
| FR-8 | Developer documentation matches the new workflow | covered | `README.md`, `CHANGELOG.md`, tech stack, workflow |
| NFR-1 | Target at or below 20 GiB | covered | 11,930.8 MiB |
| NFR-2 | Core check/test at least 50% faster | covered | −98.1% / −84.3% |
| NFR-3 | Core crate has no Tauri dependency | covered | `cargo tree -p rafiq-core` |
| NFR-4 | No test deletion or reduction | covered | 251 Rust / 259 Vitest / 45 Playwright |
| NFR-5 | Build and package on Windows | covered | Windows build, MSI, NSIS; hosted Ubuntu CI runs on this PR |
| NFR-6 | No dependency version changes | covered | lockfile move only |
| NFR-7 | Schema, data path, and command contract unchanged | covered | byte-identical storage; 34 commands; schema v3 |
| NFR-8 | Verification evidence is reproducible | covered | phase evidence; `git diff --check` passes |
| AC-1 | Baseline documented | passed | phase 1 |
| AC-2 | Target ≤ 20 GiB | passed | 11,930.8 MiB |
| AC-3 | Core loop ≥ 50% faster | passed | phase 3/7 measurements |
| AC-4 | `pnpm verify` ≤ 8 minutes | passed | 75.86 s / 232.39 s |
| AC-5 | Desktop package still builds | passed | unsigned MSI + NSIS |
| AC-6 | Core graph is Tauri-free | passed | phase 3 |
| AC-7 | 251 Rust tests preserved | passed | 167 + 78 + 6 |
| AC-8 | `pnpm verify` remains the phase gate | passed | `package.json` |
| AC-9 | One CI coverage compile | passed | phase 6 |
| AC-10 | Frontend and E2E suites preserved | passed | 259 Vitest, 45 Playwright |
| AC-11 | Docs updated | passed | phase 7 |
| AC-12 | Product behavior unchanged | passed | storage/commands/frontend parity |

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static | `pnpm verify` | pass | Biome 139 files (one pre-existing warning), tsc clean, Clippy `-D warnings` clean |
| unit | `pnpm verify` | pass | 251 Rust tests + 259 Vitest tests |
| e2e | `pnpm e2e` | pass | 45 Playwright tests in 2.6 min |
| build | `pnpm build` | pass | Vite production build |
| package | `pnpm tauri build --config .conductor/evidence/tauri-unsigned.json` | pass | MSI 9.4 MiB; NSIS 7.1 MiB |
| review | Conductor review | PASS | 2 rounds; 4 findings fixed |

Post-review integration reran `pnpm verify`, `pnpm build`, and `pnpm e2e` at code HEAD `2b1fbfb`; all exited 0. See [`verification/integrated.md`](conductor/archive/20261130-rust-dx-build-performance/verification/integrated.md).

## Review

- **Verdict:** `PASS`
- **Rounds:** 2
- **Fixed:** 4 findings
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- Signed `pnpm tauri build` needs the encrypted updater password. Packaging was proven with a temporary ignored config that disables only updater artifact generation; signed updater artifacts remain the release workflow's responsibility.
- `e2e/log.spec.ts` now freezes the Playwright clock to its existing `MOCK_TODAY` fixture. The page reads the real clock, so the suite had date-rotted; assertions and test count are unchanged.
- Coverage remains the uploaded Cobertura artifact plus the documented 80% new-code policy. No global `--fail-under-lines` was added.
- Hosted Ubuntu CI could not run before the PR existed; this PR exercises it. Local Windows checks and static workflow validation pass.
- `pnpm verify` is slightly slower than the old app-only gate because it now includes workspace Clippy and all 167 core tests; it remains well below eight minutes.
- No product behavior, SQLite schema, database path, or Tauri command contract changed.

## Follow-ups

- none. `split-tauri-commands` and `ci-hardening` remain separate planned tracks.

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No data migration is involved. Reverting restores the pre-track manifests, module locations, workflows, and documentation.
