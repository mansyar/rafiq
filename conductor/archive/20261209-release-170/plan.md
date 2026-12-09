# Implementation Plan — 20261209-release-170

Follows the `20261206-release-161` release pattern. Phase 4 executes only
after the merge approval (tower `CONDUCTOR_DECISION action=merge` when spawned
by the control tower); the implementing thread reports `awaiting-merge` after
Phase 3 and never merges on its own authority.

## Phase 1: Versions, changelog, baseline docs

- **Goal:** All version surfaces read 1.7.0; changelog promoted; baseline note
  added.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3
- **Touches:** `package.json`, `src-tauri/tauri.conf.json`,
  `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, `Cargo.lock`,
  `CHANGELOG.md`, `conductor/tech-stack.md`
- **Verification:** `pnpm verify` (version-check catches any missed value)
- **Status:** verified

### Tasks

- [x] **P1.T1** Bump the six version values `1.6.1 → 1.7.0` (FR-1).
  - covers: FR-1
- [x] **P1.T2** Promote `[Unreleased]` to `## [1.7.0] - 2026-12-09`
  *Signed Content Packs and Mihrab* with PR #35–#39 entries and the
  schema/contract/signing restatement; verify `release.yml` extracts the body
  via `releaseBody`; leave an empty `[Unreleased]` (FR-2).
  - covers: FR-2, AC-2
- [x] **P1.T3** Add the dated v1.7.0 baseline note to
  `conductor/tech-stack.md` (FR-3).
  - covers: FR-3

## Phase 2: Pre-release gate and packaging

- **Goal:** Prove the release candidate builds, tests, packages, and is
  schema/contract compatible.
- **Depends on:** Phase 1
- **Covers:** FR-4
- **Touches:** (none expected — evidence only; any gate failure is a hard stop,
  not a fix-up in this track per NFR-1)
- **Verification:** `pnpm verify`, `pnpm audit:ci`, `pnpm build`, `pnpm e2e`,
  `pnpm test:a11y`, ≥80% changed-line coverage (`scripts/diff-coverage.mjs`),
  unsigned packaging (`scripts/tauri-unsigned.json` config),
  `pnpm native:smoke`, `pnpm native:compat`
- **Status:** verified

### Tasks

- [x] **P2.T1** Run the full local gate and record results in
  `verification/phase-2.md` (FR-4).
  - covers: FR-4, AC-3
- [x] **P2.T2** Build unsigned release artifacts and run packaged smoke +
  compatibility checks; record evidence (FR-4).
  - covers: FR-4, AC-3

## Phase 3: Archive and release PR

- **Goal:** Track archived in completion-ready state; release PR open with CI
  green; thread reports `awaiting-merge`.
- **Depends on:** Phase 2
- **Covers:** FR-5
- **Touches:** `conductor/tracks/20261209-release-170/` (archive move),
  `conductor/tracks.md`, `conductor/roadmap.md` (RM-22 retire)
- **Verification:** PR shows 11/11 checks SUCCESS (`rust`, `frontend`,
  `accessibility`, `audit`, `diff-coverage`, 3-OS `e2e`, 3 native-smoke jobs)
- **Status:** verified

### Tasks

- [x] **P3.T1** Write `pr.md`, archive the track, open the PR against `main`,
  tower-verify all 11 checks, then report `awaiting-merge` with `pr` and
  `head` (FR-5).
  - covers: FR-5, AC-3, AC-6

## Phase 4: Merge on approval, tag, publish, verify

- **Goal:** After explicit approval: merge, tag `v1.7.0`, verify the published
  release end-to-end, and archive evidence.
- **Depends on:** Phase 3 + approval (`CONDUCTOR_DECISION action=merge` from
  the tower, or direct user approval in-thread)
- **Covers:** FR-6
- **Touches:** `conductor/archive/20261209-release-170/verification/` (evidence
  commit only)
- **Verification:** release assets complete; Windows installer smoke on
  schema-v4 data passes
- **Status:** pending

### Tasks

- [ ] **P4.T1** Merge-commit the PR, push annotated tag `v1.7.0`, confirm
  `release.yml` publishes all assets (NSIS, DMG, `.app.tar.gz`,
  AppImage/deb/rpm, `latest.json`, `.sig`) (FR-6).
  - covers: FR-6, AC-4
- [ ] **P4.T2** Smoke the published Windows installer against existing
  schema-v4 data; commit post-release evidence to the archive; report
  `merged`/`cleaned` (FR-6).
  - covers: FR-6, AC-5, AC-6
