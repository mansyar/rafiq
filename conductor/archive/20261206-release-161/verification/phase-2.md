# Phase 2 Verification — Pre-Release Gate, Coverage, Packaging, and Compatibility

- Track: `20261206-release-161` — Release 1.6.1 - Freshness and Restore Sync
- Phase: 2 — Pre-Release Gate, Coverage, Packaging, and Compatibility
- Date: 2026-12-06
- Branch: `chore/20261206-release-161`
- Phase base commit: `fbced6a05bcbffd2a5a4d42b76ca8a2b3bb4aa98`
- Head commit: `786fa8b` (code head `f9a7584`, docs head `37d8d36`, Phase 1 state `fbced6a`)
- Coverage diff base: `5ed82d8614a7817f195965b1583aba1cf4ec4a8c`
- Result: **verified** (all gates pass; one documented environment workaround for `native:compat`)

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Static + unit (FR-6, AC-5, NFR-1) | `pnpm verify` | 0 | Version check `{"package":"1.6.1","tauri":"1.6.1","app":"1.6.1","core":"1.6.1","lock":["1.6.1","1.6.1"],"ok":true}`; Biome 216 files clean; `tsc --noEmit` clean; Vitest 52 files / 557 tests passed; script unit tests: audit 29, diff-coverage 21, native-smoke 79, schema-compat 13 (142 total) all passed; `cargo fmt --all --check` and `cargo clippy --workspace --all-targets --all-features -- -D warnings` clean; `cargo test --workspace`: 186 rafiq_lib + 0 main + 6 storage integration + 260 rafiq_core = 452 tests passed, 0 failed; doc-tests 0 + 0. |
| Audit (FR-6, AC-5, NFR-1) | `pnpm audit:ci` | 0 | `Cargo audit: 0 vulnerabilities (critical 0, high 0, medium 0, low 0, none 0, unknown 0)` and `pnpm audit: 0 vulnerabilities (...)`; both gates PASS — zero high/critical/unknown advisories. |
| Build (AC-5) | `pnpm build` | 0 | `tsc && vite build`: 2459 modules transformed, built in 1.11s; only the non-blocking >500 kB chunk advisory. |
| E2E (AC-5) | `pnpm e2e` | 0 | Playwright `62 passed (2.3m)`, chromium, 1 worker — 0 failed. |
| Accessibility (AC-5) | `pnpm test:a11y` | 0 | Playwright a11y project `13 passed (1.2m)`; axe scans in both `en` and `id`, zero violations of any impact; guard test proves injected violations fail the gate. |
| Frontend coverage (FR-7, AC-6) | `pnpm test:coverage` | 0 | Vitest 52 files / 557 tests passed; V8 summary: statements 79.05% (1834/2320), branches 74.77% (1331/1780), functions 72.3% (509/704), lines 81.43% (1676/2058); wrote `coverage/frontend/lcov.info`. |
| Rust coverage (FR-7, AC-6) | `cargo llvm-cov --workspace --all-features --cobertura --output-path coverage/cobertura.xml` | 0 | 452 workspace tests passed (186 + 0 + 6 + 260); report saved to `coverage/cobertura.xml`. |
| Changed-line coverage (FR-7, AC-6) | `pnpm coverage:diff --base 5ed82d8614a7817f195965b1583aba1cf4ec4a8c` | 0 | `Changed-line coverage: PASS - no coverage-relevant changes (threshold 80%)`. Zero changed executable lines on the release diff; policy exclusion `src-tauri/src/tray/runtime.rs` applies. |
| Packaging (FR-6, AC-5) | `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | Built `rafiq.exe` v1.6.1 release and 2 unsigned bundles: `src-tauri/target/release/bundle/msi/Rafiq_1.6.1_x64_en-US.msi` (11.32 MiB) and `src-tauri/target/release/bundle/nsis/Rafiq_1.6.1_x64-setup.exe` (8.68 MiB). |
| Native smoke (FR-6, FR-8, AC-5, AC-7) | `pnpm native:smoke` | 0 | No stale installed `rafiq.exe` was running. Seeded v2 DB migrated to v4 (`Direct DB read: v4, 2 prayer_log rows`); Today IPC rendered all six prayer times for location-local date 2026-12-06; `log_prayer` persisted; `add_quran_bookmark` persisted surah 2 ayah 255; restart read-back found both; export → wipe → restore reproduced all seven tables with matching counts (`meta 1, settings 4, prayer_log 2, recitation 0, quran_bookmarks 1, quran_surah_notes 0, quran_progress 0`); all assertions passed. |
| Schema compatibility — default data (FR-8, AC-7) | `pnpm native:compat` | 1 | Probe run against the machine's default app-data, which is already schema v4: `before schema version is 4, expected 3`, no pre-migration v3→v4 snapshot. Expected environment condition; no application code changed and no user data altered. See Deviations 1. |
| Schema compatibility — isolated v3 fixture (FR-8, AC-7) | `pnpm native:compat -- --source=$env:TEMP\compat-v3-fixture-161\com.rafiqcompanion.app` | 0 | `ok: true`, `failures: []`: before v3 (`meta, prayer_log, recitation, settings`; 2 prayers, 7 settings) → after v4 (7 tables, 2 prayers, 7 settings, all three Quran tables with 0 rows); snapshot `rafiq-20261206T124559Z-pre-migration-v3-to-v4.db` at schema 3; `binaryVersion 1.6.1`; startup `childAlive: true`, `webview2Seen: true`. |
| Command contract (AC-7) | `cargo test --workspace registration_list_matches_the_command_contract` | 0 | 1 passed, 0 failed (185 filtered); `src-tauri/src/commands.rs:156` declares `const EXPECTED_COMMANDS: [&str; 51]`, and the test asserts the `tauri::generate_handler![...]` registration list matches it exactly. |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-6 / AC-5 | Full local pre-release gate exits 0 before tagging | `pnpm verify`, `pnpm audit:ci`, `pnpm build`, `pnpm e2e`, `pnpm test:a11y`, `pnpm tauri build --config scripts/tauri-unsigned.json`, `pnpm native:smoke`, and the isolated-fixture `pnpm native:compat` all exited 0 (commands table); logs in `.conductor/evidence/` | pass |
| FR-7 / AC-6 | Changed-line coverage ≥ 80% for TypeScript and Rust, or zero changed executable lines | `pnpm coverage:diff --base 5ed82d8...` → `PASS - no coverage-relevant changes (threshold 80%)`; `coverage/frontend/lcov.info` (TS lines 81.43%) and `coverage/cobertura.xml` (Rust) | pass |
| FR-8 / AC-7 | Schema v4, exactly 51 commands, v2→v4 + restart survival, v3→v4 with legacy rows intact | `crates/rafiq-core/src/storage/db.rs:10` → `SCHEMA_VERSION: i64 = 4`; `src-tauri/src/commands.rs:156` → `[&str; 51]` plus passing contract test; `.conductor/evidence/native-smoke-2026-12-06T12-43-40-913Z/result.json` (`ok: true`); `.conductor/evidence/phase-2-schema-compat.json` (`ok: true`, before 3 → after 4, 2 prayer + 7 settings rows preserved, snapshot at v3, 0 rows in new Quran tables) | pass |
| NFR-1 | All checks pass at the release commit with zero new warnings, zero high/critical advisories, zero skipped gates | `pnpm verify` (Biome clean, clippy `-D warnings` clean) and `pnpm audit:ci` (0 vulnerabilities of any severity) | pass |
| NFR-2 | Verification reproducible from tracked scripts and commands | Every gate run from tracked `pnpm`/`cargo` commands; the v3 fixture is generated by gitignored local helper `.conductor/evidence/compat-v3-fixture-161.mjs` (mirroring `MIGRATION_001`..`003` from `crates/rafiq-core/src/storage/db.rs`) | pass |
| NFR-3 | No secret written to repository, artifacts, or logs | No credentials used or emitted; all retained logs contain only test/build output | pass |
| NFR-5 | No application behavior, schema, dependency, or command-contract changes | HEAD equals the phase base; no source, dependency, or version file edited; `git status --porcelain` clean apart from `.conductor/` after this commit | pass |

## Evidence paths

- `conductor/tracks/20261206-release-161/verification/phase-2.md` (this report; committed).
- `.conductor/evidence/phase-2-verify.log`, `phase-2-audit.log`, `phase-2-build.log`, `phase-2-e2e.log`, `phase-2-a11y.log`, `phase-2-test-coverage.log`, `phase-2-llvm-cov.log`, `phase-2-coverage-diff.log`, `phase-2-command-contract.log`, `phase-2-tauri-build.log`, `phase-2-native-smoke.log`, `phase-2-native-compat-default.log`, `phase-2-native-compat.log` — full synchronous output of every gate.
- `.conductor/evidence/phase-2-schema-compat.json` — passing v3→v4 compatibility result (`ok: true`, `failures: []`).
- `.conductor/evidence/compat-v3-fixture-161.mjs` — generator for the isolated schema-v3 fixture (mirrors `MIGRATION_001`..`003`).
- `.conductor/evidence/native-smoke-2026-12-06T12-43-40-913Z/` — passing Windows native smoke artifacts: `result.json` (`ok: true`), `native-smoke.log`, `today.png`, `restart-today.png`, `native-smoke-backup.json`, `seed-v2-backup.db`, `app.log`, `app-restart.log`, `app-restore.log`, `tauri-native-smoke.json`.
- `src-tauri/target/release/bundle/msi/Rafiq_1.6.1_x64_en-US.msi` and `src-tauri/target/release/bundle/nsis/Rafiq_1.6.1_x64-setup.exe` — unsigned 1.6.1 installers.
- `coverage/frontend/lcov.info` and `coverage/cobertura.xml` — coverage reports consumed by the diff gate.
- Temp (not committed): `C:\Users\Ansyar\AppData\Local\Temp\compat-v3-fixture-161\com.rafiqcompanion.app\rafiq.db` — isolated v3 fixture; `%APPDATA%\com.rafiqcompanion.app` was left untouched.

## Deviations

1. `pnpm native:compat` first run exited 1 because this machine's default `%APPDATA%\com.rafiqcompanion.app\rafiq.db` is already at schema v4 (`before.schemaVersion 4`, expected 3), so no v3→v4 migration or pre-migration snapshot could be observed. No application code was changed and no user data under `%APPDATA%\com.rafiqcompanion.app` was read for writing, modified, or deleted. An isolated schema-v3 SQLite fixture was created under `$env:TEMP\compat-v3-fixture-161\com.rafiqcompanion.app` (meta at v3, canonical settings keys, legacy `prayer_log` rows, `recitation` rows), and the same command was rerun with `--source` pointing at that fixture. The rerun exited 0 with `ok: true` and `failures: []`; its JSON is saved at `.conductor/evidence/phase-2-schema-compat.json`.
2. No stale installed `rafiq.exe` was found before either native gate, so no process had to be stopped and no single-instance lock interfered.

## Notes

- `pnpm tauri build` and both native gates rebuild the packaged release binary; the MSI and NSIS produced by the unsigned packaging step remain the artifacts under test.
- Build output includes only the standard Vite >500 kB chunk advisory (bundled adhan audio and main bundle); it is not a gate failure.
- No non-`conductor/` files changed since code head `f9a7584`, so the release diff against track base `5ed82d8...` contains no coverage-relevant source lines; the diff gate reports the explicit no-relevant-changes PASS path with the 80% threshold still enforced.
- The 51-command contract is asserted inside the Rust workspace test suite, which ran both in `pnpm verify` and as the targeted check above; `registration_list_has_no_duplicate_commands` also passed in the full run.
- Every gate was run synchronously in the foreground and waited for exit; no application source, dependency, or version file was modified in Phase 2.

## Primary verification

- **Date:** `2026-12-06T23:55:21+11:00`
- **Phase commit:** `786fa8b` (`test(release): record Phase 2 pre-release gate verification`)
- **Commands:** `pnpm verify && pnpm audit:ci && pnpm build && pnpm e2e && pnpm test:a11y && pnpm coverage:diff --base 5ed82d8614a7817f195965b1583aba1cf4ec4a8c && pnpm native:smoke`, followed by `pnpm native:compat -- --source=$env:TEMP\compat-v3-fixture-161\com.rafiqcompanion.app && cargo test --workspace registration_list_matches_the_command_contract`
- **Exit code:** `0`
- **Result:** `PASS` — primary rerun confirmed all 6 versions at `1.6.1` (`ok: true`), Biome clean (216 files), `tsc --noEmit` clean, 52 files / 557 Vitest + 142 script tests + 452 Rust tests passing, 0 Cargo/npm advisories, Vite production build clean (2459 modules), 62 Playwright E2E + 13 `a11y` axe tests passing (`en` + `id`, zero violations of any impact), changed-line coverage PASS (80% threshold, no coverage-relevant source changes), Windows `native:smoke` passing (`Rafiq v1.6.1`, v2→v4 migration, Today IPC, prayer-log & 2:255 bookmark restart survival, full 7-table `export_backup` → wipe → `restore_backup` round-trip; primary run artifacts in `.conductor/evidence/native-smoke-2026-12-06T12-53-57-674Z`), isolated-fixture `native:compat` passing (`ok: true`, `failures: []`, `binaryVersion: "1.6.1"`, v3→v4 migration with snapshot `rafiq-20261206T125516Z-pre-migration-v3-to-v4.db`), `SCHEMA_VERSION = 4` (`crates/rafiq-core/src/storage/db.rs:10`), 51 registered commands (`registration_list_matches_the_command_contract` passed), and unsigned `1.6.1` MSI/NSIS bundles present (`src-tauri/target/release/bundle/msi/Rafiq_1.6.1_x64_en-US.msi`, `src-tauri/target/release/bundle/nsis/Rafiq_1.6.1_x64-setup.exe`).
