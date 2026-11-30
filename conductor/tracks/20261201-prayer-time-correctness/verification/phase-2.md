# Phase 2 Verification — Format all prayer UI in the location timezone

| Field | Value |
| --- | --- |
| Track | `20261201-prayer-time-correctness` — Fix prayer-time timezone correctness |
| Phase | 2 — Format all prayer UI in the location timezone |
| Date | 2026-12-01 |
| Branch | `fix/20261201-prayer-time-correctness` |
| Phase base | `0f3d193bb0a7abfdcf0484deb41fcd1833f3ae92` |
| Phase head | `1eb2c2ee32ca8a8b8c40d0d25468bccc97fd076a` |
| Result | **verified** |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit (targeted) | `pnpm exec vitest run src/lib/prayer.test.ts src/pages/today.test.tsx src/components/prayer-prompt.test.tsx src/pages/log.test.tsx` | 0 | 4 files, 32 tests passed |
| gate | `pnpm check:ui && pnpm test` | 0 | Biome checked 141 files (1 pre-existing warning in `e2e/recitation.spec.ts:285`, non-blocking); `tsc --noEmit` clean; Vitest 30 files / 268 tests passed |

The gate was first run on the completed working tree and failed only on offline formatting/lint
issues in the phase's own files: `prayer-prompt.tsx` line length and `today.test.tsx` import
sort. Both were fixed, then the exact gate above was re-run and exited 0.

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-2 | Every prayer-time display formats the stored instant in the location's IANA zone. | `formatPrayerTime` now requires `timeZone` and passes it to `Intl.DateTimeFormat` with `hourCycle: 'h23'`; both `Today` calls and the prompt pass an explicit zone. Tests `formats a UTC instant in the given IANA zone`, `uses the requested zone rather than the host zone`, `renders midnight as 00:00 (h23 clock)` | pass |
| FR-3 | Today states which timezone is active, including a device label for manual coordinates. | `Timezone` meta row + footnote in `src/pages/today.tsx`; city source shows the IANA zone, `manual_device` shows `Device timezone (<IANA>)`, fallback shows the UTC notice. Tests `formats a city location in its zone and requests the location-local date`, `labels manual coordinates with the device timezone`, `labels the UTC fallback explicitly` | pass |
| FR-8 | Timezone labels exist in both EN and ID. | `today.timezone`, `today.deviceTimezone`, `today.utcFallback` added to `src/i18n/locales/en.json` and `id.json` with matching placeholders | pass |
| AC-1 | Displayed times match the city/device zone rather than the host zone. | `formatPrayerTime(... 'Asia/Jakarta')` → `16:33` from `09:33Z`; `Asia/Jakarta` list renders `04:30`…`19:15` for the Jakarta fixtures; prompt test asserts `12:30 Asia/Jakarta` | pass |
| AC-3 | The Today date and prayer-times request use the location-local calendar date. | `todayDateString(new Date(), resolved.data?.timezone)`; date is part of the query key and the `getPrayerTimes` request (`2025-08-21` while the host clock is `2025-08-20T23:30Z`); footnote shows `Asia/Jakarta • 2025-08-21` | pass |
| AC-7 | EN/ID catalogs and mocks stay consistent with the new contract. | Locale keys in parity; E2E `resolveLocation()` returns `timezone_source` and a runtime device IANA zone for manual locations with `UTC` fallback; all `ResolvedLocation` fixtures updated incl. `src/pages/log.test.tsx` | pass |
| NFR-1 | Tests are independent of the host machine's timezone. | Date tests pin the instant and pass explicit zones (`Asia/Jakarta`, `America/Los_Angeles`, `UTC`); display tests use Jakarta fixtures and assert converted times | pass |
| NFR-4 | Manual locations are covered by tests, not just cities. | `labels manual coordinates with the device timezone`; prompt `timezone_source: 'manual_device'` fixture | pass |

## Tasks

| Task | Status | Evidence |
| --- | --- | --- |
| P2.T1 — Require an explicit `timeZone` in `formatPrayerTime` and update every caller | done | `fix(ui): format prayer displays in the location timezone` (`1eb2c2e`); `src/lib/prayer.ts`, `src/pages/today.tsx`, `src/components/prayer-prompt.tsx` |
| P2.T2 — Show the city zone or “Device timezone (IANA)” in Today and location-related UI | done | same commit: `Timezone` row, source-aware label, footnote no longer requires a city |
| P2.T3 — Add EN/ID timezone labels and keep catalogs in parity | done | same commit: `today.timezone`, `today.deviceTimezone`, `today.utcFallback` in both locales |
| P2.T4 — Add host-zone-independent display and manual-location tests | done | same commit: `src/lib/prayer.test.ts`, new `src/pages/today.test.tsx`, updated `src/components/prayer-prompt.test.tsx` |

## Files Changed

- `src/lib/prayer.ts`
- `src/lib/prayer.test.ts`
- `src/pages/today.tsx`
- `src/pages/today.test.tsx` (new)
- `src/components/prayer-prompt.tsx`
- `src/components/prayer-prompt.test.tsx`
- `src/pages/log.test.tsx`
- `src/i18n/locales/en.json`
- `src/i18n/locales/id.json`
- `e2e/helpers/mock-tauri.ts`
- `conductor/tracks/20261201-prayer-time-correctness/verification/phase-2.md` (this report)

## Deviations

None. All changes are inside the phase `Touches`. `location-picker.tsx` and its test needed no
source change: the brief defines no picker design requirement and its existing tests construct no
`ResolvedLocation`. `src/pages/log.test.tsx` is under `src/pages/**` in the Touches list and only
gained the required `timezone_source` field in its fixtures.

## Notes

- `hourCycle: 'h23'` replaces `hour12: false` so midnight renders as `00:00` rather than `24:00`
  (asserted by `renders midnight as 00:00 (h23 clock)`).
- `todayDateString(now, timeZone?)` keeps the previous host-local behaviour when no zone is given,
  so callers outside this phase are unaffected; with a zone it uses `en-CA` `formatToParts` and
  never reads the host zone.
- The Today footnote now renders whenever a location resolves, not only for cities, and reuses the
  same location-local `date` that keys the request.
- The prompt stores the resolved zone at open time (falling back to literal `UTC` when no location
  resolves) and formats with `i18n.language`, so it does not follow a later language change while
  the prompt is open.
- The E2E manual-location mock reports the runtime device IANA zone with `UTC` fallback, matching
  the Phase 1 app contract instead of a hard-coded `UTC`.
- Biome still reports one pre-existing warning in `e2e/recitation.spec.ts` (unused `page`
  parameter). It is outside this phase's Touches, does not fail `pnpm check:ui`, and is untouched.

## Primary verification

The conductor independently inspected and reran the phase instead of trusting the phase report.

- Date: 2026-12-01
- Code head verified: `1eb2c2e`; docs-only evidence head: `649f10e`
- Scope: `git diff --stat 0f3d193..HEAD` shows 11 files and 409 insertions / 28 deletions, all
  within Touches; the working tree was clean before verification.
- Command: `pnpm check:ui && pnpm test`
- Exit: `0`
- Result: Biome checked 141 files with the same pre-existing `e2e/recitation.spec.ts:285`
  warning, `tsc --noEmit` clean, Vitest 30 files / 268 tests passed (up from 29 / 259).
- Full log: `.conductor/evidence/phase-2-verify.log`
- Test review: the new Today tests freeze the instant at `2025-08-20T23:30:00Z`, assert the
  location-local request date `2025-08-21`, and assert Jakarta, manual-device, and UTC-fallback
  labels. The helper tests pin explicit zones and cover both New York DST directions and `00:00`.
- Diff check: `0f3d193..1eb2c2e` contains only Touches files. The evidence commit contains only
  this report.
