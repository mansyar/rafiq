# Phase 1 Verification — Versions, changelog, documentation

- **Track:** `20261216-release-180` — Ship v1.8.0 "Pre-Prayer Reminder and Adhan Controls" release
- **Phase:** 1 — Versions, changelog, documentation
- **Date:** 2026-12-16
- **Branch:** `chore/20261216-release-180`
- **Base commit:** `9e15ee2c452391be8721dfe195d5669db6cbc150`
- **Head commit (task commits):**
  - `31cf751` — P1.T1 bump all six shipped version values `1.7.1 → 1.8.0`
  - `8f6c1ac` — P1.T2 promote changelog `[1.8.0] - 2026-12-16` "Pre-Prayer Reminder and Adhan Controls"
  - `edd3b71` — P1.T3 document the pre-prayer reminder lead in README
  - `79c15ec` — P1.T4 record dated v1.8.0 baseline note in `conductor/tech-stack.md`
  - `15dc1ca` — phase 1 verification evidence
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Version check (FR-1, AC-1) | `node scripts/version-check.mjs` | 0 | `{"package":"1.8.0","tauri":"1.8.0","app":"1.8.0","core":"1.8.0","lock":["1.8.0","1.8.0"],"ok":true}` — all six shipped surfaces equal `1.8.0`. |
| Full pre-release gate (FR-1, AC-1) | `pnpm verify` | 0 | `[verify] summary: 10/10 steps passed in 184.70s`. `check:versions` ok (0.79s); `check:ui` ok (3.65s) — Biome checked 266 files clean, `tsc --noEmit` clean; `test` ok (53.22s) — Vitest 66 files / 783 tests passed; `test:packs` ok (1.25s) — 7 passed; `test:audit` ok (1.56s) — 38 passed; `test:diff-coverage` ok (1.75s) — 21 passed; `test:native-smoke` ok (3.19s); `test:schema-compat` ok (1.13s); `check:rust` ok (93.57s) — `cargo fmt --all --check` + workspace Clippy `-D warnings` clean; `cargo test --workspace` ok (91.11s) — 211 app + 0 main + 6 storage integration + 303 `rafiq-core` + 1 pack-startup integration = 521 passed, 0 failed, doc-tests 0. |
| Changelog extraction (read-only simulation of `.github/workflows/release.yml`) | `node -e "<indexOf '## [1.8.0]' slice to next '\n## [' check>"` | 0 | `found: true`, `startsWith: "## [1.8.0] - 2026-12-16"`, `hasCodename: true` ("Pre-Prayer Reminder and Adhan Controls"), `has59/has61/has60/has65: true`, `has57: true` (57 Tauri commands), `hasSchemaV4: true` (schema v4), `leakedPrevious: false` (no `## [1.7.1]` in the extracted section), 2140 chars. Simulates the workflow's section slice without writing `RELEASE_NOTES.md`; `release.yml` was read, not edited. |
| Version diff scope (FR-1, NFR-1) | `git diff -- package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml crates/rafiq-core/Cargo.toml Cargo.lock` | 0 | Exactly six version lines changed `1.7.1 → 1.8.0`: `package.json` version, `src-tauri/tauri.conf.json` version, `src-tauri/Cargo.toml` package version, `crates/rafiq-core/Cargo.toml` package version, and the two `Cargo.lock` entries (`rafiq`, `rafiq-core`). No cargo command was run to rewrite the lockfile. |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 / FR-1 | All six version values read `1.8.0`; `pnpm check:versions` reports all six equal with `ok: true`; `pnpm verify` exits 0. | `scripts/version-check.mjs` JSON above (`ok: true`, `package/tauri/app/core/lock[0]/lock[1]` all `1.8.0`); diff scope check shows only the six version lines in manifests/lockfile; `pnpm verify` exit 0 with `check:versions ... ok`. | verified |
| AC-2 / FR-2 | `CHANGELOG.md` contains `## [1.8.0] - 2026-12-16` with the **Pre-Prayer Reminder and Adhan Controls** codename, accurate PR #59/#61/#60/#65 entries, and the schema-v4 / 57-command / signing restatement; a fresh empty `## [Unreleased]` remains above it; read-only `release.yml` extraction succeeds without leaking the `1.7.1` section. | `CHANGELOG.md` lines 9–26: empty `## [Unreleased]` immediately above the dated `[1.8.0]` section; codename summary line; Added entry for the optional pre-prayer reminder lead (`reminder_lead_minutes`, default off, 1–60 valid / presets 5/10/15/30 / custom, >60 clamps to 60; one notification-only reminder per reminder-enabled prayer at `instant - lead`, independent of notification/adhan masters; no late fire inside/after lead window on start/resume; immediate reschedule; existing permission flow; EN/ID labels, PR #59); Added entry for adhan stop controls (prompt Stop button, Dismiss/Esc, in-window playing indicator with Stop, tray "Stop adhan" safe no-op, later prayers still fire and nothing logged, PR #61); Changed entry for test-suite speed/determinism (node/jsdom split, `vmThreads` pool, `maxWorkers: 4`, warm suite ~34s→~20s, fixed E2E sleeps removed, `waitForPrayerPrompt` fails loudly, `PW_WORKERS=2` Quran reload-timeout flake fixed, one duplicated onboarding E2E removed → 80 E2E / 783 unit tests, coverage thresholds unchanged 90/84/91/93, PR #60/#65); closing restatement: SQLite schema stays v4, Tauri contract is 57 commands (adding `request_notification_permission`), OS binaries unsigned while updater artifacts are signed with the existing release key. Extraction simulation output confirms all markers and no `[1.7.1]` leak. | verified |
| AC-3 / FR-3 | `README.md` documents the pre-prayer reminder lead in "Prayer times and reminders" and the adhan stop-control wording is accurate. | `README.md` "Prayer times and reminders": existing adhan stop-control paragraph unchanged and verified accurate against the shipped controls (prompt Stop, Dismiss/Esc, in-window playing indicator, tray "Stop adhan", later prayers still fire, nothing logged); new paragraph documents the optional pre-prayer reminder lead from **Settings → Prayer Reminders** (off by default; presets 5/10/15/30 min or custom 1–60 min; one notification-only reminder before each reminder-enabled prayer independent of the at-time notification and adhan masters; delivered while Rafiq is running and not while the app is closed). No unrelated README sections restructured. | verified |
| AC-3 / FR-4 | `conductor/tech-stack.md` has a dated v1.8.0 baseline note. | `conductor/tech-stack.md`: dated `Note (2026-12-16)` for release `20261216-release-180` (1.8.0 "Pre-Prayer Reminder and Adhan Controls"), placed after the 2026-12-16 test-suite speed note and before `Updates:`; records version 1.8.0, SQLite schema v4, 57 Tauri commands (adding `request_notification_permission`), pre-prayer reminder lead (PR #59), adhan stop controls (PR #61), Vitest `node`/`jsdom` split with `vmThreads`/`maxWorkers: 4`, fixed E2E sleeps removed, `PW_WORKERS=2` flake fix, 783 unit / 80 E2E tests, thresholds unchanged at 90/84/91/93, no CI workflow/threshold change, unsigned OS binaries with signed updater artifacts via `tauri-apps/tauri-action@v1`. | verified |

## Evidence paths

- `conductor/tracks/20261216-release-180/verification/phase-1.md` (this file)
- `.conductor/evidence/phase-1-verify.log` — full `pnpm verify` output (gitignored)
- `CHANGELOG.md` — `[Unreleased]` + `[1.8.0] - 2026-12-16` section
- `README.md` — "Prayer times and reminders" pre-prayer reminder paragraph
- `conductor/tech-stack.md` — dated 2026-12-16 1.8.0 baseline note

## Deviations

None. Only the files listed under the phase `Touches` were changed, plus this evidence file and Conductor state (`plan.md`, `metadata.json`, `tracks.md`). No functional code, schema, IPC, dependency, `.github/workflows/**`, or signing-configuration changes (NFR-1); `release.yml` was read but not edited.

## Primary verification

- **Verifier:** primary agent (2026-12-16T19:55+11:00)
- **Guard:** no `.conductor/scripts/phase_guard.py` exists in this repository; manual check applied — `git status --short` clean apart from Conductor state/checkpoint, and task commits `31cf751`, `8f6c1ac`, `edd3b71`, `79c15ec`, `15dc1ca` are confined to the phase `Touches` list plus this evidence file.
- **Command:** `pnpm verify` — exit 0 (10/10 steps; identical results to the run recorded above).
- **Checkpoint:** task commits recorded as-is; not pushed yet (push happens with the release PR in Phase 3).

