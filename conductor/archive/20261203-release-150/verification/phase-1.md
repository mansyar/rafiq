# Phase 1 Verification - Release Baseline, Versions, Notes, and Workflow

- **Track:** `20261203-release-150` - Release 1.5.0 - Quran and Prayer
- **Phase:** 1 - Release Baseline, Versions, Notes, and Workflow
- **Date:** 2026-12-03
- **Branch:** `chore/20261203-release-150`
- **Phase base:** `daac70f5cac8e24ccbeef12c2c89d890e58cefcc`
- **Code head:** `75ab09f`
- **Docs commit:** `b504950`
- **Result:** **verified**

All Phase 1 tasks are implemented. The subagent committed the version bump,
changelog, and workflow upgrade, then reported blocked because its shell could
not run `pnpm`, `node`, or `gh`, and it could not edit `conductor/tech-stack.md`.
The primary completed P1.T5, ran every blocked command, and independently reran
the exact gate to a pass.

## Files changed

- `package.json`
- `src-tauri/tauri.conf.json`
- `src-tauri/Cargo.toml`
- `crates/rafiq-core/Cargo.toml`
- `Cargo.lock`
- `CHANGELOG.md`
- `.github/workflows/release.yml`
- `conductor/tech-stack.md`

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| versions | `pnpm check:versions` | 0 | `{"package":"1.5.0","tauri":"1.5.0","app":"1.5.0","core":"1.5.0","lock":["1.5.0","1.5.0"],"ok":true}` |
| i18n baseline | `pnpm list react-i18next i18next --depth 0` | 0 | `i18next@27.2.10`, `react-i18next@18.0.3` |
| release notes | Embedded Node extractor against `v1.5.0` | 0 | Output starts with `## [1.5.0] - 2026-12-03`; next heading is `## [1.4.1]` |
| PR baseline | `gh pr view 18 --json state,mergeCommit,title` | 0 | `MERGED`, merge commit `e15b968d5a911c470b4ff602ad7fe8aac538d9ca` |
| duplicate PRs | `gh pr list --state open --search "react-i18next"` | 0 | `[]` |
| static | `pnpm verify` | 0 | Biome 179 files; TypeScript clean; Vitest 43 files / 429 tests; audit harness 25; diff-coverage harness 21; native-smoke harness 23; schema-compat harness 13; Rust fmt/clippy clean; 154 app + 0 main + 6 integration + 223 core + 0 doc-tests |
| E2E | `pnpm e2e e2e/settings.spec.ts` (first run) | 1 | 1/4 failed: the first language-switch test hit its 30 s timeout while Vite re-optimized dependencies after the lockfile change |
| E2E | `pnpm e2e e2e/settings.spec.ts` (warm rerun) | 0 | 4/4 passed; language switch completed in 5.6 s |
| gate | `pnpm verify && pnpm e2e e2e/settings.spec.ts` (final rerun) | 0 | Full gate passed; 4/4 settings E2E |

## Acceptance Criteria

| AC | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Version check prints `1.5.0` for package, Tauri config, app Cargo, core Cargo, and both lockfile entries. | `pnpm check:versions` returned `ok:true` with all six values `1.5.0`. | PASS |
| AC-2 | Dated 1.5.0 section, both feature groups, dependency changes, no populated `Unreleased`, no false signing claim. | `CHANGELOG.md` starts at `## [1.5.0] - 2026-12-03`; Quran and prayer bullets retained; `### Changed` records `react-i18next` 18.0.3, `i18next` 27.2.10, and `tauri-action` v1; unsigned OS binaries and signed updater artifacts are stated; the extractor output matches the `[1.5.0]` section. | PASS |
| AC-3 | Resolved tree reports `react-i18next` 18.0.3 and `i18next` >= 27.0.1; settings language-switch E2E passes. | `pnpm list` reports `18.0.3` / `27.2.10`; no `<Trans>`, `IcuTrans`, `useSSR`, or removed API usage in `src/`; `e2e/settings.spec.ts` 4/4 passed, including EN->ID re-render and persistence. | PASS |
| AC-4 | Workflow uses `tauri-action@v1` with only valid v1 inputs; extracted notes match `[1.5.0]`. | `.github/workflows/release.yml` uses `tauri-apps/tauri-action@v1`; inputs are `projectPath`, `tagName`, `releaseName`, `releaseDraft`, `prerelease`, `args`; removed v1 inputs are absent; tag check, NSIS argument, `GITHUB_TOKEN`, and both `TAURI_SIGNING_*` secrets are intact; extractor output starts at `[1.5.0]` and stops before `[1.4.1]`. | PASS |

## Plan tasks

- P1.T1: done - merged baseline and no duplicate PR confirmed.
- P1.T2: done - six values at 1.5.0 and `pnpm check:versions` green.
- P1.T3: done - 1.5.0 section finalized and extractor proven.
- P1.T4: done - `tauri-action@v1` with valid inputs.
- P1.T5: done by the primary - dated tech-stack note added and prior deferral reworded.
- P1.T6: done - metadata, i18n versions, notes, and action reference printed; exact gate green.

## Deviations

- The subagent could not edit `conductor/tech-stack.md`; the primary applied the
  exact P1.T5 wording from the subagent's evidence. The file is inside Touches.
- The first exact gate run failed only on a cold Vite optimization timeout. The
  focused test then passed 4/4, and the exact gate reran green without code
  changes.

## Manual exceptions

None for this phase. The OS notification, audible adhan, tray, and code-signing
checks remain the workflow's documented manual exceptions and are not exercised
by Phase 1.

## Primary verification

The primary independently ran `pnpm check:versions`, the release-note extractor,
`gh pr view 18`, the open-PR search, `pnpm list`, and the exact gate
`pnpm verify && pnpm e2e e2e/settings.spec.ts`. Final result: exit 0, 429 Vitest
tests, 4/4 settings E2E, Rust 154 + 6 + 223 tests, and all harness suites green.
