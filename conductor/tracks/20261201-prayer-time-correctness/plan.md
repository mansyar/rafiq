# Fix prayer-time timezone correctness — Implementation Plan

> **Branch:** `fix/20261201-prayer-time-correctness`
> **Base:** `main` @ `59818a373337bc102032fe374a208b32d07e825d`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Resolve an explicit location timezone

- **Goal:** `ResolvedLocation` distinguishes a city IANA zone, a manual device zone, and an explicit UTC fallback.
- **Depends on:** none
- **Covers:** FR-1, FR-7, NFR-1, NFR-3
- **Touches:** `crates/rafiq-core/src/city/mod.rs`, `src-tauri/src/commands.rs`
- **Verification:** `cargo test -p rafiq-core city:: && pnpm verify`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** ab65307
- **Evidence:** conductor/tracks/20261201-prayer-time-correctness/verification/phase-1.md

- [x] **P1.T1: Add timezone source and label fields to `ResolvedLocation`** — covers: FR-1, NFR-3
- [x] **P1.T2: Resolve manual coordinates from an injected device zone with an explicit UTC fallback** — covers: FR-1, FR-7
- [x] **P1.T3: Supply the device IANA zone through `resolve_stored_location`** — covers: FR-1
- [x] **P1.T4: Test city, manual, fallback, and serialization cases** — covers: FR-1, FR-7, NFR-1

## Phase 2: Format all prayer UI in the location timezone

- **Goal:** Every prayer-time display and footnote uses the explicit location zone, including the manual “Device timezone” label.
- **Depends on:** Phase 1
- **Covers:** FR-2, FR-3, FR-8, AC-1, AC-3, AC-7
- **Touches:** `src/lib/prayer.ts`, `src/lib/prayer.test.ts`, `src/pages/today.tsx`, `src/pages/today.test.tsx`, `src/components/prayer-prompt.tsx`, `src/components/prayer-prompt.test.tsx`, `src/components/location-picker.tsx`, `src/components/location-picker.test.tsx`, `src/i18n/locales/en.json`, `src/i18n/locales/id.json`, `e2e/**`
- **Verification:** `pnpm check:ui && pnpm test`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** c8bd340
- **Evidence:** conductor/tracks/20261201-prayer-time-correctness/verification/phase-2.md

- [x] **P2.T1: Require an explicit `timeZone` in `formatPrayerTime` and update every caller** — covers: FR-2
- [x] **P2.T2: Show the city zone or "Device timezone (IANA)" in Today and location-related UI** — covers: FR-3
- [x] **P2.T3: Add EN/ID timezone labels and keep catalogs in parity** — covers: FR-8, AC-7
- [x] **P2.T4: Add host-zone-independent display and manual-location tests** — covers: AC-1, AC-3, NFR-1, NFR-4

## Phase 3: Use the location-local calendar date

- **Goal:** Prayer prompts, log entries, log-window helpers, analytics dates, and backend lookback validation all use the location-local date.
- **Depends on:** Phase 2
- **Covers:** FR-5, AC-4
- **Touches:** `src/lib/prayer.ts`, `src/lib/prayer.test.ts`, `src/lib/log.ts`, `src/lib/log.test.ts`, `src/components/prayer-prompt.tsx`, `src/components/prayer-prompt.test.tsx`, `src/pages/log.tsx`, `src/pages/log.test.tsx`, `src-tauri/src/commands.rs`, `e2e/**`
- **Verification:** `pnpm verify` — evidence `verification/phase-3.md`
- **Status:** verified

- [x] **P3.T1: Add a timezone-aware `todayDateString` with fixed-instant tests** — covers: FR-5
- [x] **P3.T2: Use the location-local date in the prayer prompt and prayer-log page** — covers: FR-5
- [x] **P3.T3: Replace the backend `chrono::Local` lookback check with the resolved location zone** — covers: FR-5
- [x] **P3.T4: Test midnight and seven-day-boundary behaviour across differing zones** — covers: AC-4

## Phase 4: Format notifications with local time and zone

- **Goal:** Real prayer notifications show location-local `HH:mm` plus the active timezone label.
- **Depends on:** Phase 1
- **Covers:** FR-4, AC-2
- **Touches:** `src-tauri/src/scheduler/mod.rs`, `src-tauri/src/commands.rs`
- **Verification:** `pnpm verify` — evidence `verification/phase-4.md`
- **Status:** verified

- [x] **P4.T1: Add a pure notification formatter using the resolved zone** — covers: FR-4
- [x] **P4.T2: Wire the formatter into `fire_prayer` without changing firing instants** — covers: FR-4
- [x] **P4.T3: Test Jakarta, actual-UTC, and manual-device cases** — covers: AC-2, NFR-4

## Phase 5: DST, calculation parity, and E2E hardening

- **Goal:** Prove DST behaviour, MWL fixture stability, localization parity, and the full desktop flow.
- **Depends on:** Phases 2, 3, 4
- **Covers:** FR-6, NFR-2, NFR-5, AC-5, AC-6, AC-7
- **Touches:** `crates/rafiq-core/src/prayer/mod.rs`, `src-tauri/src/scheduler/mod.rs`, `src/lib/prayer.test.ts`, `src/pages/log.test.tsx`, `e2e/**`
- **Verification:** `pnpm verify && pnpm e2e`
- **Status:** in_progress

- [ ] **P5.T1: Add spring-forward and fall-back tests across frontend and backend** — covers: AC-5, NFR-2
- [ ] **P5.T2: Guard prayer instants against the pre-change MWL fixture** — covers: FR-6, AC-6
- [ ] **P5.T3: Update E2E mocks for the timezone contract and add a display regression** — covers: AC-7
- [ ] **P5.T4: Verify EN/ID parity and the complete gate** — covers: NFR-5, AC-7
