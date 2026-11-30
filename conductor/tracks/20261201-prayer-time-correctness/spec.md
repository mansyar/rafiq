# Fix prayer-time timezone correctness — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Rafiq calculates prayer times as UTC instants but currently renders, reminds, and dates them through inconsistent implicit zones. This track introduces one explicit location-timezone contract: city locations use their IANA zone; manual coordinates use the device zone and say so; every display, notification, prompt, and log date uses that same zone. Prayer calculation and stored UTC values remain unchanged.

## Problem / Motivation

A user who selects a city in a different timezone from the computer sees times in the computer's zone while the UI claims the city's zone. Notifications always print UTC. Prayer prompts and log entries use the computer's calendar date, and the backend validates logs against the computer's date. Manual-coordinate users receive an unlabelled UTC zone.

These inconsistencies make a trust-critical feature look wrong even when the underlying prayer calculation is correct. The failure is worst for travellers, users who select a city other than their device location, and users near a date boundary.

## Goals & Success Metrics

- **Goal:** Every user-visible prayer time, reminder, prompt date, and log date uses the selected location's timezone, with manual coordinates explicitly using the device timezone.
- **Metric:** No user-visible prayer formatting path relies on the implicit host zone; dedicated tests prove city display, manual display, notification text, date boundaries, and DST behaviour.
- **Metric:** Prayer instants and the MWL fixture are unchanged.

## Scope

### In Scope

- An explicit timezone contract on the resolved location.
- City IANA timezone propagation to all prayer-time displays.
- Manual coordinates using the device IANA timezone, labelled “Device timezone”.
- Location-local notification text with an explicit timezone label.
- Location-local dates for prayer prompts, log entries, and backend log validation.
- English and Indonesian labels for the new timezone text.
- Deterministic tests that do not depend on the host machine's zone.

### Out of Scope

- A manual timezone override, adhan settings, or high-latitude controls.
- Scheduler reconciliation after sleep, wake, or clock changes.
- Changing prayer calculation methods, parameters, or stored UTC instants.
- Database schema changes or data migration.
- A redesign of the Today, prayer prompt, or log screens.

## Bug Details

- **Reproduction steps:**
  1. Set the computer timezone to UTC and select Jakarta (`Asia/Jakarta`).
  2. Open Today and compare the displayed times with the `Asia/Jakarta` footnote.
  3. Trigger a test prayer notification for Jakarta.
  4. Move the device calendar date one day behind or ahead of the city date and open the prayer prompt or log page.
- **Expected behavior:** Displayed times match Jakarta local time, notifications show Jakarta local time with an `Asia/Jakarta` label, and prompts/logs use the Jakarta date.
- **Actual behavior:** Displayed times use the device zone, notifications always print UTC, and prompts/logs use the device date. The backend also validates the seven-day log window with the device date.
- **Root-cause hypothesis:** `formatPrayerTime` calls `Intl.DateTimeFormat` without `timeZone`; `fire_prayer` hardcodes `%H:%M UTC`; `todayDateString` and `log_prayer_impl` use device-local dates; manual coordinates are assigned `UTC` without an explicit source label.
- **Regression test:** New tests for city display under a differing host zone, notification text, manual-coordinate labelling, a city/device date mismatch, and a DST transition must fail on the pre-fix code and pass after the fix.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | A resolved location exposes an explicit timezone and its source: an IANA city zone, or the device IANA zone for manual coordinates with a manual/device label. | must |
| FR-2 | The Today prayer list, next-prayer display, and prayer prompt format prayer instants with the location timezone, never the implicit host zone. | must |
| FR-3 | Today identifies the active timezone; manual coordinates display “Device timezone” together with the IANA zone. | must |
| FR-4 | Prayer notifications show the location-local `HH:mm` with an explicit timezone label; UTC appears only when the location is actually UTC. | must |
| FR-5 | Prayer prompts and log entries use the location-local calendar date, and the backend seven-day lookback validates against that same zone. | must |
| FR-6 | Prayer instants, calculation methods, and stored UTC values remain unchanged. | must |
| FR-7 | An unresolvable timezone falls back to UTC with an explicit UTC label instead of silently using the host zone. | should |
| FR-8 | New timezone labels are available in both English and Indonesian. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Timezone behaviour is deterministic for a fixed instant and does not depend on the test host's zone. |
| NFR-2 | DST transitions format correctly in both directions, and calendar dates remain valid across the transition. |
| NFR-3 | No network, telemetry, or new runtime dependency is introduced. |
| NFR-4 | Timezone formatting remains negligible in existing render and notification paths. |
| NFR-5 | The existing Rust and Vitest suites continue to pass, alongside the new regression tests. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | With the host in UTC and the city in `Asia/Jakarta`, every Today time matches Jakarta local time. | FR-1, FR-2 |
| AC-2 | A Jakarta notification shows local time and an `Asia/Jakarta` label, not UTC. | FR-4 |
| AC-3 | Manual coordinates display in the device zone and are labelled “Device timezone”. | FR-1, FR-3 |
| AC-4 | When the city date differs from the device date, the prompt and log use the city date, and the backend accepts that date. | FR-5 |
| AC-5 | A DST transition produces the correct local clock time and calendar date. | FR-2, FR-5, NFR-2 |
| AC-6 | The MWL fixture remains within one minute, and prayer instants are unchanged from the pre-fix values. | FR-6 |
| AC-7 | EN/ID catalogs remain in parity, and the full configured gate passes. | FR-8, NFR-5 |

## Edge Cases

- Device timezone equals the city timezone.
- City-local date is ahead of or behind the device date.
- Manual coordinates when the device timezone changes while the app is running.
- DST spring-forward and fall-back boundaries.
- A stored city or manual timezone that is invalid or missing.
- Logging at the seven-day lookback boundary in a non-device zone.
- Locations that are genuinely in UTC.

## Dependencies

- **Tracks:** none.
- **External:** none.
- **Unblocks:** RM-3, scheduler resilience.

## Open Questions & Assumptions

- **Assumption:** City database timezones are valid IANA identifiers; invalid values use the explicit UTC fallback.
- **Assumption:** Notification labels use the IANA identifier, for example `Asia/Jakarta`.
- **Assumption:** “Device timezone” is the correct temporary contract for manual coordinates until the prayer-preferences track adds an override.
- **Assumption:** No database migration is required because only derived display and validation behaviour changes.

## References

- `conductor/product.md` — release 1.3.0, prayer-time correctness
- `src/lib/prayer.ts` — display and date helpers
- `src-tauri/src/scheduler/mod.rs` — notification text
- `src-tauri/src/commands.rs` — stored-location resolution and log lookback
- `crates/rafiq-core/src/city/mod.rs` — resolved-location contract
- `crates/rafiq-core/src/prayer/mod.rs` — prayer calculations and fixtures
