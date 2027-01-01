# Review: Experimental Blood rewrite of Rafiq

- **Track:** `20270101-blood-experimental-rewrite`
- **Type:** `refactor`
- **Branch:** `refactor/20270101-blood-experimental-rewrite`
- **Range:** `12005e0d1ce08e082eafdc1a5100fe13ebe1d137..HEAD` (initial round 1 at `5baea71`; final round-4 PASS at code checkpoint `7c5826e`, state `3b92efc`, integrated evidence `d6524a9`)
- **Date:** 2027-01-01
- **Verdict:** `PASS` (round 4; rounds 1-3 BLOCK findings all resolved)

## Summary

Final verdict **PASS** after three review-fix phases (R1, R2, R3): all 11 implementation phases plus R1-R3 are verified (14/14 phases, 211/211 tasks). The experimental Blood rewrite under `blood/` is self-contained (zero third-party dependencies; 26 locked first-party `anomalyco/blood` packages at v0.0.26), has isolated storage/schema, bundled content reuse, healthy checksummed backup/restore, EN/ID parity, and a native Windows executable composition root. Round 1 findings F1-F11 (palette log persistence, safe apply-on-restart updater helper, live snapshot polling/advance, bundled adhan with non-blocking notice, scheduler volume, persisted appearance/reduced motion, observable download state/honest bounded limitation, single-instance pre-DB mutex/focus outcome, live smoke evidence, backup export file, bundled fixed-zone TZif with DST refresh) were resolved in R1; round 2 findings N1-N11 (helper failure marker, natural-end stop, single tokenized heartbeat, cached timezone resolution, opt-in live OS tests with production-safe autostart, download progress ordering/honesty, verified focus probe/docs, unique backup names, EN/ID localization, test gaps, metadata) were resolved in R2; round 3 findings Q1-Q6 (live heartbeat wall-clock refresh regression, download/heartbeat docs, strict 91-zone tzdata test, production-safe autostart test, hydrated-locale notice ordering test) were resolved in R3. Final gate: `blood check` ok, `rtk proxy blood lint` exit 0 advice-only, 350 Blood tests passed, native build + live window/MP3/autostart smoke recorded, existing-app `pnpm verify` 10/10. Documented platform/interactive limitations (G2/G3/G5/G6/G11/G14, bounded synchronous whole-body download, MF MCI volume best-effort) remain recorded honestly in `blood/PARITY.md` and `blood/README.md`, not blockers.

**Volume strategy:** initially a large diff (127 files, ~100.6k insertions, mostly bundled assets/fixtures); reviewed per-phase checkpoints (`02c34a5` .. `7c5826e`) and each review-fix delta separately; generated/lock/binary assets excluded from code review except manifest/source audits; spot-read key modules (`main.blood`, shell, onboarding, recitation, platform host/scheduler/updater/win, store backup, settings, i18n, palette, manifest/lock).

## Verification

| Layer | Command / source | Result | Evidence |
| --- | --- | --- | --- |
| static | `cd blood && blood check` | pass (exit 0) | reused from integrated verification at `bfa5230` / code head `3dc26a7`; freshness satisfied (only doc-sync since) |
| lint | `cd blood && blood lint` | pass (raw exit 0, advice-only, zero warnings) | reused |
| unit/headless | `cd blood && blood test` | pass: 314 passed / 0 failed (executed 139, cached 175) | reused |
| build | `cd blood && blood build rafiq.main -o build/rafiq.exe` | pass (exit 0, 9,470,976 bytes) | reused |
| native smoke | launch `build/rafiq.exe`, inspect window, `WM_CLOSE` | pass (title `Rafiq`, hwnd 11471002, clean exit 0) | reused from `verification/phase-11.md`; interactive tray/notif/MP3/autostart/updater not exercised (G14) |
| existing app gate | `pnpm verify` | pass 10/10 (18.53 s) | reused from `verification/integrated.md` |
| dependency audit | `blood/package.lock` + manifest audit | pass: 26/26 from `https://github.com/anomalyco/blood.git` @ v0.0.26; no non-Blood sources under `blood/` | reviewer grep + recorded audit |
| scope | `git diff --name-only base..HEAD -- . ':!conductor'` | pass: `blood/**` plus root `README.md`, `ATTRIBUTION.md`, `CHANGELOG.md` (doc sync) | diff scope |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T3, P2.T1-T7 | `blood/domain/*_tests.blood`, `testdata/*.json` | partial (F11 live tz override inert) |
| FR-2 | P3.T2-T4 | `store_tests`, backup store tests, schema v1 | covered |
| FR-3 | P1.T2, P3.T1 | content tests, attribution | covered |
| FR-4 | P4.T1, P5.T5, P11.T1 | shell/harness tests, native window smoke | covered (headless navigation) |
| FR-5 | P5.T1-T2, P10.T4, P11.T1 | today/today_controller/phase5/phase10 tests | covered |
| FR-6 | P6.T1-T5, P10.T3 | quran/search/notes/bookmarks tests | covered |
| FR-7 | P10.T1-T3, P11.T1 | download/playback/lifecycle/audio_host/recitation tests | partial (F3, F4, F7) |
| FR-8 | P2.T6, P7.T1, P11.T1 | domain log tests, ui log tests, store tests | partial (F1, F11) |
| FR-9 | P2.T3, P5.T3 | hijri tests, calendar tests | covered |
| FR-10 | P2.T4, P5.T1, P11.T1 | daily/content tests, refresh_daily | covered |
| FR-11 | P5.T4, P7.T2, P10.T5, P11.T1 | onboarding/settings/phase7/lifecycle tests | partial (F4, F6, F11) |
| FR-12 | P2.T7, P3.T4, P7.T3, P11.T1 | domain backup, store backup, ui backup, phase7 | partial (F10 export not a file) |
| FR-13 | P4.T2, P4.T4-T5, P5.T5 | a11y/palette/shell/harness tests | covered (palette log persistence is F1) |
| FR-14 | P4.T3, P7, P10 | i18n parity tests | covered |
| FR-15 | P8.T4, P9.T1, P10.T4, P11.T1 | tray/notify/win/lifecycle tests | partial (F8: G3/G5/G11) |
| FR-16 | P5.T2, P9.T1-T2, P10.T4, P11.T1 | scheduler/notify/lifecycle tests | partial (F4, F8) |
| FR-17 | P8.T3, P10.T2, P11.T1 | audio_host/playback/lifecycle tests | partial (F3, F4, F5) |
| FR-18 | P9.T3, P10.T5, P11.T1 | autostart/lifecycle/win tests | covered (live toggle G14/F9) |
| FR-19 | P8.T4, P9.T4, P10.T5, P11.T1 | updater/win/lifecycle tests | partial (F2, F8) |
| FR-20 | P8.T1-T2, P1.T1 | host/stub tests, manifest audit | covered |
| NFR-1 | P1.T1, P11.T2 | lock/manifest audit | covered |
| NFR-2 | P3.T2, P11.T2, P11.T1 | paths tests, startup smoke | covered |
| NFR-3 | P11 | pnpm verify 10/10, diff scope | covered |
| NFR-4 | P1.T4, P5.T5, P7.T4, P9.T5, P10.T6, P11.T3 | 314 tests, phase-11 smoke | partial (F9) |
| NFR-5 | P8.T1-T2, P11 | lint 0 warnings, FFI confinement | covered (debt: package-wide silent_catch allowlist hides F4) |
| NFR-6 | P11.T2, P4.T1 | startup/close timings, virtualization | partial (F7) |
| NFR-7 | P1.T2, P11.T4 | ATTRIBUTION, README, tech-stack | covered |
| NFR-8 | P8.T1, P11.T4 | stub/host tests, PARITY platform matrix | covered (testable extent) |
| AC-1 | all | check/lint/test/build exit 0 | covered |
| AC-2 | P1.T3, P2.T1-T4 | prayer/hijri/location/daily vector tests | covered |
| AC-3 | P2.T5, P3.T1, P6 | quran/content/notes/reader tests | covered |
| AC-4 | P3.T2-T4 | store/backup tests | covered |
| AC-5 | P4, P5.T5, P6.T5, P7.T4, P10.T6 | shell/a11y/i18n/phase tests | covered |
| AC-6 | P5.T2, P5.T5, P10.T6 | today/controller/phase/scheduler tests | covered |
| AC-7 | P10.T1-T3, P10.T6 | recitation/lifecycle/audio_host tests | covered headlessly (live wiring F3/F5/F7) |
| AC-8 | P2.T6, P5.T3, P7.T1 | domain/ui log, calendar tests | covered headless (F1 persistence) |
| AC-9 | P5.T4, P7.T2-T4, P10.T5 | onboarding/settings/store/phase tests | covered |
| AC-10 | P1.T1, P8.T2, P11.T2 | lock audit, manifest libs, runnable exe | covered |
| AC-11 | P8.T4, P9.T5, P11.T3 | fake-host tests, smoke | partial (F2, F8, F9) |
| AC-12 | P8.T1, P11.T4 | stub tests, target-gated bindings | covered (tested extent) |
| AC-13 | P11.T4 | README/PARITY/ATTRIBUTION/tech-stack | covered (PARITY accuracy F6/F2) |
| AC-14 | P11 | pnpm verify 10/10, diff scope | covered |

## Findings

### Critical

- none

### High

- **F1 - Palette "log prayer" updates memory only, never persists**
  - **File:** `blood/ui/shell.blood:929-936`, `blood/main.blood:677-687`
  - **What:** `Msg.PaletteRun` with `PaletteKind.LogPrayer` mutates `log_entries`/`logged_mask`, but `main.blood` only calls `reconcile_log()` for message kinds 16/17/18; `PaletteRun` is kind 0, so the entry is never written to `prayer_log`.
  - **Why:** FR-13 requires palette prayer logging; logging via keyboard then quitting loses the entry (data loss). PARITY claim is inaccurate.
  - **Fix:** Persist log changes whenever `log_entries` changes across `apply_msg`, or re-dispatch via `Msg.LogPrayer` path. Add composition test: palette `log.*` -> hydrate from store -> entry present.
  - **Requirement:** FR-8, FR-13
  - **Test gap:** composition test of palette log persistence through store refresh.

- **F2 - Updater apply-on-restart never invoked and cannot replace running exe**
  - **File:** `blood/main.blood:577-594, 706-760`, `blood/platform/updater.blood:544-578`
  - **What:** `SettingsDownloadUpdate` stages then immediately renames to `<exe>.pending`, but `run_app`/`main` never calls `updater_apply_pending`; additionally renaming over the running executable fails on Windows with a sharing violation, so pending is never applied.
  - **Why:** FR-19 requires applying the staged SHA-256-verified update safely on restart; README/PARITY overstate completion.
  - **Fix:** Apply pending before the new process locks the exe (deferred move at shutdown/launcher pre-start step), invoke from startup before schema/window, test pending applied at startup and failure leaves target intact, prove in manual smoke.
  - **Requirement:** FR-19, AC-11
  - **Test gap:** lifecycle/composition test for startup pending apply + failure safety.

- **F3 - Recitation repeat/auto-advance never triggered live**
  - **File:** `blood/main.blood:501-513`, `blood/ui/shell.blood:1245-1260`
  - **What:** `Msg.RecitationAdvance` is handled but never dispatched: nothing polls `Host.audio_snapshot()` or detects end-of-ayah, and the 30 s heartbeat does not inspect audio state.
  - **Why:** FR-7/FR-17 require repeat ayah/surah and auto-advance; live playback just stops at each ayah end.
  - **Fix:** While `playback.status == Playing` schedule a short heartbeat polling `Host.audio_snapshot()`; on stopped/empty with status Playing dispatch `Msg.RecitationAdvance`; cancel on stop/error. Add fake-host lifecycle test for repeat-ayah, repeat-surah, auto-advance, end-of-114.
  - **Requirement:** FR-7, FR-17
  - **Test gap:** lifecycle integration test with host finished snapshot.

- **F4 - Adhan asset missing; scheduled adhan/preview cannot work and failure swallowed**
  - **File:** `blood/main.blood:127-129, 423-427`, `blood/PARITY.md:75-81`
  - **What:** `adhan_source(content_base)` resolves `assets/audio/adhan.mp3`, absent from `blood/assets/`, though `src/assets/audio/adhan.mp3` exists. Scheduled adhan and preview always fail; tick discards error via `let _ = started;`.
  - **Why:** FR-16 requires adhan at prayer time when enabled; FR-7/FR-11 require volume preview. Not an FFI limitation; G2 is a trivial in-scope fix and silent failure hides it.
  - **Fix:** Copy attributed `src/assets/audio/adhan.mp3` into `blood/assets/audio/`, update `blood/assets/ATTRIBUTION.md` and content validation (audio presence), surface scheduler adhan-start failures in Today/status instead of swallowing, update G2/PARITY; add content + failure-surfacing tests; verify `audio_open` success on Windows in smoke.
  - **Requirement:** FR-16, FR-7, FR-11
  - **Test gap:** content test for asset presence; lifecycle test for surfaced adhan-start failure.

### Medium

- **F5 - Scheduled adhan ignores persisted volume 0-100**
  - **File:** `blood/platform/scheduler.blood:264-270`
  - **What:** `scheduler_start_due_adhan` gates on `settings.volume > 0` but never calls `Host.audio_set_volume`; Windows `audio_open` reapplies default/stale volume 100.
  - **Why:** FR-17 requires 0-100 volume for adhan; becomes High once F4 fixed.
  - **Fix:** Call `Host.audio_set_volume(clamped settings.volume)` after `audio_open` before `audio_play`. Add test asserting fake host received volume.
  - **Requirement:** FR-16, FR-17
  - **Test gap:** scheduler/lifecycle volume assertion.

- **F6 - Appearance and reduced-motion preferences not persisted; PARITY F13 overstates**
  - **File:** `blood/ui/shell.blood:979-990`, `blood/domain/settings.blood:159-172`, `blood/PARITY.md:33`
  - **What:** `ToggleDarkMode`/`SetReducedMotion` mutate only `AppState`; neither field exists in `AppSettings`/store rows, so both reset on restart. PARITY lists them as persisted.
  - **Why:** Baseline Settings preference lost on restart; parity matrix inaccurate (FR-11, FR-13).
  - **Fix:** Add appearance/dark_mode and reduced_motion to `AppSettings` (sanitize, store keys, backup, startup hydrate) with round-trip tests, or record as explicit gap and correct PARITY.
  - **Requirement:** FR-11, FR-13
  - **Test gap:** store round-trip and startup hydrate tests.

- **F7 - Live download blocks UI thread and never shows progress**
  - **File:** `blood/main.blood:514-527`, `blood/ui/recitation.blood:69-77,109-116`
  - **What:** `RecitationDownloadCurrent` runs blocking `ensure_cached` (HTTP) before `apply_msg` sets `recitation_downloading`; `progress_reports` discarded, window freezes, downloading state never renders.
  - **Why:** FR-7 requires visible download progress; NFR-6 requires responsiveness.
  - **Fix:** Show downloading state first and drive fetch asynchronously via scheduled heartbeat/background op with progress messages into UI. Add controller/shell test that downloading state renders before completion and progress updates arrive in order.
  - **Requirement:** FR-7, NFR-6
  - **Test gap:** ordered downloading/progress state test.

- **F8 - Documented live glue gaps (G3/G4/G5/G11) and README exit-code contradiction**
  - **File:** `blood/platform/win/notify_win.blood:127-135`, `blood/platform/win/win_live.blood:338-370`, `blood/main.blood:706-760`, `blood/README.md:39-44`
  - **What:** Tray click/notification focus disabled (G3/G11); no close-to-tray/hidden scheduling (G5); live single-instance detection/focus fails so second launch exits 2 after ~5 s DB busy instead of focusing first with exit 0 (G4), contradicting README.
  - **Why:** FR-15/FR-16/FR-19 must features documented as gaps but not typed Unsupported; fragile suppression via SQLite timeout.
  - **Fix:** Correct README claim; fix single-instance reliable detection/focus (OpenMutex/already-exists in one extern boundary + exact window lookup), wire close interception when `ui` exposes it, surface typed Unsupported where genuinely impossible at 0.0.26; live-layer check or typed-Unsupported test/evidence.
  - **Requirement:** FR-15, FR-16, FR-19, AC-11
  - **Test gap:** live-layer single-instance check or explicit typed Unsupported test/evidence.

- **F9 - Interactive manual smoke items not executed**
  - **File:** `verification/phase-11.md`, `verification/integrated.md`, `blood/PARITY.md:140-150`
  - **What:** Only launch/window/close/startup-no-network/second-instance suppression were exercised; audible MP3, tray click/menu, balloon visibility, autostart registry toggle, live updater fetch not exercised (G14), only fake-host tested.
  - **Why:** AC-11/NFR-4 require recorded observed manual smoke results or typed Unsupported.
  - **Fix:** Run README manual checklist items after F2/F4 and record observed results in phase-11 evidence addendum; any unreachable item gets typed Unsupported result and explicit gap record. Add manual smoke evidence addendum.
  - **Requirement:** NFR-4, AC-11
  - **Test gap:** recorded manual smoke evidence addendum.

- **F10 - Backup export fills text field, not a file (G7)**
  - **File:** `blood/main.blood:608-620`, `blood/ui/backup.blood:5-12`, `blood/PARITY.md:111-114`
  - **What:** Export places JSON in `app.bk_text`; no file written/save dialog (ui.desktop deferred).
  - **Why:** FR-12 says export to one plaintext JSON file; built app requires manual copy. Documented G7.
  - **Fix:** Write export to deterministic file under isolated data dir (`<data_dir>/backups/rafiq-backup-<timestamp>.json`) via `std.sys.Fs` and surface path, or record explicit spec waiver; test exported file is readable and checksum verifies.
  - **Requirement:** FR-12
  - **Test gap:** UI/backup test for persisted checksum-valid export file.

- **F11 - Fixed IANA timezone override has no effect on live offsets/day boundaries (G8)**
  - **File:** `blood/main.blood:63-80, 813-814`, `blood/ui/shell.blood` (`today_inputs`), `blood/PARITY.md:115-121`
  - **What:** `utc_offset_secs` seeded once from OS local zone and never derived from persisted `TimezonePreference.Fixed` zone (`effective_zone` only domain tests); selecting fixed zone persists name only. `SettingsPickCity` resets tz label to OS offset label.
  - **Why:** FR-1 requires optional IANA override affecting display, reminders, log day boundaries; FR-11 exposes setting; live setting inert. Documented G8.
  - **Fix:** Derive offset for persisted fixed zone (tzdata via time package/bundled data or Windows registry) and feed into `utc_offset_secs` on settings/location changes; if deferred mark Settings control unsupported. Add integration test mapping fixed zone to offset used by today_inputs/log windows.
  - **Requirement:** FR-1, FR-8, FR-11
  - **Test gap:** fixed-zone offset integration test.

### Low

- none blocking; recorded under Debt below.

## Overrides

- none

## Plan compliance

- Final state: 14/14 phases verified (11 implementation + R1-R3), 211/211 tasks checked; checkpoints `02c34a5`, `9457747`, `5754b4e`, `bbf84b7`, `5a3f987`, `4a6e6f9`, `5b46bad`, `60943f5`, `e516865`, `8540a8a`, `3dc26a7`, `a2a283a`, `df740cd`, `7c5826e`; state `3b92efc`; integrated verification `d6524a9` refreshed at `7c5826e`.
- Spot-checked checked tasks implemented; no silently dropped task. Initial Phase 11 gaps F1-F4/F6 were fixed in R1; all review rounds verified through Round 4 PASS.
- Final non-conductor diff is `blood/**` + root doc sync (`README.md`, `ATTRIBUTION.md`, `CHANGELOG.md`, `conductor/tech-stack.md`). Extra files are within union of phase Touches or recorded deviations (P1 `.gitattributes`/`AGENTS.md`/`main_tests.blood`/trailing LF, P2 `blood-lint.json`, P3 README storage section, P4-P7/P10 shell/i18n/test additions, P8 README + win test files, P9 FFI symbols/win sys/live, P11 notify_win subclass skip, R1 adhan/tzdata/4 FFI symbols, R2/R3 README/PARITY/diagnostic note + test tidy). No undocumented out-of-scope file change.
- R2 Result/evidence was corrected by R3 for the Q1 live-clock regression; Round 4 confirmed the final code/tests/docs.

## Out of scope

- Tauri/React/Rust app untouched; only root README/ATTRIBUTION/CHANGELOG doc-sync changes (AC-14 satisfied; pnpm verify 10/10).
- `rafiq.db` migration, `.rafiqpack` packs, Tauri signing keys/minisign manifests: deliberately out of scope (G1, G9).
- macOS/Linux native glue: stubs/typed Unsupported only by design (G10).
- Installers/signing/store distribution and production update feed endpoint (G6 placeholder URL).

## Debt

- G12: surah-note clear leaves empty row; behaviour equivalent on reload; add delete_surah_note when convenient.
- G13: autostart Run value stores relative `argv[0]` as launched; resolve absolute exe path at startup when available.
- `blood-lint.json` package-wide allowlist `unwired_export` + `silent_catch`; prefer narrowing/documenting remaining silent catches (relates to F4).
- `package.blood`/`prime` production update feed URL placeholder deferred (G6).
- `RecitationFetch.Live` network path and audible output require live device/network smoke (G14/F9).
- `greet()` retained with test as documented compatibility helper (Low, no action).

## Doc sync

`updated` - post-review sync applied after Round 4 PASS: root `ATTRIBUTION.md` corrected for copied adhan/tzdata assets, `CHANGELOG.md` and `conductor/tech-stack.md` updated with final test/build/live-smoke facts; `blood/README.md`/`blood/PARITY.md` were already corrected in R3. No product/product-guidelines contract change.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | BLOCK | 0 | 4 | 7 | 0 | 0 |
| 2 | BLOCK | 0 | 1 | 6 | 4 | 0 (new N1-N11; F1-F11 verified) |
| 3 | BLOCK | 0 | 1 | 0 | 5 | 0 (N1-N11 resolved; new Q1-Q6) |
| 4 | PASS | 0 | 0 | 0 | 0 | 12 (Q1-Q6 fixed in R3; no new findings; R1 F1-F11 and R2 N1-N11 confirmed resolved) |

## Round 2 Delta Review (2027-01-01)

Delta re-review of Phase R1 (git diff 3214621..a2a283a -- . ':!conductor', code head 2a283a, state 73993d7) returned **BLOCK**: one new High (N1), six new Medium (N2-N7), and five Low (N8-N11 plus N10/Low count: N8, N9, N10, N11) findings. Prior findings F1, F4, F5, F6, F10, F11 resolved; F2 original defect resolved but regression N1; F3/F7/F8 partially resolved; F9 resolved as recorded with unexercised items documented.

### Prior findings resolution

| Finding | Status | Note |
| --- | --- | --- |
| F1 | Resolved | palette log reconcile + test |
| F2 | Resolved (original), regression N1 | deferred helper spawns and exits; failure loop needs marker/retry safety |
| F3 | Partially resolved | polling works while Playing; N2 stale stop state; N3 timer-chain growth |
| F4 | Resolved | adhan bundled/validated, non-blocking localized notice tested |
| F5 | Resolved | scheduler sets clamped volume before play |
| F6 | Resolved | dark mode/reduced motion persisted and hydrated |
| F7 | Partially resolved | two-phase render exists; N6 still blocks UI/no visible intermediate progress |
| F8 | Partially resolved | single-instance pre-DB mutex/live exit 0; N7 focus not observed; G3/G5/G11 documented platform gaps remain |
| F9 | Resolved | live smoke recorded with unexercised items stated honestly |
| F10 | Resolved | backup export writes+verifies file; N8 filename collision, N9 raw status strings |
| F11 | Resolved | bundled TZif + hourly DST refresh; N4 hot-path cost, N10 tzdata coverage test |

### New findings (Round 2)

| ID | Severity | File | Issue | Required fix |
| --- | --- | --- | --- | --- |
| N1 | High | blood/main.blood:1017-1033, platform/updater.blood:594-597 | Helper gives up leaving .pending then every launch spawns helper and exits 0 with no window (permanent startup loop; read-only/locked target) | Write failure marker on give-up; startup with marker skips spawn+exit and opens current exe normally surfacing update-pending failure; retain pending/quarantine; add tests incl. failure marker/startup outcome |
| N2 | Medium | blood/main.blood:570-580 | Natural end of surah/114 dispatches RecitationAdvance with last ayah instead of stop, leaving playing/active state and blocking cache delete | When playback Stopped/no next ayah dispatch ReaderStopRecitation only; composition test end of 114 asserts stopped, active_global 0, follow.playing false, reader stays 114:last |
| N3 | Medium | blood/main.blood:823-827,938-948 | Every ReaderPlay adds another 2s SetSimNow chain; chains never cancelled/coalesced -> unbounded duplicate ticks | Single tokenized/generation heartbeat chain; 2s while Playing/30s idle; remove duplicate Cmds.after in ReaderPlay block; test single active chain |
| N4 | Medium | blood/main.blood:173-175,214-227,931 | pply_effective_offset clones full AppState/cities and scans known_zones before guard on every message/keystroke/tick | Cache known zones/location zone/effective zone in WrapState; recompute only on cheap key change or hour bucket; pure helper test |
| N5 | Medium | blood/platform/win/win_tests.blood:47-119 | Live MCI MP3 and HKCU Run RafiqBlood tests run in default lood test; overwrite/delete real autostart value | Gate behind explicit env (e.g. RAFIQ_LIVE_OS_TESTS=1), use distinct test value name (RafiqBloodTest) with cleanup; default gate fake-only; record env-run live evidence |
| N6 | Medium | blood/main.blood:689-716,828-841; shell_tests.blood:240-256; phase-R1.md:27 | Blocking fetch on UI thread and progress+Done applied in same call, so intermediate progress never renders; evidence overclaims | Deliver progress/Done through scheduled messages if possible for visible frames; otherwise explicitly document bounded sync-fetch limitation (only downloading indicator visible during fetch) in PARITY/README/evidence and add composition ordering test with injectable fake fetch |
| N7 | Medium | platform/win/win_live.blood:388-411; main.blood:1153-1170; README.md:240-244; phase-R1.md:35 | README claims focus live-verified but evidence only observed second-instance exit 0/no window; focus failures ignored; class/title FindWindowW unverified | Observe/record focus live (e.g. GetForegroundWindow) or native test for class lookup; surface/record focus attempt/failure; correct README/PARITY to observed facts |
| N8 | Low | blood/main.blood:875 | Backup filename only unix seconds; same-second exports overwrite | Add unique suffix/counter; optional test two exports same second |
| N9 | Low | blood/main.blood:596,889-899 | Backup/adhan detail statuses rendered without EN/ID catalog localization | Add localized catalog keys/typed detail for new statuses with parity tests |
| N10 | Low | phase-R1.md:38; updater_tests.blood:256-273 | Evidence overstates updater failure test (only string-matches script); missing tick adhan-error composition test, tzdata coverage test, cwd-independent asset root | Add tests (failure marker/startup, tick failure surfacing, all city zones in tzdata, cwd-independent root) or reword evidence; update doc/test claims accurately |
| N11 | Low | metadata.json:15-23 | progress totals omit Phase R1 (11/184 while plan has 12 verified phases/195 tasks); review_verdict stale | Align metadata progress/verdict on acceptance (primary) |

### Residual platform limitations

G3/G5/G11 (tray callback/close-to-tray at Blood 0.0.26) remain documented partial FR-15/FR-16 behavior, not raised to High on their own; G2/G6/G14 remain documented. FR-7/FR-14/FR-15/FR-16/FR-17/FR-19/NFR-4/NFR-6/AC-11 remain partial pending R2.

## Round 3 Delta Review (2027-01-01)

Delta re-review of Phase R2 (`git diff 6e22a56..df740cd -- . ':!conductor'`, code checkpoint `df740cd`, state `67f2979`) returned **BLOCK**: N1-N11 are resolved (N1 residual edge only if target dir unwritable after prepare; N6 documented limitation; N7 live probe matches docs), but the tokenized heartbeat rework introduced one new **High** regression (Q1) plus five Low findings (Q2-Q6). R1 fixes F1-F11 show no regression. Documented residuals G3/G5/G11, G6, G7, G14, MF MCI volume best-effort and bounded synchronous whole-body download remain acceptable documented limitations; Q1 is not a residual gap.

### Prior findings resolution (Round 2)

| Finding | Status | Evidence |
| --- | --- | --- |
| N1 | Resolved | helper failure marker + 4-row `updater_startup_action`; post-hydrate localized notice; marker cleared on prepare; tests updater_tests:271-310, main_tests:644-661 |
| N2 | Resolved | tick dispatches stop when Stopped/no ayah; end-of-114 composition test main_tests:368-406 |
| N3 | Resolved for tokenization; new regression Q1 | single generation chain, 2s playing/30s idle, stale drop; live clock update lost |
| N4 | Resolved | precomputed known_zones + cheap scalar/bucket guard; F11 tests green |
| N5 | Resolved | opt-in RAFIQ_LIVE_OS_TESTS=1, RafiqBloodTest cleanup, docs README:48-65/PARITY:176-192; Q5 low nit |
| N6 | Resolved (Low Q2 docs) | scheduled progress/Done after work, ordered test main_tests:474-511; limitation in code/evidence only |
| N7 | Resolved | live minimized restore+foreground probe; docs match; focus outcome note file + test |
| N8 | Resolved | unique_backup_path suffix test main_tests:566-592 |
| N9 | Resolved | EN/ID keys parity; hydrated locale ordering post-hydrate (Q6 test nit) |
| N10 | Resolved | marker/startup, tick adhan failure, tzdata coverage (Q4 test strength), asset root tests |
| N11 | Resolved | metadata 13/13 phases, 205/205 tasks, last_checkpoint df740cd |

### New findings (Round 3)

| ID | Severity | File | Issue | Required fix |
| --- | --- | --- | --- | --- |
| Q1 | High | blood/main.blood:1061-1081 | Live tokenized InternalHeartbeat branch calls tick() without refreshing `w.app.sim_now_secs` from wall clock; removed SetSimNow(real_now_secs()) was the only live updater. Built app clock freezes at startup: scheduler/adhan/notifications never fire for later times, Today/tray countdowns frozen, daily/month rollover and log day boundary stay at startup date (FR-5, FR-8, FR-15, FR-16, NFR-4) | Set `w.app.sim_now_secs = real_now_secs()` in current-generation kind-27 branch before tick (keep kind 1 SetSimNow for deterministic tests); add regression test that InternalHeartbeat advances sim_now_secs and fires a due event; re-run gate/live smoke; refresh phase-R2/integrated evidence and stale heartbeat docs |
| Q2 | Low | blood/PARITY.md:28, blood/README.md:240-256 | Bounded synchronous whole-body download limitation (no progress during transfer; 0->100 after) missing from PARITY F8 and README | Add one sentence to PARITY F8 and README recitation note |
| Q3 | Low | blood/README.md:253-254, blood/PARITY.md:24, blood/main.blood:14-17 | Stale docs/comments still describe 30s SetSimNow chain instead of tokenized InternalHeartbeat (2s playing/30s idle) | Update wording with Q1 fix |
| Q4 | Low | blood/main_tests.blood:594-624 | tz_zone_resolvable accepts no-DST fallback, so test does not prove every city/default zone loads from assets/tzdata | Assert time.load_from_dir succeeds for every city/default zone; keep fallback behavior test separate |
| Q5 | Low | blood/platform/win/win_tests.blood:141-143 | Opt-in live autostart test asserts production RafiqBlood is off; fails if user legitimately enabled it | Snapshot production value before and assert unchanged after (or skip assertion if pre-enabled) |
| Q6 | Low | blood/main_tests.blood:644-661 | Hydrated-locale notice test sets locale manually/calls setter directly; does not exercise hydrate/run_app ordering | Extract ordering into testable helper or add composition assertion; otherwise rename test |

### Requirements status at Round 3

- Partial due Q1: FR-5, FR-8, FR-15 (tray countdown frozen), FR-16 (live reminders/adhan never fire after startup), AC-11 (live prayer notification), NFR-4 test gap.
- Partial documented acceptable: FR-7 (N6 bounded sync fetch + Q2 docs), FR-17 (MF MCI volume best-effort), FR-19 (G6/G14), NFR-6 (synchronous whole-body fetch).
- Covered: FR-1 (Q4 test strength noted), FR-11, FR-12, FR-13, FR-14 (Q6 test nit), FR-18 (Q5 test nit).
- Plan compliance: R2 tasks checked; scope 13 files under blood/** + evidence; package.blood unchanged; no secrets. R2.T3 implementation incomplete due Q1; Phase R2 Result/evidence must be updated after Q1 fix.
- Post-verdict refresh needed: integrated verification (currently predates R1/R2: 314 tests, checkpoint 3dc26a7), root docs sync, metadata review_verdict/review_rounds.


## Round 4 Delta Review (2027-01-01)

Final delta re-review of Phase R3 (`git diff 9949372..7c5826e -- . ':!conductor'`, code/evidence checkpoint `7c5826e`, state `3b92efc`, integrated evidence `d6524a9`) returned **PASS**. All six Round 3 findings Q1-Q6 are resolved; no new Critical/High/Medium/Low findings were introduced. Independent reviewer re-ran `blood check` and `blood test` at HEAD (`d7524a9` state / code `7c5826e`) matching primary (350 passed, 0 failed, clean worktree); reviewed reused lint/build/live-smoke/opt-in live tests and fresh integrated verification (`pnpm verify` 10/10 in 49.06 s).

### Q1-Q6 resolution

| Finding | Status | Evidence |
| --- | --- | --- |
| Q1 (High) | Resolved | `blood/main.blood:90-92,1075-1086` current-generation kind-27 heartbeat calls `apply_live_clock(mut w, real_now_secs())` before `tick`; stale generations dropped; kind-1 `SetSimNow` unchanged; 2 s playing / 30 s idle tokenized chain preserved; regression tests `main_tests.blood:444-469,471-511` prove helper clock feed and `wrap_on` clock advance/tick/seq behavior; live window smoke responded at 6 s and 38 s past idle heartbeat. |
| Q2 (Low) | Resolved | `blood/README.md:45-48,257-264`, `blood/PARITY.md:24,28`, `blood/main.blood:14-19,1064-1074` accurately describe tokenized heartbeat and bounded synchronous whole-body download; no stale 30 s SetSimNow chain wording. |
| Q3 (Low) | Resolved | Same docs/comments corrected; code comment at `main.blood:949-956` matches honesty of progress-after-transfer. |
| Q4 (Low) | Resolved | `main_tests.blood:666-702` strict `time.load_from_dir("assets/tzdata", zone)` test iterates all distinct city/default zones (91), fallback kept separate. |
| Q5 (Low) | Resolved | `win_tests.blood:118-192` snapshots production `RafiqBlood` value, registers/clears only `RafiqBloodTest`, asserts production snapshot unchanged; no new FFI. |
| Q6 (Low) | Resolved | `main.blood:1140-1150,1253-1260` extracted `apply_startup_action_notice` called after `hydrate`; `main_tests.blood:724-759` persists `language: id` in TempDir, asserts EN pre-hydrate/ID post-hydrate notice and no cwd DB leak. |

### Requirements final status

- Covered: FR-1..FR-6, FR-8..FR-14, FR-18, FR-20; NFR-1..NFR-5, NFR-7, NFR-8; AC-1..AC-10, AC-12..AC-14; AC-11 covered with documented manual limits.
- Partial documented acceptable limitations (per `blood/PARITY.md` + `blood/README.md`, not blockers): FR-7 (live network/CDN + G14 not exercised, bounded synchronous download), FR-15/FR-16 (G3/G5/G11 tray/balloon interactive + background-when-closed at Blood 0.0.26), FR-17 (MF MCI volume best-effort G2, audible check G14), FR-19 (G6 live update apply flow, placeholder endpoint), NFR-6 (bounded synchronous download).
- Plan compliance: Phase R3 tasks R3.T1-R3.T6 checked; scope exactly 5 blood files + evidence; package.blood unchanged; no new deps/caps/FFI/secrets; metadata 14/14 phases, 211/211 tasks, last_checkpoint 7c5826e.
- Post-PASS actions: root doc sync, metadata verdict/doc_sync, integrated freshness (already at 7c5826e), completion/archive, PR/CI watch.
