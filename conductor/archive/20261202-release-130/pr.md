## Summary

Prepares Rafiq **1.3.0 "Trust"** for publication.

- Bumps `package.json`, `src-tauri/tauri.conf.json`, both workspace crate
  manifests, and the two app entries in `Cargo.lock` to **1.3.0**.
- Finalizes the dated `[1.3.0] - 2026-12-02` changelog section covering
  timezone-correct prayer times, resilient reminders, strict CSP, runtime
  version display, and reconciled attribution.
- Corrects the changelog footnote wording: QuranEnc reference markers are
  preserved verbatim, not hidden.
- Adds tracked release tooling: `scripts/version-check.mjs`
  (`pnpm check:versions`), a CI version-consistency step, and
  `scripts/tauri-unsigned.json` for local/CI packaging without updater
  artifacts.
- Verifies the full release gate, packaged smoke, and 1.2.0 database
  compatibility before tagging.

No behavior, schema, command, or prayer-calculation changes. Binaries remain
unsigned; updater artifacts are signed by the tag-driven release workflow.

## Track

- **Track ID:** `20261202-release-130`
- **Type:** chore
- **Archived spec:** `conductor/archive/20261202-release-130/spec.md`
- **Archived plan:** `conductor/archive/20261202-release-130/plan.md`
- **Archived review:** `conductor/archive/20261202-release-130/review.md`

## What happened

| Phase | Outcome |
| --- | --- |
| Version Metadata and Changelog | All six version values are 1.3.0; `[1.3.0] - 2026-12-02` is finalized with corrected marker wording. |
| Pre-release Verification | Full gate, unsigned packaging, packaged smoke (`Rafiq v1.3.0`, five prayer rows, attribution, Quran), and 1.2.0 data compatibility pass. |
| Review Fixes (R1) | Release tooling is tracked and reproducible; metadata and AC-2 evidence corrected; historical note removed after review. |
| Publish 1.3.0 | Post-merge: tag `v1.3.0`, verify release workflow and assets. |
| Archive and Release Evidence | Post-merge: archive with PR and release evidence. |

## Requirements

- **FR-1..FR-5 (met pre-merge):** version consistency, dated changelog,
  corrected marker wording, and a pre-tag full gate/smoke.
- **FR-10 (met pre-merge):** 1.2.0 database compatibility.
- **FR-6..FR-9 (pending Phase 3, post-merge):** tag `v1.3.0`, three-OS release
  workflow, published assets/signatures, and published installer smoke.
- **FR-11 (pending Phase 4, post-merge):** archive with PR and release URLs
  plus asset evidence.
- **NFR-1..NFR-4:** signed updater artifacts, unsigned OS binaries, no version
  drift, and reproducible release tooling.
- **NFR-5..NFR-6:** no behavior/schema/command/calculation changes; no secrets
  or tag pushed before merge.
- **AC-1..AC-9:** static/version proofs, full gate, packaged smoke, and release
  publication evidence.

## Verification

| Check | Result |
| --- | --- |
| `pnpm check:versions` | six values `1.3.0`, `ok: true` |
| `pnpm verify` | exit 0 - Biome 153 files (one pre-existing warning), tsc clean, **293 Vitest**, rustfmt/Clippy clean, **300 Rust** |
| `pnpm build` | exit 0 |
| `pnpm e2e` | exit 0 - **46 Playwright** |
| `pnpm tauri build --config scripts/tauri-unsigned.json` | exit 0 - MSI and NSIS |
| Packaged WebView2 smoke | `versionOk: true`, five prayer rows, `creditsOk: true`, Quran marker preserved, 0 console/page errors |
| 1.2.0 database compatibility | `db.rs` byte-identical to `v1.2.0`; schema 3, existing rows read |
| `git diff --check` | exit 0 |

Evidence: `conductor/archive/20261202-release-130/verification/integrated.md`.

## Media

None. Release metadata, changelog, and release-tooling change.

## Review

Verdict: see archived review. Round count and findings are recorded there.

## Deviations and risks

- Desktop binaries stay unsigned (no Authenticode/notarization); updater
  artifacts are signed by the release workflow using repository secrets.
- Phases 3-4 (merge/tag/publish, archive with release evidence) execute after
  merge by design.
- The macOS release job uses `macos-latest`; if hosted arm64 capacity is
  unavailable, the release can be re-run without code changes.

## Follow-ups

- Publish `v1.3.0` and verify release assets and the Windows installer.
- Then start the 1.4.0 `split-tauri-commands` track.

## Rollback

For a merge commit, revert with:

```bash
git revert --no-edit <merge-commit>
```

The version bump and changelog can also be reverted independently; no data
migration was introduced.
