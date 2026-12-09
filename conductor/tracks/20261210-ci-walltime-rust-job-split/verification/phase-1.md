# Phase 1 verification — split the `rust` CI job

Track: `20261210-ci-walltime-rust-job-split`
Branch: `chore/20261210-ci-walltime-rust-job-split`
Phase base: `6b9080a838ffb54f79c21fdd9320049e0c750c82`

## Changes made

- `.github/workflows/ci.yml`: the single `rust` job
  (`Rust (fmt, clippy, test, coverage)`) is replaced by two independent
  `ubuntu-latest` jobs with no `needs` on each other:
  - `rust-lint` — `Rust lint (fmt, clippy)`, `timeout-minutes: 20`;
    checkout, `dtolnay/rust-toolchain@stable` with `rustfmt, clippy`
    components, rust-cache, Tauri apt deps, `cargo fmt --all --check`,
    `cargo clippy --workspace --all-targets --all-features -- -D warnings`.
  - `rust-test` — `Rust test + coverage`, `timeout-minutes: 45` (kept);
    checkout, `dtolnay/rust-toolchain@stable`, rust-cache, Tauri apt deps,
    install cargo-llvm-cov, the single unchanged
    `cargo llvm-cov --workspace --all-features --cobertura --output-path coverage/cobertura.xml`
    step (no separate `cargo test` step), upload of the unchanged
    `rust-coverage` artifact (`coverage/cobertura.xml`, retention-days 7).
  - Both jobs carry the FR-5 env (`CARGO_INCREMENTAL: "0"`,
    `CARGO_PROFILE_DEV_DEBUG: "1"`, `CARGO_PROFILE_TEST_DEBUG: "1"`),
    rust-cache with `cache-targets: "false"` and main-only `save-if`, and the
    same Tauri apt dependency list.
  - `diff-coverage`: `needs: [rust, frontend]` → `needs: [rust-test, frontend]`;
    everything else in the job is unchanged.
- `conductor/workflow.md`: the single `rust` row in the CI job table is
  replaced by `rust-lint` (ubuntu, 20 min) and `rust-test` (ubuntu, 45 min)
  rows. No other prose changed.

## Commands run

1. YAML parse / structure check (Python `yaml.safe_load`, read-only):

   ```
   python -c "import yaml, json; d=yaml.safe_load(open('.github/workflows/ci.yml', encoding='utf-8')); print('yaml-ok'); print(sorted(d['jobs'].keys())); print('rust-lint', d['jobs']['rust-lint']['name'], d['jobs']['rust-lint']['timeout-minutes']); print('rust-test', d['jobs']['rust-test']['name'], d['jobs']['rust-test']['timeout-minutes']); print('diff-needs', d['jobs']['diff-coverage']['needs']); print('rust-in-jobs', 'rust' in d['jobs'])"
   ```

2. `pnpm verify` (run 1, foreground): failed at `check:rust` — see Deviations.
3. `pnpm verify` (run 2, foreground, after environment fix): passed.

## Results

### YAML parse (P1.T3.1)

Exit 0. Output:

```
yaml-ok
['accessibility', 'audit', 'diff-coverage', 'frontend', 'native-smoke', 'native-smoke-installed', 'native-smoke-linux', 'native-smoke-macos', 'rust-lint', 'rust-test']
rust-lint Rust lint (fmt, clippy) 20
rust-test Rust test + coverage 45
diff-needs ['rust-test', 'frontend']
rust-in-jobs False
```

The old `rust` job key is gone; `rust-lint` and `rust-test` exist with the
required display names and timeouts; `diff-coverage` needs exactly
`[rust-test, frontend]`.

### `pnpm verify` (run 2)

Exit 0. Stage results:

- `check:versions`: package/tauri/app/core/lock all `1.7.1`, `ok: true`.
- `check:ui`: Biome clean (254 files), `tsc --noEmit` clean.
- `test` (vitest): 65 files passed, 733 tests passed.
- `test:packs`: 7 passed.
- `test:audit`: 29 passed (includes `release-workflow.test.mjs`).
- `test:diff-coverage`: 21 passed.
- `test:native-smoke`: 89 passed.
- `test:schema-compat`: 13 passed.
- `check:rust`: `cargo fmt --all --check` clean; Clippy
  (`--workspace --all-targets --all-features -- -D warnings`) clean.
- `cargo test --workspace`: all suites green — `rafiq_lib` 194 passed,
  `storage.rs` 6 passed, `rafiq_core` 303 passed,
  `pack_startup_seeding` 1 passed, `main` 0 tests, doc-tests 0; 0 failed.

## AC matrix

| AC | Criterion | Local evidence | PR-run evidence |
| --- | --- | --- | --- |
| AC-1 | Green `Rust lint (fmt, clippy)` and `Rust test + coverage` jobs with exact FR-2/FR-3 commands | YAML structure verified (names, timeouts, job keys); commands byte-identical to the split source job (`git diff` inspected) | Pending PR run (deferred to primary) |
| AC-2 | `rust-coverage` uploaded by `rust-test` only; `diff-coverage` green, needs only `[rust-test, frontend]` | YAML: upload step only in `rust-test` (unchanged name/path/retention); `diff-coverage.needs == ['rust-test', 'frontend']` | Pending PR run (deferred to primary) |
| AC-3 | Diff confined to `ci.yml` + `conductor/workflow.md` job table (plus track artifacts); `release.yml` unchanged | `git diff --stat` on phase files shows only those two files changed by this phase; `release.yml` untouched | n/a |
| AC-4 | `max(rust-lint, rust-test)` ≤ 4m00s on the PR run (marginal band ≤4m30s), vs 5.30m baseline (main run 48326618901 @ `0335c00`) | Not measurable locally | **Pending PR run — deferred to primary (P1.T3.2). No PR exists yet; recorded as pending-PR-run, not blocking this phase.** |
| AC-5 | `pnpm verify` passes locally | Run 2 exit 0 (see above; run 1 failure was a local toolchain issue, see Deviations) | n/a |

FR-6 note: the retired check name `Rust (fmt, clippy, test, coverage)` no
longer appears in `ci.yml`; spec-time verification found no branch
protection/rulesets on `main`, and no local test pins the old job name
(grep across `scripts/` found only a diff-coverage fixture path string and
the untouched `release.yml` test).

## Deviations

- Local toolchain (no repo file changed): `pnpm verify` run 1 failed at
  `cargo clippy` because this worktree's default rustc is 1.92.0 while
  `tauri-plugin-dialog@2.9.0` / `tauri-plugin-fs@2.8.0` require rustc 1.94
  (`src-tauri/Cargo.toml` documents that the local rustup override and CI's
  dtolnay stable satisfy this). Fix applied once: `rustup override set
  stable-x86_64-pc-windows-msvc` for this worktree directory (stable 1.98.0
  was already installed; a sibling worktree already used the same override).
  `pnpm verify` was then re-run exactly as specified and passed (exit 0).
  This override lives in rustup settings outside the repo and is not
  committed.
- `conductor/tracks/20261210-ci-walltime-rust-job-split/plan.md` shows as
  modified in `git status`; that change pre-existed this phase (primary-owned
  track state marking) and was not made or committed by this phase.

## Deferred

- P1.T3.2 / AC-4: PR-run timing (`max(rust-lint, rust-test)` vs the 5.30m
  baseline, plus the step-level breakdown) is deferred to the primary. No PR
  exists yet. AC-4 is recorded as pending-PR-run and does not block phase
  verification.
- AC-1/AC-2 PR-run greenness (both new jobs green, `rust-coverage` artifact
  present, `diff-coverage` green) is likewise confirmed on the PR run by the
  primary.

## Primary verification

Independent primary re-verification (not the subagent's run):

- `phase_guard.py` (track/phase-1, base `6b9080a`): changed files exactly
  `.github/workflows/ci.yml`, `conductor/workflow.md`, and this evidence file;
  no secret violations; squash guard `can_squash: true`. The guard also flags
  `conductor/workflow.md` as a conductor-state violation, but that file is in
  this phase's plan Touches and is mandated by P1.T2.2, so it is accepted as
  in-Touches (guard hardcodes `conductor/**` as forbidden except evidence).
  The plan.md dirty entry was the primary's own in-progress marking.
- Diff inspected: ci.yml split is minimal and byte-identical for moved steps;
  `release.yml` untouched (AC-3).
- YAML re-parsed by the primary (python `yaml.safe_load`): jobs include
  `rust-lint` ("Rust lint (fmt, clippy)", 20m) and `rust-test`
  ("Rust test + coverage", 45m); `diff-coverage` needs
  `['rust-test', 'frontend']`; old `rust` job absent.
- `pnpm verify` re-run independently by the primary in the foreground:
  exit 0 (versions ok; Biome 254 files + tsc clean; vitest 733 passed; packs
  7; audit 29; diff-coverage 21; native-smoke 89; schema-compat 13;
  fmt/clippy clean; cargo test workspace: rafiq_lib 194, storage 6,
  rafiq_core 303, pack_startup_seeding 1 — 0 failed).
- AC-4 / P1.T3.2 remain pending-PR-run, deferred to the integrated gate
  after the PR opens (baseline main run 48326618901, serial rust job 5.30m).
