# Harden CI, Security Gates, and Native Smoke

## Summary

This track makes CI enforce the quality claims the project already documented.
It refreshes vulnerable dependencies, adds fail-closed Cargo and pnpm audit
gates, adds Dependabot and workflow hardening, enforces 80% coverage on changed
executable lines, and proves the real Windows app can migrate a schema-v2
database and persist a prayer log across a restart.

Product behaviour, the 34-command Tauri contract, schema version 3, app version
1.3.0, signing, and UI are unchanged. No runtime dependency was added.

## Track

- ID: `20261202-ci-hardening`
- Type: chore
- Spec: `conductor/archive/20261202-ci-hardening/spec.md`
- Plan: `conductor/archive/20261202-ci-hardening/plan.md`
- Review: `conductor/archive/20261202-ci-hardening/review.md`

## What happened

| Phase | Change |
| --- | --- |
| 1. Dependency security refresh | Rust and npm dependencies updated; 0 high/critical advisories; one medium `libsqlite3-sys` remains; tray API, Biome schema, and minor test/docs fallout updated |
| 2. Audit gates and workflow hygiene | Fail-closed `cargo`/`pnpm` severity wrappers, 25 wrapper tests, weekly Dependabot for npm/Cargo/Actions, read-only workflow permissions, PR-only cancellation, job timeouts, blocking audit CI job |
| 3. Changed-line coverage | lcov and Cobertura parsers, 80% per-language gate, PR-only diff-coverage job, parser tests, real TypeScript and Rust negative controls, documented tray-runtime exclusion |
| 4. Windows native smoke | schema-v2 fixture and seeder, real packaged app, real IPC, v2-to-v3 migration, Today rendering, prayer-log write, restart read-back, retry seed restore, cleanup assertions, CI job |
| 5. Documentation and proof | README, workflow, tech-stack, E2E notes, changelog, negative-control record, full final gate |

## Requirements

- **FR-1/FR-2:** dependency refresh removes all high/critical Rust and npm advisories.
- **FR-3/FR-4:** Cargo and pnpm audit wrappers fail on high/critical and fail closed on unknown or positive metadata-only reports.
- **FR-5:** Dependabot covers npm, Cargo, and GitHub Actions.
- **FR-6/FR-7:** coverage parses lcov and Cobertura and enforces 80% on added executable lines.
- **FR-8:** Windows native smoke migrates v2 to v3, uses real IPC, writes and restarts.
- **FR-9:** workflows use least privilege, PR-only cancellation, and timeouts.
- **FR-10/FR-11:** local audit/coverage/native commands exist and negative controls are recorded.
- **FR-12:** docs describe the actual gates and commands.
- **NFR-1..NFR-9:** contract/schema/version preserved; deterministic local tooling; real packaged verification; isolated temp data; fail-closed severity policy; no new runtime dependency.
- **AC-1..AC-12:** each is mapped to a passing check in `verification/integrated.md`.

## Verification

| Check | Result |
| --- | --- |
| `pnpm verify` | pass - 293 Vitest, 303 Rust (124 app + 6 integration + 173 core), audit 25/25, diff-coverage 21/21, native-smoke 18/18 |
| `pnpm build` | pass |
| `pnpm e2e` | pass - 46 Playwright tests |
| `pnpm audit:ci` | pass - Cargo 0 high/critical, 1 medium; npm 0 |
| `pnpm tauri build --config scripts/tauri-unsigned.json` | pass - MSI and NSIS produced, unsigned by design |
| `pnpm native:smoke` | pass - seed v2 to v3, real IPC, prayer log survives restart, console/page errors 0, cleanup true |
| `git diff --check` | pass |

Negative controls proven:

- uncovered changed TypeScript line fails at 0.0%;
- uncovered changed Rust lines fail at 0.0%;
- a suppressed prayer-log insert fails native persistence;
- high, unknown, and positive metadata-only audit reports fail closed.

## Review

- Verdict: **PASS**
- Rounds: 3
- Fixed: 9 findings (1 High, 3 Medium, 5 Low)
- Overrides: none

## Deviations and risks

- The tray runtime file is the only hardcoded changed-line coverage exclusion because tray automation is an explicit manual boundary.
- One medium `libsqlite3-sys` advisory (`RUSTSEC-2026-0459`) remains; the gate blocks high/critical only, as specified.
- Native smoke drives the real Tauri bridge over WebView2 CDP and cannot test close-to-tray; that remains manual.
- Initial-load console errors are replayed by one reload; a one-shot error that does not recur could escape.
- Hosted action tags are proven by this PR's CI run.
- Binaries remain unsigned and macOS remains untested by native smoke in this track.

## Follow-ups

- Prayer preferences is the next product track before Quran bookmarks.
- Fold CI hardening into the 1.5.0 release rather than cutting 1.4.0 for internal work.
- Start code-signing procurement separately.

## Rollback

Revert the merge commit with:

```bash
git revert -m 1 <merge-sha>
```

The track changes tooling, CI, documentation, and test fixtures only; no data
migration or product command change requires a manual rollback step.
