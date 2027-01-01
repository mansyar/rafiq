# Phase R2 Verification — Review Fixes Delta Round 2

- Track: `20270101-blood-experimental-rewrite`
- Phase: R2 (Review Fixes Delta Round 2; tasks R2.T1–R2.T10 resolving review findings N1–N10)
- Date: 2027-01-01
- Branch: `refactor/20270101-blood-experimental-rewrite`
- Base: `6e22a5688581b42990ff25303ec7961f622d51e6`
- Code head at verification: `76478e623359d393fc277c56aed1f6a9799677f4`
  (task commits `b2e79fe`, `9f30372`, `f4b3ddc`, `25f1bf4`, `76478e6`;
  this evidence file is committed immediately after, so final head is the
  evidence commit on top of `76478e6`)
- Result: **verified** — all N1–N10 findings resolved; full gate green;
  gated live Win tests green; live single-instance focus probe observed.

## Commands

All run in `D:\Projects\muslim-companion\blood` (PowerShell) unless noted.

| Command | Result |
| --- | --- |
| `blood check` | `ok: check` |
| `blood lint` | exit `0` (advice-severity findings only, ~990 lines of pre-existing package style advice; no warnings after fixing 4 new-code warnings — see Deviations/notes) |
| `rtk proxy blood lint` (raw, run when filtered lint first exited `1`) | same output/exit as filtered at that time, confirming the filtered verdict was not misreported; after warning fixes the filtered run exits `0` |
| `blood test` | `ok listed=0 picked=345 executed=161 passed=345 failed=0 skipped=0 refused=0 cached=184` (run twice on final code, identical) |
| `blood build rafiq.main -o build/rafiq.exe` | `ok: built rafiq.main -> build/rafiq.exe` |
| `$env:RAFIQ_LIVE_OS_TESTS="1"; blood test 'rafiq.platform.live host opens bundled adhan mp3 and reports playing' --engine native` | `ok listed=0 picked=1 executed=1 passed=1` |
| `$env:RAFIQ_LIVE_OS_TESTS="1"; blood test 'rafiq.platform.live host autostart registers and clears HKCU Run value' --engine native` | `ok listed=0 picked=1 executed=1 passed=1` |
| `reg query "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v RafiqBloodTest` and `/v RafiqBlood` (after live tests) | both absent ("unable to find the specified registry key or value") — test value cleaned up, production value never written by tests |

Cohort note: the plain gate above (no `BLOOD_TEST_COHORT` override) passed
on this host in both final runs, so no cohort workaround was needed this
phase; no test was weakened or skipped to achieve the pass. The first full
`blood test` run in this phase failed 3 new R2 tests (diagnosed: missing
`booted` precondition, backslash path vs `std.path.parent`, Fake host in
`Empty` state rejecting `audio_stop`); all three were fixed in test setup
only and passed individually before the full gate.

## Findings N1–N10

| # | Sev | Resolution | Tests / evidence |
| --- | --- | --- | --- |
| N1 | High | Helper script writes an apply-failure marker (`$target.apply-failed`) when it gives up after 10 retries; pure `updater_startup_action(pending, marker)` → `None`/`ApplyViaHelper`/`PreviouslyFailed`. Startup with pending+marker opens the current exe normally, surfaces the localized `settings_update_apply_failed` status, and retains the pending file; spawn failure also continues normally. A successful `updater_prepare_apply` clears the marker so a fresh pending file re-arms retry. | `updater_tests`: strengthened helper-script test (marker path, `:failed` block, `exit /b 0`, no `goto finish` fall-through), 4-row startup-action decision test, prepare-clears-marker test. |
| N2 | Medium | `tick` dispatches `RecitationAdvance` only when the resulting playback is Playing/Paused with a valid ayah; a natural end (Stopped, no next ayah) dispatches `ReaderStopRecitation` and the reader stays on the last ayah. | Composition test at surah 114 last ayah (global 6236): playback `Stopped`, `recitation_active_global == 0`, follow not playing, reader stays 114/6. |
| N3 | Medium | Single tokenized heartbeat: `Msg.InternalHeartbeat(seq)` + `WrapState.heartbeat_seq`. Only the current generation ticks and reschedules itself (2 s playing / 30 s idle); stale generations are dropped. The unconditional `Cmds.after` in the ReaderPlay post-effect is removed; play-start and stop transitions bump the generation exactly once. `SetSimNow` remains the deterministic manual path (ticks, does not reschedule). | Stale-generation no-op test; play/stop bump-once-each test; existing F3 poll tests unchanged and green. |
| N4 | Medium | `known_zones` precomputed once into `WrapState`; `apply_effective_offset` guards on cheap scalars (mode, pref zone, loc_set/lat/lng, zones length, hour bucket) before any `AppState`/cities clone or scan, and resolves the zone once on the slow path (no double scan). DST hour-bucket, fixed-zone, manual-coordinate and sanitization behavior preserved. | Existing F11 tests (fixed zone, DST London spring-forward, offset guard pure tests) green unchanged. |
| N5 | Medium | Live Win tests gated behind `RAFIQ_LIVE_OS_TESTS=1` (`std.sys.Env`); default gate opens no audio and touches no registry. Registry test uses the distinct `RafiqBloodTest` value via parameterized `autostart_set_value` helpers and pre/post-clears it; production `RafiqBlood` asserted untouched. MP3 resolved via cwd-ancestor and exe-dir-ancestor candidates — no hard-coded user profile path. | Gated live runs above (both passed once with env set); post-run `reg query` shows both values absent. |
| N6 | Medium | Progress reports and Done are now delivered as separate scheduled `Cmds.send` messages after the blocking work trigger returns, so each renders in turn instead of being folded into one `wrap_on` call. Bounded limitation kept honest in code comment: the fetch seam is whole-body with no streaming callback and runs on the UI thread, so **no progress renders during the transfer**; reports are the ordered low-water marks recorded by the fetch, not live per-chunk updates. | Ordering test with `RecitationFetch.Fake`: after `RecitationDownloadWork` the app is still downloading at progress 0; scheduled `Progress(100)` then `Done(true)` apply in order. |
| N7 | Medium | Focus verified live (see probe below); README/PARITY corrected to exactly what was observed. | Live probes below; docs updated in `76478e6`. |
| N8 | Low | `unique_backup_path` probes existence and appends `-2`, `-3`, … so same-second exports never collide. | Pure test: base name, then `-2`, then `-3` as files are created. |
| N9 | Low | Backup failure `bk_status` strings and the adhan-unavailable fallback localized via new catalog keys (`backup_export_failed`, `backup_checksum_failed`, `backup_unverified`, `today_adhan_unavailable`, plus `settings_update_apply_failed` for N1) in EN+ID lockstep; raw OS/path detail retained after the localized headline. | Catalog lockstep/key-parity tests green; composition test asserts EN/ID differ and are non-empty; tick adhan-failure test asserts the EN catalog prefix. |
| N10 | Low | Missing tests added: updater marker/startup (N1 rows above), tick adhan-failure records `adhan_error`, every `cities.json`/default zone resolves in bundled tzdata, cwd-independent asset root (exe-relative candidates before `"."`, `adhan_asset_ok` on an absolute temp root). | New tests in `main_tests.blood` and `updater_tests.blood`, all green in the full gate. |

## N7 live single-instance probe (built exe, 2027-01-01)

`build/rafiq.exe` launched from PowerShell (`Start-Process`); foreground
state read via `GetForegroundWindow`/`IsIconic` P/Invoke. Three
second-launch runs: exit `0` in 338 ms, 292 ms, 320 ms with no second
window and the first instance unaffected. Decisive probe with the first
window minimized first:

```
hwnd1=73075108 minimizeOk=True iconicBefore=True secondExit=0
secondMs=353 iconicAfter=False fgAfter=73075108 fgIsRafiq=True
rafiqClosedCleanly
```

i.e. the second launch restored the minimized window and it became the
foreground window. Earlier probe attempts where the background probe
process itself could not steal foreground (`SetForegroundWindow` returned
`False` even for its own form) are why the minimized-window probe is the
evidence of record. README/PARITY now claim only this: exit `0` in
~280–350 ms, no second window, minimized window restored and
foregrounded.

## Corrections to phase-R1 evidence (superseding, recorded here only)

- **F2:** phase-R1 claimed the failed-move case was "intact by
  construction covered by unit tests"; only the helper script string was
  matched. Corrected by N1: the helper now writes a failure marker on
  give-up, and the startup decision plus marker-clear-on-prepare are
  unit-tested (`updater_startup_action` all four rows).
- **F7:** progress reports are ordered low-water marks delivered as
  scheduled messages **after** the blocking whole-body fetch, not live
  per-chunk progress during transfer (bounded limitation, N6).
- **F11:** offset refresh is an hour-bucket DST guard over a precomputed
  `known_zones` cache; the hot path no longer clones/scans `AppState`
  per message (N4).
- **Focus (G4):** the R1 "~250 ms" figure is superseded by the R2 probe
  above (~280–350 ms, restore + foreground observed).

`verification/phase-R1.md` was not edited (per brief); these corrections
live here.

## Coverage delta

- FR-7 (recitation follow/active state): natural-end composition test
  (114/6 terminal state) — N2.
- FR-12 (scheduler/adhan): tick adhan-failure records localized
  `adhan_error` — N9/N10.
- FR-14/15 (reader/today surfaces): localized failure headlines in EN+ID
  with lockstep catalog parity — N9.
- FR-16 (settings/timezone): precomputed zones + cheap guard with F11
  DST/fixed-zone regression tests green — N4/N10 tzdata coverage.
- FR-17 (autostart): live register/read/clear against `RafiqBloodTest`,
  production value untouched — N5.
- FR-19 (updater): failure-marker lifecycle and startup decision —
  N1/N10.
- NFR-4 (single-instance robustness): live exit/restore/foreground
  probe — N7.
- NFR-6 (cwd-independent asset resolution): exe-relative candidates +
  absolute-root `adhan_asset_ok` test — N10.
- AC-11 (backup integrity): unique filenames (N8) and localized
  failure statuses (N9) with the F10 checksum-verifiable export test
  still green.

Residual gaps unchanged and out of R2 scope: G3 (tray click-to-focus),
G5 (close-to-tray), G11 — as recorded in `review.md`.

## Deviations

- No files outside `blood/**` were touched except this evidence file.
  No `package.blood` changes (no new dependencies, capabilities, FFI
  symbols, or libraries); the N7 probe used PowerShell P/Invoke only.
- One interim `blood lint` warning batch on new code (4 warnings:
  redundant copy, clone-in-loop, literal clone, empty catch) was fixed
  in code rather than by extending `blood-lint.json`; the allow list is
  unchanged.
- N11 (stale metadata progress in `metadata.json`) is primary-only and
  was not touched.

## Rework (primary-requested follow-ups)

Three items the first pass recorded incompletely, fixed on the same
branch after primary verified the gate green:

1. **N5 documentation (README/PARITY).** Both files now state the
   default `blood test` gate is hermetic (fake hosts only: no audio
   device, no registry writes), give the exact opt-in commands
   (`$env:RAFIQ_LIVE_OS_TESTS="1"; blood test 'rafiq.platform.live host opens bundled adhan mp3 and reports playing' --engine native`
   and the autostart equivalent), explain the autostart live test uses
   the distinct `RafiqBloodTest` HKCU Run value (never production
   `RafiqBlood`, cleared before/after) and the cwd/exe-relative MP3
   resolution, and record the post-run registry check (both values
   absent). The README smoke-checklist MP3 line no longer implies the
   live test runs in the default gate; PARITY F5/F17 rows and the
   Verification basis say the same, and PARITY's stale `314 tests`
   count now reads 347.
2. **N1/N9 locale ordering.** `run_app` set the retained-pending
   `settings_update_apply_failed` notice before `hydrate`, when
   `w.app.locale` was still the default English, so an Indonesian
   user saw English. The decision flag is now captured pre-hydrate
   and `set_apply_failed_notice` runs immediately after `hydrate`
   (which loads the persisted locale and does not clear the notice).
   New test `apply-failed notice uses the hydrated locale (rework N1)`
   asserts the notice equals the `Locale.Id` catalog text and differs
   from the English text when the hydrated locale is Indonesian.
3. **AlreadyRunning focus honesty (N7).** The discarded `let _ =
   focused` is replaced by `record_focus_outcome(data_dir, ok)` at
   all four handoff sites (fast probe + mutex branch, in both
   `run_app` and `main`'s Windows early exit): a failed focus writes
   `single-instance-focus-failed.txt` in the data dir, a successful
   focus removes a stale note. Exit code (`0`) and verified success
   behavior are unchanged. README/PARITY now describe focus as
   best-effort (Windows foreground rules can deny it), and PARITY G4
   records the note file. New test `focus outcome note is written on
   failure and cleared on success (rework N7)` covers the helper.

Rework gate (final code): `blood check` ok; `blood lint` exit 0
(advice-only; raw `rtk proxy blood lint` also exit 0);
`blood test` 347 passed / 0 failed (345 + 2 rework tests);
`blood build rafiq.main -o build/rafiq.exe` ok. The rebuilt exe was
also smoke-checked live with an isolated `RAFIQ_BLOOD_DATA_DIR`: the
first instance stayed running, the second launch exited `0` in
213 ms, no `single-instance-focus-failed.txt` was written (focus
attempt succeeded), and the first instance closed cleanly. The
first-pass gated live-test evidence above stands unchanged.
Final tidy: the hydrated-locale test now opens its SQLite DB under a
`TempDir` (standard nested-provide pattern) instead of a cwd-relative
`unused-r2-rework.db`; the stray file was deleted and `git status`
stays clean after `blood test` — gate re-run green (check ok, raw
lint exit 0 with zero warnings, 347 passed, build ok).

## Primary verification

Verified independently by primary on 2027-01-01 at head 61f6043957f0533955c239028cd76a0d0ad46f6c (worktree clean, base 6e22a5688581b42990ff25303ec7961f622d51e6, 13 files changed under lood/**, +908/-128):

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static | `cd blood && blood check` | 0 | ok: check |
| lint | `cd blood && rtk proxy blood lint` | 0 | advice-only; zero warning/error-severity findings; allow list unchanged |
| unit/native | `cd blood && blood test` | 0 | picked=347 executed=163 passed=347 failed=0 skipped=0 refused=0 cached=184 (default cohort runner executed; no env override needed) |
| build | `cd blood && blood build rafiq.main -o build/rafiq.exe` | 0 | ok: built rafiq.main -> build/rafiq.exe |

Primary notes:
- Re-ran the gate after the rework commits 480b94b, 95eafa2, 61f6043 (docs locale notice/focus note + docs + evidence). All green.
- R2 tasks checked against code/tests/evidence: N1 failure marker + UpdaterStartupAction + post-hydrate localized notice (tests: updater startup action, prepare clears marker, hydrated-locale notice); N2 surah 114 natural-end stop test; N3 tokenized heartbeat (InternalHeartbeat, generation bump on play/stop, stale drop, no duplicate scheduling); N4 precomputed known_zones + cheap scalar/bucket guard; N5 live tests opt-in RAFIQ_LIVE_OS_TESTS=1, RafiqBloodTest, cleanup, docs; N6 scheduled progress/Done + honest bounded sync-fetch limitation; N7 live foreground probe (minimized restore -> foreground) + focus outcome note file + corrected docs; N8 unique backup names; N9 EN/ID catalog keys + parity + hydrated locale; N10 added tests for updater failure/adhan tick/tzdata/asset-root. N11 metadata aligned by primary on acceptance.
- Accepted deviations: none outside lood/** except this evidence file; lood/package.blood unchanged.
- Residual documented limitations: G3/G5/G11 tray/close-to-tray platform limits, G6 placeholder updater URL, G14 real-CDN/human-audible checks, N6 synchronous whole-body download limitation. Recorded honestly in PARITY/README/evidence.
- Squash guard: all 9 R2 commits reported; can_squash true before acceptance.
