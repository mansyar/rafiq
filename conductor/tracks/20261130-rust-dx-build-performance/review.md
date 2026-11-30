# Review: Rust DX & Build Performance

- **Track:** `20261130-rust-dx-build-performance`
- **Type:** `refactor`
- **Branch:** `refactor/20261130-rust-dx-build-performance`
- **Range:** `83aa51d0d6de78ca1ccd02c1b6f11cb87846e4b7..a19c9f1`
- **Date:** `2026-12-01T09:34:00+11:00`
- **Verdict:** `PASS WITH FINDINGS`

## Summary

The workspace extraction, reduced-debug profiles, rlib-only desktop crate, verification split, CI consolidation, and documentation satisfy the track requirements. No Critical, High, or Medium code defect was found; behavior, SQLite schema, database paths, 34 command names, and 251 Rust / 259 Vitest / 45 Playwright tests are preserved. Four Low hygiene findings remain (whitespace in Phase 6 evidence, a stale `.cargo/config.toml` comment, a pre-commit rustfmt hook not covering `rafiq-core`, and release cache configuration not updated for the workspace root). Strict mode requires all four to be fixed before the PR. Hosted Ubuntu CI remains a documented verification gap for NFR-5; no workflow run was available from this desktop environment.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static | `pnpm verify` | pass | Biome 139 files (one pre-existing warning), tsc clean, Vitest 259, workspace fmt/Clippy clean, 251 Rust tests; `verification/integrated.md` |
| unit | `pnpm verify` | pass | 167 core + 78 app + 6 integration Rust; 259 Vitest; `verification/integrated.md` |
| e2e | `pnpm e2e` | pass | 45 Playwright tests; `verification/integrated.md` |
| build | `pnpm build` | pass | Vite production build; `verification/integrated.md` |
| package | `pnpm tauri build --config .conductor/evidence/tauri-unsigned.json` | pass | MSI 9.4 MiB, NSIS 7.1 MiB; signed build needs updater password (documented deviation) |
| whitespace | `git diff --check 83aa51d..HEAD` | fail | `phase-6.md:221: new blank line at EOF` (F1) |
| whitespace | `git diff --check 83aa51d..HEAD -- . ':!conductor'` | pass | Code diff clean |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1–P1.T3 | `verification/phase-1.md` | covered |
| FR-2 | P2.T1 | `Cargo.toml:7-12`; `verification/phase-2.md` | covered |
| FR-3 | P2.T2–P2.T4 | `src-tauri/Cargo.toml:16`; `verification/integrated.md` | covered |
| FR-4 | P3.T1–P3.T4 | `crates/rafiq-core/**`; `verification/phase-3.md`, `phase-4.md` | covered |
| FR-5 | P5.T1–P5.T2 | `package.json:13-16`; `conductor/workflow.md` | covered |
| FR-6 | P6.T1 | `.github/workflows/ci.yml:41-46`; `verification/phase-6.md` | covered |
| FR-7 | P6.T2–P6.T3 | `ci.yml:12-18,27-31` | covered |
| FR-8 | P7.T1–P7.T3 | README, CHANGELOG, tech-stack, workflow; `verification/phase-7.md` | covered |
| NFR-1 | P2.T4, P7.T4 | 11,930.8 MiB target; `verification/integrated.md` | covered |
| NFR-2 | P3.T6, P5.T3, P7.T4 | core check 2.28s vs 117.23s; core test 3.47s vs 22.14s | covered |
| NFR-3 | P3.T5 | `cargo tree -p rafiq-core`; `verification/phase-3.md` | covered |
| NFR-4 | P4.T1, P4.T4, P4.T6 | 251 Rust, 259 Vitest, 45 Playwright; none deleted | covered |
| NFR-5 | P2.T3, P7.T5 | Windows build/package proven; hosted Ubuntu CI statically validated only | partial |
| NFR-6 | P1.T4 | lockfile rename plus rafiq-core wiring; versions unchanged | covered |
| NFR-7 | P4.T2–P4.T3 | byte-identical storage files; 34 commands; `SCHEMA_VERSION = 3` | covered |
| NFR-8 | All phases | phase evidence plus `integrated.md`; F1 affects one claimed check | covered |
| AC-1 | P1.T1–P1.T3 | `verification/phase-1.md` | covered |
| AC-2 | P2.T4, P7.T4 | 11,930.8 MiB | covered |
| AC-3 | P3.T6, P7.T4 | 98.1% check, 84.3% test improvement | covered |
| AC-4 | P5.T3, P7.T4 | 75.86s / 232.39s independently observed | covered |
| AC-5 | P2.T3 | cargo build plus unsigned MSI/NSIS proof | covered (signing credential deviation) |
| AC-6 | P3.T5 | Tauri-free core graph | covered |
| AC-7 | P4.T4 | 251 = 167 + 78 + 6; baseline 251 | covered |
| AC-8 | P5.T2 | `package.json:16`; `verification/phase-5.md` | covered |
| AC-9 | P6.T1–P6.T4 | one `cargo llvm-cov`; Cobertura upload; no fail-under | covered (artifact-only enforcement) |
| AC-10 | P4.T5, P7.T5 | 259 Vitest + 45 Playwright; one test-only clock fix | covered |
| AC-11 | P7.T1–P7.T3 | README, workflow, tech-stack, changelog | covered |
| AC-12 | P4.T2–P4.T3 | storage byte-identical; 34 commands; no frontend/product change | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- none

### Low

- **F1 — Phase 6 evidence leaves a trailing blank line, so the claimed `git diff --check` gate fails at HEAD**
  - **File:** `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-6.md:221`
  - **What:** `git diff --check 83aa51d..HEAD` exits 1 with `new blank line at EOF`; Phase 6 and Phase 7 evidence claim the check passed.
  - **Why:** The phase verification is `pnpm verify && git diff --check`, and the evidence overstates the reproducible result.
  - **Fix:** Remove the extra blank line and re-run `git diff --check 83aa51d..HEAD`.
  - **Requirement:** NFR-8
  - **Test gap:** none

- **F2 — `.cargo/config.toml` comment is stale after CI stopped caching the target**
  - **File:** `.cargo/config.toml:3-5`
  - **What:** The comment claims the target-dir pin keeps the “CI cache path” valid, but CI sets `cache-targets: "false"`.
  - **Why:** It contradicts the final CI design and misleads maintainers.
  - **Fix:** Reference the local cache, release target path, and target-size budget; remove the CI-cache claim.
  - **Requirement:** FR-7
  - **Test gap:** none

- **F3 — Pre-commit rustfmt hook no longer covers the new `rafiq-core` crate**
  - **File:** `lefthook.yml:11-14`
  - **What:** The hook is rooted at `src-tauri/` and runs `cargo fmt --check`, so staged `crates/rafiq-core/**` files are not checked.
  - **Why:** The local formatting guard silently stopped covering most Rust code.
  - **Fix:** Root the hook at `.` and run `cargo fmt --all --check`.
  - **Requirement:** none (developer workflow)
  - **Test gap:** none

- **F4 — Release workflow cache declaration was not updated for the workspace move**
  - **File:** `.github/workflows/release.yml:37-39`
  - **What:** Release cache still uses `workspaces: src-tauri`, while the workspace manifest and lockfile are at the repository root.
  - **Why:** The cache key is not derived from the root lockfile and differs from CI semantics.
  - **Fix:** Use `workspaces: ". -> src-tauri/target"`; document that release intentionally keeps target caching to speed infrequent release builds.
  - **Requirement:** NFR-5
  - **Test gap:** none; validate workflow structurally

## Overrides

- none

## Plan compliance

All seven phases are `verified` with checkpoints and evidence; 32/32 tasks are checked and implemented. Production changes match the union of phase Touches. Documented deviations are the new `.cargo/config.toml`, root lockfile move, four scheduler import rewrites, the test-only Playwright clock fix, and the CI trailing newline. Phase 2 Tauri config files and Phase 5 `scripts/**` were correctly left unchanged. Phase 6's `git diff --check` claim fails at HEAD (F1). Hosted Ubuntu CI was not run; the workflow was parsed and its assertions were statically checked.

## Out of scope

- Hosted Ubuntu CI execution (requires pushing the branch and a GitHub Actions run).
- Pre-existing Vitest timeout flake in `src/pages/log.test.tsx`; this track does not change frontend or test code.
- Signed desktop packaging requires the updater signing password; unsigned packaging proves the bundles.
- `split-tauri-commands` and `ci-hardening` remain separate planned tracks.

## Debt

- None. Strict mode requires F1–F4 to be fixed in Phase R1; issue filing is disabled.

## Doc sync

`pending` — review fixes may require a comment/hook-only documentation touch; final sync recorded after Phase R1.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 0 | 4 | 0 |
