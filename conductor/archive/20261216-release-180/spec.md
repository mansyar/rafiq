# Ship v1.8.0 "Pre-Prayer Reminder and Adhan Controls" release

**Track:** `20261216-release-180`
**Type:** chore
**Priority:** medium
**Base:** `main` @ `6c4c01a890e2d90adfaa1e3aca0d318aeb6c4fce`
**Branch:** `chore/20261216-release-180`

## Overview

Cut and publish Rafiq **v1.8.0** from current `main`. The release ships
everything merged since v1.7.1: the optional customizable pre-prayer reminder
notification (PR #59), adhan stop controls across the prayer prompt, in-window
indicator, and tray (PR #61), and the unit/E2E test-suite speed and
determinism work (PR #60, PR #65).

This follows the established release pattern of tracks
`20261209-release-170` and `20261209-fix-installed-baseline`: bump the six
shipped version values, promote the changelog, update the README and baseline
docs, run the full pre-release gate, archive + PR, merge only on explicit
approval, push the annotated tag, verify published assets, smoke the published
installer, and record post-release evidence.

There is no roadmap row for this release; it was chosen directly from the
"what is next" analysis on 2026-12-16.

## Problem / Motivation

The latest published release is **v1.7.1 (2026-12-09)**. Since then two
user-facing features merged into `main`: pre-prayer reminder notifications
with a customizable lead (PR #59) and adhan stop controls (PR #61). Users on
the released app do not have either feature.

Release documentation is also behind `main`:

- `CHANGELOG.md` still has an empty `## [Unreleased]` section, while
  `.github/workflows/release.yml` extracts the GitHub Release body from the
  `## [<version>]` section matching the pushed tag. A tag push without the
  promoted section would fail the release-notes step or publish incomplete
  notes.
- `README.md` documents adhan stop controls but does not mention the optional
  pre-prayer reminder lead.
- All six shipped version values still read `1.7.1`, and
  `conductor/tech-stack.md` has no v1.8.0 baseline note.

## Goals & Success Metrics

- **Goal:** publish v1.8.0 with complete, accurate release notes and
  documentation, green pre-release and PR gates, verified assets, and a
  passing published-installer smoke.
- **Metric:** every functional requirement and acceptance criterion below is
  evidenced; no functional code, schema, or IPC change is introduced by the
  release track.

## Scope

### In Scope

- Bumping the six shipped version values from `1.7.1` to `1.8.0`.
- Promoting `CHANGELOG.md` `[Unreleased]` to a dated `[1.8.0]` section and
  leaving a fresh empty `[Unreleased]`.
- Adding the missing pre-prayer reminder documentation to `README.md` and
  confirming the adhan stop-control text is accurate.
- Adding a dated v1.8.0 baseline note to `conductor/tech-stack.md`.
- Running the full local pre-release gate and unsigned packaging.
- Archiving the track, opening the release PR, and merging only after
  explicit approval.
- Pushing annotated tag `v1.8.0`, verifying the GitHub Release and assets,
  smoking the published Windows installer against isolated schema-v4 data, and
  recording post-release evidence.

### Out of Scope

- Any functional, UI, schema, IPC, dependency, or signing-configuration
  change.
- Modifying or deleting the `v1.7.0` draft release/tag or the `v1.7.1`
  release/tag.
- Merging Dependabot PRs or performing dependency upgrades in this track.
- Fixing defects discovered by the release gate inside this track (report
  blocked instead; see NFR-1).
- Code-signing or notarization of OS binaries (RM-17, dropped).

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | **Version bump.** Set all six shipped version values to `1.8.0`: `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, and both `Cargo.lock` entries (`rafiq`, `rafiq-core`). Only those version lines change in the manifests and lockfile; do not run a cargo command that rewrites the lockfile. | must |
| FR-2 | **Changelog promotion.** Promote `CHANGELOG.md` `[Unreleased]` into `## [1.8.0] - 2026-12-16` with codename **Pre-Prayer Reminder and Adhan Controls**. Include: (a) **Added - Pre-prayer reminder notification (PR #59):** optional global `reminder_lead_minutes` lead (default off; `1-60` valid with presets 5/10/15/30 or custom; values above 60 clamp to 60); fires exactly one notification-only desktop reminder per per-prayer-enabled prayer at `instant - lead`, independent of the `notification_enabled` master and `adhan_enabled`; at-time prompt/notification/adhan unchanged; no late fire if the app starts/resumes inside or after the lead window; immediate reschedule on setting change; existing notification permission flow; EN/ID Settings labels. (b) **Added/Fixed - Adhan stop controls (PR #61):** Stop button on the prayer prompt while playing; Dismiss/Esc also stops playback; minimal in-window playing indicator with Stop; tray "Stop adhan" menu item (safe no-op when idle); stopping silences only the current playback, later prayers still fire, and nothing is logged. (c) **Changed - Test-suite speed and determinism (PR #60, PR #65):** Vitest runs pure non-dom suites in `node` and DOM suites in `jsdom` with `vmThreads` pool and `maxWorkers: 4` (warm suite about 34s -> about 20s); all fixed E2E `waitForTimeout` sleeps removed; `waitForPrayerPrompt` fails loudly; Quran reload-timeout flake fixed under `PW_WORKERS=2`; one strictly duplicated onboarding E2E test removed (80 E2E / 783 unit tests); coverage thresholds unchanged at 90/84/91/93. Close with the restatement: SQLite schema stays **v4**, Tauri command contract is **57 commands** (adding `request_notification_permission`), OS binaries remain unsigned while updater artifacts are signed. Leave a fresh empty `## [Unreleased]` section. Do not edit `.github/workflows/release.yml`; simulate its extraction to confirm the section is found. | must |
| FR-3 | **README documentation.** Add the pre-prayer reminder lead to the "Prayer times and reminders" section of `README.md`: enabled from Settings -> Prayer Reminders, optional/off by default, choose 5/10/15/30 minutes or a custom 1-60 minute lead, notification-only before each reminder-enabled prayer independent of the at-time notification/adhan masters, and subject to the existing app-running limitation. Ensure the existing adhan stop-control wording remains accurate. Do not restructure unrelated README sections. | must |
| FR-4 | **Baseline note.** Add a dated v1.8.0 baseline note to `conductor/tech-stack.md` (version 1.8.0; schema v4; 57 commands; pre-prayer reminder lead; adhan stop controls; Vitest node/jsdom split + `vmThreads`/`maxWorkers: 4`, 783 unit / 80 E2E tests, thresholds unchanged; no CI or coverage-threshold change). | must |
| FR-5 | **Full pre-release gate.** Run and record: `pnpm verify`, `pnpm audit:ci`, `pnpm build`, `pnpm e2e`, `pnpm test:a11y`, `pnpm coverage:diff --base 6c4c01a890e2d90adfaa1e3aca0d318aeb6c4fce`, unsigned packaging via `pnpm tauri build --config scripts/tauri-unsigned.json`, and `pnpm native:smoke` / `pnpm native:compat` (use an isolated v3 fixture source for schema compatibility when the live database is already schema v4). Record every command, exit code, and summary in `verification/phase-2.md`. A host-only native-smoke limitation (e.g. WebView2 CDP attach on the build host) is recorded with the exact failure and covered by the green CI native-smoke jobs plus the published-installer smoke; a product failure is a hard stop per NFR-1. | must |
| FR-6 | **Archive and release PR.** Write `pr.md`, archive the track, and open the release PR against `main`. Verify the PR head is green on all required checks (currently 10 CI jobs + 4 E2E jobs, including `Accessibility (axe, Chromium)` and `macOS native smoke`). Report `awaiting-merge` with the PR URL, head SHA, archive path, and per-job conclusions; do not merge before explicit approval. | must |
| FR-7 | **Merge, tag, publish, verify, installer smoke.** After explicit approval: merge the PR, push annotated tag `v1.8.0` on the merge commit, wait for the release workflow, verify the GitHub Release is published (not draft) with all expected assets (Windows NSIS `.exe` + `.sig`, macOS `.dmg`, `.app.tar.gz` + `.sig`, Linux AppImage/deb/rpm + `.sig`, `latest.json`), verify `latest.json` version `1.8.0` with all 8 platform entries and matching signatures, download the published Windows installer, install silently, verify FileVersion `1.8.0`, launch it against an isolated copy of a schema-v4 profile, and confirm it starts without panic, renders the app, and stays alive. Record post-release evidence in `verification/phase-4.md` (committed if permitted; otherwise report the evidence paths and values for tower follow-up). | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | **No functional changes.** The release PR diff is version strings, changelog, README, conductor docs/archive, and optional post-release evidence only; no application code, schema, IPC, dependency, signing-config, or `.github/workflows/**` changes. Gate failures are reported, not fixed here. |
| NFR-2 | **Fail fast on mismatch.** `scripts/version-check.mjs` must pass before tagging; the CHANGELOG extraction simulation for `## [1.8.0]` must succeed before opening the PR; tag/version mismatch must never surface after publication. |
| NFR-3 | **Secrets halt publication.** If the updater signing key is unavailable to the release workflow, publication halts and is reported as `action-needed kind=secret`; never work around it by publishing unsigned updater artifacts. |
| NFR-4 | **Real user data untouched.** Installed-installer and compatibility smoke runs use isolated copies of app data only; never mutate the real `%APPDATA%` profile. |
| NFR-5 | **Tags are immutable.** Never move or delete a published tag; defects found after publication ship as a patch release. Partial asset failures are recovered by rerunning the failed release job. |
| NFR-6 | **Gate and coverage health.** `pnpm verify` exits 0; coverage thresholds remain 90/84/91/93; changed-line coverage remains >=80% (a docs/version-only diff trivially passes). |
| NFR-7 | **Prior releases untouched.** The v1.7.0 draft release/tag and the v1.7.1 release/tag remain unchanged. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | All six version values read `1.8.0`; `pnpm check:versions` reports all six equal with `ok: true` and `pnpm verify` exits 0. | FR-1 |
| AC-2 | `CHANGELOG.md` contains `## [1.8.0] - 2026-12-16` with the Pre-Prayer Reminder and Adhan Controls codename, accurate PR #59 / #61 / #60 / #65 entries, and the schema-v4 / 57-command / signing restatement; a fresh empty `## [Unreleased]` remains above it; a read-only simulation of `.github/workflows/release.yml` extraction for `1.8.0` succeeds without leaking the `1.7.1` section. | FR-2 |
| AC-3 | `README.md` documents the pre-prayer reminder lead in "Prayer times and reminders" and the adhan stop-control wording is accurate; `conductor/tech-stack.md` has a dated v1.8.0 baseline note. | FR-3, FR-4 |
| AC-4 | The full local pre-release gate commands in FR-5 pass (or record the allowed isolated/host-only conditions with evidence), and the release PR's required CI + E2E checks are all green at the reported head. | FR-5, FR-6 |
| AC-5 | PR is merged only after explicit approval; annotated tag `v1.8.0` points at the merge commit; release workflow succeeds; GitHub Release is published (not draft) with all expected assets, `latest.json` version `1.8.0` for all 8 platforms, and signatures intact. | FR-7 |
| AC-6 | Published Windows installer smoke passes: installs silently, reports FileVersion `1.8.0`, launches against isolated schema-v4 data without panic, renders the app, and stays alive; real user data remains untouched. | FR-7, NFR-4 |
| AC-7 | Track is archived with `pr_url` recorded, and post-release evidence is committed/recorded in `verification/phase-4.md`. | FR-6, FR-7 |

## Edge Cases

- **Tag/version mismatch:** `scripts/version-check.mjs` fails the gate before any tag push.
- **CHANGELOG missing section:** release workflow exits before creating the release; the read-only extraction simulation must pass while preparing the PR.
- **Host native-smoke limitation:** if `pnpm native:smoke` fails on the host WebView2 CDP attach step after a successful build (seen in a prior track), record the exact failure, confirm CI's native-smoke jobs are green, and rely on the published-installer smoke for the installed-app check.
- **Default live DB already schema v4:** `pnpm native:compat` default source expects v3; derive an isolated v3 fixture source and record the command, as done for prior releases.
- **Partial release workflow failure:** rerun the failed job; never move the tag (NFR-5).
- **Missing signing secrets:** halt and report `action-needed kind=secret` (NFR-3).
- **Post-merge evidence push rejected:** report the evidence paths/results in the `cleaned` report so the tower can record them in a follow-up commit/PR.

## Dependencies

- **Tracks:** none (PR #59, PR #61, PR #60, and PR #65 are merged in `main` at `6c4c01a`).
- **External:** GitHub release workflow (`.github/workflows/release.yml`) with `TAURI_SIGNING_PRIVATE_KEY` and related secrets configured; GitHub Releases API; `gh` CLI authentication; Windows host for the published-installer smoke.

## Open Questions & Assumptions

- **Assumption:** signing secrets remain configured in the repository as they were for v1.7.1.
- **Assumption:** release date is 2026-12-16.
- **Assumption:** test-suite speed/determinism work (PR #60, PR #65) is included in the changelog as an internal quality item; no user-facing behavior change beyond the two features.
- **Assumption:** current Tauri command contract is 57 commands (`request_notification_permission` is the added command) and SQLite schema remains v4, verified from `src-tauri/src/commands.rs` and `crates/rafiq-core/src/storage/db.rs`.
- **Assumption:** `README.md` already documents adhan stop controls (added by PR #61) and only needs the missing pre-prayer reminder lead.

## References

- Previous releases: `conductor/archive/20261209-release-170/`, `conductor/archive/20261209-fix-installed-baseline/`
- `.github/workflows/release.yml` (tag trigger, CHANGELOG extraction, `tauri-action` assets)
- `scripts/version-check.mjs`, `scripts/tauri-unsigned.json`
- Feature tracks: `conductor/archive/20261212-pre-prayer-reminder/`, `conductor/archive/20261212-adhan-stop-control/`, `conductor/archive/20261216-test-suite-speed-determinism/`
- `CHANGELOG.md`, `README.md`, `conductor/tech-stack.md`, `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, `Cargo.lock`
