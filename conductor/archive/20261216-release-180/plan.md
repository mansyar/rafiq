# Ship v1.8.0 "Pre-Prayer Reminder and Adhan Controls" release - Implementation Plan

> **Branch:** `chore/20261216-release-180`
> **Base:** `main` @ `6c4c01a890e2d90adfaa1e3aca0d318aeb6c4fce`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

Follows the `20261209-release-170` / `20261209-fix-installed-baseline` release
pattern. Phase 4 executes only after explicit merge approval (tower
`CONDUCTOR_DECISION action=merge` when spawned by the control tower); the
implementing thread reports `awaiting-merge` after Phase 3 and never merges on
its own authority.

## Phase 1: Versions, changelog, documentation

- **Goal:** All six version surfaces read 1.8.0, the changelog is promoted with
  an empty `[Unreleased]`, README documents the pre-prayer reminder, and the
  v1.8.0 baseline note is recorded.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, AC-1, AC-2, AC-3
- **Touches:** `package.json`, `src-tauri/tauri.conf.json`,
  `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, `Cargo.lock`,
  `CHANGELOG.md`, `README.md`, `conductor/tech-stack.md`
- **Verification:** `pnpm verify` (includes `pnpm check:versions`); read-only
  CHANGELOG extraction simulation for `1.8.0`
- **Status:** verified

- [x] **P1.T1: Bump all six shipped version values from 1.7.1 to 1.8.0** - covers: FR-1, AC-1
- [x] **P1.T2: Promote `[Unreleased]` to `## [1.8.0] - 2026-12-16` "Pre-Prayer Reminder and Adhan Controls"**, including PR #59, #61, #60, #65 entries and the schema-v4 / 57-command / signing restatement; leave an empty `[Unreleased]`; confirm `.github/workflows/release.yml` extraction via read-only simulation - covers: FR-2, AC-2
- [x] **P1.T3: Add the pre-prayer reminder lead to the README "Prayer times and reminders" section** and confirm the existing adhan stop-control wording is accurate - covers: FR-3, AC-3
- [x] **P1.T4: Add the dated v1.8.0 baseline note to `conductor/tech-stack.md`** - covers: FR-4, AC-3

## Phase 2: Pre-release gate and packaging

- **Goal:** Prove the release candidate passes the full local gate, builds,
  packages unsigned artifacts, and is schema/contract compatible (with any
  host-only smoke limitation explicitly evidenced).
- **Depends on:** Phase 1
- **Covers:** FR-5, AC-4
- **Touches:** (none expected - evidence only; a gate failure is a hard stop
  and reported, per NFR-1, not fixed in this track)
- **Verification:** `pnpm verify`, `pnpm audit:ci`, `pnpm build`, `pnpm e2e`,
  `pnpm test:a11y`, `pnpm coverage:diff --base 6c4c01a890e2d90adfaa1e3aca0d318aeb6c4fce`,
  `pnpm tauri build --config scripts/tauri-unsigned.json`,
  `pnpm native:smoke`, `pnpm native:compat` (isolated v3 fixture if needed)
- **Status:** verified

- [x] **P2.T1: Run the full local gate and record every command, exit code, and summary in `verification/phase-2.md`** - covers: FR-5, AC-4
- [x] **P2.T2: Build unsigned release artifacts and run packaged smoke + compatibility checks** (record exact host-only limitation if the host cannot attach WebView2 CDP after a successful build, and rely on green CI smoke + published-installer smoke) - covers: FR-5, AC-4

## Phase 3: Archive and release PR

- **Goal:** Track archived in completion-ready state; release PR open with all
  required checks green at head; worker reports `awaiting-merge`.
- **Depends on:** Phase 2
- **Covers:** FR-6, AC-4, AC-7
- **Touches:** `conductor/tracks/20261216-release-180/` (archive move),
  `conductor/tracks.md`, `conductor/archive/20261216-release-180/`
- **Verification:** PR required checks all green at reported head (currently
  10 CI jobs + 4 E2E jobs, including `Accessibility (axe, Chromium)` and
  `macOS native smoke`)
- **Status:** verified

- [x] **P3.T1: Write `pr.md`, archive the track, open the release PR against `main`, verify head checks, and report `awaiting-merge` with PR URL, head SHA, archive path, and per-job conclusions** - covers: FR-6, AC-4, AC-7

## Phase 4: Merge on approval, tag v1.8.0, publish, verify, installer smoke

- **Goal:** After explicit approval: merge the PR, tag `v1.8.0`, verify the
  published release and assets, smoke the published Windows installer, and
  record post-release evidence.
- **Depends on:** Phase 3 + explicit approval (`CONDUCTOR_DECISION action=merge` from the tower or direct user approval in-thread)
- **Covers:** FR-7, AC-5, AC-6, AC-7
- **Touches:** `conductor/archive/20261216-release-180/verification/phase-4.md` (evidence only; no application code)
- **Verification:** release workflow succeeds; GitHub Release published with
  all expected assets and `latest.json` version `1.8.0`; published Windows
  installer smoke passes against isolated schema-v4 data
- **Status:** verified

- [x] **P4.T1: Merge the PR (merge commit), push annotated tag `v1.8.0` on the merge commit, wait for the release workflow, and verify the published GitHub Release and all expected assets/signatures/latest.json** - covers: FR-7, AC-5
- [x] **P4.T2: Download and silently install the published Windows installer, verify FileVersion 1.8.0, launch against isolated schema-v4 data, confirm startup/content/alive, and commit or report post-release evidence** - covers: FR-7, AC-6, AC-7
