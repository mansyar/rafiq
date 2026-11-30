# Phase 6 Evidence - CI Compile Consolidation

- **Track:** 20261130-rust-dx-build-performance (Rust DX & Build Performance)
- **Phase:** 6 - CI Compile Consolidation
- **Date:** 2026-12-01
- **Branch:** `refactor/20261130-rust-dx-build-performance`
- **Phase base commit:** `f2ff9cb7c684843fdf4e7ba4ba24184100b6d2e1`
- **Head commit at measurement:** `c9120ed888a8fc60ab8f79b1bfebe72cff1e0c95`
  (`ci: run Rust tests once under llvm-cov from workspace root`)
- **Result:** **verified** - CI now performs one instrumented Rust test compile per
  pull request, fmt/Clipy are workspace-wide, the target directory is no longer
  cached, and the coverage artifact plus 80% new-code policy are preserved.

## Task table

| Task | Status | Commit |
| --- | --- | --- |
| P6.T1: Replace `cargo test` plus tarpaulin with one coverage compile | done | `c9120ed` |
| P6.T2: Set non-incremental and reduced-debug CI environment | done | `c9120ed` |
| P6.T3: Tune or bound the Rust cache strategy for the new target size | done | `c9120ed` |
| P6.T4: Validate workflow syntax and preserve coverage enforcement | done | `c9120ed` (validation recorded in this report) |

The workflow change is one commit. This evidence file is committed separately as a
documentation-only commit; no implementation change follows `c9120ed`.

## What changed

`.github/workflows/ci.yml`, Rust job only:

- Removed `defaults.run.working-directory: src-tauri`. Every command now runs from
  the repository root, matching the Cargo workspace at the root.
- Format check: `cargo fmt --check` -> `cargo fmt --all --check`.
- Clippy: `cargo clippy --all-targets --all-features -- -D warnings` ->
  `cargo clippy --workspace --all-targets --all-features -- -D warnings`.
- Deleted the separate `Test` (`cargo test`) step and the `Coverage` / `Generate
  coverage report` tarpaulin steps.
- Added `taiki-e/install-action@cargo-llvm-cov` and one
  `Test with coverage` step:
  `cargo llvm-cov --workspace --all-features --cobertura --output-dir coverage`.
  This step runs the workspace test suite under instrumentation; there is no other
  test execution in the job.
- Upload path moved to the repository-root `coverage/cobertura.xml`; artifact name
  (`rust-coverage`) and retention are unchanged.
- Job env added: `CARGO_INCREMENTAL: "0"`, `CARGO_PROFILE_DEV_DEBUG: "1"`,
  `CARGO_PROFILE_TEST_DEBUG: "1"`.
- `Swatinem/rust-cache@v2` now uses
  `workspaces: ". -> src-tauri/target"`, `cache-targets: "false"`, and
  `save-if: "${{ github.ref == 'refs/heads/main' }}"`.
- Tauri Linux system dependencies are unchanged.

`.github/workflows/e2e.yml` is **unchanged**. It still runs Vite + mocked Tauri
(`pnpm e2e`) on the existing OS matrix and does not compile Rust: the file contains
no `cargo ` command and no `rust-toolchain` step. Its only `tauri-driver` mention is
the pre-existing comment documenting the opt-in native mode.

## Before / after compile count

"Test/coverage compile" means a Rust build of the test targets executed by the job.

| Rust job build | Before | After |
| --- | --- | --- |
| fmt | `cargo fmt --check` (no compile, `src-tauri` only) | `cargo fmt --all --check` (no compile, workspace) |
| Clippy | 1 static-analysis compile, app crate only | 1 static-analysis compile, workspace |
| Test/coverage #1 | `cargo test` - test compile + run | `cargo llvm-cov ...` - instrumented test compile + run |
| Test/coverage #2 | `cargo tarpaulin` - second instrumented test compile + run | *(removed)* |
| **Test/coverage compile count** | **2** | **1** |
| **Total Rust build steps** | **3** (Clippy + test + tarpaulin) | **2** (Clippy + llvm-cov) |

The before job also only compiled/tested the `src-tauri` package because of
`working-directory: src-tauri`. The after compile covers the full workspace
(`rafiq-core` + `src-tauri`), so one compile now does strictly more work than
either of the two old compiles did individually.

## Commands and results

| Command | Exit | Result |
| --- | --- | --- |
| `pnpm verify` | 0 | Biome 139 files (1 pre-existing warning), `tsc --noEmit` clean, Vitest 29 files / 259 tests passed, `cargo fmt --all --check` clean, workspace Clippy `-D warnings` clean, `cargo test --workspace` 78 app + 0 main + 6 integration + 167 core = 251 passed, 0 failed, 0 ignored |
| `git diff --check` | 0 | clean, no whitespace errors |
| `python -c "import yaml; [yaml.safe_load(open(p, encoding='utf-8')) for p in ['.github/workflows/ci.yml', '.github/workflows/e2e.yml']]"` | 0 | both workflows parse with PyYAML 6.0.2 |
| Static workflow assertions (Python/PyYAML, below) | 0 | all assertions hold |

The phase gate `pnpm verify && git diff --check` was run against the final
workflow and this report; output is summarized above (the working tree contained
only this report when `git diff --check` ran, and the report contains no whitespace
errors).

### Static assertions (PyYAML on `ci.yml`)

Loading the Rust job steps and reading their `run`/`uses`/`with` fields produced:

```text
rust job steps: 9
defaults: None
env: {'CARGO_INCREMENTAL': '0', 'CARGO_PROFILE_DEV_DEBUG': '1', 'CARGO_PROFILE_TEST_DEBUG': '1'}
cargo fmt commands: ['cargo fmt --all --check']
cargo clippy commands: ['cargo clippy --workspace --all-targets --all-features -- -D warnings']
cargo llvm-cov step count: 1
cargo test step count: 0
tarpaulin mentions: 0
fail-under mentions: 0
coverage runs: ['cargo llvm-cov --workspace --all-features --cobertura --output-dir coverage']
cache uses: ['Swatinem/rust-cache@v2']
cache with: [{'workspaces': '. -> src-tauri/target', 'cache-targets': 'false', 'save-if': "${{ github.ref == 'refs/heads/main' }}"}]
upload uses: ['actions/upload-artifact@v7']
upload with: [{'name': 'rust-coverage', 'path': 'coverage/cobertura.xml', 'retention-days': 7}]
root working-directory used: False
e2e contains 'cargo ': False
e2e contains 'rust-toolchain': False
e2e contains 'tauri-driver': True   (pre-existing opt-in comment only)
e2e contains 'llvm-cov': False
```

This proves: exactly one coverage/test compile, zero `cargo test` steps, zero
tarpaulin references, one coverage report upload, workspace-wide fmt and Clippy,
no `working-directory` override, and no Rust compilation in E2E.

## Cache and environment rationale

The brief records the warm workspace target at ~10.8 GiB
(`src-tauri/target`, pinned by `.cargo/config.toml`). GitHub Actions cache storage is
limited per repository (10 GB on GitHub-hosted runners), so caching the full target
would consume or exceed the entire budget for a single cache entry. That forces
frequent eviction of the registry cache and makes PR restores slower and less
reliable:

- `cache-targets: "false"` keeps `target/` out of the cache. `rust-cache` still
  caches Cargo registry and git dependency state, which is keyed by `Cargo.lock` and
  stays well below the budget.
- `save-if: "${{ github.ref == 'refs/heads/main' }}"` lets pull requests restore the
  main-branch cache while only `main` writes new cache entries, so PR runs do not
  churn the cache budget.
- `workspaces: ". -> src-tauri/target"` describes the root workspace and its actual
  target directory. It keeps the workspace/target mapping accurate for cache keys
  and for any future re-enable of target caching, without restoring `target/` today.
- `CARGO_INCREMENTAL: "0"` disables incremental compilation in CI. Incremental
  state is large, host-path dependent, and not reusable across throwaway runners.
- `CARGO_PROFILE_DEV_DEBUG: "1"` and `CARGO_PROFILE_TEST_DEBUG: "1"` are valid Cargo
  profile environment overrides. The root manifest already sets `debug = 1` for
  both profiles; the env vars make the CI intent explicit and prevent a future
  default change from silently producing full debug info.

## Coverage enforcement

The repository policy in `conductor/workflow.md` (Pass Criteria) is unchanged:
**80% coverage for new or changed code** in the phase diff. This phase does not
replace or weaken it.

What CI does: `cargo llvm-cov --workspace --all-features --cobertura
--output-dir coverage` runs the tests and writes `coverage/cobertura.xml`, which is
uploaded as the `rust-coverage` artifact for review. Tests still gate the job: any
test failure exits non-zero and fails CI.

What CI does not do: it does not add `--fail-under-lines 80` or any other global
threshold. The 80% rule is diff-scoped, and neither the workflow nor the repository
has diff-coverage tooling (for example, a coverage-diff action with a base commit).
A global threshold would measure legacy whole-repo coverage, not new-code coverage,
and could both reject a compliant change and accept an under-tested one. Enforcing
new-code coverage therefore remains a phase-review responsibility using the uploaded
Cobertura artifact and the documented policy. This matches the pre-change behavior:
the old tarpaulin step also produced an XML report with no threshold. The static
assertion above confirms the workflow contains no `fail-under` occurrence.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-6 | Replace CI's `cargo test` + tarpaulin double compile with one coverage run per PR, preserving the gate | Test/coverage compiles 2 -> 1; one `cargo llvm-cov` step; no `cargo test`, no tarpaulin; tests run inside the coverage step and failures still fail the job | verified |
| FR-7 | Tune CI for non-incremental, reduced-debug builds and avoid cache configurations that cannot fit the target size | `CARGO_INCREMENTAL=0`; explicit dev/test `debug=1` profile overrides; target caching disabled (`cache-targets: "false"`), main-only saves, PR restores | verified |
| NFR-1 | Warm `src-tauri/target` at or below 20 GiB | Brief measures ~10.8 GiB warm target; CI no longer caches that target, so this change adds no target growth and removes CI cache pressure. Local target size is unchanged by a workflow-only edit | verified (CI scope) |
| AC-9 | CI performs one coverage compile per PR and still enforces coverage | Static assertions (one llvm-cov step, zero test/tarpaulin, no fail-under) plus preserved artifact + documented 80% new-code policy | verified |

## Evidence paths

- This report:
  `conductor/tracks/20261130-rust-dx-build-performance/verification/phase-6.md`
- Workflow: `.github/workflows/ci.yml`
- Unchanged E2E workflow: `.github/workflows/e2e.yml`
- Coverage policy: `conductor/workflow.md` (Pass Criteria, "80% for new or changed
  code")
- Target layout: `Cargo.toml`, `.cargo/config.toml`

## Deviations

- `.github/workflows/ci.yml` previously had no trailing newline; the rewritten file
  ends with one. This is a byte-level formatting fix with no semantic change.
- `.github/workflows/e2e.yml` was intentionally left unchanged; it is listed in the
  plan's Touches but no phase requirement needed a change and E2E does not compile
  Rust.
- This report is committed separately from the workflow change so the evidence could
  name the implementation commit; there are no content changes after `c9120ed`.

## Blockers

- None.

## Notes

- `cargo llvm-cov` obtains `llvm-tools-preview` itself; `taiki-e/install-action`
  installs only the `cargo-llvm-cov` binary. No dependency, manifest, lockfile, or
  tool version was added to the repository.
- The workflow was validated statically (YAML parse + assertions above). The
  GitHub-hosted workflow was not executed locally, per the phase constraints.
- `pnpm verify` exercised the same workspace commands the CI job runs
  (`cargo fmt --all --check`, workspace Clippy, `cargo test --workspace`), and
  passed. This confirms the workspace-root commands are valid for this repository.
- The pre-existing Biome warning in `e2e/recitation.spec.ts:285` is unchanged and
  does not fail the gate.

## Primary verification

Verified independently by the primary agent on 2026-12-01T07:00:00+11:00 at HEAD `d74a02d`:

- Reviewed the full phase diff `9541738..d74a02d`: only `.github/workflows/ci.yml` and this evidence file changed.
- Confirmed the Rust job runs from the repository root with `cargo fmt --all --check`, workspace Clippy, exactly one `cargo llvm-cov --workspace --all-features --cobertura --output-dir coverage` step, no `cargo test`, no tarpaulin, and uploads `coverage/cobertura.xml`.
- Confirmed `CARGO_INCREMENTAL=0`, dev/test debug `1`, `cache-targets: "false"`, PR restore/main-only save, and unchanged Tauri Linux dependencies.
- `pnpm verify` exited **0** in **81.9 s**: Biome checked 139 files (1 pre-existing warning at `e2e/recitation.spec.ts:285`), tsc clean, Vitest 29 files / 259 tests passed, workspace fmt/Clippy clean, and 78 app + 0 main + 6 integration + 167 core = **251 Rust tests passed**.
- `python -c "import yaml; [...]"` printed `yaml-ok`; both workflows parse with PyYAML 6.0.2.
- `git diff --check` exited **0**.
- Accepted. No deviation beyond the documented e2e no-op, trailing newline, and separate evidence commit. The CI job itself was not executed on GitHub from this local phase; its commands match the locally passing workspace gate.

