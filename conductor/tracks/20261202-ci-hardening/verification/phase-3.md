# Phase 3 — Changed-Line Coverage Gates

- Track: 20261202-ci-hardening — Harden CI, Security Gates, and Native Smoke
- Phase: 3 — Changed-Line Coverage Gates
- Date: 2026-12-02
- Branch: `chore/20261202-ci-hardening`
- Base: `d086e3ba8598af58c6ac00e812a4583ebf102ddb`
- Head: `b4dd3a0` (gate run); evidence file intentionally uncommitted
- Result: **verified**

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Parser tests | `node --test scripts/diff-coverage.test.mjs` | 0 | 19/19 pass |
| Gate | `pnpm verify` | 0 | Versions 1.3.0, Biome clean, `tsc` clean, Vitest 36 files / 293 tests, audit gate 20/20, diff-coverage 19/19, clippy `-D warnings`, Rust 173 + 6 + 124 tests |
| CI-equivalent | `pnpm test:ci` | 0 | `test:coverage` (lcov written) then diff-coverage 19/19 |
| Diff gate (clean) | `pnpm coverage:diff --base origin/main --lcov coverage/frontend/lcov.info` | 0 | policy line + `PASS - no coverage-relevant changes` |
| Diff gate (both reports) | `pnpm coverage:diff --base origin/main --lcov coverage/frontend/lcov.info --cobertura .conductor/evidence/neg-rust-cobertura.xml` | 0 | same pass with the real Cobertura artifact present |
| Workflow parse | `python -c "import yaml; yaml.safe_load(open('.github/workflows/ci.yml', encoding='utf-8')); print('yaml-ok')"` | 0 | `yaml-ok` |
| Whitespace | `git diff --check` | 0 | clean |

## Tasks

| ID | Task | Status | Evidence |
| --- | --- | --- | --- |
| P3.T1 | Implement the diff and coverage parsers with tests | done | `scripts/diff-coverage.mjs`; lcov + Cobertura + unified-diff parsers; 19 unit tests |
| P3.T2 | Add the local `coverage:diff` command | done | `package.json` `coverage:diff`; requires `--base`; per-file `path:line` failures |
| P3.T3 | Emit lcov and Cobertura artifacts in CI | done | `vite.config.ts` v8 lcov at `coverage/frontend`; frontend artifact upload; existing Rust artifact kept |
| P3.T4 | Add the changed-line coverage job | done | PR-only `diff-coverage` job, `fetch-depth: 0`, downloads both artifacts, 5-minute timeout |
| P3.T5 | Prove both negative controls | done | table below; probes fully removed |

## Acceptance criteria

| ID | Criterion (phase scope) | Evidence | Status |
| --- | --- | --- | --- |
| AC-4 | Uncovered changed TypeScript line blocks the gate | `src/coverage-probe.ts` negative control: exit 1, `0.0%` | passed |
| AC-5 | Uncovered changed Rust line blocks the gate | `src-tauri/src/coverage_probe.rs` negative control: exit 1, `0.0%` | passed |
| AC-8 | New job parses; PR-only; bounded | PyYAML `yaml-ok`; `if: github.event_name == 'pull_request'`; `timeout-minutes: 5` | passed |
| AC-10 | Local commands and nested unit tests for the gates | `test:coverage`, `test:diff-coverage`, `coverage:diff`, `test:ci`; 19 tests | passed |
| FR-6 | 80% changed TypeScript executable lines vs base | lcov parser + TypeScript negative control | passed |
| FR-7 | 80% changed Rust executable lines vs base | Cobertura parser + Rust negative control | passed |
| FR-10 | Locally runnable coverage gate | `pnpm coverage:diff --base ...` on the clean branch | passed |
| NFR-5 | Deleted, pure-rename, test-only, and non-code changes ignored; no silent skip | parser tests; fail-closed for new files with no coverage | passed |
| NFR-9 | No new runtime dependency | script uses Node built-ins only; no manifest dependency added | passed |

## Parser and decision tests

`node --test scripts/diff-coverage.test.mjs` (19/19):

1. normalizes Windows and POSIX paths to repo-relative POSIX
2. parses lcov records with Windows and POSIX paths
3. parses Cobertura classes and lines with Windows paths
4. parses added lines across multiple hunks and ignores deletions
5. ignores a pure rename and evaluates a changed rename at the new path
6. ignores deletions and `/dev/null` targets
7. ignores test files across TypeScript, Rust, and e2e locations
8. ignores Rust lines inside `#[cfg(test)]` modules
9. ignores Markdown, JSON, and workflow changes
10. fails closed when a new source file has no coverage entries
11. passes a covered change and fails an uncovered change
12. treats lines absent from an existing report as non-executable
13. passes at exactly 80% and fails at 79.9%
14. applies the tray policy exclusion only to the exact runtime path
15. passes with no changed lines and an explicit message
16. fails when a language has changed lines but its report is missing
17. does not require a report for a language with no changed lines
18. includes untracked source files as wholly added
19. CLI passes a clean repository with the no-relevant-changes message

## Negative controls

Both probes were created in the worktree, observed, then fully removed. No probe
was committed.

| Probe | Command | Exit | Observed |
| --- | --- | --- | --- |
| `src/coverage-probe.ts` (exported uncalled function) | `pnpm test:coverage` then `pnpm coverage:diff --base HEAD --lcov coverage/frontend/lcov.info` | 1 | `TypeScript: 0/1 covered (0.0%)`; `src/coverage-probe.ts:2` |
| `src-tauri/src/coverage_probe.rs` + temporary `mod coverage_probe;` | `cargo llvm-cov --workspace --all-features --cobertura --output-path .conductor/evidence/neg-rust-cobertura.xml` then `pnpm coverage:diff --base HEAD --lcov coverage/frontend/lcov.info --cobertura .../neg-rust-cobertura.xml` | 1 | `Rust: 0/3 covered (0.0%)`; `src-tauri/src/coverage_probe.rs:1`, `:2`, `:3` |

Covered pass is proved by tests 11 and 13 (covered change passes; exactly 80%
passes) and by the real clean-branch run:

```text
$ pnpm coverage:diff --base origin/main --lcov coverage/frontend/lcov.info
excluded by policy: src-tauri/src/tray/runtime.rs (manual tray boundary)
Changed-line coverage: PASS - no coverage-relevant changes (threshold 80%)
```

The only coverage-relevant branch change is the policy-excluded tray file, so
the clean run also proves the exclusion is printed rather than silently applied.

Full logs: `.conductor/evidence/phase-3-neg-ts-diff.log`,
`.conductor/evidence/phase-3-neg-rust-diff.log`,
`.conductor/evidence/phase-3-clean-both-reports.log`.

## CI job summary

- `rust` (unchanged): `cargo llvm-cov ... --cobertura --output-path coverage/cobertura.xml`,
  uploads `rust-coverage`.
- `frontend`: `pnpm test:coverage`; uploads `coverage/frontend/lcov.info` as
  `frontend-coverage`, retention 7.
- `diff-coverage` (new): `needs: [rust, frontend]`, Ubuntu, timeout 5, only on
  `pull_request`; `actions/checkout@v7` with `fetch-depth: 0`; downloads
  `frontend-coverage` to `coverage/frontend` and `rust-coverage` to `coverage`;
  runs `node scripts/diff-coverage.mjs --base "origin/${{ github.base_ref }}"
  --lcov coverage/frontend/lcov.info --cobertura coverage/cobertura.xml` with no
  install step.

## Behaviour notes

- Committed changes are read with
  `git diff --find-renames --unified=0 <resolved-base>...HEAD`. To make local
  runs honest (and the required `--base HEAD` probes observable), the CLI also
  unions `git diff ... HEAD` and `git ls-files --others --exclude-standard`
  source files. In a clean CI checkout both additions are empty.
- A file with no coverage record at all has every changed non-test line counted
  as uncovered; a file present in the report only counts lines the report
  actually lists, so absent lines stay non-executable.
- Renames with edits are evaluated at the new path; pure renames and deletions
  contribute no added lines.
- Tray exclusion is a single hardcoded path, not a flag:
  `excluded by policy: src-tauri/src/tray/runtime.rs (manual tray boundary)`.

## Files changed

- `scripts/diff-coverage.mjs` (new)
- `scripts/diff-coverage.test.mjs` (new)
- `package.json` (`test:coverage`, `test:diff-coverage`, `coverage:diff`, `test:ci`, `verify`)
- `vite.config.ts` (v8 coverage, text + lcov, `coverage/frontend`, include/exclude, `all: true`)
- `.github/workflows/ci.yml` (frontend lcov artifact, PR-only `diff-coverage` job)
- `conductor/tracks/20261202-ci-hardening/verification/phase-3.md` (this file)

Commits: `efb23b1` (script, tests, commands, coverage config), `b4dd3a0`
(workflow wiring).

## Primary verification

Independent rerun at HEAD `b4dd3a0` on 2026-12-02:

| Command | Exit | Result |
| --- | --- | --- |
| `pnpm verify` | 0 | Biome/tsc clean; Vitest 36 files / 293 tests; audit 20/20; diff-coverage 19/19; fmt/Clippy clean; Rust 124 + 6 + 173 |
| `pnpm test:ci` | 0 | v8 coverage written to `coverage/frontend/lcov.info`; parser tests 19/19 |
| `pnpm coverage:diff --base origin/main --lcov coverage/frontend/lcov.info` | 0 | Prints tray policy exclusion, then `PASS - no coverage-relevant changes` |
| PyYAML parse | 0 | `yaml-ok` |
| `git diff --check` | 0 | clean |

Probe files are absent, `src-tauri/src/lib.rs` is unchanged from the phase base,
and only the evidence file is untracked. Negative-control logs show TypeScript
`0/1` and Rust `0/3` at `0.0%`, both exit 1.

Full log: `.conductor/evidence/phase-3-primary-gate.log`.
