# Phase 2 Verification — Pre-Release Gate, Coverage, Packaging, and Compatibility

- Track: `20261209-release-170` — Ship v1.7.0 "Signed Content Packs and Mihrab" release
- Phase: 2 — Pre-Release Gate and Packaging
- Date: 2026-12-09
- Branch: `t3/6c770d31`
- Phase base commit: `5ff3d4e1d17412faa1303d04d4736e1215ca856c` (track base, `main`)
- Head commit: `401a7f3536ac1fecf96423a282ef8f307b7ff733` (Phase 1 verified; all six versions `1.7.0`)
- Coverage diff base: `5ff3d4e1d17412faa1303d04d4736e1215ca856c`
- Result: **verified** (all gates pass; documented environment workaround for `native:compat` default data, as in the 1.6.1 track)

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Static + unit (FR-4, AC-3) | `pnpm verify` | 0 | Version check: all six values `1.7.0` (`package`, `tauri`, `app`, `core`, `lock` ×2, `ok: true`); Biome 231 files clean; `tsc --noEmit` clean; Vitest 54 files / 614 tests passed; script unit tests: pack-content 7, audit 29, diff-coverage 21, native-smoke 79, schema-compat 13 (149 total) all passed; `cargo fmt --all --check` and `cargo clippy --workspace --all-targets --all-features -- -D warnings` clean; `cargo test --workspace`: 194 rafiq_lib + 0 main + 6 storage integration + 299 rafiq_core = 499 tests passed, 0 failed. |
| Audit (FR-4, AC-3, NFR-1) | `pnpm audit:ci` | 0 | Cargo audit: 0 vulnerabilities (critical 0, high 0, medium 0, low 0, none 0, unknown 0); pnpm audit: 0 vulnerabilities of any severity. Zero high/critical/unknown advisories. |
| Build (AC-3) | `pnpm build` | 0 | `tsc && vite build`: 2462 modules transformed, built in 14.54s; only the non-blocking >500 kB chunk advisory. |
| E2E (AC-3) | `pnpm e2e` | 0 | Playwright `76 passed (3.7m)`, chromium, 1 worker — 0 failed. |
| Accessibility (AC-3) | `pnpm test:a11y` | 0 | Playwright a11y project `21 passed (2.6m)`; axe scans in both `en` and `id`, zero violations of any impact. |
| Frontend coverage (FR-4, NFR-5) | `pnpm test:coverage` | 0 | Vitest 54 files / 614 tests passed; V8 summary: statements 80.19%, branches 75.71%, functions 73.86%, lines 82.7%; wrote `coverage/frontend/lcov.info`. Regenerated because the prior report was missing/stale vs HEAD. |
| Rust coverage (FR-4, NFR-5) | `cargo llvm-cov --workspace --all-features --cobertura --output-path coverage/cobertura.xml` | 0 | 499 workspace tests passed (194 + 0 + 6 + 299); report saved to `coverage/cobertura.xml`. Regenerated (missing/stale vs HEAD). |
| Changed-line coverage (FR-4, NFR-5) | `pnpm coverage:diff --base 5ff3d4e1d17412faa1303d04d4736e1215ca856c` | 0 | `Changed-line coverage: PASS - no coverage-relevant changes (threshold 80%)`. This track's diff is versions/changelog/docs only. |
| Packaging (FR-4, AC-3) | `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | Built `rafiq.exe` v1.7.0 release and 2 unsigned bundles: `src-tauri/target/release/bundle/msi/Rafiq_1.7.0_x64_en-US.msi` (11.51 MiB) and `src-tauri/target/release/bundle/nsis/Rafiq_1.7.0_x64-setup.exe` (9.34 MiB). |
| Native smoke (FR-4, AC-3) | `pnpm native:smoke` | 0 | No stale installed `rafiq.exe` was running. Seeded v2 DB migrated to v4 (`Direct DB read: v4, 2 prayer_log rows`); Today IPC rendered all six prayer times (`Rafiq v1.7.0`; Fajr 03:57, Sunrise 05:51, Dhuhr 13:13, Asr 17:06, Maghrib 20:34, Isha 22:20) for location-local date 2026-12-09; `log_prayer` persisted; `add_quran_bookmark` persisted surah 2 ayah 255; restart read-back found both; export → wipe → restore reproduced all seven tables with matching counts (`meta 1, settings 4, prayer_log 2, recitation 0, quran_bookmarks 1, quran_surah_notes 0, quran_progress 0`); all assertions passed. Artifacts: `.conductor/evidence/native-smoke-2026-12-09T00-32-18-608Z/`. |
| Schema compatibility — default data (FR-4, AC-3) | `pnpm native:compat` | 1 | Probe run against the machine's default app-data, which is already schema v4: `before schema version is 4, expected 3`, no pre-migration v3→v4 snapshot. Known environment condition, not a product failure; no user data altered (the script copies to a temp dir). See Deviations 1. |
| Schema compatibility — isolated v3 fixture (FR-4, AC-3) | `pnpm native:compat -- --source=$env:TEMP\compat-v3-fixture-170\com.rafiqcompanion.app` | 0 | `ok: true`, `failures: []`: before v3 (`meta, prayer_log, recitation, settings`; 2 prayers, 5 settings) → after v4 (7 tables, 2 prayers, 5 settings, all three Quran tables with 0 rows); snapshot `rafiq-20261209T003553Z-pre-migration-v3-to-v4.db` at schema 3; `binaryVersion: "1.7.0"`; startup `childAlive: true`, `webview2Seen: true`. JSON saved at `.conductor/evidence/phase-2-schema-compat.json`. See Deviation 2 for fixture construction. |
| Command contract (AC-3) | `cargo test --workspace registration_list_matches_the_command_contract` | 0 | 1 passed, 0 failed (193 filtered in rafiq_lib; 0 + 6 + 299 filtered in the other targets); `src-tauri/src/commands.rs:167` declares `const EXPECTED_COMMANDS: [&str; 56]`, and the test asserts the `tauri::generate_handler![...]` registration list matches it exactly. |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-4 / AC-3 | Full local pre-release gate exits 0 before tagging | `pnpm verify`, `pnpm audit:ci`, `pnpm build`, `pnpm e2e`, `pnpm test:a11y`, `pnpm tauri build --config scripts/tauri-unsigned.json`, `pnpm native:smoke`, and the isolated-fixture `pnpm native:compat` all exited 0 (commands table); logs in `.conductor/evidence/` | pass |
| NFR-5 | Changed-line coverage ≥ 80% for TypeScript and Rust, or zero changed executable lines | `pnpm coverage:diff --base 5ff3d4e...` → `PASS - no coverage-relevant changes (threshold 80%)`; `coverage/frontend/lcov.info` (TS lines 82.7%) and `coverage/cobertura.xml` (Rust) regenerated at HEAD | pass |
| FR-4 / AC-3 (schema + contract) | Schema v4, exactly 56 commands, v2→v4 + restart survival, v3→v4 with legacy rows intact | `crates/rafiq-core/src/storage/db.rs:10` → `SCHEMA_VERSION: i64 = 4`; `src-tauri/src/commands.rs:167` → `[&str; 56]` plus passing contract test; `.conductor/evidence/native-smoke-2026-12-09T00-32-18-608Z/` (all assertions passed); `.conductor/evidence/phase-2-schema-compat.json` (`ok: true`, before 3 → after 4, 2 prayer + 5 settings rows preserved, snapshot at v3, 0 rows in new Quran tables) | pass |
| NFR-1 | No functional changes in this track | HEAD `401a7f3` is the Phase 1 docs/versions commit; no source, schema, IPC, dependency, or signing-config file edited in Phase 2; `git status --porcelain` clean apart from this evidence commit | pass |
| NFR-2 | Verification reproducible from tracked scripts and commands | Every gate run from tracked `pnpm`/`cargo` commands; the v3 fixture is generated by gitignored local helper `.conductor/evidence/compat-v3-fixture-170.mjs` (mirroring `MIGRATION_001`..`003` from `crates/rafiq-core/src/storage/db.rs`) | pass |

## Evidence paths

- `conductor/tracks/20261209-release-170/verification/phase-2.md` (this report; committed).
- `.conductor/evidence/phase-2-verify.log`, `phase-2-audit.log`, `phase-2-build.log`, `phase-2-e2e.log`, `phase-2-a11y.log`, `phase-2-test-coverage.log`, `phase-2-llvm-cov.log`, `phase-2-coverage-diff.log`, `phase-2-command-contract.log`, `phase-2-tauri-build.log`, `phase-2-native-smoke.log`, `phase-2-native-compat-default.log`, `phase-2-native-compat.log`, `phase-2-native-compat-attempt1.log`, `phase-2-native-compat-attempt2.log`, `phase-2-fixture-generation.log`, `phase-2-settings-probe.log` — full synchronous output of every gate (plus the two superseded fixture attempts and the settings-write probe; see Deviation 2).
- `.conductor/evidence/phase-2-schema-compat.json` — passing v3→v4 compatibility result (`ok: true`, `failures: []`).
- `.conductor/evidence/compat-v3-fixture-170.mjs` — generator for the isolated schema-v3 fixture (mirrors `MIGRATION_001`..`003`).
- `.conductor/evidence/probe-settings-write.mjs` — probe that identified the launch-written settings keys by diffing a fixture copy across one app launch.
- `.conductor/evidence/native-smoke-2026-12-09T00-32-18-608Z/` — passing Windows native smoke artifacts: `result.json` (`ok: true`), `native-smoke.log`, `today.png`, `restart-today.png`, `native-smoke-backup.json`, `seed-v2-backup.db`, `app.log`, `app-restart.log`, `app-restore.log`, `tauri-native-smoke.json`.
- `src-tauri/target/release/bundle/msi/Rafiq_1.7.0_x64_en-US.msi` and `src-tauri/target/release/bundle/nsis/Rafiq_1.7.0_x64-setup.exe` — unsigned 1.7.0 installers.
- `coverage/frontend/lcov.info` and `coverage/cobertura.xml` — coverage reports consumed by the diff gate (gitignored, not committed).
- Temp (not committed): `C:\Users\Ansyar\AppData\Local\Temp\compat-v3-fixture-170\com.rafiqcompanion.app\rafiq.db` — isolated v3 fixture; `%APPDATA%\com.rafiqcompanion.app` was left untouched.

## Deviations

1. `pnpm native:compat` against the machine's default data directory exited 1 because `%APPDATA%\com.rafiqcompanion.app\rafiq.db` is already at schema v4 (`before.schemaVersion 4`, expected 3), so no v3→v4 migration or pre-migration snapshot could be observed. This is the same known environment condition documented in the 1.6.1 track, not a product failure: the script copies the source to a temp dir, and no user data under `%APPDATA%\com.rafiqcompanion.app` was modified. An isolated schema-v3 SQLite fixture was created under `$env:TEMP\compat-v3-fixture-170\com.rafiqcompanion.app` (meta at v3, canonical launch-stable settings keys, two legacy `prayer_log` rows, one `recitation` row), and the same command was rerun with `--source` pointing at that fixture. The rerun exited 0 with `ok: true` and `failures: []`; its JSON is saved at `.conductor/evidence/phase-2-schema-compat.json`.
2. Fixture construction took two corrections, both fixture-side only (no application code changed). The first fixture attempt (3 settings: the `seed-v2-db.mjs` canonical keys) failed with `settings row count changed from 3 to 4`; the second (adding `tray_hint_shown`, written by the tray runtime at `src-tauri/src/tray/runtime.rs:139`) failed with `changed from 4 to 5`. A probe launch against a fixture copy (`.conductor/evidence/probe-settings-write.mjs`) diffed the settings keys across one launch and identified the second launch-written key, `updater_last_check_at` (written by the silent startup update check, `src/lib/update.ts` `LAST_CHECK_KEY`). The final fixture carries all five keys a real launched v3 database contains (`onboarding_complete`, `locale`, `prayer_location`, `tray_hint_shown`, `updater_last_check_at`); the third run passed. Failed attempt logs are retained as `phase-2-native-compat-attempt1.log` / `phase-2-native-compat-attempt2.log`.
3. Coverage reports were missing/stale relative to HEAD `401a7f3`, so both were regenerated (`pnpm test:coverage`, `cargo llvm-cov ...`) rather than reused, per the brief's "when in doubt, regenerate".

## Notes

- `pnpm tauri build` and both native gates rebuild the packaged release binary; the MSI and NSIS produced by the unsigned packaging step remain the artifacts under test.
- Build output includes only the standard Vite >500 kB chunk advisory; it is not a gate failure.
- The release diff against track base `5ff3d4e...` contains no coverage-relevant source lines (versions, changelog, docs only), so the diff gate reports the explicit no-relevant-changes PASS path with the 80% threshold still enforced.
- The 56-command contract is asserted inside the Rust workspace test suite, which ran both in `pnpm verify` (499 tests) and as the targeted check above.
- Every gate was run synchronously in the foreground and waited for exit; no application source, dependency, version, or Conductor state file was modified in Phase 2.

## Primary verification

- **Date:** `2026-12-09`
- **Phase commit:** this evidence commit (`docs(conductor): add phase 2 pre-release gate evidence for v1.7.0`)
- **Commands:** `pnpm verify && pnpm audit:ci && pnpm build && pnpm e2e && pnpm test:a11y && pnpm test:coverage && cargo llvm-cov --workspace --all-features --cobertura --output-path coverage/cobertura.xml && pnpm coverage:diff --base 5ff3d4e1d17412faa1303d04d4736e1215ca856c && pnpm tauri build --config scripts/tauri-unsigned.json && pnpm native:smoke && pnpm native:compat -- --source=$env:TEMP\compat-v3-fixture-170\com.rafiqcompanion.app && cargo test --workspace registration_list_matches_the_command_contract`
- **Exit code:** `0` for every gate (default-data `native:compat` probe exit 1 is the documented Deviation 1 environment condition)
- **Result:** `PASS` — all 6 versions at `1.7.0`, Biome clean (231 files), `tsc --noEmit` clean, 54 files / 614 Vitest + 149 script tests + 499 Rust tests passing, 0 Cargo/npm advisories, Vite production build clean (2462 modules), 76 Playwright E2E + 21 `a11y` axe tests passing (`en` + `id`, zero violations), changed-line coverage PASS (80% threshold, no coverage-relevant source changes), unsigned `1.7.0` MSI/NSIS bundles built, Windows `native:smoke` passing (v2→v4 migration, Today IPC, prayer-log & 2:255 bookmark restart survival, full 7-table `export_backup` → wipe → `restore_backup` round-trip), isolated-fixture `native:compat` passing (`ok: true`, `failures: []`, `binaryVersion: "1.7.0"`, v3→v4 with snapshot `rafiq-20261209T003553Z-pre-migration-v3-to-v4.db`, 2 prayers + 5 settings preserved), `SCHEMA_VERSION = 4` (`crates/rafiq-core/src/storage/db.rs:10`), 56 registered commands (`registration_list_matches_the_command_contract` passed).
