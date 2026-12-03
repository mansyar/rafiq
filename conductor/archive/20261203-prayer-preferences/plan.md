# Prayer Preferences - Implementation Plan

> **Branch:** `feat/20261203-prayer-preferences`
> **Base:** `main` @ `5b53ea958f4be95fbd7ddcc2cde4bfa759f92ec7`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Preference Model, Persistence, and Prayer Calculation

- **Goal:** A validated, versioned `PrayerPreferences` value round-trips through the settings store, and prayer-time calculation accepts a high-latitude rule and an effective timezone without any Tauri dependency.
- **Depends on:** none
- **Covers:** FR-4 (domain), FR-5, FR-6, FR-9 (storage), NFR-2, NFR-8
- **Touches:** `crates/rafiq-core/src/prayer/mod.rs`, `crates/rafiq-core/src/prayer/preferences.rs` (new), `crates/rafiq-core/src/city/mod.rs`, `crates/rafiq-core/src/storage/settings.rs`, `crates/rafiq-core/src/lib.rs`
- **Verification:** `pnpm check:rust && cargo test -p rafiq-core`
- **Status:** verified
- **Result:** `calculate_prayer_times_with_rule` and `apply_timezone_preference` implemented; 223 core tests pass; schema remains v4.
- **Checkpoint:** `fe4647e5e555ebf4190dd4b7575ddabcc53e0c51`
- **Evidence:** `conductor/tracks/20261203-prayer-preferences/verification/phase-1.md`

- [x] **P1.T1: Define the preference value and its defaults** - covers: FR-1, FR-4, FR-6, FR-9
  - [x] **P1.T1.1:** Add `PrayerPreferences` with five prayer booleans (all default `true`), `volume` (default 100), `timezone` (`Location` or `Fixed { zone }`), `high_latitude_rule`, and an internal schema version.
  - [x] **P1.T1.2:** Implement per-field tolerant deserialization: missing fields take defaults, volume clamps to 0-100, unknown fields are ignored, and an invalid enum/type falls back per field without discarding valid siblings.
  - [x] **P1.T1.3:** Add unit tests for defaults, full round-trip, partial objects, out-of-range volume, invalid nested values, and unknown future fields.
- [x] **P1.T2: Persist preferences in the settings store** - covers: FR-9, NFR-2
  - [x] **P1.T2.1:** Add load/save helpers over `SettingsRepo` using the single key `prayer_preferences`; absent or unreadable JSON returns defaults, and save writes compact JSON atomically through the existing repo.
  - [x] **P1.T2.2:** Test absent, empty, corrupt, partial, and valid-sibling cases, plus a save → load round-trip; prove `SCHEMA_VERSION` stays 4 and a v4 database opens without migration.
- [x] **P1.T3: Thread the high-latitude rule into calculation** - covers: FR-6, NFR-8
  - [x] **P1.T3.1:** Add a `HighLatitudeRule` enum (`middle_of_the_night`, `seventh_of_the_night`, `twilight_angle`) mapping to `adhan::HighLatitudeRule`.
  - [x] **P1.T3.2:** Add `calculate_prayer_times_with_rule`; keep the existing `calculate_prayer_times` delegating to the default so current callers and output are unchanged.
  - [x] **P1.T3.3:** Add a polar fixture proving each rule changes Fajr/Isha and the default matches the pre-track result, plus a low-latitude fixture where the rule is a no-op.
- [x] **P1.T4: Model the effective timezone without changing the base zone** - covers: FR-4, FR-5
  - [x] **P1.T4.1:** Add `TimezoneSource::Override` and `ResolvedLocation.location_timezone` (the city/device/UTC base zone), keeping `timezone` as the effective zone.
  - [x] **P1.T4.2:** Add a pure resolver that applies `Location` or validates `Fixed` against `jiff`, returning the override plus the untouched base zone; invalid zones return `Location` behavior with a diagnostic flag.
  - [x] **P1.T4.3:** Test city, manual-device, UTC fallback, valid override, invalid override, and a DST-crossing zone.

## Phase 2: Commands, Scheduler, and Effective Timezone

- **Goal:** Two typed commands expose preferences, the scheduler reminders only enabled prayers while display targets stay complete, and the override reaches notifications, the tray, and prayer-log dates through the existing resolver.
- **Depends on:** Phase 1
- **Covers:** FR-1, FR-2 (backend), FR-4, FR-5, FR-10, FR-11, NFR-5, NFR-6, NFR-9
- **Touches:** `src-tauri/src/commands.rs`, `src-tauri/src/commands/prayer.rs`, `src-tauri/src/commands/location.rs`, `src-tauri/src/commands/log.rs`, `src-tauri/src/scheduler/mod.rs`, `src-tauri/src/tray/runtime.rs`, `src-tauri/src/tray/mod.rs`
- **Verification:** `pnpm check:rust && cargo test --workspace`
- **Status:** verified
- **Result:** 46-command contract with typed MockRuntime-tested preference commands; effective timezone applied at the resolver; reminder/display split with a fire guard and idle all-off handling; persisted high-latitude rule wired through commands and scheduler. 380 workspace tests pass.
- **Checkpoint:** `2b012e6c969daf318214d66e439e661db1633991`
- **Evidence:** `conductor/tracks/20261203-prayer-preferences/verification/phase-2.md`

- [x] **P2.T1: Add and register the preference commands** - covers: FR-9, NFR-5, NFR-9
  - [x] **P2.T1.1:** Add `get_prayer_preferences` and `set_prayer_preferences` with Rust-side validation and a normalized return value; `set` triggers `request_reschedule()`.
  - [x] **P2.T1.2:** Register both in `commands::register()` and extend the frozen contract to exactly 46 commands in the documented position.
  - [x] **P2.T1.3:** Add a `tauri::test` MockRuntime IPC test that round-trips a partial preference change, clamps volume, rejects invalid input, and proves the reschedule side effect is safe.
- [x] **P2.T2: Apply the effective timezone at the resolver boundary** - covers: FR-4, FR-5
  - [x] **P2.T2.1:** Make `resolve_stored_location` return the effective zone (override when fixed) with `TimezoneSource::Override` and the original `location_timezone`; keep a base-only helper for tests and location selection.
  - [x] **P2.T2.2:** Add tests proving the override reaches `notification_body`, the tray row/tooltip, `current_location_today`, and `log_prayer` classification; prove an invalid override falls back to the location zone.
  - [x] **P2.T2.3:** Keep `get_resolved_location` backward-compatible for the frontend by adding `location_timezone` and the new source value; update its serialization test.
- [x] **P2.T3: Split reminder and display targets** - covers: FR-1, FR-2, FR-10, FR-11
  - [x] **P2.T3.1:** Add `compute_next_reminder` that filters the five prayers by the persisted switches while `compute_next_prayer` keeps returning the next prayer for display.
  - [x] **P2.T3.2:** Switch the scheduler loop to the reminder target, guard `fire_prayer` against a prayer disabled between scheduling and firing, and handle all-prayers-off without error or spin.
  - [x] **P2.T3.3:** Make `get_prayer_times_impl` and the scheduler calculation read the high-latitude rule; assert the default-rule command output is byte-for-byte unchanged against a pre-track fixture, and keep `get_next_prayer` on the display target.
  - [x] **P2.T3.4:** Add tests for one disabled prayer, all disabled, re-enable, global toggles on/off, the in-app prompt, and rescheduling on a preference write.

## Phase 3: Settings Card and Today Indicators

- **Goal:** Users can edit every preference in a keyboard-operable Settings card, and Today marks prayers whose reminders are off without hiding them.
- **Depends on:** Phase 2
- **Covers:** FR-2, FR-3 (UI), FR-4 (UI), FR-6 (UI), FR-8, FR-12, NFR-4
- **Touches:** `src/lib/prayer.ts`, `src/lib/prayer-preferences.ts` (new), `src/pages/settings.tsx`, `src/pages/settings.test.tsx`, `src/pages/today.tsx`, `src/pages/today.test.tsx`, `src/i18n/locales/en.json`, `src/i18n/locales/id.json`, frontend test fixtures that construct `ResolvedLocation`
- **Verification:** `pnpm check:ui && pnpm test`
- **Status:** verified
- **Result:** Typed frontend preference contract, Prayer Reminders Settings card with five per-prayer switches, master toggles, volume, validated timezone override, and high-latitude select, plus a non-color Today bell marker. Biome, TypeScript, and 417 Vitest tests pass.
- **Checkpoint:** `a60523faf191761f0fcefdde1135026a490028bc`
- **Evidence:** `conductor/tracks/20261203-prayer-preferences/verification/phase-3.md`

- [x] **P3.T1: Add typed frontend preference access** - covers: FR-9
  - [x] **P3.T1.1:** Add `src/lib/prayer-preferences.ts` with the mirrored types, defaults, `getPrayerPreferences`, `setPrayerPreferences`, and stable query keys.
  - [x] **P3.T1.2:** Extend `ResolvedLocation` with `location_timezone` and the `override` source; update fixtures and the `formatPrayerTime` tests without changing their expected offsets.
  - [x] **P3.T1.3:** Unit-test the wrappers' defaults, partial payloads, and query-key stability.
- [x] **P3.T2: Build the Prayer reminders card** - covers: FR-1, FR-3, FR-4, FR-6, FR-8, NFR-4
  - [x] **P3.T2.1:** Add five labeled switch buttons in prayer order, with the global toggles kept above as masters and helper text explaining that times remain visible when reminders are off.
  - [x] **P3.T2.2:** Add a native range input for volume 0-100 with a live numeric output, a timezone control that defaults to the location zone and accepts a validated IANA zone with suggestions, and a high-latitude select with short explanations.
  - [x] **P3.T2.3:** Wire mutations through TanStack Query, show field-level errors without dropping the rest of the form, and disable controls only while their own mutation is pending.
  - [x] **P3.T2.4:** Component-test the default render, each mutation, invalid timezone feedback, keyboard operation, and the accessible names of every control.
- [x] **P3.T3: Mark disabled reminders on Today and finish i18n** - covers: FR-2, FR-12
  - [x] **P3.T3.1:** Add a subtle non-color-only muted-bell indicator with an accessible label for each disabled prayer; keep the row, time, and next-prayer state unchanged.
  - [x] **P3.T3.2:** Add the override timezone label and keep the location-zone helper honest when an override is active.
  - [x] **P3.T3.3:** Add all EN/ID strings under `settings.prayerPreferences.*` and `today.*`, and extend the parity test.

## Phase 4: Adhan Replacement, Volume, and Preview

- **Goal:** The approved CC0 recording ships, adhan playback uses the persisted volume, and the Settings preview plays the same recording without leaking the old asset.
- **Depends on:** Phase 3
- **Covers:** FR-3, FR-7, AC-3, AC-6, NFR-3
- **Touches:** `src/assets/audio/adhan.mp3`, `src/assets/audio/ATTRIBUTION.md`, `ATTRIBUTION.md`, `src/components/adhan-player.tsx`, `src/components/adhan-player.test.tsx`, `src/pages/settings.tsx`, `src/pages/settings.test.tsx`, `e2e/prayer-preferences.spec.ts` (new), `e2e/mock.ts` or the existing mock helper
- **Verification:** `pnpm check:ui && pnpm test && pnpm build && pnpm e2e`
- **Status:** verified
- **Result:** PASS - approved CC0 recording bundled (2,465,167 bytes, SHA-256 `8A81E876...08C5`); scheduled playback and preview use persisted volume; adhan master gates audio while notifications stay independent; Settings preview and 4 preference E2E tests pass.
- **Checkpoint:** `f137053f2e13b0d6d64e53b387a64f4eeaf2fbb5`
- **Evidence:** `verification/phase-4.md`

- [x] **P4.T1: Replace the bundled recording and its provenance** - covers: FR-7, NFR-7
  - [x] **P4.T1.1:** Replace `adhan.mp3` with the approved Adam-synagda recording (2:34, 128 kbps MP3, SHA-256 `8A81E8761C15836A52853869980374B9671A05FFC352914B5BB60F0FC52D08C5`).
  - [x] **P4.T1.2:** Update the root and audio-directory attribution notes with source URL, CC0 1.0, original file size/hash, transcode details, and verification date; remove the Amman entry.
  - [x] **P4.T1.3:** Prove the old asset is unreferenced and the build emits only the new file.
- [x] **P4.T2: Apply volume and channel semantics in the player** - covers: FR-1, FR-3
  - [x] **P4.T2.1:** Read preferences on each `prayer-time` event, set `audio.volume` from 0-100, and refresh the value when preferences change while mounted.
  - [x] **P4.T2.2:** Change the player guard to the adhan master only (the backend already filters prayers and notification), preserving the blocked-autoplay notice.
  - [x] **P4.T2.3:** Update player tests for volume 0/55/100, global adhan off, blocked playback, cleanup on unmount, and a preference change during playback that does not pause or restart the current adhan.
- [x] **P4.T3: Add the Settings preview and E2E coverage** - covers: FR-3, FR-8
  - [x] **P4.T3.1:** Add a preview button beside the volume control that plays/pauses the bundled recording at the current volume and stops on unmount or card close.
  - [x] **P4.T3.2:** Component-test play, pause, volume application, and cleanup.
  - [x] **P4.T3.3:** Add `e2e/prayer-preferences.spec.ts` covering persistence after reload, a disabled prayer staying visible in Today, volume and timezone edits, high-latitude selection, and the preview control.

## Phase 5: Documentation and Integrated Verification

- **Goal:** The product, stack, and release notes describe the new behavior, and the full track gate passes with evidence.
- **Depends on:** Phase 4
- **Covers:** AC-11, NFR-1, NFR-5, NFR-7
- **Touches:** `CHANGELOG.md`, `README.md`, `conductor/tech-stack.md`, `conductor/product.md`, `conductor/tracks/20261203-prayer-preferences/verification/integrated.md`
- **Verification:** `pnpm verify && pnpm audit:ci && pnpm build && pnpm e2e && pnpm native:smoke`
- **Status:** verified
- **Result:** PASS - docs synchronized (product, tech stack, README, changelog); full gate passed: 427 Vitest, 57 Playwright, native smoke on the packaged exe, 0 advisories, and changed-line coverage 94.4% TS / 91.6% Rust.
- **Checkpoint:** `bee6b4178b8c753a567dcbd9984da8651cbe16cd`
- **Evidence:** `verification/integrated.md`

- [x] **P5.T1: Synchronize the documentation** - covers: AC-11
  - [x] **P5.T1.1:** Update the product feature text for per-prayer reminders, volume, timezone override, high-latitude rule, and the new recording.
  - [x] **P5.T1.2:** Record the 46-command contract, unchanged schema v4, resolver behavior, and audio provenance in `tech-stack.md`; add the `Unreleased` changelog entries and any README feature-list changes.
- [x] **P5.T2: Run the integrated gate and record evidence** - covers: AC-11
  - [x] **P5.T2.1:** Run every command in the phase verification exactly as written and write `verification/integrated.md` with the command table, AC matrix, and the manual OS notification/adhan note.
  - [x] **P5.T2.2:** Confirm the working tree contains only intended track files, the old adhan hash is absent, and the new hash matches the attribution note.

## Phase R1: Review Fixes

- **Goal:** Close every finding from the strict review without changing the approved user-facing scope.
- **Depends on:** Phase 5
- **Covers:** F1-F7; FR-3, FR-4, FR-6, FR-8, FR-9, FR-10, AC-2, AC-4, AC-5, NFR-4, NFR-9
- **Touches:** `src-tauri/src/scheduler/mod.rs`, `src-tauri/src/commands/log.rs`, `src-tauri/src/commands/prayer.rs`, `src/pages/settings.tsx`, `src/pages/settings.test.tsx`, `e2e/helpers/mock-tauri.ts`, `e2e/adhan.spec.ts`, `src/i18n/locales/en.json`, `src/i18n/locales/id.json`
- **Verification:** `pnpm verify && pnpm audit:ci && pnpm build && pnpm e2e && pnpm native:smoke`
- **Status:** verified
- **Result:** PASS - all seven findings closed; full gate passed: 429 Vitest, 58 Playwright, native smoke on the packaged exe, 0 advisories, and changed-line coverage 94.5% TS / 91.8% Rust.
- **Checkpoint:** `68fd347`
- **Evidence:** `verification/phase-R1.md`

- [x] **R1.T1: Enumerate scheduler dates in the effective timezone** - covers: F1, FR-4, FR-10, AC-4
  - [x] **R1.T1.1:** Derive local today/tomorrow from `now` in `loc.timezone` in `compute_next_with`; keep UTC instants and the reminder/display split unchanged.
  - [x] **R1.T1.2:** Add a negative-offset regression test (manual Seattle coordinates with an `America/Los_Angeles` override) proving the next target is the current local day's Isha after UTC midnight, not tomorrow's Fajr; cover both display and reminder targets.
- [x] **R1.T2: Use the high-latitude rule in prayer-log classification** - covers: F2, FR-6, AC-5
  - [x] **R1.T2.1:** Thread `resolve_high_latitude_rule` through `log_prayer_impl` for both the log date and next-day windows.
  - [x] **R1.T2.2:** Add a polar classification test under `SeventhOfTheNight` that fails if the default rule is used.
- [x] **R1.T3: Handle preference-load failure and preview loading in Settings** - covers: F3, F4, FR-3, FR-8, FR-9, NFR-4
  - [x] **R1.T3.1:** Render a visible error and disable every preference control, including preview, when `preferencesQuery.isError`; never build a mutation from fallback defaults.
  - [x] **R1.T3.2:** Disable preview until preference data exists (loading or error) so it cannot start at an assumed volume.
  - [x] **R1.T3.3:** Add Settings tests for a rejected preference load and for preview disabled while loading; add EN/ID strings and keep parity.
- [x] **R1.T4: Freeze the pre-track polar command fixture** - covers: F5, AC-5
  - [x] **R1.T4.1:** Replace the tautological comparison with literal pre-track polar `PrayerTimes` values and assert the default command output exactly; keep the non-default rule assertion.
- [x] **R1.T5: Mirror the Rust preference/adhan contract in the E2E mock** - covers: F6, NFR-9, AC-2
  - [x] **R1.T5.1:** Reject partial `prayers` and unknown fields in `set_prayer_preferences`; gate mocked `prayer-time` on the adhan master.
  - [x] **R1.T5.2:** Extend E2E coverage for adhan-master-off triggering so the mock cannot emit a false playback event.
- [x] **R1.T6: Test the effective "today" helper deterministically** - covers: F7, FR-4, AC-4
  - [x] **R1.T6.1:** Extract a pure `today_in_zone(instant, zone)` helper used by `current_location_today`; test a winter UTC instant that is a different civil date in `Africa/Accra` versus `Pacific/Kiritimati`.
