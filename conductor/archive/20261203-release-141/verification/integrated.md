# Integrated Verification — Release 1.4.1 Security Baseline

- **Track:** 20261203-release-141 — Release 1.4.1 - Security Baseline
- **Branch:** `chore/20261203-release-141`
- **Verified code HEAD:** `ba047ea0cc791b2516910b37e1b5173c18da5659` (Phase 1 + Phase 2; only phase state followed)
- **State HEAD at recording:** `083f61e`
- **Date:** 2026-12-03
- **Result:** pre-release verification passed; Phases 3–4 remain post-review/post-merge release operations by design.

## Command Chain

| Step | Command | Exit | Result |
| --- | --- | --- | --- |
| gate | `pnpm verify` | 0 | Biome 161 files; tsc clean; Vitest 36 files / 293 tests; audit parser 25/25; diff-coverage parser 21/21; native-smoke parser 18/18; rustfmt/Clippy clean; Rust 303 tests (173 core + 124 app + 6 integration). |
| build | `pnpm build` | 0 | Production bundle built. |
| e2e | `pnpm e2e` | 0 | 46 Playwright tests passed. |
| audit | `pnpm audit:ci` | 0 | Cargo 0 and npm 0 vulnerabilities across all severities. |
| packaging | `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | `Rafiq_1.4.1_x64_en-US.msi` 10,547,200 bytes; `Rafiq_1.4.1_x64-setup.exe` 7,872,610 bytes; no `.sig` or updater artifacts. |
| native | `pnpm native:smoke` | 0 | Schema 2→3, real IPC, `Rafiq v1.4.1`, six prayer rows, prayer log write, restart read-back, zero console/page errors, cleanup true. |
| compatibility | copied real 1.4.0 app data under 1.4.1 executable | 0 | Schema 3 before/after, four tables, 4 prayer rows and 11 settings unchanged, `Rafiq v1.4.1`, zero errors. |
| whitespace | `git diff --check` | 0 | Clean at the state head. |

Logs:
- `.conductor/evidence/phase-2-gate.log`
- `.conductor/evidence/schema-compat-141.log`

## Version Proof

`node scripts/version-check.mjs`:

```json
{"package":"1.4.1","tauri":"1.4.1","app":"1.4.1","core":"1.4.1","lock":["1.4.1","1.4.1"],"ok":true}
```

## Acceptance Criteria

| ID | Criterion | Status | Evidence |
| --- | --- | --- | --- |
| AC-1 | All six version values print 1.4.1. | pass | version check above. |
| AC-2 | Dated 1.4.1 changelog with dependency summary, no populated Unreleased, no old-version claim, no new-feature claim. | pass | Phase 1 evidence and extracted notes. |
| AC-3 | Release workflow extracts `[1.4.1]` notes and tag guard passes for `v1.4.1`. | pending Phase 4 | extraction is pre-proven; tag guard runs on tag push. |
| AC-4 | Full pre-release gate exits 0. | pass | command chain above. |
| AC-5 | Registry `[x]`, archived metadata complete with PR URL, PR merges with a merge commit. | pending Phase 3/merge | release operations. |
| AC-6 | Release workflow green on Windows, macOS, Linux. | pending Phase 4 | tag-triggered. |
| AC-7 | Every installer, `latest.json`, and `.sig` present; binaries unsigned, updater artifacts signed. | pending Phase 4 | tag-triggered. |
| AC-8 | Published Windows installer reports `Rafiq v1.4.1`. | pending Phase 4 | after publication. |
| AC-9 | `SCHEMA_VERSION` is 3 and a 1.4.0 data directory opens without migration. | pass | storage hash matches `v1.4.0`; compatibility run. |
| AC-10 | Archive records release URL, merge commit, tag, and published assets. | pending Phase 4 | post-release evidence. |

## Deviations and Notes

- Phases 3–4 are release operations and cannot be verified before review/merge/tag; they are intentionally pending here and are recorded in the archived Phase 3/4 evidence after publication.
- OS binaries are unsigned by design; updater artifacts are generated only by the signed release workflow.
- No product, schema, command, UI, or dependency changes were introduced by this track beyond the 1.4.1 version metadata and changelog.

## Post-review verification

After review fixes and the review PASS at `b91f35b` (code unchanged since the verified `1ea3ea2` compatibility gate), the affected chain was rerun:

| Command | Result |
| --- | --- |
| `pnpm verify` | exit 0: 161 Biome files; tsc clean; Vitest 293; audit 25/25; diff-coverage 21/21; native-smoke 18/18; schema-compat 10/10; Rust 303 (173 core + 124 app + 6 integration); rustfmt/Clippy clean. |
| `pnpm native:compat` | exit 0: startup childAlive true, webview2Seen true, waitedMs 1780; binary 1.4.1; schema 3 before/after; 4 prayer / 11 settings unchanged; ok true; failures []. |
| `git diff --check` | exit 0. |

Log: `.conductor/evidence/post-review-141.log`.

Review is PASS with five findings closed across four rounds. No product, schema, command, UI, dependency, or runtime behavior changed after the Phase 2 full chain; only tracked verification tooling and Conductor evidence/state changed, and the affected `pnpm verify` gate was rerun green.

Phases 3-4 remain the approved post-merge release operations: archive and open the PR, then merge, tag `v1.4.1`, verify the three-OS release assets and signatures, smoke the published Windows installer, and record release evidence in the archive.

## Post-release verification

Phases 3 and 4 completed after the user's explicit **Merge now** answer.

| Item | Result |
| --- | --- |
| PR #17 | merged at `2026-12-03T00:24:00Z` with merge commit `1b354c8dea0f199b43054a8e07d05f558a6f7b95` |
| Tag | annotated `v1.4.1` (`8492dd5`) dereferences to `1b354c8` |
| Release workflow | run `47003089264` succeeded on Ubuntu (5m29s), Windows (8m54s), and macOS (3m9s) |
| Release URL | https://github.com/mansyar/rafiq/releases/tag/v1.4.1 |
| Assets | NSIS, DMG, `.app.tar.gz`, AppImage, deb, rpm, `latest.json`, and five updater `.sig` files verified |
| Updater metadata | `latest.json` version `1.4.1` with eight signed platform entries |
| Published installer | NSIS SHA-256 `6AE1B109E38A0822F1E86C905C7C95676CEB789C0D590D1167DA0B51C96B7AB5`; silent install exit 0 |
| Installed app | file/product version `1.4.1`; sidebar `Rafiq v1.4.1`; five prayer rows; 114 surahs; reader and credits loaded; zero console/page errors |
| OS binary signing | `NotSigned` by design; updater artifacts signed |
| Archive | registry `[x]`; metadata complete; Phase 3/4 evidence recorded |

Detailed logs are in `verification/phase-3.md`, `verification/phase-4.md`, `.conductor/evidence/release-141-assets.json`, and `.conductor/evidence/release-141-smoke.log`.
