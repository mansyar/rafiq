# Phase R3 Verification — Review Fixes Final Delta, Round 3 (Q1–Q6)

- **Track:** `20270101-blood-experimental-rewrite` (Blood experimental rewrite)
- **Phase:** R3 — Review Fixes Final Delta Round 3 (third, user-authorized review-fix round)
- **Date:** 2027-01-01
- **Branch:** `refactor/20270101-blood-experimental-rewrite`
- **Base commit:** `994937220c8b9ee1da1e1c89722589e1c0cee900`
- **Head (code) commits:**
  - `906eb59044a64178b36e2b085916b15f05629420` — fix(blood): refresh live sim clock on heartbeat tick (Q1)
  - `f717d250ea3519684545ac29d26be3343e1d994e` — test(blood): regression coverage for Q1, Q4, Q5, Q6
  - `a5ce3dc65b403f9954f28d669d0294a178cca7a1` — docs(blood): correct heartbeat description and bounded download note (Q2, Q3)
- **Result:** PASS — full gate green, live tests pass with clean registry, live smoke clean (exit 0, no lingering process).

## Commands run

| Command (workdir `blood/` unless noted) | Result |
| --- | --- |
| `blood check` | ok (after checker-guided syntax fixes: removed invalid `let mut`, used `try { …? }` block form in the Q6 test) |
| `blood lint` | advice-only output (pre-existing `needless_clone`/`unmarked_copy` advice volume; new Q1 tests add a few `needless_clone` advice lines consistent with the existing suite) |
| raw lint exit code (`blood lint` output discarded, `$LASTEXITCODE`) | `0` |
| `blood test` (default, hermetic) | `ok listed=0 picked=350 executed=165 passed=350 failed=0 skipped=0 refused=0 cached=185` |
| `blood test 'rafiq.every distinct bundled city/default zone strictly loads from assets/tzdata (Q4)' --engine native` | `ok … passed=1` |
| `blood build rafiq.main -o build/rafiq.exe` | `ok: built rafiq.main -> build/rafiq.exe` |
| `RAFIQ_LIVE_OS_TESTS=1 blood test 'rafiq.platform.live host autostart registers and clears HKCU Run value' --engine native` | `ok … passed=1` |
| `RAFIQ_LIVE_OS_TESTS=1 blood test 'rafiq.platform.live host opens bundled adhan mp3 and reports playing' --engine native` | `ok … passed=1` |
| Registry post-check (`HKCU\Software\Microsoft\Windows\CurrentVersion\Run`) | `RafiqBloodTest ABSENT`, `RafiqBlood ABSENT` — no residue; production value never written |
| `git status --porcelain` (repo root, before commits) | only the five touched files modified; no stray artifacts |

## Q1–Q6 resolution

| # | Finding | Resolution | Evidence |
| --- | --- | --- | --- |
| Q1 (High) | Live heartbeat never refreshed `sim_now_secs`; built-app clock froze at startup | New `apply_live_clock(mut w, now_secs)` helper in `blood/main.blood`; the current-generation `InternalHeartbeat` (kind 27) branch calls `apply_live_clock(mut w, real_now_secs())` before `tick`. Kind-1 `SetSimNow` stays deterministic/manual; stale generations still do nothing. Interval logic unchanged (2 s Playing / 30 s idle, generation bumped on play/stop, single chain). | Two new tests in `blood/main_tests.blood`: deterministic helper test (injected Fajr-due instant reaches `scheduler_inputs.now_secs`) and `wrap_on` integration test (stale `InternalHeartbeat(6)` leaves stale clock/playback untouched; current `7` refreshes `sim_now_secs` to within before/after `real_now_secs()` bounds and advances playback, `heartbeat_seq` unchanged). Both pass in the full gate. |
| Q2 | Stale “30-second `SetSimNow` heartbeat” wording | `blood/main.blood` header, heartbeat-branch comment, `blood/README.md` Phase-11 paragraph, and `blood/PARITY.md` F4 row now describe the single tokenized `InternalHeartbeat` chain (2 s playing / 30 s idle, generation bumped on play/stop, live wall-clock refresh per tick). | Docs diff in commit `a5ce3dc`; `grep` for the stale phrasing returns no remaining hits in touched docs/header. |
| Q3 | Bounded download limitation undocumented | README (launch section) and PARITY F8 now state: recitation download performs its whole-body fetch on the UI thread, no progress renders during transfer, only the downloading indicator is visible, progress arrives after the fetch completes (0 to 100). | Docs diff in commit `a5ce3dc`. |
| Q4 | tzdata test accepted fixed-offset fallback | Test helper replaced with strict-only `tz_zone_strictly_resolvable` (Bundled `load_from_dir("assets/tzdata", zone)` must succeed). The Q4 test iterates every distinct zone from `known_zones(content.cities)` (default zones + all city zones) and asserts zero failures. A separate fallback test pins `fixed_zone_fallback_offset_secs` values (Jakarta +07:00, Makassar +08:00, Tokyo +09:00, UTC 0, London/Bogus `None`). | Distinct zone count = **91** (determined by an initial placeholder-assert run printing `91 != 9999`, then pinned as `zones.len() == 91u64`). Targeted Q4 test passes; strict load over all 91 zones succeeds. |
| Q5 | Live autostart test asserted production off (false-fails a legitimately-present production autostart) | `blood/platform/win/win_tests.blood` now snapshots the raw production `RafiqBlood` HKCU Run value before touching anything, writes only the distinct `RafiqBloodTest` value, defers a best-effort test-value clear, clears at the end, and asserts the production snapshot is unchanged (present+equal, or absent both times). Old `prod_on == false` assert removed. | Live test passes with `RAFIQ_LIVE_OS_TESTS=1`; post-run registry check: both `RafiqBloodTest` and `RafiqBlood` absent (production was absent before and after on this machine and was never written). |
| Q6 | Notice test set locale manually instead of exercising post-hydrate ordering | Extracted `apply_startup_action_notice(mut w, action)` in `blood/main.blood`; `run_app` calls it after `hydrate` (the `apply_failed` bool branch was removed). Test persists `language: "id"` settings to a TempDir DB, hydrates a fresh `WrapState` (asserts En before, Id after), then calls the helper with `PreviouslyFailed` and asserts the ID catalog `settings_update_apply_failed` text; `None` leaves status empty; asserts no stray relative `rafiq-blood.db` in cwd. | New Q6 test passes in the full gate. |

## Acceptance coverage

Supports FR-5, FR-8, FR-15, FR-16, FR-1/AC-2, FR-18, FR-14, NFR-4, NFR-6, AC-11, AC-13 as mapped in the Phase R3 brief: Q1 restores the live scheduler clock (FR-5/AC-11 area), Q2/Q3 keep user-facing docs honest (NFR-6), Q4 proves bundled TZif coverage for every shipped zone, Q5 makes the live autostart test production-safe (NFR-4), Q6 proves the retained-pending notice renders in the hydrated persisted locale.

## Live smoke (R3.T6) — recorded as observed

Launched `build/rafiq.exe` from `blood/` with isolated `RAFIQ_BLOOD_DATA_DIR=C:\Users\Ansyar\AppData\Local\Temp\opencode\rafiq-r3-smoke` (fresh dir):

- After 6 s: process running, `MainWindowTitle = "Rafiq"`, non-zero window handle, `Responding = True`.
- After 38 s total (past the 30 s idle heartbeat interval): still running and responding.
- `CloseMainWindow()` returned `True`; process exited within the wait window with **exit code 0**.
- Post-check: no lingering `rafiq` process.

Not observed / not claimed: tray-icon visuals, balloon notifications, audible adhan, a live prayer-due firing (no clock injection into the built app), or live recitation download progress. Heartbeat-tick clock refresh in the built app is proven by the Q1 unit/integration tests; the smoke proves the built app opens, stays alive/responding across the idle heartbeat interval, and shuts down cleanly.

## Deviations

- None from the brief’s `Touches` list. Files changed: `blood/main.blood`, `blood/main_tests.blood`, `blood/platform/win/win_tests.blood`, `blood/README.md`, `blood/PARITY.md`, plus this evidence file.
- During development `blood check` required three checker-guided syntax corrections in the new Q6 test (`let mut` removal; `try { … }` block form with `?` inside). No production-behaviour deviation.
- The Q4 distinct-zone count (91) was obtained from a deliberate placeholder assert run (`91 != 9999`) and then pinned in the test.

## Residual limitations

- Recitation download remains a whole-body UI-thread fetch with no interim progress rendering (now documented, Q3); no streaming/progress fix was in scope.
- Live smoke does not exercise tray clicks, balloon display, audible adhan, or network download; those remain manual/device checks (PARITY G2/G3/G14 unchanged).
- Lint carries a large pre-existing advice backlog (exit 0); new tests follow the existing `.clone()` idiom consistent with neighbouring tests.

## Primary verification

Verified independently by primary on 2027-01-01 at head `a5ce3dc65b403f9954f28d669d0294a178cca7a1` (base `994937220c8b9ee1da1e1c89722589e1c0cee900`, 5 files changed under `blood/**`, +223/-45):

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| static | `cd blood && blood check` | 0 | `ok: check` |
| lint | `cd blood && rtk proxy blood lint` | 0 | advice-only; zero warning/error findings |
| unit/native | `cd blood && blood test` | 0 | `picked=350 executed=165 passed=350 failed=0 skipped=0 refused=0 cached=185`; worktree clean after tests |
| build | `cd blood && blood build rafiq.main -o build/rafiq.exe` | 0 | `ok: built rafiq.main -> build/rafiq.exe` |

Primary notes:
- Q1 verified in code/tests: current-generation kind-27 `InternalHeartbeat` calls `apply_live_clock(mut w, real_now_secs())` before `tick`; stale generations are inert; kind-1 `SetSimNow` remains deterministic. Deterministic helper test + `wrap_on` integration test present.
- Q2/Q3 verified in README/PARITY/main header diff; Q4 strict 91-zone TZif test; Q5 snapshot-unchanged autostart test; Q6 `apply_startup_action_notice` called after `hydrate` with persisted-ID TempDir test.
- Accepted deviations: none outside Touches + evidence. Evidence file was left untracked by subagent (tool restriction at end of turn); committed in this checkpoint.
- Residual limitations recorded honestly: bounded synchronous recitation download, untested interactive tray/balloon/audible/network/CDN, pre-existing lint advice backlog.
- Gate re-run by primary after subagent report; all green. Squash guard: `can_squash` true, worktree clean except this evidence file.
