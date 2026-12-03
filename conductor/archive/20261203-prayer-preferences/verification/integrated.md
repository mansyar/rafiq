# Integrated Verification - 20261203-prayer-preferences

- Date: 2026-12-03
- Branch: `feat/20261203-prayer-preferences`
- Base: `5b53ea958f4be95fbd7ddcc2cde4bfa759f92ec7`
- Docs/evidence head at gate time: `bee6b4178b8c753a567dcbd9984da8651cbe16cd`
- Verdict: **PASS**

## Command table

| # | Command | Result |
|---|---------|--------|
| 1 | `pnpm verify` | PASS - versions `1.4.1`; Biome 178 files; `tsc --noEmit` clean; Vitest 43 files / 427 tests; 25 audit-gate tests; 21 diff-coverage tests; 23 native-smoke harness tests; 13 schema-compat tests; Rust fmt/clippy `-D warnings` clean; Rust 151 lib + 0 main + 6 storage integration + 223 core + 0 doc-tests |
| 2 | `pnpm audit:ci` | PASS - 0 Cargo advisories, 0 npm advisories |
| 3 | `pnpm build` | PASS - built in ~1.1 s; exactly one adhan asset emitted: `dist/assets/adhan-Qb_4ZVRp.mp3`, 2,465.16 kB; only the pre-existing 500 kB chunk-size warning |
| 4 | `pnpm e2e` | PASS - 57/57 Playwright tests across 11 specs, including 4 `prayer-preferences` tests |
| 5 | `pnpm native:smoke` | PASS - packaged `rafiq.exe`: real v2 -> v4 migration, Today rows, real IPC prayer log + Quran bookmark, restart read-back. Artifacts: `.conductor/evidence/native-smoke-2026-12-03T09-53-30-546Z` (`result.json`, `native-smoke.log`, screenshots) |
| 6 | `pnpm test:coverage` + `cargo llvm-cov --workspace --all-features --cobertura --output-path coverage/cobertura.xml` | PASS - Vitest 427/427; Rust 151 + 0 + 6 + 223 tests |
| 7 | `pnpm coverage:diff --base 5b53ea958f4be95fbd7ddcc2cde4bfa759f92ec7` | PASS - TypeScript 117/124 (94.4%), Rust 336/367 (91.6%), threshold 80% |

## Acceptance criteria

| AC | Status | Evidence |
|----|--------|----------|
| AC-1 | PASS | `src-tauri/src/scheduler/mod.rs`: `reminder_skips_a_disabled_prayer_but_display_keeps_it`, `fire_guard_blocks_a_disabled_prayer_and_allows_an_enabled_one`; `src/pages/today.test.tsx` keeps the row/time and adds only the BellOff accessible label |
| AC-2 | PASS | `global_masters_do_not_change_the_prompt_or_display_target`; `src/components/adhan-player.test.tsx` (notification off + adhan on plays; both off silent); E2E `e2e/adhan.spec.ts` |
| AC-3 | PASS | `crates/rafiq-core/src/prayer/preferences.rs` clamp tests; `src/components/adhan-player.test.tsx` volumes 0/55/100; `e2e/prayer-preferences.spec.ts` persists volume 0; Rust gates notifications independently of volume |
| AC-4 | PASS | `crates/rafiq-core/src/city/mod.rs` valid/invalid/empty/DST override tests; `commands/location.rs`; `scheduler::notification_body_uses_timezone_override`; `log_prayer_uses_timezone_override_for_lookback_and_stored_date`; `tray_texts_renders_the_overridden_zone_wall_clock`; Settings/Today UI tests |
| AC-5 | PASS | `prayer::tests::polar_fixture_returns_six_times_and_rules_diverge`; `prayer::tests::default_rule_wrapper_matches_explicit_middle_of_the_night`; `commands::prayer::tests::default_rule_command_output_matches_pre_track_calculation_byte_for_byte`; `scheduler_calculations_use_the_persisted_high_latitude_rule` |
| AC-6 | PASS | `src/assets/audio/adhan.mp3` SHA-256 `8A81E8761C15836A52853869980374B9671A05FFC352914B5BB60F0FC52D08C5`, 2,465,167 bytes; old hash `A6E7371D...BAA1A` absent from both attribution files and repository; `ATTRIBUTION.md` + `src/assets/audio/ATTRIBUTION.md` record Adam-synagda, Wikimedia Commons, CC0 1.0; build emits one hashed asset |
| AC-7 | PASS | `src/pages/settings.test.tsx` (keyboard range commit, labels, `aria-pressed`, alert errors, preview play/pause/unmount); `src/lib/locale.test.ts` EN/ID parity; Settings card structure |
| AC-8 | PASS | `crates/rafiq-core/src/prayer/preferences.rs` missing/corrupt/partial/future-version/invalid-sibling tests; `storage::prayer_preferences` round-trip; E2E reload persistence |
| AC-9 | PASS | `commands::contract_tests::registration_list_matches_the_command_contract` (exactly 46); `SCHEMA_VERSION` 4 tests; `storage::prayer_preferences::v4_database_accepts_the_row_without_migration`; v4 migration tests unchanged |
| AC-10 | PASS | `scheduler::all_prayers_off_yield_no_reminder_and_re_enabling_resumes`; display/tray remain unfiltered |
| AC-11 | PASS | Commands 1-5 above; real OS notification delivery and audible adhan remain the documented manual check below |

## Manual exception

Per the spec and `conductor/workflow.md`, real OS notification delivery and
audible adhan output cannot be asserted by the automated suite. The E2E suite
uses the browser mock and the native smoke does not exercise audio hardware.
Manual verification of one scheduled notification and one adhan playback with
volume 55 remains required before release. Tray behavior is covered by pure
Rust tests and the packaged native smoke; the tray runtime boundary remains the
documented policy exclusion.

## Scope and cleanliness

- Worktree clean at gate time; no generated coverage or native-smoke artifacts
  staged.
- Exactly one bundled adhan asset remains under `src/assets/audio/`.
- No schema migration; schema stays v4.
- No version bump; app remains 1.4.1.
- No network, release, backup, or note-search work included.
