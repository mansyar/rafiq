# Phase 5 — Documentation and Final Proof

## Result

`verified`

- Base: `e110fb71fe0492b4c2cf26fa5a420db3328d0b7c`
- Documentation head: `5693f48` (on top of `c787311`)
- Branch: `chore/20261202-ci-hardening`
- Evidence file intentionally left uncommitted.

## Documentation changes

| File | Change |
| --- | --- |
| `README.md` | `pnpm verify` description now lists versions, UI static checks, Vitest, audit tests, diff-coverage tests, native-smoke tests, Rust format/Clippy, and workspace tests. Added `pnpm test:coverage`, `test:ci`, `test:audit`, `audit:ci`, `test:diff-coverage`, `coverage:diff`, `test:native-smoke`, and `native:smoke`, and removed the implication that E2E is the only CI coverage. New **Quality and CI gates** section covers advisories (high/critical/unknown block, dev-only included, medium/low reported only), 80% changed-line coverage with the printed `src-tauri/src/tray/runtime.rs` exclusion, the Windows native smoke (v2→v3, real IPC, Today rows, restart read-back, artifacts, manual tray), and Dependabot/workflow hygiene (`contents: read`, PR cancellation, timeouts, release-only write). |
| `conductor/workflow.md` | Workflow Config `verify_phase` now equals the real chain (`check:versions && check:ui && test && test:audit && test:diff-coverage && test:native-smoke && check:rust && cargo test --workspace`); `coverage` is `pnpm test:coverage`; audit, diff-coverage, native-smoke, `test_ci`, and their parser-test commands added; `verification.layers` includes coverage/audit/native; `manual_exceptions` still contains `tray-behaviour`. Development Commands and the before-committing paragraph updated, Verification Strategy gained Coverage/Audit/Native layers, the Commands table was corrected, and a new **CI and quality layers** subsection documents the job table, audit severity policy, changed-line coverage, native-smoke boundary, Dependabot, and release-only `contents: write`. Definition of Done and Quality Gates now match. |
| `conductor/tech-stack.md` | Added the 2026-12-02 hardening note: dependency baseline (Tauri 2.13.0, updater 2.14.1, zip 9.9.0, quinn-proto 0.11.19, rustls 0.23.46, React 19.3.1, Vite 8.4.0, Vitest 4.1.12), `cargo-audit` plus the Cargo/npm severity wrappers, Dependabot, Vitest v8 lcov + Cobertura diff gate, Playwright/CDP native smoke, and read-only CI posture. The E2E bullet now says 46 tests / 9 specs and the `windows-latest`/`macos-15-intel`/`ubuntu-latest` matrix, with a note that the mocked matrix stays and a separate `native-smoke` job covers real IPC. Records the tray manual exception, schema v3, app 1.3.0, and that no runtime dependency was added (`node:sqlite` is built-in/dev-only; Playwright already existed). |
| `e2e/README.md` | Stale heading replaced with `## Specs (9 files)` and the missing `hijri-events.spec.ts` bullet added; the mocked Vite description is preserved. New **Windows native smoke** section documents `pnpm test:native-smoke`/`pnpm native:smoke`, the v2 seed, migration, real IPC, restart persistence, artifacts, the CI `native-smoke` job, and the manual tray boundary. `## CI` now lists `windows-latest, macos-15-intel, ubuntu-latest` and states that real-IPC coverage comes from `native-smoke`; no mock-only CI claim remains. |
| `CHANGELOG.md` | Added `### Changed` under `## [Unreleased]` for the internal CI/security hardening: dependency refresh with zero high/critical advisories, blocking audit gates, Dependabot, 80% changed-line coverage, Windows native migration/IPC smoke, and workflow least privilege. States explicitly that there is no user-facing behavior change and no version bump. No `[1.4.0]` heading was added. |

## Task mapping

| Task | Evidence | Status |
| --- | --- | --- |
| P5.T1 — document commands, CI layers, and audit policy | README + workflow sections above | done |
| P5.T2 — update tech stack, workflow, E2E notes, changelog | tech-stack, workflow, `e2e/README.md`, CHANGELOG entries above | done |
| P5.T3 — record final negative-control and gate evidence | Gate table, version proof, negative-control references below | done |

## Acceptance criteria mapping

| AC | Proof | Status |
| --- | --- | --- |
| AC-9 | `pnpm verify`, `pnpm build`, `pnpm e2e`, unsigned `pnpm tauri build`, and `pnpm native:smoke` all exit 0 in this phase | passed |
| AC-11 | All five documents describe the new gates, and no stale mock-only/count/matrix claim remains (only explicitly historical notes were kept) | passed |
| AC-12 | Version proof prints `1.3.0 1.3.0`; no 1.4.0 release metadata was added | passed |
| FR-12 | Commands, CI layers, audit policy, native boundary, and tray exception documented in README/workflow/tech-stack/E2E | passed |
| FR-11 | Phase 2/3/4 negative controls re-referenced with artifact paths and failure messages | passed |
| NFR-3 | Refreshed dependency set passes the full final gate | passed |
| NFR-8 | Native smoke 79 s locally (CI timeout 30 min); audit 8 s (CI 15 min); diff coverage 29 s for `test:ci` (CI 5 min) | passed |

## Final gate

Log: `.conductor/evidence/phase-5-gate.log` (script
`.conductor/evidence/phase-5-gate.ps1`).

| Command | Exit | Notes |
| --- | --- | --- |
| `pnpm verify` | 0 | versions `1.3.0` ×6; Biome 158 files; `tsc` clean; Vitest 36 files / 293 tests; audit 20/20; diff-coverage 19/19; native-smoke 13/13; Rust 173 core + 124 app + 6 integration |
| `pnpm test:ci` | 0 | Vitest coverage 36 files / 293 tests; 19/19 diff-coverage parser tests |
| `pnpm build` | 0 | `tsc` + Vite build, 2445 modules |
| `pnpm e2e` | 0 | 46 tests passed (9 specs) using 1 worker |
| `pnpm audit:ci` | 0 | Cargo: 1 medium (`libsqlite3-sys` RUSTSEC-2026-0459), 0 high/critical; npm: 0 vulnerabilities |
| `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | `Rafiq_1.3.0_x64_en-US.msi` 10.04 MiB, `Rafiq_1.3.0_x64-setup.exe` 7.50 MiB |
| `pnpm native:smoke` | 0 | schema 2 → 3, six Today rows, real `log_prayer`, restart read-back; artifacts `.conductor/evidence/native-smoke-2026-12-02T08-21-57-611Z` |
| `git diff --check` | 0 | clean |

Non-blocking output: the existing Tauri warning that the bundle identifier ends
in `.app`, and the Vite chunk-size warning; neither affects exit status.

## Version proof

```text
$ node -e "const p=require('./package.json'),t=require('./src-tauri/tauri.conf.json'); console.log(p.version, t.version)"
1.3.0 1.3.0
```

Log: `.conductor/evidence/phase-5-version-proof.log`. A repository-wide search
for `1.4.0` finds only the unrelated `Cargo.lock` crate version and archived
track documents; no app/release metadata is 1.4.0.

## Schema and command contract

- Schema stays v3: `storage::db::tests::migrations_bring_a_fresh_database_to_the_latest_schema`
  and `tests/storage.rs::schema_version_is_correct_after_init` ran in `pnpm verify`;
  the native smoke also reported `Direct DB read: v3, 2 prayer_log rows`.
- Command contract stays 34: `src-tauri/src/commands.rs:108` declares
  `EXPECTED_COMMANDS: [&str; 34]`, exercised by `cargo test --workspace` inside
  `pnpm verify`.

## Negative-control references

| Control | Where recorded | Failure proof |
| --- | --- | --- |
| High-severity Cargo fixture fails the audit gate | Phase 2 (`verification/phase-2.md`); `cargo-high.json` fixture, log `.conductor/evidence/phase-2-*` | `node scripts/audit-cargo.mjs <fixture>` exit 1, `[high] demo-crate RUSTSEC-9999-0001`; `cargo-unknown.json` also exits 1 |
| High-severity npm fixture fails the audit gate | Phase 2; `pnpm-high.json` fixture | `node scripts/audit-pnpm.mjs <fixture>` exit 1, `[high] demo-package 9001` |
| Uncovered changed TypeScript line fails diff coverage | Phase 3 (`verification/phase-3.md`); probe `src/coverage-probe.ts`, log `.conductor/evidence/phase-3-neg-ts-diff.log` | `pnpm coverage:diff --base HEAD ...` exit 1, `TypeScript: 0/1 covered (0.0%)`, `src/coverage-probe.ts:2` |
| Uncovered changed Rust line fails diff coverage | Phase 3; probe `src-tauri/src/coverage_probe.rs`, report `.conductor/evidence/neg-rust-cobertura.xml`, log `.conductor/evidence/phase-3-neg-rust-diff.log` | `pnpm coverage:diff ...` exit 1, `Rust: 0/3 covered (0.0%)`, lines 1–3 |
| Suppressed prayer-log insert fails the native smoke | Phase 4 (`verification/phase-4.md`); artifacts `.conductor/evidence/native-smoke-2026-12-02T08-04-13-019Z/`, log `.conductor/evidence/native-smoke-negative-control.log` | `pnpm native:smoke` exit 1, `FAILED: get_prayer_log must return the newly logged entry`; restored run exit 0 with `"ok": true` |

No probe or regression from those controls is present in this branch.

## Files changed

Documentation commits:

- `c787311` — `README.md`, `conductor/workflow.md`, `conductor/tech-stack.md`
- `5693f48` — `e2e/README.md`, `CHANGELOG.md`

Uncommitted (evidence only):

- `conductor/tracks/20261202-ci-hardening/verification/phase-5.md`

No code, workflow, dependency, schema, command, UI, signing, or version change
was made in this phase. Conductor state files (`plan.md`, `metadata.json`,
`tracks.md`, `index.md`) were not modified.

## Summary

The new CI/security layers are documented without stale mock-only claims, the
complete final gate passes locally with zero high/critical advisories, the
version remains 1.3.0, and the earlier negative controls are re-stated with
their artifacts and failure messages.

## Primary verification

Independent primary run on 2026-12-02 at documentation head `5693f48`:

| Step | Exit |
| --- | --- |
| `pnpm verify` | 0 |
| `pnpm test:ci` | 0 |
| `pnpm build` | 0 |
| `pnpm e2e` | 0 |
| `pnpm audit:ci` | 0 |
| `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 |
| `pnpm native:smoke` | 0 |
| `git diff --check` | 0 |

The version proof printed `1.3.0 1.3.0`. The native run at
`.conductor/evidence/native-smoke-2026-12-02T08-30-00-929Z` migrated schema 2 to
3, rendered `Rafiq v1.3.0` with all six prayer rows, persisted a new log entry,
read it back after restart, and cleaned up (`dataDirDeleted=true`). Log:
`.conductor/evidence/phase-5-primary.log`.
