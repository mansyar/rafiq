# Phase R1 verification — Review round 1 fixes

- Track: `20261201-prayer-time-correctness`
- Branch: `fix/20261201-prayer-time-correctness`
- Phase base: `96890c275e1a69854c5762a89698e3bdb03a6a21`
- Date: 2026-12-01

## Findings addressed

| ID | Fix | Evidence |
| --- | --- | --- |
| F1 | Tray next-prayer row and tooltip now format in the stored location's IANA zone, not the host zone. `zone_offset_at(zone, instant)` resolves the zone via `jiff::tz::TimeZone::get` + `to_offset(...).seconds()`; an invalid zone falls back to UTC (0), never the host. `refresh_once` takes the DB lock once, reads the stored location alongside `compute_next_prayer`, and maps the lookup explicitly: `Ok(Some)` → location zone, `Ok(None)` → device offset, `Err(_)` → UTC (see follow-up below). | `tray::tests::zone_offset_renders_location_time_not_host_time` (Jakarta 09:30Z → 16:30, Los Angeles → 02:30), `tray::tests::zone_offset_invalid_zone_falls_back_to_utc` (→ 09:30 UTC), `tray::tests::tray_offset_uses_location_zone_device_offset_or_utc_never_host` (error arm → UTC, not the +07:00 host offset). Menu order, labels, placeholder and scheduling untouched. |
| F2 | Log history month is derived from the resolved-location date. `selectedMonth` is `LogMonth \| null` (`null` = follow the location); `shownMonth = selectedMonth ?? currentMonth` drives the query key/fn, heading, calendar, Today/prev/next guards. The month query is gated on `!locationQuery.isPending`, so a future device month is never requested before the location settles. | `src/pages/log.test.tsx` → `shows the location month before the device month has rolled over`: device `2026-09-01`, Jakarta `2026-08-31`, asserts `August 2026`, `getLogMonth(2026, 8)`, and no `getLogMonth(2026, 9)` / September heading. Existing navigation tests still pass. |
| F3 | `current_location_today` falls back to `chrono::Local::now().date_naive()` for both `Ok(None)` and `Err(_)`; `log_prayer` still rejects an invalid location. | `commands::tests::log_reads_survive_unresolvable_stored_location` writes an unknown city id under `prayer_location`, then asserts `current_location_today`, `get_log_month_impl`, and `get_log_analytics_impl` all return `Ok`. |
| F4 | Added `resolve_stored_location_with_zone(conn, device_zone)`; `resolve_stored_location` delegates with `TimeZone::system().iana_name()`. Manual locations use the injected zone. | `commands::tests::manual_location_uses_injected_device_zone` (fixed `America/New_York` → `ManualDevice` on any host), `commands::tests::manual_location_follows_device_zone_change` (New York then London between calls → zone changes). The system-zone test remains as a smoke test. |
| F5 | Corrected evidence labels/counts: `phase-4.md` host-zone independence is labelled **NFR-1**; `phase-1.md` now states six core test functions were added with one replacing a renamed test, net +5 (167 → 172). Coverage was run and recorded below. | This file; edited `verification/phase-1.md`, `verification/phase-4.md`. |

## Regression failure on pre-fix code

- Log month (F2): with `src/pages/log.tsx` restored from phase base and the new test kept, `pnpm exec vitest run src/pages/log.test.tsx` failed:
  `TestingLibraryElementError: Unable to find role="heading" and name "August 2026"` in `shows the location month before the device month has rolled over`.
- Invalid-location reads (F3): with `current_location_today` restored to the pre-fix `resolve_stored_location(conn)?` body, `cargo test --lib log_reads_survive_unresolvable_stored_location` failed:
  `called Result::unwrap() on an Err value: "invalid stored location: city not found: does-not-exist"`.
- Tray zone / injectable manual zone (F1, F4): these tests call `tray::zone_offset_at` and `commands::resolve_stored_location_with_zone`, which do not exist at the phase base, so the tests cannot compile against pre-fix code and fail before any assertion.

## F1 follow-up — invalid stored-location tray path

Primary review found that `refresh_once` used `.ok().flatten()` on the location lookup, so `Err(invalid stored location)` became `None` and fell through to the host zone. It now passes the whole `Result` to the pure `tray_offset(resolved, device_offset, instant)` helper in `tray/mod.rs`, which matches explicitly:

- `Ok(Some(location))` → `zone_offset_at(&location.timezone, instant)`
- `Ok(None)` → the device offset
- `Err(_)` → `zone_offset_at("UTC", instant)`, i.e. an explicit UTC offset, never the host zone

The decision is unit-tested without an `AppHandle`: `tray::tests::tray_offset_uses_location_zone_device_offset_or_utc_never_host` feeds a `+07:00` device offset and asserts the error arm is `+00:00` and renders `09:30`. Runtime-level testing of `refresh_once` remains impractical because it requires managed Tauri `TrayHandles`/menu items from a live app; the lookup-to-offset decision is therefore the tested seam, while `zone_offset_at` covers the invalid-IANA fallback.

Exact proof of regression sensitivity: with the helper's error arm temporarily changed to `device_offset` and the focused test rerun, it failed with `left: +07:00`, `right: +00:00` at the UTC assertion; after restoring `zone_offset_at("UTC", instant)` the test passes. Against the phase base the helper does not exist, so this test cannot compile pre-fix.

## Exact gate

Command:

```
pnpm verify && pnpm e2e && pnpm exec vitest run --coverage
```

Exit: `0`

Results:

- `pnpm verify`: Biome checked 141 files with the pre-existing `e2e/recitation.spec.ts:285` unused-parameter warning (no fixes applied); tsc clean; Vitest **30 files / 274 tests passed**; rustfmt and Clippy `-D warnings` clean.
- Rust: **93** app lib + **0** bin + **6** integration + **173** `rafiq-core` tests passed; 0 failed; 0 ignored; 0 doctests.
- `pnpm e2e`: **46 passed** (Chromium, 1 worker).
- `pnpm exec vitest run --coverage`: **30 files / 274 tests passed**, exit `0`. Coverage (v8):

```
Statements   : 82.21% ( 795/967 )
Branches     : 77.99% ( 528/677 )
Functions    : 75.57% ( 229/303 )
Lines        : 83.63% ( 751/898 )
```

`log.tsx` reports 81.30% statements / 78.64% branches / 78.37% functions / 81.81% lines.

Note: the coverage run prints `Loaded vitest@4.1.10 and @vitest/coverage-v8@4.1.11. Running mixed versions is not supported...`. This is a pre-existing dependency range in the repository, not introduced by this phase, and the run still completes with exit `0`.

## Files changed

- `src-tauri/src/tray/mod.rs`
- `src-tauri/src/tray/runtime.rs`
- `src-tauri/src/commands.rs`
- `src/pages/log.tsx`
- `src/pages/log.test.tsx`
- `verification/phase-1.md`
- `verification/phase-4.md`
- `verification/phase-R1.md`

## Primary verification

Independently rerun by the Conductor after reviewing the final diff at `2c8ac47`.

Command:

```powershell
pnpm verify
pnpm e2e
pnpm exec vitest run --coverage
```

Result: **exit 0 for all three**, 209 s total. Log: `.conductor/evidence/phase-R1-primary.log`.

- `pnpm verify`: Biome checked 141 files with only the pre-existing `e2e/recitation.spec.ts:285` unused-parameter warning; `tsc --noEmit` clean; Vitest **30 files / 274 tests**; rustfmt clean; Clippy `-D warnings` clean; Rust **272 tests** (93 `rafiq_lib` + 0 `rafiq` main + 6 storage integration + 173 `rafiq_core`).
- `pnpm e2e`: **46 Playwright tests passed**.
- Coverage: exit 0; statements 82.21%, branches 77.99%, functions 75.57%, lines 83.63%, with the same pre-existing vitest/coverage-v8 mixed-version warning.
- `git diff 96890c2..HEAD --check`: clean.
- Diff scope: only the eight files reported by the phase agent; no Conductor state edited by the subagent.
- Edge-case follow-up confirmed in code: `tray_offset` maps `Ok(Some)` to the location zone, `Ok(None)` to the device offset, and `Err(_)` to explicit UTC, so an invalid stored location cannot leak the host zone.

**Accepted.** Phase R1 is verified at checkpoint `2c8ac47`.
