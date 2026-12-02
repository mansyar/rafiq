# Triage the Dependabot Queue and Pin the Dependency Baseline

## Summary

Consolidates the seven open Dependabot pull requests into one reviewed dependency baseline.
It adopts the five safe upgrades, defers the two upgrades that cannot be validated safely
yet, records the deferrals in Dependabot and the durable stack notes, and closes the queue.

No product behavior, schema, command signature, UI, or application version changes.

## Track

- **Track:** `20261203-dependency-baseline` (chore / high)
- **Specification:** [spec.md](../../tracks/20261203-dependency-baseline/spec.md)
- **Plan:** [plan.md](../../tracks/20261203-dependency-baseline/plan.md)
- **Review:** [review.md](../../tracks/20261203-dependency-baseline/review.md)

## What happened

| Phase | Outcome |
| --- | --- |
| 1. Adopt the safe dependency upgrades | `actions/download-artifact@v8`, `rusqlite 0.43.0` (`libsqlite3-sys 0.40.0`), `i18next 27.2.10`, `wait-on 9.5.1`, `jsdom 31.0.1`; no compile or test fallout. |
| 2. Record the deferrals in Dependabot | Cargo ignores `jiff >=1.0.0` while `adhaan 0.3.0` requires jiff 0.2; Actions ignores `tauri-apps/tauri-action >=1` until the 1.5.0 release track. |
| 3. Prove the baseline, document it, and close the queue | Full verification chain, stack/changelog baseline notes, PRs #8-#14 closed with baseline or deferral comments. |
| R1. Review fixes | Corrected the historical advisory wording and whitespace defects found at review. |

## Requirements

- [x] `actions/download-artifact@v8` adopted at both download steps.
- [x] `rusqlite 0.43.x` adopted consistently in the app and core crates.
- [x] `i18next 27.x`, `wait-on 9.5.x`, and `jsdom 31.x` adopted.
- [x] `jiff 1.0` deferred with a documented Dependabot major ignore.
- [x] `tauri-action` v1 deferred with a documented Dependabot major ignore.
- [x] PRs #8-#14 closed with baseline or deferral comments.
- [x] Baseline recorded in `conductor/tech-stack.md` and `CHANGELOG.md`.
- [x] App version remains 1.4.0; schema remains 3; the 34-command contract is unchanged.
- [x] No features, UI changes, release publication, or OS signing.

## Verification

Verified code HEAD: `f9ee0697376f01648ee4e41762cf3c376ad4916b`; state/review HEAD:
`2da2e6c284406c337d628abc9f5db57cbac17629`.

| Layer | Command | Result |
| --- | --- | --- |
| static | `pnpm check:ui`, `pnpm check:rust` | pass - Biome 160 files, tsc clean, rustfmt + Clippy `-D warnings` clean |
| unit | `pnpm verify` | pass - 293 Vitest, 25 audit tests, 21 diff-coverage tests, 18 native-smoke tests, 303 Rust (124 app + 6 integration + 173 core) |
| build | `pnpm build` | pass |
| e2e | `pnpm e2e` | pass - 46 Playwright tests |
| audit | `pnpm audit:ci` | pass - 0 Cargo and 0 npm advisories |
| packaging | `pnpm tauri build --config scripts/tauri-unsigned.json` | pass - MSI 10,543,104 B; NSIS 7,875,500 B; unsigned by design |
| native | `pnpm native:smoke` | pass - schema 2 -> 3, real IPC, prayer-log write, restart read-back, zero console/page errors |
| contract | `pnpm check:versions` + command-contract test | pass - 1.4.0 x6; 34 commands; `SCHEMA_VERSION = 3` |
| hygiene | `git diff --check a1f19a6..HEAD` | pass |

`pnpm test:ci` also passes with 293 tests and 21/21 parser tests. Global frontend coverage
is 56.12% statements / 58.65% lines; this dependency-only branch changes no `src/**` lines,
so the changed-line gate has no source lines to enforce.

## Review

- **Verdict:** PASS (round 3).
- **Rounds:** 3.
- **Findings:** 0 Critical / 0 High / 0 Medium / 3 Low, all fixed.
- **Overrides:** none.
- **Deferred debt:** none.

## Deviations and risks

- `crates/rafiq-core/Cargo.toml` also moved to `rusqlite 0.43`; leaving it on 0.40 would
  resolve two rusqlite majors and keep storage on the old version.
- AC-6 was clarified to prohibit active workspace resolution of `jiff 1.x`. `Cargo.lock`
  retains an inactive optional `jiff 1.1.0` entry from `serde_with`; `cargo tree -i
  jiff@1.1.0` prints nothing.
- The final verification chain was split into two shell segments because of a shell
  timeout, not a gate failure. No code changed between segments.
- Residual risk is limited to the deferred majors, both guarded by Dependabot ignores.

## Follow-ups

- Validate `tauri-action` v1 on a real tag during the 1.5.0 release track.
- Revisit `jiff 1.x` when `adhaan` supports it; remove the ignore then.
- The recurring dependency cadence is RM-16.

## Rollback

- Merge commit: `git revert -m 1 <merge-sha>`.
- Squash (not used here): `git revert <squash-sha>`.
- Both restore the previous manifests, lockfiles, workflow action version, Dependabot file,
  and documentation. No data migration is involved.
