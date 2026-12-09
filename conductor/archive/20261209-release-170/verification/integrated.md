# Integrated Verification — v1.7.0 "Signed Content Packs and Mihrab"

- **Track:** `20261209-release-170`
- **Date:** 2026-12-09
- **Branch:** `t3/6c770d31`
- **Base:** `5ff3d4e1d17412faa1303d04d4736e1215ca856c` (`main`, PR #39 merge)
- **Head at verification:** `3d838a6` (Phase 2 checkpoint state commit)
- **Verifier:** primary agent
- **Verdict:** PASS for the pre-merge scope (FR-1 → FR-5). FR-6 (tag, publish,
  post-release smoke) executes in Phase 4 after the merge decision.

## Scope of the branch diff

15 files vs base: six version values (`package.json`,
`src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`,
`crates/rafiq-core/Cargo.toml`, two `Cargo.lock` entries), `CHANGELOG.md`,
`conductor/tech-stack.md`, Conductor track artifacts (spec, plan, metadata,
index, phase evidence), and registry lines (`conductor/tracks.md`,
`conductor/roadmap.md` RM-22 link). No application source, schema, IPC,
dependency, or signing-configuration file is touched (NFR-1).

## Requirements

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-1 | All six version surfaces read `1.7.0` | `pnpm check:versions` → `{"package":"1.7.0","tauri":"1.7.0","app":"1.7.0","core":"1.7.0","lock":["1.7.0","1.7.0"],"ok":true}` (rerun during this verification); Phase 1 commit `85c6aff` diff is exactly six lines | verified |
| FR-2 | Dated `[1.7.0]` CHANGELOG section, codename **Signed Content Packs and Mihrab**, PR #35–#39 summaries, schema-v4 / 56-command / signing restatement; empty `[Unreleased]`; section is what `release.yml` slices into `releaseBody` | Phase 1 evidence: extraction simulation (`HAS_170`, 15 lines, no 1.6.1 leak) + `release.yml` lines 77–131 read; release-workflow guard tests pass in `pnpm verify` (`test:audit` 29) | verified |
| FR-3 | Dated v1.7.0 baseline note in `conductor/tech-stack.md` | Note (2026-12-09) after the 1.6.1 note, commit `bfbe47f` | verified |
| FR-4 | Full local pre-release gate exits 0 before tagging | Phase 2 evidence + primary rerun (2026-12-09T11:44+11:00): `pnpm verify`, `pnpm audit:ci` (0 advisories), `pnpm build`, `pnpm e2e` (76), `pnpm test:a11y` (21, en+id zero violations), coverage reports regenerated + `coverage:diff` PASS no-relevant-changes at 80%, unsigned `pnpm tauri build` (MSI 11.51 MiB + NSIS 9.34 MiB, labels `1.7.0`), `pnpm native:smoke` PASS, isolated-fixture `pnpm native:compat` `ok:true`, 56-command contract test PASS | verified |
| FR-5 | Track archived in completion-ready state; release PR open vs `main` with CI green; thread reports `awaiting-merge` | Completion commit + PR creation execute immediately after this report (primary, per established 1.6.1 pattern: PR opened first, then a single completion commit archives the track and records `pr_url`); CI verified by tower on the final head | in progress at write time |
| FR-6 | Merge on approval → annotated tag `v1.7.0` → signed publish → asset/installer verification | Phase 4, post-merge-decision. Precondition checked: repo secret `TAURI_SIGNING_PRIVATE_KEY` exists (name verified via `gh secret list`, value never read); `release.yml` still publishes via `tauri-apps/tauri-action@v1` with `releaseBody` + signing secrets (guard-tested) | deferred (Phase 4) |

## Non-functional

| ID | Check | Status |
| --- | --- | --- |
| NFR-1 | No functional changes in this track | verified — diff inventory above |
| NFR-2 | Verification reproducible from tracked scripts | verified — every gate is a tracked `pnpm`/`cargo` command; logs under `.conductor/evidence/` |
| NFR-3 | Signed publish only; halt if signing secret missing | precondition verified (secret present by name); publish itself is Phase 4 |
| NFR-5 | Changed-line coverage ≥ 80% or zero changed executable lines | verified — zero coverage-relevant source lines; explicit PASS path |

## Known environment deviation (not a product failure)

`pnpm native:compat` against this machine's default data dir exits 1 because
the real DB is already schema v4 (`expected 3`). Same documented condition as
the 1.6.1 track; the isolated schema-v3 fixture run passes with
`binaryVersion: "1.7.0"` and real `%APPDATA%` data untouched. CI runs the
native jobs on fresh runners and does not depend on this machine's data.

## Residual risks

- Local unsigned bundles prove packaging; signed updater artifacts are only
  produced by the CI publish in Phase 4 (by design — secrets live in CI).
- The release-notes slice depends on the exact `## [1.7.0]` heading; verified
  by simulation and by the release-workflow guard tests.
