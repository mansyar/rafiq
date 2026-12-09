# Ship v1.7.0 "Signed Content Packs and Mihrab" release

**Track:** `20261209-release-170`
**Type:** chore
**Priority:** medium
**Base:** `main` @ `5ff3d4e1d17412faa1303d04d4736e1215ca856c`
**Branch:** `chore/20261209-release-170`

## Summary

Cut and publish Rafiq **v1.7.0** from current `main`. The release ships
everything merged since v1.6.1 (66+ commits): signed content packs (PR #35),
daily-hijri packs and their frontend labels (PR #36, PR #37),
`min_app_version` enforcement for all pack types (PR #38), and the Mihrab UI
redesign (PR #39). This follows the established release pattern of tracks
`20261206-release-160` / `20261206-release-161`: bump the six shipped version
values, promote the changelog, run the full gate, archive + PR, merge on
approval, tag, publish, verify assets, smoke the published installer, and
commit post-release evidence.

Roadmap origin: **RM-22** (Next bucket, `depends_on: 20261209-mihrab-redesign`,
satisfied by PR #39). The RM-22 row is linked to this track on the branch and
retired at completion.

## Functional Requirements

- **FR-1 — Version bump.** Set all six shipped version values from `1.6.1` to
  `1.7.0`: `package.json`, `src-tauri/tauri.conf.json`,
  `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, and both `Cargo.lock`
  entries (`rafiq`, `rafiq-core`).
- **FR-2 — Changelog promotion.** Promote `CHANGELOG.md` `[Unreleased]` into
  `## [1.7.0] - 2026-12-09` with codename **Signed Content Packs and Mihrab**:
  the existing Signed Content Packs entry (PR #35), plus entries for the
  daily-hijri packs and frontend label (PR #36/#37), `min_app_version`
  enforcement across quran/cities/daily-hijri packs (PR #38), and the Mihrab
  redesign — frozen shell, Today hero with live prayer countdown, harmonized
  Log/Calendar/Quran pages (PR #39). Restate SQLite schema v4, the 56-command
  Tauri contract, and unsigned OS binaries / signed updater artifacts. Leave a
  fresh empty `[Unreleased]` section. Confirm `.github/workflows/release.yml`
  still extracts the release body from this section (`releaseBody` →
  `tauri-apps/tauri-action@v1`).
- **FR-3 — Baseline note.** Add a dated v1.7.0 baseline note to
  `conductor/tech-stack.md` (version, 56 commands, schema v4, Mihrab
  shell/hero, signed packs).
- **FR-4 — Full gate.** Run the complete pre-release gate locally: `pnpm verify`,
  `pnpm audit:ci`, `pnpm build`, `pnpm e2e`, `pnpm test:a11y`, unsigned
  packaging via `scripts/tauri-unsigned.json`, `pnpm native:smoke`,
  `pnpm native:compat`, and the ≥80% changed-line coverage gate
  (`scripts/diff-coverage.mjs`).
- **FR-5 — PR and merge gate.** Archive the track, write `pr.md`, and open the
  release PR with all 11 CI checks green (`rust`, `frontend`, `accessibility`,
  `audit`, `diff-coverage`, 3-OS `e2e`, 3 native-smoke jobs). Merge with a
  merge commit **only after explicit approval** (tower `CONDUCTOR_DECISION`
  when spawned by the control tower).
- **FR-6 — Tag, publish, verify.** Push annotated tag `v1.7.0`; verify every
  release asset published (NSIS installer, DMG, `.app.tar.gz`, AppImage/deb/rpm,
  `latest.json`, `.sig`); smoke the published Windows installer against
  existing schema-v4 user data; commit post-release evidence to the archive.

## Non-Functional Requirements

- **NFR-1 — No functional changes.** Version strings, changelog, and docs only;
  no application code, schema, IPC, or signing-configuration changes.
- **NFR-2 — Fail fast on mismatch.** Tag/version mismatches must surface via
  `scripts/version-check.mjs` before publication, never after.
- **NFR-3 — Secrets halt publication.** If `TAURI_SIGNING_PRIVATE_KEY` (or the
  matching public key) is unavailable, publication halts and is reported as
  `action-needed kind=secret` — never worked around by publishing unsigned
  updater artifacts.
- **NFR-4 — Tags are immutable.** A published tag is never moved or deleted;
  defects found after release ship as a patch release. Partial asset
  publication after an OS-job failure is recovered by rerunning the job, not by
  retagging.
- **NFR-5 — Coverage gate.** Changed-line coverage stays ≥80% (release diffs
  are version/docs only, so this should be trivially satisfiable).

## Acceptance Criteria

- **AC-1:** All six version values read `1.7.0`; `pnpm verify` (incl.
  version-check) passes.
- **AC-2:** `CHANGELOG.md` has a dated `[1.7.0]` section with the
  **Signed Content Packs and Mihrab** codename, PR #35–#39 summaries, and the
  schema/contract/signing restatement; `[Unreleased]` is empty.
- **AC-3:** Full local gate green (FR-4) and release PR shows 11/11 CI checks
  SUCCESS.
- **AC-4:** Annotated tag `v1.7.0` exists and the GitHub release contains all
  expected assets including `latest.json` and `.sig` files.
- **AC-5:** Published Windows installer smoke passes against a schema-v4 data
  directory.
- **AC-6:** Track archived with `pr_url` recorded; RM-22 row retired;
  post-release evidence committed in the archive.

## Out of Scope

- Any functional, UI, schema, or IPC change (including follow-ups to the
  Mihrab redesign or content-pack work).
- Generating or rotating signing keys; code-signing/notarization of OS
  binaries (RM-17, dropped).
- A patch release for post-1.7.0 defects (separate track if needed).

## Dependencies

- `20261209-mihrab-redesign` — complete (PR #39 merged `5ff3d4e`); its content
  ships in this release. No other dependencies; base is current `main`.

## Edge Cases

- Tag/version mismatch → version-check fails the gate before any tag push.
- OS release job fails after partial asset upload → rerun the failed job;
  never move the tag (NFR-4).
- Missing signing secrets → halt publication, report `action-needed
  kind=secret` (NFR-3).
