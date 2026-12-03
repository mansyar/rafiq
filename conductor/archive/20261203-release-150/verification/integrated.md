# Integrated Verification - Release 1.5.0 - Quran and Prayer

- **Track:** `20261203-release-150`
- **Branch:** `chore/20261203-release-150`
- **Base:** `main` @ `e15b968d5a911c470b4ff602ad7fe8aac538d9ca`
- **Verified code head:** `df8f11f0ff4635f2aff4673147a759dea2fdef3f`
- **State head at verification:** `f6aaf10`
- **Date:** 2026-12-03
- **Result:** PASS for the pre-release gate; publication criteria remain Phase 4

## Release contents

- Six shipped version values are `1.5.0` (`package.json`, `tauri.conf.json`,
  app Cargo, core Cargo, both `Cargo.lock` entries).
- `CHANGELOG.md` has `[1.5.0] - 2026-12-03` with Quran bookmarks/notes/progress,
  prayer preferences, per-prayer reminders, audio, timezone, and high-latitude
  changes, plus `react-i18next` 18 and `tauri-action@v1`.
- `.github/workflows/release.yml` uses `tauri-apps/tauri-action@v1` with the
  existing tag check, changelog extraction, NSIS target, `GITHUB_TOKEN`, and
  both signing secrets.
- `react-i18next@18.0.3` / `i18next@27.2.10` is the merged baseline; no removed
  API usage exists.
- Schema remains v4. The command contract remains exactly 46.
- The CC0 adhan recording is unchanged from the prayer track, SHA-256
  `8A81E8761C15836A52853869980374B9671A05FFC352914B5BB60F0FC52D08C5`.

## Gate

Exact command:

`pnpm verify && pnpm audit:ci && pnpm build && pnpm e2e && pnpm tauri build --config scripts/tauri-unsigned.json && pnpm native:smoke`

Exit `0` on `df8f11f` after the Phase R1 workflow fix and rerun.

| Layer | Result |
| --- | --- |
| Biome / TypeScript | 179 files checked, 0 fixes; TypeScript clean |
| Vitest | 43 files / 429 tests |
| Harness suites | audit 28, diff-coverage 21, native-smoke 23, schema-compat 13 |
| Rust | fmt/clippy clean; 154 app + 0 main + 6 integration + 223 core |
| Advisories | 0 Cargo, 0 npm |
| Frontend build | one adhan asset, 2,465.16 kB |
| Playwright | 58/58 across 11 specs |
| Unsigned bundles | MSI 11.07 MiB; NSIS setup 8.52 MiB |
| Native smoke | v2 -> v4, six Today rows, real IPC log/bookmark, restart read-back |
| Native compatibility | v3 -> v4; 4 prayers and 11 settings preserved |

Native smoke artifacts:
`.conductor/evidence/native-smoke-2026-12-03T13-09-25-771Z`.

## Changed-line coverage

| Report | Result |
| --- | --- |
| Frontend lcov | 429 tests; overall lines 74.46% |
| Rust Cobertura | 383 tests |
| `pnpm coverage:diff --base e15b968...` | PASS, no coverage-relevant changes (80% gate) |

The release diff contains no production source changes, so the changed-line
gate has nothing to score. The only test change is a timeout on one
render-heavy log test, documented in Phase 2 evidence.

## Requirements

| ID | Evidence | Status |
| --- | --- | --- |
| FR-1 | Resolved `react-i18next@18.0.3` / `i18next@27.2.10`; language-switch E2E 4/4 | PASS |
| FR-2 | `pnpm check:versions` reports six 1.5.0 values | PASS |
| FR-3 | Changelog `[1.5.0] - 2026-12-03` section | PASS |
| FR-4 | Quran and prayer entries retained | PASS |
| FR-5 | Extraction proof; notes exported as `releaseBody` and unsigned-binary notes present | PASS |
| FR-6 | `tauri-action@v1`; no removed inputs; signing/secrets intact | PASS |
| FR-7 | Exact full gate exit 0 | PASS |
| FR-8 | Changed-line coverage PASS | PASS |
| FR-9 | PR and archive state | Pending Phase 3 |
| FR-10 | Merge and tag `v1.5.0` | Pending Phase 4 approval |
| FR-11 | Published asset set | Pending Phase 4 |
| FR-12 | Packaged app and native smoke on 1.5.0 | PASS pre-release |
| FR-13 | Published Windows installer smoke | Pending Phase 4 |
| FR-14 | Schema v4 and 46-command contract | PASS |
| FR-15 | `react-i18next` baseline verified | PASS |
| FR-16 | Archived release evidence | Pending Phase 4 |
| AC-1 | Six versions and `ok:true` | PASS |
| AC-2 | Dated changelog and extraction proof | PASS |
| AC-3 | `react-i18next` 18.0.3 / `i18next` 27.2.10; EN/ID language-switch E2E | PASS |
| AC-4 | v1 workflow with valid inputs; extracted `[1.5.0]` notes passed as `releaseBody` | PASS |
| AC-5 | Full gate, packaging, audit, unit, and E2E totals | PASS |
| AC-6 | Changed-line coverage reports and 80% diff gate | PASS |
| AC-7 | Registry `[x]`, archived metadata, PR URL, merge commit | Pending Phase 3 |
| AC-8 | Release workflow green on Windows, macOS, and Linux | Pending Phase 4 |
| AC-9 | Installers, `latest.json`, and `.sig` assets | Pending Phase 4 |
| AC-10 | Published Windows installer smoke on schema-v4 data | Pending Phase 4 |
| AC-11 | v3 -> v4 migration with rows preserved | PASS |
| AC-12 | Archived release evidence | Pending Phase 4 |

## Manual exceptions

OS-native notifications, audible adhan playback, tray behavior, and code signing
are the workflow's documented manual checks. The release uses unsigned
installers and signed updater artifacts; the signing secrets were not exercised
locally. Phase 4 performs the published-installer smoke and asset verification.
