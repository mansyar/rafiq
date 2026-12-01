## Summary

Rafiq now resolves one explicit location timezone and uses it consistently for the Today prayer list, next-prayer display, tray label, notifications, prayer prompt, prayer log, monthly/analytics views, and the backend seven-day lookback. City locations use their IANA zone; manual coordinates use the device IANA zone and are labelled as such; an unresolvable zone falls back explicitly to UTC instead of leaking the host zone.

## Track

- **ID:** `20261201-prayer-time-correctness`
- **Type:** `bug`
- **Spec:** [`conductor/archive/20261201-prayer-time-correctness/spec.md`](conductor/archive/20261201-prayer-time-correctness/spec.md)
- **Plan:** [`conductor/archive/20261201-prayer-time-correctness/plan.md`](conductor/archive/20261201-prayer-time-correctness/plan.md)
- **Review:** [`conductor/archive/20261201-prayer-time-correctness/review.md`](conductor/archive/20261201-prayer-time-correctness/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Resolve an explicit location timezone | Add the timezone/source contract and device-zone injection | verified | `ab65307` | New `TimezoneSource` (`city`, `manual_device`, `utc_fallback`); no new dependency |
| 2: Format all prayer UI in the location timezone | Format Today, next-prayer, and prompt in the location zone | verified | `c8bd340` | Today date and all times keyed by the resolved zone; EN/ID labels |
| 3: Use the location-local calendar date | Use the city date for prompt, log, analytics, and backend validation | verified | `3989dca` | Lookback anchored on `logged_at` in the location zone; UTC storage unchanged |
| 4: Format notifications with local time and zone | Render notification local time with an explicit IANA label | verified | `c1ab8cd` | Invalid zone falls back to labelled UTC; firing instants and payloads unchanged |
| 5: DST, calculation parity, and E2E hardening | Prove DST, MWL parity, EN/ID parity, and city-zone E2E | verified | `1a90363` | Exact MWL snapshot and a Los Angeles device / Jakarta city E2E |
| R1: Review Fixes | Close tray, log-month, invalid-location, and evidence findings | verified | `a16f191` | Tray uses the location zone; log month follows the location date |
| R2: Final Review Fixes | Fix tray DST offset, month cache key, and write rejection | verified | `4413250` | Tray offset resolved at the prayer instant; regression tests prove old behavior fails |

## Requirements

- [x] `FR-1` - Resolved locations expose an IANA timezone and source, with a device-zone contract for manual coordinates.
- [x] `FR-2` - Today, next-prayer, tray, and prompt format instants in the location timezone, never the host zone.
- [x] `FR-3` - Today identifies the active zone and labels manual locations as "Device timezone".
- [x] `FR-4` - Notifications show location-local `HH:mm` with an IANA label; UTC only for genuine UTC locations.
- [x] `FR-5` - Prompts, logs, analytics/month views, and backend lookback use the location-local date.
- [x] `FR-6` - Prayer instants, calculation methods, and stored UTC values are unchanged.
- [x] `FR-7` - Unresolvable zones fall back to explicitly labelled UTC.
- [x] `FR-8` - New timezone labels exist in English and Indonesian.
- [x] `NFR-1` - Timezone behavior is deterministic for a fixed instant and independent of the test host zone.
- [x] `NFR-2` - Spring-forward and fall-back transitions format the correct clock time and date.
- [x] `NFR-3` - No network, telemetry, or new runtime dependency was introduced.
- [x] `NFR-4` - Formatting remains negligible in existing render and notification paths.
- [x] `NFR-5` - Existing Rust, Vitest, and Playwright suites pass with the new regressions.
- [x] `AC-1` - Jakarta Today times match Jakarta, not a UTC host.
- [x] `AC-2` - A Jakarta notification shows Jakarta time and `Asia/Jakarta`.
- [x] `AC-3` - Manual coordinates display the device zone and label.
- [x] `AC-4` - City/device date mismatch uses the city date and the backend accepts it.
- [x] `AC-5` - A DST transition yields the correct local clock time and date.
- [x] `AC-6` - The MWL fixture and frozen prayer instants remain unchanged.
- [x] `AC-7` - EN/ID catalogs remain in parity and the full gate passes.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static + unit + Rust | `pnpm verify` | pass - 276 Vitest, 273 Rust (94 app + 6 integration + 173 core), Biome/tsc/rustfmt/Clippy clean | `conductor/archive/20261201-prayer-time-correctness/verification/integrated.md` |
| coverage | `pnpm exec vitest run --coverage` | pass - 82.21% statements, 77.99% branches, 75.57% functions, 83.63% lines | `conductor/archive/20261201-prayer-time-correctness/verification/phase-R2.md` |
| build | `pnpm build` | pass - production Vite build | `conductor/archive/20261201-prayer-time-correctness/verification/integrated.md` |
| E2E | `pnpm e2e` | pass - 46 Playwright tests | `conductor/archive/20261201-prayer-time-correctness/verification/integrated.md` |
| package | `pnpm tauri build --config .conductor/evidence/tauri-unsigned.json` | pass - MSI 9.56 MiB, NSIS 7.19 MiB | `conductor/archive/20261201-prayer-time-correctness/verification/integrated.md` |

Post-review integrated run at code head `eb5e9a9` passed all five steps in **357.5 s**.

## Review

- **Verdict:** `PASS`
- **Rounds:** 3
- **Fixed:** 9 findings (F1-F9)
- **Accepted/deferred:** 0

## Deviations and risks

- Exact signed updater artifacts were not produced locally because the updater key needs an interactive password. Packaging was proven with the ignored unsigned config; signed release artifacts remain covered by the release workflow.
- The tray decision is tested at the pure `tray_texts` seam; `refresh_once` needs a live Tauri `AppHandle` and is covered by manual smoke plus the direct pass-through.
- Coverage is recorded globally; changed-line coverage is not isolated, and some legacy `log.tsx` branches remain below 80%.
- E2E runs against the mocked Tauri backend, not a packaged binary; desktop packaging is verified separately.
- One pre-existing Biome warning remains in `e2e/recitation.spec.ts:285`.

## Follow-ups

- None.

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No migration or data rollback is required: database schema and stored UTC instants are unchanged.
