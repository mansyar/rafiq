# Release 1.4.0 — Phase 1 Verification: Version Metadata and Changelog

- **Track:** 20261202-release-140 — Release 1.4.0 - Foundation
- **Phase:** 1 — Version Metadata and Changelog
- **Date:** 2026-12-02
- **Branch:** `chore/20261202-release-140`
- **Base commit:** `338b30da9de48dc271e38a0d21d9c07589b20ffd`
- **Head commit:** `8e4f926` (squashed Phase 1 checkpoint visible in branch history; pre-squash verification head `6f73091` folded in)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static | `node scripts/version-check.mjs` | 0 | All six values report `1.4.0`; `ok: true`. |
| gate | `pnpm verify` | 0 | Full phase gate passed: versions, UI static, unit, audit tests, diff-coverage tests, native-smoke tests, Rust static, workspace tests. |
| static | `pnpm check:ui` (in gate) | 0 | Biome checked 159 files with no fixes; `tsc --noEmit` clean. |
| unit | `pnpm test` (in gate) | 0 | Vitest: 36 files, 293 tests passed. |
| unit | `pnpm test:audit` (in gate) | 0 | 25 audit severity tests passed. |
| unit | `pnpm test:diff-coverage` (in gate) | 0 | 21 diff-coverage parser tests passed. |
| unit | `pnpm test:native-smoke` (in gate) | 0 | 18 native-smoke self-tests passed. |
| static | `pnpm check:rust` (in gate) | 0 | Workspace `cargo fmt --all --check` and Clippy `-D warnings` clean for `rafiq v1.4.0` and `rafiq-core v1.4.0`. |
| unit | `cargo test --workspace` (in gate) | 0 | 303 tests passed: 124 app unit, 6 integration, 173 `rafiq-core`. |

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | A version check prints `1.4.0` for package, Tauri config, app Cargo, core Cargo, and both lockfile package entries. | `node scripts/version-check.mjs` → `{"package":"1.4.0","tauri":"1.4.0","app":"1.4.0","core":"1.4.0","lock":["1.4.0","1.4.0"],"ok":true}`; exit 0. | pass |
| AC-2 | `CHANGELOG.md` has the dated 1.4.0 section, the Foundation summary, no populated `Unreleased` section, and no "no version bump" claim. | Extracted `[1.4.0]` notes below; `grep` for `Unreleased`/`no version bump` returns no matches (only the historical `[1.3.0]` header remains). | pass |

## Six Version Values

```json
{"package":"1.4.0","tauri":"1.4.0","app":"1.4.0","core":"1.4.0","lock":["1.4.0","1.4.0"],"ok":true}
```

| Source | Value |
| --- | --- |
| `package.json` root `version` | `1.4.0` |
| `src-tauri/tauri.conf.json` root `version` | `1.4.0` |
| `src-tauri/Cargo.toml` package `version` | `1.4.0` |
| `crates/rafiq-core/Cargo.toml` package `version` | `1.4.0` |
| `Cargo.lock` package `rafiq` | `1.4.0` |
| `Cargo.lock` package `rafiq-core` | `1.4.0` |

## Extracted 1.4.0 Release Notes

Produced with the same boundary logic as `.github/workflows/release.yml` (from `## [1.4.0]` to the next `\n## [`):

```markdown
## [1.4.0] - 2026-12-02

Foundation — dependency security, backend structure, and CI reliability work with no new user-facing features.

### Changed

- Dependency security refresh to the Tauri 2.13 and frontend baseline, clearing every high and critical advisory in the Cargo and npm graphs.
- Tauri commands are split into domain modules behind a single `commands::register()` list, preserving the exact command names and order.
- CI hardening: blocking Cargo and npm audit gates that fail closed on high, critical, or unknown severity, weekly Dependabot checks for npm, Cargo, and GitHub Actions, 80% changed-line coverage for TypeScript and Rust, and a Windows native smoke that proves schema-v2→v3 migration, real WebView2 IPC, and prayer-log persistence across restart. Tray close-to-tray behavior remains a manual check.

1.4.0 ships no new user-facing features; it is an internal, security, and foundation release.
```

## Lockfile Scope

`git diff -- Cargo.lock` reports exactly two changed lines — the `version` of `rafiq` and of `rafiq-core`. No third-party dependency entry changed.

## Evidence Paths

- This report: `conductor/tracks/20261202-release-140/verification/phase-1.md`
- Version check: `scripts/version-check.mjs`
- Changelog: `CHANGELOG.md`
- Release-note extraction contract: `.github/workflows/release.yml`

## Deviations

None.

## Notes

- Commits: `8e4f926` (squashed Phase 1 checkpoint; pre-squash `599d5c0` version bump, `548d71c` lockfile entries, and `6f73091` changelog folded in).
- `pnpm verify` printed the `rafiq v1.4.0` / `rafiq-core v1.4.0` compile lines, confirming the workspace resolved the new versions from the manifests and lockfile.
- The historical `[1.3.0]` and older changelog sections are unchanged.
- No Dependency section was added for open Dependabot PRs (RM-5 deferred).
- All lines remain LF and the existing Keep a Changelog formatting style is preserved.

## Primary verification

- **Verified at:** `8e4f926` on `chore/20261202-release-140` (pre-squash head `fedb59f`)
- **Tree:** clean before verification
- **Command:** `pnpm verify`
- **Exit:** 0
- **Log:** `.conductor/evidence/phase-1-release140-primary.log`

Independent results: Biome checked 159 files with no fixes; `tsc --noEmit` clean; Vitest 36 files / 293 tests; audit wrapper 25/25; diff-coverage parser 21/21; native-smoke self-tests 18/18; workspace rustfmt and Clippy `-D warnings` clean; Rust 303 tests (124 app + 6 integration + 173 core), 0 failed.

`node scripts/version-check.mjs` printed all six values as `1.4.0` with `ok:true`. The `Cargo.lock` diff contains exactly the two application package versions. The extracted `[1.4.0]` notes begin with the dated Foundation heading and end before the next `## [` section. No populated `Unreleased` section or "no version bump" wording remains.
