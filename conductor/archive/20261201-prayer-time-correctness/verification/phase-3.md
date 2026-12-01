# Phase 3 verification — Use the location-local calendar date

- **Track:** `20261201-prayer-time-correctness`
- **Branch:** `fix/20261201-prayer-time-correctness`
- **Phase base:** `113efa007bdf38e599c8af9d9be21701d4c019f2`
- **Date:** 2026-12-01
- **Covers:** FR-5, AC-4 (preserves FR-6 instants/stored UTC values and NFR-5)

## Files changed

| File | Change |
| --- | --- |
| `src/lib/log.ts` | `logWindowDates(count, now, timeZone?)` resolves today with `todayDateString` and walks back by calendar labels in UTC |
| `src/lib/log.test.ts` | Fixed-instant Jakarta/Los Angeles window test |
| `src/components/prayer-prompt.tsx` | Resolves location before date/log check; stores `timeZone` + `logDate` in `PromptState`; dismiss/log use stored date |
| `src/components/prayer-prompt.test.tsx` | Location-date log check/`logPrayer`, dismiss key, no-location UTC fallback |
| `src/pages/log.tsx` | Derives `today`/window from `locationQuery.data?.timezone` |
| `src/pages/log.test.tsx` | Jakarta range/analytics/rolling-window test; existing delete assertions unchanged |
| `src-tauri/src/commands.rs` | `date_in_zone`, `current_location_today`; location-zone lookback, month, analytics; tests |

## Tasks

| Task | Status | Evidence |
| --- | --- | --- |
| P3.T1 — timezone-aware today + fixed-instant tests | done | `todayDateString(now, timeZone)` (landed in Phase 2) is now consumed by `logWindowDates`; fixed-instant tests in `log.test.ts` |
| P3.T2 — location-local date in prompt and log page | done | prompt resolves location first and stores `logDate`; log page keys range/analytics/prayer-times/current month off location zone |
| P3.T3 — backend lookback uses resolved location zone | done | `log_prayer_impl` anchors on `date_in_zone(logged_at, &resolved.timezone)`; `get_log_month` wrapper and `get_log_analytics_impl` use `current_location_today` |
| P3.T4 — midnight / 7-day boundary across zones | done | Jakarta vs LA at `2026-08-20T17:30:00Z`; accept `2026-08-14`, reject `2026-08-13`; prompt dismiss key test |

## Gate

Command (exact):

```text
pnpm verify
```

**Exit code: 0**

Frontend portion:

```text
$ pnpm check && pnpm exec tsc --noEmit
$ biome check .
Checked 141 files in 473ms. No fixes applied.
Found 1 warning.            # pre-existing e2e/recitation.spec.ts unused parameter
$ vitest run

 Test Files  30 passed (30)
      Tests  272 passed (272)
```

Rust portion (`cargo fmt --all --check`, Clippy `--all-targets --all-features -D warnings`, then tests):

```text
Finished `dev` profile [unoptimized + debuginfo] target(s) in 6.10s   # clippy
running 81 tests   -> 81 passed; 0 failed (rafiq_lib unit)
running 0 tests    ->  0 passed; 0 failed (rafiq bin)
running 6 tests    ->  6 passed; 0 failed (tests/storage.rs)
running 172 tests  -> 172 passed; 0 failed (rafiq_core unit)
running 0 tests    ->  0 passed; 0 failed (rafiq_lib doctests)
running 0 tests    ->  0 passed; 0 failed (rafiq_core doctests)
```

Workspace Rust total: **259 passed, 0 failed, 0 ignored**.

## AC-4 / edge-case evidence

**Midnight across zones.** At `2026-08-20T17:30:00Z` (00:30 on 21 August in Jakarta):

- `date_in_zone(..., "Asia/Jakarta") == 2026-08-21`
- `date_in_zone(..., "America/Los_Angeles") == 2026-08-20`
- `logWindowDates(7, instant, "Asia/Jakarta")` ends `2026-08-21` (starts `2026-08-15`)
- `logWindowDates(7, instant, "America/Los_Angeles")` ends `2026-08-20` (starts `2026-08-14`)

**Seven-day boundary.** With Jakarta stored and `logged_at = 2026-08-20T17:30:00Z`:

- `log_date = 2026-08-21` accepted (today in Jakarta)
- `log_date = 2026-08-14` accepted (oldest day of the inclusive `0..=7` window)
- `log_date = 2026-08-13` rejected (`outside the 7-day lookback window`)
- No-location rejection remains before any window arithmetic.

**Prompt.** With a resolved Jakarta zone and the device date one day behind, `getPrayerLog`, the dismiss key, and `logPrayer` all use `2026-08-26`; formatting still uses the stored zone. A dismissed prompt stays silent for the same location date without re-querying. No location keeps `needLocation`, formats in explicit `UTC`, and shows the settings hint.

**Log page.** With a resolved Jakarta zone and device date one day behind, the range query ends `2026-08-26` (window starts `2026-08-20`) and the analytics query is keyed `2026-08-26`; both derive from rolling-window/location `today`, not the device date.

**DST/month boundary.** Previous days are built by subtracting 86,400,000 ms from a `Date.UTC` calendar label, not from a zoned instant, so month rollover (tested `2026-08-02` → `2026-07-27`) and DST transitions cannot drop or duplicate a label.

**Preserved.** `log_prayer_impl` still parses `log_date` and computes the window the same way; classification/qada use the unchanged `logged_at`; no stored UTC value, command name/signature, schema, or prayer calculation changed.

## Deviations

None. No files outside Touches were modified. The `pnpm exec biome format` pass touched only `src/pages/log.test.tsx`; `cargo fmt --all` touched only `src-tauri/src/commands.rs` hunks introduced here.

## Notes

- `todayDateString(now, timeZone?)` already existed at the phase base (Phase 2); this phase wires it through the window/prompt/page paths rather than re-adding it.
- The only Biome finding is a pre-existing warning in `e2e/recitation.spec.ts` (`page` unused); it does not fail the gate.
- No month-boundary redirect was added, per the brief; location-local `today` feeds the current-month comparison instead.

## Primary verification

The primary agent independently inspected the Phase 3 range and reran the gate rather than relying on the phase report.

- Starting tree: clean; branch `fix/20261201-prayer-time-correctness`; phase commit `a026d81`; `git diff --check 113efa0..HEAD` exited 0.
- Scope: eight files changed, all in the Phase 3 Touches list; no Conductor state files were touched by the phase.
- Command: `pnpm verify`
- Exit code: **0**
- Elapsed: **48.42 s**
- Results: Biome checked 141 files with only the pre-existing `e2e/recitation.spec.ts:285` warning; tsc clean; Vitest **30 files / 272 tests passed**; workspace rustfmt and Clippy `-D warnings` clean; Rust **259 passed** (81 app + 0 bin + 6 integration + 172 core + 0 doctests).
- Evidence log: `.conductor/evidence/phase-3-verify.log`
- Spot-check: `date_in_zone` maps `2026-08-20T17:30:00Z` to `2026-08-21` in Jakarta and `2026-08-20` in Los Angeles; `log_prayer_impl` resolves the stored location before the inclusive `0..=7` window; `get_log_month` and analytics use the location date.
