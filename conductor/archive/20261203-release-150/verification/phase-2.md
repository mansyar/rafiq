# Phase 2 Verification - Release Gate and Compatibility

- **Track:** `20261203-release-150` - Release 1.5.0 - Quran and Prayer
- **Phase:** 2 - Release Gate and Compatibility
- **Date:** 2026-12-03
- **Branch:** `chore/20261203-release-150`
- **Phase base:** `5219fafcf2782c208f8f4611e746e0a2b2ddef38`
- **Final code head:** `6a138af942c608aa820ae4005366cfc5b5004117`
- **Result:** **verified**

## Exact gate

`pnpm verify && pnpm audit:ci && pnpm build && pnpm e2e && pnpm tauri build --config scripts/tauri-unsigned.json && pnpm native:smoke`

Exit `0` on the final tree (`6a138af`).

| Layer | Command | Result |
| --- | --- | --- |
| versions | `pnpm check:versions` | All six values `1.5.0`, `ok:true` |
| static | `pnpm check:ui` | Biome 179 files, 0 fixes; TypeScript clean |
| unit | `pnpm test` | 43 files / 429 tests passed |
| audit guards | `pnpm test:audit` | 25/25 |
| coverage guards | `pnpm test:diff-coverage` | 21/21 |
| native-smoke guards | `pnpm test:native-smoke` | 23/23 |
| schema guards | `pnpm test:schema-compat` | 13/13 |
| Rust | `cargo fmt`, `cargo clippy -D warnings`, `cargo test --workspace` | clean; 154 app + 0 main + 6 integration + 223 core; 0 doc-tests |
| dependencies | `pnpm audit:ci` | 0 Cargo and 0 npm advisories |
| build | `pnpm build` | 1.5.0 frontend; one adhan asset `adhan-Qb_4ZVRp.mp3` 2,465.16 kB |
| browser | `pnpm e2e` | 58/58 passed across 11 specs |
| desktop package | `pnpm tauri build --config scripts/tauri-unsigned.json` | `Rafiq_1.5.0_x64_en-US.msi` 11.07 MiB; `Rafiq_1.5.0_x64-setup.exe` 8.52 MiB |
| native | `pnpm native:smoke` | All assertions passed on the packaged `rafiq.exe` |

## Native smoke evidence

- Artifact directory: `.conductor/evidence/native-smoke-2026-12-03T13-09-25-771Z`
- Built and launched `Rafiq v1.5.0` with a seeded v2 database.
- Migrated v2 -> v4; Today rendered Fajr 03:59, Sunrise 05:51, Dhuhr 13:11, Asr 17:04, Maghrib 20:29, Isha 22:14.
- Real IPC wrote `log_prayer 2026-12-04 fajr` and `add_quran_bookmark surah 2 ayah 255`.
- Direct SQLite read: schema v4, 2 prayer-log rows.
- Restart read-back found both the prayer log entry and the Quran bookmark.
- Temp app data was deleted after the run.

## Changed-line coverage

| Step | Command | Result |
| --- | --- | --- |
| frontend report | `pnpm test:coverage` | 43 files / 429 tests passed; overall lines 74.46%, lcov written |
| Rust report | `cargo llvm-cov --workspace --all-features --cobertura --output-path coverage/cobertura.xml` | 154 + 0 + 6 + 223 tests passed; Cobertura written |
| gate | `pnpm coverage:diff --base e15b968d5a911c470b4ff602ad7fe8aac538d9ca` | PASS - no coverage-relevant changes (threshold 80%) |

The release changes are version metadata, workflow, changelog, docs, evidence,
and one test timeout. No production source line changed, so the diff gate has no
coverage-relevant lines to score.

## Compatibility

| Check | Evidence | Result |
| --- | --- | --- |
| Schema remains v4 | `crates/rafiq-core/src/storage/db.rs:8` `pub const SCHEMA_VERSION: i64 = 4;`; workspace schema tests green | PASS |
| Command contract remains 46 | `src-tauri/src/commands.rs:150` `const EXPECTED_COMMANDS: [&str; 46]`; contract tests green | PASS |
| v3 -> v4 migration | `pnpm native:compat` on the 1.5.0 binary | PASS |
| Legacy rows preserved | compat output: 4 prayers and 11 settings before and after; Quran tables created empty | PASS |
| schema-v4 restart | native smoke opens the migrated v4 data and reads it back after restart without another migration | PASS |

`pnpm native:compat` output: binary `1.5.0`, schema `3 -> 4`, tables
`meta, prayer_log, recitation, settings` ->
`meta, prayer_log, quran_bookmarks, quran_progress, quran_surah_notes, recitation, settings`,
prayers `4 -> 4`, settings `11 -> 11`, all three Quran tables `0`, startup
WebView2 seen, `ok: true`.

## Acceptance Criteria

| AC | Evidence | Status |
| --- | --- | --- |
| AC-5 | Exact gate exit 0; 429 Vitest, 58 Playwright, Rust 154 + 6 + 223, 0 advisories; unsigned MSI/NSIS built; native smoke passed on the packaged 1.5.0 app. | PASS |
| AC-6 | lcov 74.46% lines and Cobertura 383 tests; diff gate PASS with no coverage-relevant changes. | PASS |
| AC-11 | v3 -> v4 compat preserved 4 prayers and 11 settings; native smoke migrated v2 -> v4, read data directly, and survived restart; schema stays 4 and contract stays 46. | PASS |

## Deviations

- `src/pages/log.test.tsx` raises one render-heavy test's timeout from the
  5 s default to 15 s. Under V8 coverage instrumentation on this machine the
  test repeatedly reached 5.3-6.3 s and timed out with no assertion failure;
  focused runs passed 10/10 and the 15 s timeout leaves every assertion
  unchanged. Without it `pnpm test:coverage` could not produce the lcov report.
- The first two exact gate attempts failed on different 5 s timeouts
  (`quran-asset.test.ts` and `log.test.tsx`) during a cold run with 229-235 s
  setup. Focused runs passed; the final exact gate passed on `6a138af`.

## Manual exceptions

OS-native notifications and audible adhan playback remain the workflow's
documented manual checks; the tray and code-signing are also manual. The native
smoke covers packaged startup, UI, real IPC, schema, and restart read-back.
