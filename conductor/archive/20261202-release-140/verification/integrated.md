# Integrated Verification: Release 1.4.0 - Foundation

- **Track:** 20261202-release-140
- **Branch:** `chore/20261202-release-140`
- **Verified code head:** `3ae8ef6`
- **State head at verification:** `2b9fec7`
- **Date:** 2026-12-02
- **Result:** passed for all pre-release checks; release-publication checks are operational and run after merge/tag.

## Final Gate

| Layer | Command | Exit | Result |
| --- | --- | --- | --- |
| gate | `pnpm verify` | 0 | 293 Vitest; 25 audit tests; 21 diff-coverage tests; 18 native-smoke tests; 303 Rust tests; Biome/tsc/rustfmt/Clippy clean. |
| build | `pnpm build` | 0 | Production bundle succeeded. |
| e2e | `pnpm e2e` | 0 | 46 Playwright tests passed. |
| audit | `pnpm audit:ci` | 0 | Cargo 1 medium `libsqlite3-sys`; 0 high/critical/unknown. npm 0. |
| package | `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | MSI `10,534,912` bytes; NSIS `7,860,197` bytes; no `.sig` or updater artifacts. |
| native | `pnpm native:smoke` | 0 | Schema v2→v3, real IPC, six Today rows, prayer-log write, restart read-back, zero console/page errors, cleanup true. |
| static | `git diff --check` | 0 | Clean. |
| static | `node scripts/version-check.mjs` | 0 | All six values `1.4.0`, `ok:true`. |

Logs: `.conductor/evidence/phase-2-release140-gate.log`, `phase-2-release140-native-fixed.log`, `phase-2-release140-verify-after-fix.log`, `release140-audit-ci.log`.

## Code Scope

Code diff from base `5c4627f` is 8 files, 18 insertions, 11 deletions:

- version metadata: `package.json`, `src-tauri/tauri.conf.json`, two Cargo manifests, two lockfile entries
- release notes: `CHANGELOG.md`
- native-smoke version expectation: `scripts/native-smoke.mjs`, `scripts/native-smoke.test.mjs`

No schema, command, UI, calculation, scheduler, signing, or runtime dependency change.

## Requirements Coverage

| ID | Status | Evidence |
| --- | --- | --- |
| FR-1 / AC-1 | pass | Six values print `1.4.0`; lockfile diff is exactly the two app entries. |
| FR-2, FR-3 / AC-2 | pass | Dated `[1.4.0]` Foundation section; no populated `Unreleased`; no "no version bump" wording; historical sections unchanged. |
| FR-4 / AC-3 | partial | The release workflow's extraction boundary was exercised locally and yields the exact `[1.4.0]` section. The tag-mismatch guard runs only when `v1.4.0` is pushed in Phase 4. |
| FR-5 / AC-4 | pass | Verify, build, E2E, unsigned packaging, and packaged smoke all exit 0. |
| FR-6 / AC-5 | pending | Phase 3 archives the track and opens the PR; Phase 4 merges with a merge commit. |
| FR-7 / AC-3, AC-6 | pending | Tag and three-OS release workflow run in Phase 4. |
| FR-8, FR-9 / AC-7 | pending | Release assets and signatures are checked in Phase 4. |
| FR-10 / AC-8 | pending | Published NSIS installer smoke runs in Phase 4. |
| FR-11 / AC-9 | pass | `SCHEMA_VERSION = 3`; storage files byte-identical to `v1.3.0`; copied 1.3.0 data directory opens under `Rafiq v1.4.0` with six prayer rows and zero errors. |
| FR-12 / AC-10 | pending | Release URL, merge commit, tag, and asset evidence are recorded after publication. |
| NFR-1 | pass | Full configured gate green; only the pre-existing `e2e/recitation.spec.ts:285` warning remains. |
| NFR-2 | pass | `scripts/version-check.mjs`, `scripts/tauri-unsigned.json`, and the tag-driven workflow use tracked files only. |
| NFR-3 | pass | No secret, key, password, or token is present in the diff or logs. |
| NFR-4 | partial | Notes state no new features and no OS signing; publication-facing accuracy is rechecked in Phase 4. |
| NFR-5 | pass | No schema, command signature, prayer calculation, scheduler, or UI behavior changed. |
| NFR-6 | review | 1.3.0 release and data remain intact; 1.4.0 is additive. |
| NFR-7 | pending | Archive → PR → merge-commit → tag order is executed by Phases 3-4. |

## Compatibility Proof

- `SCHEMA_VERSION` is 3 in `crates/rafiq-core/src/storage/db.rs`.
- `git diff --stat v1.3.0 -- crates/rafiq-core/src/storage/{db,mod,settings,recitation}.rs` is empty.
- `.conductor/evidence/schema-compat-140.json`: `ok:true`, `Rafiq v1.4.0`, six prayer rows, zero console/page errors. The source DB was a real 1.3.0 data directory (schema 3, 4 prayer-log rows, 11 settings rows), copied before launch.

## Deviations

- `scripts/native-smoke.mjs` hardcoded `Rafiq v1.3.0`; it now derives the expected text from `package.json`. `scripts/native-smoke.test.mjs` derives its fixture the same way. This is test-tooling-only and was required for the release gate to observe the shipped version.

## Pending Release Operations

Phases 3 and 4 are release operations rather than code phases:

1. Archive, open the PR, and pass all CI checks.
2. Merge with a merge commit after the user's explicit answer.
3. Tag `v1.4.0`, verify the three-OS release, inspect assets/signatures, smoke the published installer, and record the release evidence.

## Post-review verification

- **Review result:** PASS in round 2. F1-F4 closed; zero open findings.
- **Fix delta:** `fa1abb5..497e6e7` is documentation-only: changelog, tech-stack, plan, metadata, phase-1/2 evidence, and phase-R1 evidence.
- **Affected verification after fixes:**
  - `pnpm check:versions` -> all six sources 1.4.0, `ok:true`.
  - `pnpm check:ui` -> Biome 159 files, tsc clean.
  - `git diff --check` -> clean.
- **Code verification:** unchanged from the Phase 2 gate at `3ae8ef6`; the fix delta touched no source, manifest, lockfile, workflow, schema, command, UI, or dependency.
- **Log:** inline checks above; no additional long-running gate was required for documentation-only edits.
