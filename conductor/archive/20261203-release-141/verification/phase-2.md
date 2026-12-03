# Phase 2 Verification — Pre-release Verification

- **Track:** 20261203-release-141 — Release 1.4.1 - Security Baseline
- **Phase:** 2 — Pre-release Verification
- **Date:** 2026-12-03
- **Branch:** `chore/20261203-release-141`
- **Base commit:** `ba047ea0cc791b2516910b37e1b5173c18da5659`
- **Head commit:** `ba047ea0cc791b2516910b37e1b5173c18da5659`
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| gate | `pnpm verify` | 0 | Biome 161 files; tsc clean; 36 Vitest files / 293 tests; audit 25/25; diff-coverage 21/21; native-smoke 18/18; rustfmt/Clippy clean; Rust 303 tests (173 core + 124 app + 6 integration). |
| build | `pnpm build` | 0 | Production bundle built. |
| e2e | `pnpm e2e` | 0 | 46 Playwright tests passed. |
| audit | `pnpm audit:ci` | 0 | Cargo 0 vulnerabilities and npm 0 vulnerabilities (all severity bands zero). |
| packaging | `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | MSI 10,547,200 bytes; NSIS 7,872,610 bytes; no updater signatures or artifacts. |
| native | `pnpm native:smoke` | 0 | Schema 2→3 migration, real IPC, prayer log, restart read-back, zero console/page errors, cleanup true. |

Full gate log: `.conductor/evidence/phase-2-gate.log`.

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-4 | `pnpm verify`, `pnpm build`, `pnpm e2e`, `pnpm audit:ci`, unsigned packaging, and `pnpm native:smoke` all exit 0 before the tag. | Gate summary above; all six segments exit 0. | pass |
| AC-9 | `SCHEMA_VERSION` is 3 and an existing 1.4.0 data directory opens without migration. | `crates/rafiq-core/src/storage/db.rs:8` is `3`; storage files match tag `v1.4.0`; copied real 1.4.0 data opened under the 1.4.1 binary with unchanged schema and rows. | pass |

## Packaged Native Smoke

- Artifact: `.conductor/evidence/native-smoke-2026-12-02T23-17-08-554Z/`
- Seed: schema 2 (`meta`, `prayer_log`, `settings`) with one July prayer row.
- First run: `Rafiq v1.4.1`, Melbourne six prayer rows (`Fajr 04:00`, `Sunrise 05:51`, `Dhuhr 13:11`, `Asr 17:03`, `Maghrib 20:28`, `Isha 22:13`), `db_status.version` 3, real `log_prayer`, two prayer rows.
- Restart: same two rows read back; DB still schema 3 and four tables (`meta`, `prayer_log`, `recitation`, `settings`).
- Console errors 0; page errors 0; process killed; temp data deleted.

## 1.4.0 Data Compatibility

- Installed app used as the source: `%LOCALAPPDATA%\Rafiq\rafiq.exe`, file/product version **1.4.0**.
- Copied `%APPDATA%\com.rafiqcompanion.app` to an isolated temp data directory, then launched the packaged 1.4.1 `rafiq.exe` with `TAURI_E2E_APP_DATA_DIR` pointing at the copy.
- Before and after: schema version **3**, tables `meta`, `prayer_log`, `recitation`, `settings`, **4** prayer rows, **11** settings rows — unchanged.
- UI: sidebar `Rafiq v1.4.1`; all six prayer rows rendered; zero console/page errors.
- Storage source is byte-identical to tag `v1.4.0`: current `crates/rafiq-core/src/storage/db.rs` and `git show v1.4.0:.../db.rs` both hash to `263474dcd8843b7a2100c3d6dd2aac3cf84191ea`; `git diff --stat v1.4.0 -- crates/rafiq-core/src/storage` is empty.
- Compatibility command: `pnpm native:compat`; tracked driver: `scripts/schema-compat.mjs`. It copies the source data, reads schema/tables/row counts before and after launching the 1.4.1 binary, verifies the binary version, and exits 0 only when schema 3, tables, prayer count, settings count, and version are unchanged.
- The original UI observation above came from the same local run; the tracked command re-verifies the data and binary-version portion from a fresh clone (the source directory is machine-local by nature).

## Files Changed

No source changes. Evidence and artifacts only:

- `conductor/tracks/20261203-release-141/verification/phase-2.md`
- `.conductor/evidence/phase-2-gate.log`
- `.conductor/evidence/native-smoke-2026-12-02T23-17-08-554Z/`
- `scripts/schema-compat.mjs` and `pnpm native:compat` (tracked reproducibility follow-up, Phase R1)

## Deviations

None.

## Notes

- The unsigned packaging config intentionally disables updater artifacts; signing happens only in the tagged release workflow.
- `pnpm native:smoke` rebuilt the release executable with its generated WebView2 debugging config, then restored no tracked configuration.
- The installed 1.4.0 data directory contained no recitation cache rows; this does not affect the schema-compatibility proof.
