# Phase 5 verification — DST, calculation parity, and E2E hardening

- **Track:** `20261201-prayer-time-correctness`
- **Branch:** `fix/20261201-prayer-time-correctness`
- **Phase base:** `7530aaea987cd3b3e190a01db574203e0082d0d2`
- **Date:** 2026-12-01
- **Covers:** FR-6, NFR-2, NFR-5, AC-5, AC-6, AC-7

## Files changed

| File | Task | Change |
| --- | --- | --- |
| `src/lib/prayer.test.ts` | P5.T1 | New `DST clock and calendar date` test tying `formatPrayerTime` and `todayDateString` to the same New York instants |
| `src-tauri/src/scheduler/mod.rs` | P5.T1 | Two fixed-instant `notification_body` DST tests (spring forward, fall back); existing Phase 4 tests untouched |
| `crates/rafiq-core/src/prayer/mod.rs` | P5.T2 | New exact-output MWL regression snapshot test; one-minute reference test untouched |
| `e2e/today.spec.ts` | P5.T3 | New top-level describe with `timezoneId: 'America/Los_Angeles'`, fixed clock, and Jakarta display assertions |
| `conductor/tracks/20261201-prayer-time-correctness/verification/phase-5.md` | P5.T4 | This evidence file |

No production calculation, display, notification, or scheduling code changed. `src/pages/log.test.tsx` was not needed.

## Tasks

| Task | Status | Evidence |
| --- | --- | --- |
| P5.T1 — DST across frontend and backend | done | `prayer.test.ts` asserts `03:30` / `2025-03-09` and `01:30` / `2025-11-02`; scheduler tests assert `Fajr prayer time — 03:30 (America/New_York)` and `Isha prayer time — 01:30 (America/New_York)` for the same instants |
| P5.T2 — exact MWL snapshot | done | `muslim_world_league_exact_instants_match_frozen_snapshot` uses `assert_eq!` on all six RFC3339 strings; values obtained from a temporary `println!` run with `--nocapture`, then the temporary test was removed |
| P5.T3 — E2E display regression | done | New test `today.spec.ts:100`; browser context `America/Los_Angeles`, clock `2026-08-20T17:30:00Z`, selected city Jakarta; asserts `Asia/Jakarta`, `2026-08-21`, Fajr `datetime="2026-08-21T04:50:00Z"`, text `11:50`, and not `04:50` |
| P5.T4 — parity and full gate | done | EN/ID parity cited from `src/lib/locale.test.ts`; gate exit 0; `git diff --check` exit 0 |

## DST evidence

Frontend (`src/lib/prayer.test.ts › DST clock and calendar date`):

| Instant (UTC) | Zone | Expected clock | Actual | Expected date | Actual |
| --- | --- | --- | --- | --- | --- |
| `2025-03-09T07:30:00Z` | `America/New_York` | `03:30` | `03:30` | `2025-03-09` | `2025-03-09` |
| `2025-11-02T06:30:00Z` | `America/New_York` | `01:30` | `01:30` | `2025-11-02` | `2025-11-02` |

Backend (`src-tauri/src/scheduler/mod.rs › scheduler::tests`):

| Test | Instant (UTC) | Zone | Asserted body |
| --- | --- | --- | --- |
| `notification_body_tracks_new_york_spring_forward_clock` | `2025-03-09T07:30:00Z` | `America/New_York` | `Fajr prayer time — 03:30 (America/New_York)` |
| `notification_body_tracks_new_york_fall_back_clock` | `2025-11-02T06:30:00Z` | `America/New_York` | `Isha prayer time — 01:30 (America/New_York)` |

Both use fixed instants, so the host/device zone cannot influence the result. The existing Phase 4 notification-body tests (Jakarta, UTC, manual device zone, invalid zone) remain and pass.

## Exact MWL instants (AC-6)

Fixture: `2015-07-12`, Raleigh `35.7750, -78.6336`, `CalculationMethod::MuslimWorldLeague`.
Exact RFC3339 strings frozen by `muslim_world_league_exact_instants_match_frozen_snapshot`:

```text
fajr    2015-07-12T08:21:00Z
sunrise 2015-07-12T10:07:00Z
dhuhr   2015-07-12T17:21:00Z
asr     2015-07-12T21:09:00Z
maghrib 2015-07-13T00:32:00Z
isha    2015-07-13T02:11:00Z
```

The existing `muslim_world_league_reference_fixture_is_within_one_minute` test is unchanged and still passes. The production calculation code in `crates/rafiq-core/src/prayer/mod.rs` was not modified; only the `#[cfg(test)]` module changed.

## E2E evidence (AC-5, FR-6)

Test: `e2e/today.spec.ts` → `Today follows the selected city zone over the device zone › renders Jakarta prayer times and date while the device is in Los Angeles`.

Setup:

- `test.use({ timezoneId: 'America/Los_Angeles' })` — the browser context is Los Angeles.
- `page.clock.setFixedTime(new Date('2026-08-20T17:30:00Z'))` — 10:30 in Los Angeles, 00:30 on 21 August in Jakarta.
- Mock installed; onboarding skipped; Jakarta selected via `set_location` (`jakarta-id-1`).

Assertions:

| Assertion | Observed |
| --- | --- |
| Active timezone shows `Asia/Jakarta` | visible in the meta row and footnote |
| Location-local date shown | `2026-08-21` (device date would be `2026-08-20`) |
| Mocked Fajr instant | `datetime="2026-08-21T04:50:00Z"` |
| Fajr rendered in Jakarta | `11:50` |
| Device-zone interpretation is not displayed | `04:50` absent from the Fajr row |

Negative control: the test was run once with `Today` temporarily reverted to the device zone (`todayDateString(new Date())` and `Intl.DateTimeFormat().resolvedOptions().timeZone`). Result: **1 failed**, exit code 1, failing at the location-local date assertion. The temporary change was reverted immediately; `git diff --stat` showed no change to `src/pages/today.tsx`.

Existing today tests (`shows notSet warning…`, `daily reflection card…`, `prayer prompt fires…`) were not modified and all pass.

## EN/ID parity (AC-7)

Cited from the existing `src/lib/locale.test.ts` (not duplicated):

- `i18n catalog parity (AC-7) › en and id expose identical key paths` — asserts `Object.keys(idFlat).sort()` equals `Object.keys(enFlat).sort()`.
- `i18n catalog parity (AC-7) › shared keys interpolate the same placeholder tokens`.

Targeted result: `Test Files 1 passed (1)`, `Tests 6 passed (6)`. These are included in the full Vitest run below.

## Gate

Command (exact):

```text
pnpm verify && pnpm e2e
```

**Exit code: 0**
**Elapsed: 207.8 s**

Frontend portion (`pnpm check:ui` then `pnpm test`):

- Biome check + `tsc --noEmit`: clean (gate exited 0).
- Vitest: **30 files passed (30)**, **273 tests passed (273)** (was 272 at the phase base; +1 frontend DST test).

Rust portion (`cargo fmt --all --check`, Clippy `--all-targets --all-features -D warnings`, `cargo test --workspace`):

```text
rafiq_lib unit        87 passed; 0 failed
rafiq bin              0 passed; 0 failed
tests/storage.rs       6 passed; 0 failed
rafiq_core unit      173 passed; 0 failed   (was 172; +1 exact MWL snapshot)
rafiq_lib doctests     0 passed; 0 failed
rafiq_core doctests    0 passed; 0 failed
```

Workspace Rust total: **266 passed, 0 failed, 0 ignored**. `cargo fmt --all --check` and Clippy `-D warnings` both clean (gate exit 0).

Playwright (`pnpm e2e`, 1 worker): **46 passed (2.2 m)** (was 45; +1 new city-zone test). New test is #46 in the list.

Whitespace check:

```text
git diff --check
Exit code: 0
```

## Preserved behaviour

- Prayer calculation code and the six MWL instants are unchanged; the new Rust test only freezes their current values.
- Production display logic (`src/pages/today.tsx`) is unchanged; the only edits there were temporary and reverted before commit.
- Notification formatting/firing logic is unchanged; only tests were added.
- No dependency, configuration, localization catalog, or Conductor state file changed.
- The tree is clean after the tests commit and the evidence commit.

## Deviations

None. All changes fall within the Touches list.

## Notes

- The exact MWL values were captured with a temporary `tmp_print_exact_mwl_instants` test (`cargo test -p rafiq-core tmp_print_exact_mwl_instants -- --nocapture`), removed before commit; no values were guessed.
- The E2E test asserts both the instant (`datetime` attribute) and the rendered Jakarta clock, so a future change to either the fetch date or the display zone fails it.
- Evidence log: `%TEMP%\gate-phase5.log` (local run artifact, not committed).

## Primary verification

Conductor independently reran the exact phase gate on `fix/20261201-prayer-time-correctness` at code head `6788bee` (evidence head `fabbce7`):

- `pnpm verify` — **exit 0**. Biome checked 141 files with only the pre-existing `e2e/recitation.spec.ts:285` warning; `tsc --noEmit` clean; Vitest **30 files / 273 tests passed**; workspace `cargo fmt --all --check` clean; Clippy `-D warnings` clean; Rust **266 passed, 0 failed** (87 `rafiq_lib` + 0 `rafiq` bin + 6 `storage` integration + 173 `rafiq_core`, plus 0 doctests).
- `pnpm e2e` — **exit 0**, **46 Playwright tests passed** in 2.2 minutes, including `Today follows the selected city zone over the device zone › renders Jakarta prayer times and date while the device is in Los Angeles`.
- `git diff --check 7530aae..HEAD` — **exit 0**; the phase diff is additive only (248 insertions) across the four test/E2E files and this evidence file.
- Inspected diff: no production calculation, display, notification, or scheduling behaviour changed. Exact MWL assertions match the pre-existing one-minute fixture. The E2E pins the browser context to `America/Los_Angeles` and proves Jakarta `11:50` / `2026-08-21` from the mocked `04:50Z` instant.

Primary verdict: **verified**.
