# Phase R2 verification - Final review fixes

- Track: `20261201-prayer-time-correctness`
- Branch: `fix/20261201-prayer-time-correctness`
- Phase base: `2f89a8f7343d5e3916aeaec87134ff5785171aa8`
- Date: 2026-12-01

## Findings to fix

| ID | Severity | Fix | Evidence |
| --- | --- | --- | --- |
| F6 | High | Tray row/tooltip offset is now resolved **at the next prayer instant**. `refresh_once` captures the device offset once and delegates to the pure `tray_texts(labels, next, resolved, device_offset)` helper in `src-tauri/src/tray/mod.rs`; inside the `Some` arm it calls `tray_offset(resolved, device_offset, instant)`. The `None` arm renders the setup placeholder and never computes an offset. `tray_offset` mapping is unchanged: `Ok(Some)` -> location IANA zone, `Ok(None)` -> device offset, `Err(_)` -> explicit UTC. | `tray::tests::tray_texts_takes_offset_at_prayer_instant_across_spring_forward`: `now` = `2026-03-08T05:00Z` (EST, -05:00), prayer = `2026-03-08T10:30Z` (EDT, -04:00); asserts the helper renders `Next: Fajr · 06:30` / `Rafiq — Next: Fajr 06:30`, and guards that the old now-based offset would render `05:30`. Existing `tray_offset`, zone, menu, and countdown tests still pass. |
| F7 | Medium | Month summary query key now includes the location-local `today`: `logQueryKeys.month(year, month, today)` -> `['prayer-log', 'month', year, month, today]`. `LogPage` passes `today` (the resolved-location date) into both the key and unchanged `getLogMonth(year, month)` call. | `src/lib/log.test.ts` -> `re-keys the month summary when the location date moves within the month` (same month, `2026-09-01` vs `2026-09-02`, keys differ) plus updated shape assertion. `src/pages/log.test.tsx` -> `refetches the month summary when the location date moves within the month`: starts on Jakarta `2026-09-01`, `setQueryData(['resolved-location'], Asia/Tokyo)` -> `2026-09-02`, asserts a second `getLogMonth(2026, 9)` call and the new cache key. The existing cross-month test is unchanged and still passes. |
| F8 | Low | `log_reads_survive_unresolvable_stored_location` now also asserts the write path still rejects the same invalid stored city, and that the rejection is the location error rather than an unrelated validation failure. Reads keep succeeding. | `commands::tests::log_reads_survive_unresolvable_stored_location`: after the existing `Ok` read assertions, `log_prayer_impl(&conn, "fajr", today, "2026-09-02T00:00:00Z")` is expected to return `Err` and the message is asserted to contain `invalid stored location`. |

## Regression sensitivity on pre-fix code

- F6: temporarily changing the helper to resolve the offset 5 hours before the prayer instant (simulating the pre-fix `now` offset) made the new test fail:
  `left: "Next: Fajr · 05:30"` vs `right: "Next: Fajr · 06:30"` at `src-tauri/src/tray/mod.rs:310`. With `tray_offset(resolved, device_offset, instant)` restored the test passes. Against the phase base `tray_texts` does not exist, so the test cannot compile pre-fix.
- F7: restoring the old key (`['prayer-log', 'month', year, month]`) and the old `LogPage` call while keeping the new tests produced 3 failures:
  `keeps log query keys stable and invalidatable by the log prefix`, `re-keys the month summary when the location date moves within the month`, and `refetches the month summary when the location date moves within the month` (Vitest: `3 failed | 23 passed`). Restoring the fix makes all 26 pass.
- F8: the assertion is a direct predicate on the strict write path; it fails if `log_prayer_impl` ever becomes lenient for an unresolvable stored location or errors for an unrelated reason (the message check). No production mutation was needed to exercise it.

## Exact gate

Command:

```
pnpm verify && pnpm e2e && pnpm exec vitest run --coverage
```

Exit: `0`

Results:

- `pnpm verify`: Biome checked 141 files with only the pre-existing `e2e/recitation.spec.ts:285` unused-parameter warning (no fixes applied); `tsc --noEmit` clean; Vitest **30 files / 276 tests passed**; rustfmt and Clippy `-D warnings` clean.
- Rust: **94** app lib + **0** bin + **6** integration + **173** `rafiq-core` tests passed; 0 failed; 0 ignored; 0 doctests (273 total).
- `pnpm e2e`: **46 passed** (Chromium, 1 worker).
- `pnpm exec vitest run --coverage`: **30 files / 276 tests passed**, exit `0`. Coverage (v8) is unchanged from Phase R1 because the new executable code is Rust (not part of the v8 report) and the frontend change is one key expression:

```
Statements   : 82.21% ( 795/967 )
Branches     : 77.99% ( 528/677 )
Functions    : 75.57% ( 229/303 )
Lines        : 83.63% ( 751/898 )
```

`src/lib/log.ts` reports 91.30% statements / 91.66% branches / 80.95% functions / 90.69% lines; `src/pages/log.tsx` reports 81.30% / 78.64% / 78.37% / 81.81%.

## Files changed

- `src-tauri/src/tray/mod.rs` - pure `tray_texts` helper + spring-forward regression test.
- `src-tauri/src/tray/runtime.rs` - wire `refresh_once` to the helper, device offset captured once.
- `src-tauri/src/commands.rs` - invalid-location write-rejection assertion.
- `src/lib/log.ts` - month query key includes `today`.
- `src/lib/log.test.ts` - key shape + same-month re-key test.
- `src/pages/log.tsx` - pass `today` into the month key.
- `src/pages/log.test.tsx` - same-month location-change refetch test.
- `conductor/tracks/20261201-prayer-time-correctness/verification/phase-R2.md`

## Residual risk

- F6 is covered at the pure-helper seam (`tray_texts`); `refresh_once` itself still needs a live Tauri `AppHandle` and is covered by the manual smoke checklist (NFR-4), unchanged from Phase R1.
- The offset is resolved from the stored location's IANA zone at the prayer instant; a location change between the DB read and the tick is self-correcting on the next 30 s refresh.
- The frontend `resolved-location` cache remains five minutes, so a mid-session device-zone change can lag briefly; the month key now follows whatever `today` that cache produces.
- Diff-coverage is not isolated per change; the repository records global coverage plus the 80% new-code review policy. The new Rust helper is exercised by the spring-forward test.
## Primary verification

- Date: 2026-12-01T11:33:00+11:00
- Code HEAD verified: `eb5e9a9`
- Working tree was clean before this section was appended.
- Phase diff `2f89a8f..eb5e9a9` contains exactly the eight reported files; no Conductor state, dependency, schema, or command-signature changes.
- F6: `tray_texts` resolves the display offset from the next prayer instant; the New York spring-forward test asserts `06:30` and guards that a now-based offset would render `05:30`.
- F7: `logQueryKeys.month` includes the location-local `today`; same-month Jakarta/Tokyo tests prove a refetch and distinct cache key.
- F8: the invalid-stored-location test asserts reads remain lenient while `log_prayer_impl` still returns `invalid stored location`.

Exact gate rerun by the primary:

```
pnpm verify && pnpm e2e && pnpm exec vitest run --coverage
```

Exit: `0`

- Biome 141 files, only the pre-existing `e2e/recitation.spec.ts:285` warning.
- `tsc --noEmit` clean; Vitest 30 files / 276 tests passed.
- rustfmt and Clippy `-D warnings` clean.
- Rust 273 passed: 94 app lib + 0 bin + 6 integration + 173 `rafiq-core`.
- Playwright 46 passed.
- Coverage: 82.21% statements, 77.99% branches, 75.57% functions, 83.63% lines; exit 0.
- `git diff --check` passed.
