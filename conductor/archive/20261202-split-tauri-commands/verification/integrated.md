# Integrated Verification — Split Tauri Commands by Domain

- **Track:** `20261202-split-tauri-commands`
- **Type:** refactor · **Priority:** high
- **Branch:** `refactor/20261202-split-tauri-commands`
- **Base:** `2a8eb945e199bf6fd20794aa30b6e44a55b52743` (`main`)
- **Verified code HEAD:** `6371985` (`docs(product): record the completed command split`)
- **State/evidence HEAD:** `c8ffbca` (`conductor(plan): Mark phase 'Extract Stateful Families and Finalize' as complete`)
- **Date:** 2026-12-02
- **Result:** PASS — all configured layers, 8-phase parity, unsigned packaging, and packaged WebView2 smoke passed.

## Commands

Run from `c8ffbca` (only evidence/state docs follow `6371985`):

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| gate | `pnpm verify` | 0 | Versions 1.3.0; Biome 154 files with only the pre-existing `e2e/recitation.spec.ts:285` warning; tsc clean; Vitest 36 files / 293 tests; workspace rustfmt + Clippy `-D warnings` clean; `cargo test --workspace` 303 passed. |
| build | `pnpm build` | 0 | 2042 modules transformed; production bundle emitted. |
| e2e | `pnpm e2e` | 0 | 46 Playwright tests passed. |
| coverage | `pnpm exec vitest run --coverage` | 0 | 77.52% statements, 73.17% branches, 70.60% functions, 78.70% lines (includes `e2e/helpers` and `scripts/generate-quran.mjs`, which are outside production app code). |
| package | `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | MSI and NSIS built; no signatures or updater artifacts. |
| whitespace | `git diff --check` | 0 | Clean. |
| summary | `SUMMARY verify=0 build=0 e2e=0 coverage=0 tauri=0 diff=0 HEAD=c8ffbca` | 0 | Log: `.conductor/evidence/integrated.log`. |

Test totals: **303 Rust** = 173 `rafiq-core` + 124 app unit + 6 integration; **293 Vitest**; **46 Playwright**. The pre-track baseline was 300 Rust (173 + 121 + 6), 293 Vitest, and 46 Playwright. Phase 1 added two contract tests (302), and Phase 3 added the permanent module-size test (303). No baseline test was deleted, skipped, or weakened.

## Command contract

`src-tauri/src/commands.rs` owns the single `generate_handler!` list inside `commands::register()`. `lib.rs` contains no command list and passes its unchanged plugin/setup/scheduler/tray builder to `register()`.

The two permanent contract tests parse the production list and assert exactly 34 unique names in the frozen order: settings 1–3, prayer 4, location 5–9, prayer 10–12, quran 13–18, log 19–23, hijri 24–28, recitation 29–33, tray 34. Argument names, signatures, return types, and bodies moved unchanged.

## Module budget

| File | Production lines |
| --- | ---: |
| `src-tauri/src/commands.rs` | 81 |
| `commands/settings.rs` | 92 |
| `commands/location.rs` | 178 |
| `commands/prayer.rs` | 146 |
| `commands/quran.rs` | 127 |
| `commands/hijri.rs` | 99 |
| `commands/log.rs` | 239 |
| `commands/recitation.rs` | 202 |
| `commands/tray.rs` | 10 |
| **Total** | **1,174** |

Counts are lines before the first `#[cfg(test)]` marker, excluding the blank separator, as enforced by `commands::size_tests::command_modules_stay_within_the_production_line_budget`. Every file is ≤ 400; the largest is `log.rs` at 239.

## Packaged WebView2 smoke

Built unsigned executable launched with
`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222`, then driven
over Playwright CDP. Log `.conductor/evidence/integrated-smoke.log`, screenshot
`.conductor/evidence/integrated-packaged.png`.

```json
{
  "url": "http://tauri.localhost/quran/1",
  "title": "Rafiq — Muslim Companion",
  "versionOk": true,
  "prayerRows": ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"],
  "creditsOk": true,
  "surahLinks": 114,
  "logLoaded": true,
  "readerLoaded": true,
  "firstAyahHasMarker": true,
  "consoleMessages": [],
  "pageErrors": []
}
```

This exercises settings/IPC (version and saved prayer location), prayer times (five rows), the log page, Quran list/reader, and recitation state (reader footer/data load) in the packaged app, with zero console or page errors. The started process tree was terminated; `SMOKE=0`.

Artifacts:

- `src-tauri/target/release/bundle/msi/Rafiq_1.3.0_x64_en-US.msi` — 10,018,816 bytes
- `src-tauri/target/release/bundle/nsis/Rafiq_1.3.0_x64-setup.exe` — 7,538,904 bytes
- No `.sig` files or updater artifacts (unsigned config).

## Requirements

| ID | Evidence | Status |
| --- | --- | --- |
| FR-1 | Contract inventory and eight modules; no command omitted/duplicated | Met |
| FR-2 | Eight `commands/<family>.rs` modules own wrappers, `_impl`s, types, constants, colocated tests | Met |
| FR-3 | `lib.rs` calls only `commands::register()`; no second list | Met |
| FR-4 | Contract test freezes 34 names/order; moved bodies unchanged | Met |
| FR-5 | 67 family tests moved with code; 300 pre-track tests plus 2 contract and 1 size test pass | Met |
| FR-6 | Two contract tests pass; fail on add/remove/rename/reorder/duplicate | Met |
| FR-7 | All nine files ≤ 400 production lines; 81-line root | Met |
| FR-8 | `conductor/product.md` records 34 / 1,174 / eight modules | Met |
| FR-9 | `lib.rs` plugin setup, scheduler startup, tray init, `AppState` unchanged | Met |
| NFR-1 | 46 Playwright tests and packaged smoke show unchanged behavior | Met |
| NFR-2 | No dependency or manifest change | Met |
| NFR-3 | rustfmt and workspace Clippy `-D warnings` clean | Met |
| NFR-4 | No schema, migration, or database path change | Met |
| NFR-5 | No baseline command test removed; all 300 pre-track tests still pass | Met |
| NFR-6 | Full gate completed in the usual budget; no compile/test regression | Met |
| NFR-7 | Root + family boundaries clear; future family adds a module and one list line | Met |
| NFR-8 | Product and evidence state the real count and line budget | Met |
| AC-1 | Contract test exact list + duplicate test | Met |
| AC-2 | Eight modules; `lib.rs` calls `commands::register()` | Met |
| AC-3 | All nine files ≤ 400 production lines | Met |
| AC-4 | 300 pre-track Rust tests + 2 contract + 1 size test = 303 passing | Met |
| AC-5 | `pnpm verify` exit 0 | Met |
| AC-6 | `pnpm e2e` 46 passed | Met |
| AC-7 | Unsigned packaged build launches; settings/prayer/log/Quran/recitation smoke passed | Met |
| AC-8 | `conductor/product.md` §1.4.0 item 4 corrected | Met |
| AC-9 | Diff contains no frontend, dependency, schema, version, or plugin-setup change | Met |

## Documentation sync

- `conductor/product.md` §1.4.0 item 4 now records 34 commands, an 81-line root plus eight modules, 1,174 production lines, and the 400-line cap.
- `conductor/tech-stack.md` gained a 2026-12-02 note describing the command root, eight family modules, the single registration list, and the budget.
- `README.md` is unchanged: commands are unchanged.
- `conductor/workflow.md` updated the Rust gate test count to 303 (173 `rafiq-core`, 124 app unit, 6 integration) after the contract and size tests.

## Deviations and residual notes

1. Root `Location` remains re-exported because its test-only constructors otherwise trip Clippy `dead-code` under `-D warnings`. `get_daily_content_for_date_impl` is now `#[cfg(test)]` in its owning module and is no longer re-exported.
2. `commands::register()` remains specialized to `tauri::Wry` because `trigger_test_prayer` and `set_tray_labels` take `AppHandle<Wry>`.
3. Phase 1 added two contract tests (302 total); the Phase 3 module-size test brings the total to 303 from the 300 pre-track baseline.
4. Global frontend coverage includes non-app E2E helpers and the Quran generator script; this refactor adds no frontend production code, so the documented 80% new-code rule is unaffected.
5. Stale 1.2.0 installers remain under the gitignored `target/` tree; they are not part of the diff.
6. Cargo produced no warnings beyond the pre-existing Biome warning at `e2e/recitation.spec.ts:285` and the Tauri identifier suffix warning (`com.rafiqcompanion.app`), both pre-existing.

## Post-review verification

Review round 2 returned PASS with all six round-1 findings closed. The final
chain ran at review/docs HEAD `457e430`; the last code change was Phase R1
commit `304ad1c`, and review fixes were test-only plus documentation.

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| gate | `pnpm verify` | 0 | Versions 1.3.0; 154 Biome files with only the pre-existing `e2e/recitation.spec.ts:285` warning; tsc clean; Vitest 36 files / 293 tests; rustfmt + Clippy `-D warnings` clean; 303 Rust tests. |
| build | `pnpm build` | 0 | Production bundle emitted. |
| e2e | `pnpm e2e` | 0 | 46 Playwright tests passed. |
| package | `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | Unsigned MSI and NSIS built; no updater artifacts. |
| coverage | `pnpm exec vitest run --coverage` | 0 | 77.52% statements, 73.17% branches, 70.60% functions, 78.70% lines. |
| whitespace | `git diff --check` | 0 | Clean. |
| summary | `SUMMARY verify=0 build=0 e2e=0 tauri=0 diff=0 HEAD=457e430` | 0 | Log: `.conductor/evidence/integrated-post-review.log`. |

Packaged WebView2 smoke at the same code: `versionOk=true`, all five prayer
rows, `creditsOk=true`, `surahLinks=114`, `logLoaded=true`,
`readerLoaded=true`, `firstAyahHasMarker=true`, zero console/page errors.
Log: `.conductor/evidence/integrated-smoke.log`; screenshot:
`.conductor/evidence/integrated-packaged.png`.

## Logs

- `.conductor/evidence/integrated.log` - full integrated gate
- `.conductor/evidence/integrated-post-review.log` - post-review verify/build/e2e/package chain
- `.conductor/evidence/integrated-post-review-coverage.log` - post-review coverage
- `.conductor/evidence/integrated-smoke.log` - packaged CDP smoke
- `.conductor/evidence/integrated-packaged.png` — packaged reader screenshot
- `.conductor/evidence/phase-3-primary-gate.log` — primary Phase 3 gate
- `.conductor/evidence/phase-3-primary-smoke.log` — primary Phase 3 smoke
