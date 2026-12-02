# Phase 1 Verification: Version Metadata and Changelog

- **Date:** 2026-12-02
- **Branch:** `chore/20261202-release-130`
- **Phase base:** `07b2437`
- **Status:** verified

## Run by the primary

### Version consistency

Command: `pnpm check:versions` (tracked `scripts/version-check.mjs`)

```json
{"package":"1.3.0","tauri":"1.3.0","app":"1.3.0","core":"1.3.0","lock":["1.3.0","1.3.0"],"ok":true}
```

`cargo metadata --no-deps --format-version 1` exited 0, so both workspace manifests still resolve after the bump.

### Changelog

`CHANGELOG.md` now has:

- `## [Unreleased]` retained for future work.
- `## [1.3.0] - 2026-12-02` with a Trust-release summary.
- The timezone, scheduler, strict-CSP, runtime-version, and attribution entries under `Changed`/`Fixed`.
- The footnote sentence corrected to state that markers are preserved verbatim in the reader, with full footnotes at QuranEnc.com.

### UI gate

Command: `pnpm check:ui`

Result: exit 0. Biome checked 151 files with only the pre-existing `e2e/recitation.spec.ts:285` unused-parameter warning; `tsc --noEmit` passed.

## Acceptance criteria

| ID | Result | Evidence |
| --- | --- | --- |
| FR-1 | met | All four manifests and both lockfile entries report `1.3.0`. |
| FR-2 | met | `[1.3.0] - 2026-12-02` section exists with a Trust summary. |
| FR-3 | met | Footnote-marker text now says markers are preserved. |
| AC-1 | met | Version check printed `ok: true` with every value `1.3.0`. |
| AC-2 | met | `node` extraction of the `## [1.3.0]` section confirmed the dated heading, Trust summary, and corrected footnote sentence; `pnpm check:ui` exited 0. |

## Files changed

`package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `crates/rafiq-core/Cargo.toml`, `Cargo.lock`, `CHANGELOG.md`.
