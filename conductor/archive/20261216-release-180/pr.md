## Summary

Cuts Rafiq **1.8.0 "Pre-Prayer Reminder and Adhan Controls"** from `main`, shipping everything merged since v1.7.1: the optional customizable pre-prayer reminder notification (PR #59), adhan stop controls across the prayer prompt, in-window indicator, and tray (PR #61), and the unit/E2E test-suite speed and determinism work (PR #60, PR #65). All six shipped version values read `1.8.0`; `CHANGELOG.md` promotes `[Unreleased]` to `## [1.8.0] - 2026-12-16` with the PR #59/#61/#60/#65 entries and schema-v4 / 57-command / signing restatement; `README.md` documents the pre-prayer reminder lead; and `conductor/tech-stack.md` records the dated 1.8.0 baseline. No functional, schema, IPC, dependency, workflow, or signing-config code is changed by this release track.

## Track

- **ID:** `20261216-release-180`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261216-release-180/spec.md`](conductor/archive/20261216-release-180/spec.md)
- **Plan:** [`conductor/archive/20261216-release-180/plan.md`](conductor/archive/20261216-release-180/plan.md)
- **Review:** no separate review phase in this release track (verified through phase gates)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Versions, changelog, documentation | Bump all six shipped version values `1.7.1 → 1.8.0`, promote changelog, document pre-prayer reminder in README, add dated baseline note | verified | `31cf751..15dc1ca` (state `cfa6507`) | `pnpm verify` 10/10 exit 0; `check:versions` `ok: true` all six `1.8.0`; `[1.8.0]` extraction slices cleanly without leaking `[1.7.1]`; fresh empty `[Unreleased]`. |
| 2: Pre-release gate and packaging | Prove full local gate, builds, unsigned packaging, smoke/compat | verified (host-only smoke/compat limitation recorded) | `45fdccd` (state `ad66184`) | `verify` 10/10, `audit:ci` 0 vulns, `build` 2479 modules, `e2e` 80/80, `test:a11y` 21/21, `coverage:diff` PASS, unsigned `Rafiq_1.8.0_x64-setup.exe` + MSI built, 57 commands / schema v4. Native smoke/compat blocked by an already-running installed Rafiq single-instance lock (host-only; exact failure logged). |
| 3: Archive and release PR | Write `pr.md`, open release PR, archive track, verify all head checks green | in progress / awaiting tower merge decision | this PR | Watching 14 checks (10 CI + 4 E2E), including `Accessibility (axe, Chromium)` and `macOS native smoke`. |
| 4: Merge, tag v1.8.0, publish, verify, installer smoke | Merge on tower approval, tag `v1.8.0`, verify published assets and `latest.json`, smoke published Windows installer | pending | post-merge | Executes only after tower `CONDUCTOR_DECISION action=merge`. |

## Requirements

- [x] `FR-1` — All six shipped version values (`package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, both `Cargo.lock` entries) read `1.8.0`; `pnpm check:versions` reports `ok: true`.
- [x] `FR-2` — `CHANGELOG.md` has `## [1.8.0] - 2026-12-16` "Pre-Prayer Reminder and Adhan Controls" with PR #59/#61/#60/#65 entries and the schema-v4 / 57-command / signing restatement, plus a fresh empty `## [Unreleased]`; read-only `release.yml` extraction simulation passes.
- [x] `FR-3` — `README.md` "Prayer times and reminders" documents the optional pre-prayer reminder lead and the existing adhan stop-control wording is accurate.
- [x] `FR-4` — `conductor/tech-stack.md` records the dated 2026-12-16 v1.8.0 baseline note.
- [ ] `FR-5` — Full local pre-release gate passed except documented host-only native smoke/compat single-instance limitation; unsigned packaging built; PR checks being verified at head in Phase 3.
- [ ] `FR-6` — Archive track, release PR open, all 14 required checks green — in progress; awaiting tower merge decision.
- [ ] `FR-7` — Post-merge: tag `v1.8.0`, release workflow, published assets/signatures/`latest.json`, published Windows installer smoke — pending approval.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| Versions & Static | `pnpm verify` (`check:versions`, Biome 266 files, `tsc --noEmit`, `cargo fmt --check`, Clippy `-D warnings`) | pass | `conductor/archive/20261216-release-180/verification/phase-1.md`, `phase-2.md` |
| Unit & Script Tests | `pnpm verify` (783 Vitest / 66 files, 7 packs, 38 audit, 21 diff-coverage, 89 native-smoke, 13 schema-compat script tests, 521 Rust tests) | pass | `conductor/archive/20261216-release-180/verification/phase-2.md` |
| Audit | `pnpm audit:ci` (Cargo + pnpm: 0 vulnerabilities) | pass | `conductor/archive/20261216-release-180/verification/phase-2.md` |
| Build & Unsigned Packaging | `pnpm build`; `pnpm tauri build --config scripts/tauri-unsigned.json` → `Rafiq_1.8.0_x64_en-US.msi` (11.39 MiB), `Rafiq_1.8.0_x64-setup.exe` (9.31 MiB) | pass | `conductor/archive/20261216-release-180/verification/phase-2.md` |
| E2E & Accessibility | `pnpm e2e` (80/80), `pnpm test:a11y` (21/21, `en` + `id`, zero blocking axe findings) | pass | `conductor/archive/20261216-release-180/verification/phase-2.md` |
| Changed-line Coverage | `pnpm coverage:diff --base 6c4c01a890e2d90adfaa1e3aca0d318aeb6c4fce` → PASS no coverage-relevant changes | pass | `conductor/archive/20261216-release-180/verification/phase-2.md` |
| Command Contract & Schema | `cargo test --workspace registration_list_matches_the_command_contract` (57 commands), `SCHEMA_VERSION = 4` | pass | `conductor/archive/20261216-release-180/verification/phase-2.md` |
| Native Smoke & Compat | `pnpm native:smoke`; `pnpm native:compat` (default + isolated v3 fixture) | host-only limitation | `conductor/archive/20261216-release-180/verification/phase-2.md` — build succeeded; smoke/compat blocked because pre-existing installed Rafiq PID 22104 holds the Tauri single-instance lock, so second instance exits before WebView2/CDP/migration. No product failure; covered by CI native-smoke jobs + published-installer smoke. |
| PR Checks | 10 CI + 4 E2E jobs at final head | watching | `Accessibility (axe, Chromium)`, `macOS native smoke`, and all required jobs tracked in Phase 3. |

## Review

- **Verdict:** not applicable — no separate review phase in this release track; phase gates primary-verified.
- **Rounds:** 0
- **Fixed:** 0 findings
- **Accepted/deferred:** 0

## Deviations and risks

- **Host-only native-smoke/compat limitation:** `pnpm native:smoke` built the 1.8.0 release binary successfully but both startup attempts timed out waiting for WebView2 CDP (`TypeError: fetch failed`, empty app logs) because an already-running installed Rafiq instance (`%LOCALAPPDATA%\Rafiq\rafiq.exe`, PID 22104, started 2026-12-13) holds the single-instance lock and makes the launched binary exit before setup. The same lock blocked the isolated v3 `native:compat` launch (`childAlive: false`, schema stayed 3); the default compat also expects v3 while the host live DB is v4. User's running app and real profile were left untouched; migrations are covered by `cargo test --workspace`, and packaged startup is covered by CI native-smoke jobs plus the post-merge published-installer smoke.
- **Signing/secrets:** OS binaries remain unsigned (SmartScreen/Gatekeeper warnings expected); updater artifacts remain signed via `TAURI_SIGNING_PRIVATE_KEY`. If the release workflow secret is missing/unavailable, publication halts as `action-needed kind=secret` — never published unsigned.
- **Tags immutable:** `v1.8.0` is pushed only on the verified merge commit after tower approval; it is never moved or deleted.

## Follow-ups

- None.

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

If a release issue appears after tagging `v1.8.0`, ship a `1.8.1` patch release; never mutate or delete the published tag. SQLite stays at schema v4 and the Tauri command contract stays at 57 commands, so existing v1.7.1 data and local profiles remain compatible.
