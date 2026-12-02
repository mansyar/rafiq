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
