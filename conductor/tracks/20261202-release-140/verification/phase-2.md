# Phase 2 Verification: Pre-release Verification

- **Track:** 20261202-release-140 — Release 1.4.0 - Foundation
- **Phase:** 2 — Pre-release Verification
- **Date:** 2026-12-02
- **Branch:** `chore/20261202-release-140`
- **Base commit:** `1324601482af302eef34587a4d3f8c2a3edc5e07`
- **Verified code head:** `3ae8ef6` (squashed Phase 2 checkpoint; pre-squash native-smoke fix `fcf3f05` folded in)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| gate | `pnpm verify` | 0 | 293 Vitest; 25 audit; 21 diff-coverage; 18 native-smoke; 303 Rust; Biome/tsc/rustfmt/Clippy clean. |
| build | `pnpm build` | 0 | Production frontend bundle built in 13.82s. |
| e2e | `pnpm e2e` | 0 | 46 Playwright tests passed. |
| package | `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | Unsigned MSI and NSIS produced; no updater `.sig` artifacts. |
| native | `pnpm native:smoke` | 0 | First run failed on a stale hardcoded version; after the test-tool fix, schema v2 → v3, six Today rows, real IPC, prayer log, restart read-back, zero errors, cleanup true. |
| unit | `pnpm test:native-smoke` | 0 | 18/18 native-smoke self-tests. |
| gate | `pnpm verify` after fix | 0 | Full gate green again at `3ae8ef6` (pre-squash `fcf3f05`). |
| static | `git diff --check` | 0 | Clean. |

Logs:

- `.conductor/evidence/phase-2-release140-gate.log`
- `.conductor/evidence/phase-2-release140-native-retry.log`
- `.conductor/evidence/phase-2-release140-native-fixed.log`
- `.conductor/evidence/phase-2-release140-verify-after-fix.log`

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-4 | The release candidate builds successfully on the current platform and the packaged smoke exercises real WebView2 IPC and migration. | MSI `10,534,912` bytes, NSIS `7,860,197` bytes; native smoke `ok:true`, schema 3, six rows, real `get_resolved_location`/`db_status`/`log_prayer`/`get_prayer_log`, restart read-back, zero console/page errors. | pass |
| AC-9 | An existing 1.3.0 data directory opens under 1.4.0 without a schema migration. | `SCHEMA_VERSION = 3`; storage files byte-identical to tag `v1.3.0`; a copy of the real 1.3.0 data directory opened with `Rafiq v1.4.0`, six prayer rows, zero errors. | pass |

## Native smoke

Successful artifact:
`.conductor/evidence/native-smoke-2026-12-02T12-38-57-489Z`

- Seed: schema 2 with `meta`, `prayer_log`, `settings`; baseline 2026-07-01 Fajr row.
- First run: `Rafiq v1.4.0`; six Today rows; Melbourne `Australia/Melbourne`; migrated DB version 3 with `recitation` added.
- IPC: real `get_resolved_location`, `db_status`, `get_prayer_times`, `log_prayer`, `get_prayer_log`.
- Prayer log: 2026-12-02 Fajr `qada` written at `2026-12-02T12:40:26.177Z`.
- Restart: DB version 3; both the seeded and newly logged rows read back.
- Errors: console 0, page errors 0. Cleanup: process tree stopped, temp data deleted.

## 1.3.0 Data Compatibility

Artifact: `.conductor/evidence/schema-compat-140.json`

```json
{
  "ok": true,
  "ui": {
    "version": "Rafiq v1.4.0",
    "prayers": 6,
    "title": "Rafiq - Muslim Companion",
    "url": "http://tauri.localhost/"
  },
  "errors": [],
  "readOnlyCheck": "db copied from a 1.3.0 install; app opened it without migration errors",
  "deleted": true
}
```

- Source data: `%APPDATA%\com.rafiqcompanion.app\rafiq.db`, schema version 3, 4 prayer-log rows, 11 settings rows.
- The DB was copied to a temporary app-data directory; the 1.4.0 executable opened it and rendered Today.
- `SCHEMA_VERSION` is 3 in `crates/rafiq-core/src/storage/db.rs`.
- `git diff --stat v1.3.0 -- crates/rafiq-core/src/storage/{db,mod,settings,recitation}.rs` is empty: the schema code is unchanged from the 1.3.0 release.

## Deviations

1. **`scripts/native-smoke.mjs`** hardcoded `Rafiq v1.3.0`, so the Phase 2 native smoke timed out waiting for the sidebar version after the 1.4.0 bump. The constant now derives from `package.json`.
2. **`scripts/native-smoke.test.mjs`** now derives its fixture from `package.json` for the same reason.
3. The Phase 2 Touches originally listed only the evidence file. These two test-tool edits were required to make the phase's required native-smoke gate reflect the shipped version; no product, schema, command, UI, version, dependency, or signing code changed.

## Notes

- The first native-smoke attempt failed after attaching to CDP and timing out on the stale version expectation. The failure was reproduced once; the fix removed the stale literal and the exact command then passed.
- `pnpm verify`, `pnpm build`, `pnpm e2e`, and unsigned packaging passed before the test-tool-only fix. The app code was unchanged by that fix, so those results remain valid; `pnpm verify` was rerun after the fix and passed.
- No updater artifacts were produced by the unsigned packaging config.
