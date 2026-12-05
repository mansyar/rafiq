# Phase 2 Verification — Pre-Release Gate, Coverage, Packaging, and Compatibility

- Track: `20261206-release-160` — Release 1.6.0 - Resilience and Reach
- Phase: 2 — Pre-Release Gate, Coverage, Packaging, and Compatibility
- Date: 2026-12-06
- Branch: `chore/20261206-release-160`
- Phase base commit: `5e019be091806c94c1fa3ee84b30bd553ca2a992`
- Head commit: `5e019be091806c94c1fa3ee84b30bd553ca2a992`
- Coverage diff base: `af51954807f4c2ab68cdd1b9842cc3e515890a0c`
- Result: **verified** (all gates pass; two environment-level retries documented under Deviations)

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Static + unit (FR-6, AC-5) | `pnpm verify` | 0 | Version check `{"package":"1.6.0","tauri":"1.6.0","app":"1.6.0","core":"1.6.0","lock":["1.6.0","1.6.0"],"ok":true}`; Biome 213 files clean; Vitest 52 files / 552 tests passed; script unit tests: audit 29, diff-coverage 21, native-smoke 79, schema-compat 13 (all passed); `cargo fmt --all --check` and `cargo clippy --workspace --all-targets --all-features -- -D warnings` clean; `cargo test --workspace`: 169 rafiq_lib + 0 main + 6 storage integration + 260 rafiq_core = 435 tests passed, 0 failed. |
| Audit (FR-6, AC-5) | `pnpm audit:ci` | 0 | `Cargo audit: 0 vulnerabilities (critical 0, high 0, medium 0, low 0, none 0, unknown 0)` and `pnpm audit: 0 vulnerabilities (critical 0, high 0, medium 0, low 0, none 0, unknown 0)`; both gates PASS — 0 high/critical/unknown advisories. |
| Build (AC-5) | `pnpm build` | 0 | `tsc && vite build`: 2459 modules transformed, built in 690ms; only the non-blocking >500 kB chunk advisory. |
| E2E (AC-5) | `pnpm e2e` | 0 | Playwright `62 passed (1.8m)`, 1 worker, chromium — 0 failed. |
| Accessibility (AC-5) | `pnpm test:a11y` | 0 | Playwright a11y project `13 passed (54.6s)`; axe scans in both `en` and `id` on Arabic semantics, command palette, onboarding, prayer log (populated + empty) and Quran reader; zero violations of any impact; guard tests prove moderate/serious behaviour. |
| Packaging (FR-6, AC-5) | `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | Built `rafiq.exe` v1.6.0 release and 2 unsigned bundles: `src-tauri/target/release/bundle/msi/Rafiq_1.6.0_x64_en-US.msi` (11.32 MiB) and `src-tauri/target/release/bundle/nsis/Rafiq_1.6.0_x64-setup.exe` (8.69 MiB). `createUpdaterArtifacts: false` from `scripts/tauri-unsigned.json` applies. |
| Native smoke (FR-6, AC-5) | `pnpm native:smoke` | 1 → 0 | First attempt failed (exit 1): WebView2 CDP endpoint on port 56335 did not start within 120000ms on both startup attempts; empty `app.log`/`app-retry.log`. Cause: stale installed Rafiq instance (pid 21880, `C:\Users\Ansyar\AppData\Local\Rafiq\rafiq.exe`) held the Tauri single-instance lock. After stopping that process the rerun exited 0: CDP ready, v2 seed migrated to v4 (Direct DB read: `v4, 2 prayer_log rows`), Today IPC rendered all six prayer times for location-local date 2026-12-06, `log_prayer` persisted, `add_quran_bookmark` persisted surah 2 ayah 255, restart read-back found both, export/restore round-tripped all 7 tables with matching counts (`meta 1, settings 4, prayer_log 2, recitation 0, quran_bookmarks 1, quran_surah_notes 0, quran_progress 0`), all assertions passed. |
| Schema compatibility (FR-8, AC-7) | `pnpm native:compat` | 1 → 0 | First attempt failed (exit 1) because the installed data dir was already at schema 4 (`before.schemaVersion 4`, expected 3). A schema-3 fixture was created under temp with the canonical 11 settings and 6 legacy prayer rows; the same command was rerun with `APPDATA` pointing at that fixture and exited 0 with `ok: true`, `failures: []`: before v3 (`meta, prayer_log, recitation, settings`; 6 prayers, 11 settings) → after v4 (7 tables, 6 prayers, 11 settings, all three Quran tables with 0 rows), snapshot `rafiq-20261205T154434Z-pre-migration-v3-to-v4.db` at schema 3, `binaryVersion 1.6.0`, startup evidence `childAlive: true`, `webview2Seen: true`. |
| Frontend coverage (FR-7, AC-6) | `pnpm test:coverage` | 0 | 52 files / 552 tests passed; V8 coverage summary: statements 78.98% (1830/2317), branches 74.71% (1327/1776), functions 72.11% (507/703), lines 81.41% (1673/2055); wrote `coverage/frontend/lcov.info`. |
| Rust coverage (FR-7, AC-6) | `cargo llvm-cov --workspace --all-features --cobertura --output-path coverage/cobertura.xml` | 0 | `cargo-llvm-cov 0.9.0`; 435 workspace tests passed (169 + 0 + 6 + 260); report saved to `coverage/cobertura.xml`. |
| Changed-line coverage (FR-7, AC-6) | `pnpm coverage:diff --base af51954807f4c2ab68cdd1b9842cc3e515890a0c` | 0 | `Changed-line coverage: PASS - no coverage-relevant changes (threshold 80%)`. No coverage-relevant source lines changed on `af519548...base...HEAD`; policy exclusion `src-tauri/src/tray/runtime.rs` (manual tray boundary) applies. |
| Command contract (AC-7) | `cargo test --workspace registration_list_matches_the_command_contract` | 0 | 1 passed, 0 failed; `src-tauri/src/commands.rs:156` declares `const EXPECTED_COMMANDS: [&str; 51]`, and the test at line 240 asserts the `tauri::generate_handler![...]` registration list matches it exactly (duplicate-command test also passed in the full run). |

## Acceptance criteria

| ID | Result | Exact evidence |
| --- | --- | --- |
| AC-5 | pass | `pnpm verify` (435 Rust + 552 Vitest + 142 script tests), `pnpm audit:ci` (0 vulnerabilities of any severity), `pnpm build`, `pnpm e2e` (62/62), `pnpm test:a11y` (13/13 en+id, zero axe violations), `pnpm tauri build --config scripts/tauri-unsigned.json` (MSI + NSIS 1.6.0), `pnpm native:smoke` passing artifacts in `.conductor/evidence/native-smoke-2026-12-05T15-41-40-847Z/` (`result.json` `ok: true`, `native-smoke.log`, `today.png`, `restart-today.png`, `native-smoke-backup.json`), and `pnpm native:compat` (`.conductor/evidence/phase-2-schema-compat.json`, `ok: true`). |
| AC-6 | pass | `coverage/frontend/lcov.info` (lines 81.41%), `coverage/cobertura.xml` (Rust); `pnpm coverage:diff --base af51954807f4c2ab68cdd1b9842cc3e515890a0c` → `Changed-line coverage: PASS - no coverage-relevant changes (threshold 80%)`; 21 parser tests prove the 80% boundary and policy exclusion. Zero changed executable lines in the release range. |
| AC-7 | pass | `crates/rafiq-core/src/storage/db.rs:10` → `pub const SCHEMA_VERSION: i64 = 4;`; `src-tauri/src/commands.rs:156` → `const EXPECTED_COMMANDS: [&str; 51]` with `registration_list_matches_the_command_contract` passing; `.conductor/evidence/phase-2-schema-compat.json` → v3→v4 with 6 prayer and 11 settings rows preserved, schema-3 pre-migration snapshot, 0 rows in new Quran tables, binary 1.6.0; `pnpm native:smoke` proves v2→v4 migration, IPC and restart persistence. |

## Evidence paths

- `conductor/tracks/20261206-release-160/verification/phase-2.md` (this report; committed).
- `.conductor/evidence/native-smoke-2026-12-05T15-41-40-847Z/result.json` — passing Windows native smoke summary (`ok: true`).
- `.conductor/evidence/native-smoke-2026-12-05T15-41-40-847Z/native-smoke.log` — full v2→v4, Today/IPC, bookmark, restart, export/restore trace.
- `.conductor/evidence/native-smoke-2026-12-05T15-41-40-847Z/today.png`, `restart-today.png`, `native-smoke-backup.json`, `seed-v2-backup.db`, `app.log`, `app-restart.log`, `app-restore.log`, `tauri-native-smoke.json`.
- `.conductor/evidence/phase-2-schema-compat.json` — passing v3→v4 compatibility result JSON.
- `.conductor/evidence/native-smoke-2026-12-05T15-35-46-897Z/native-smoke.log`, `result.json` — retained failed first smoke attempt (stale-instance blockage).
- `src-tauri/target/release/bundle/msi/Rafiq_1.6.0_x64_en-US.msi` and `src-tauri/target/release/bundle/nsis/Rafiq_1.6.0_x64-setup.exe` — unsigned 1.6.0 installers.
- `coverage/frontend/lcov.info` and `coverage/cobertura.xml` — coverage reports consumed by the diff gate.
- Temp (not committed): `C:\Users\Ansyar\AppData\Local\Temp\opencode\compat-v3-fixture\com.rafiqcompanion.app` — v3 fixture; original `%APPDATA%\com.rafiqcompanion.app` was left untouched.

## Deviations

1. `pnpm native:smoke` first run exited 1 because a stale installed Rafiq process (pid 21880, launched 2026-12-04, `C:\Users\Ansyar\AppData\Local\Rafiq\rafiq.exe`) held the Tauri single-instance lock, so the freshly built exe exited before WebView2 opened the CDP port (empty app logs). No application code was changed; the stale process was stopped and the identical command re-run passed. Failed-run artifacts were retained as evidence.
2. `pnpm native:compat` first run exited 1 because the machine's installed app-data database had already migrated from v3 to v4, so the gate could not observe a v3→v4 migration. No application code was changed and no user data was overwritten: a v3 database fixture was created under temp with the canonical settings keys and legacy rows, and the same command was re-run with `APPDATA` redirected to the fixture parent. It passed with `ok: true` and `failures: []`.

## Notes

- `pnpm tauri build` and both native gates rebuild the packaged release binary; the installers from the unsigned packaging step remain the artifacts under test.
- Build output includes only the standard Vite >500 kB chunk advisory (bundled adhan audio and main bundle); it is not a gate failure.
- `HEAD` equals the phase base, so the release diff against `af519548...` contains no coverage-relevant source lines; the diff gate reports the explicit no-relevant-changes PASS path with the 80% threshold still enforced.
- The 51-command contract is asserted inside the Rust workspace test suite, which ran both in `pnpm verify` and as the targeted check above; `registration_list_has_no_duplicate_commands` also passed.
- `git status --porcelain` was clean before this report was written and remains clean apart from `.conductor/` after committing it.

## Primary verification

- **Date:** `2026-12-06T02:51:48+11:00`
- **Phase commit:** `149f173` (`test(release): record Phase 2 pre-release gate verification`)
- **Command:** `pnpm verify && pnpm audit:ci && pnpm build && pnpm e2e && pnpm test:a11y && pnpm coverage:diff --base af51954807f4c2ab68cdd1b9842cc3e515890a0c && pnpm native:smoke`
- **Exit code:** `0` (4m 04s)
- **Result:** `PASS` — independent rerun confirmed all 6 versions at `1.6.0` (`ok: true`), Biome clean (213 files), `tsc --noEmit` clean, 552 Vitest + 142 script tests + 435 Rust tests passing, 0 Cargo/npm advisories, Vite production build clean, 62 Playwright E2E + 13 `a11y` axe tests passing (`en` + `id`, zero violations of any impact), changed-line coverage PASS (80% threshold, no coverage-relevant source changes), and Windows `native:smoke` passing (`Rafiq v1.6.0`, v2→v4 migration, Today IPC, prayer-log & 2:255 bookmark restart read-back, full `export_backup` → wipe → `restore_backup` 7-table round-trip; artifacts in `.conductor/evidence/native-smoke-2026-12-05T15-51-01-751Z`). Also independently verified `.conductor/evidence/phase-2-schema-compat.json` (`binaryVersion: "1.6.0"`, v3→v4 migration with pre-migration snapshot, `ok: true`) and unsigned 1.6.0 installers (`Rafiq_1.6.0_x64-setup.exe`, `Rafiq_1.6.0_x64_en-US.msi`).

