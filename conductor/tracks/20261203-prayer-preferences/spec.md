# Prayer Preferences - Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Give prayer reminders the same care as prayer times. This track adds per-prayer
reminder switches, user-controlled adhan volume, an explicit IANA timezone
override, and a selectable high-latitude rule. It also replaces the bundled
Amman adhan with the approved 2:34 CC0 recording. Every preference is stored
locally, applied consistently to the scheduler, notifications, adhan playback,
Today, the tray, and prayer-log dates, and survives restart without a schema
migration.

## Problem / Motivation

Today the two reminder toggles are global: a user who wants Fajr and Isha only
must either accept all five reminders or turn everything off. The adhan always
plays at full volume, and the only bundled recording is one the user dislikes.
The timezone is inferred from the selected city or the device, which is wrong
for users who travel, live near a border, or keep a device clock in a different
zone. At high latitudes the hardcoded `MiddleOfTheNight` rule can produce
surprising Fajr and Isha times with no way to choose another convention. The
result is either noisy reminders or missed ones, and prayer-log days that do not
match the user's actual day.

## Goals & Success Metrics

- **Goal:** Let each user receive reminders only for the prayers they want, at a
  comfortable volume, on the correct local day.
- **Metric:** All preference fields persist across restart and corrupt input
  falls back to defaults; the scheduler fires only enabled prayers in automated
  tests; the settings card is fully keyboard-operable with EN/ID parity; the
  packaged suite and native smoke remain green.
- **Goal:** Preserve existing behavior for users who change nothing.
- **Metric:** Default preferences reproduce the current output: all five
  prayers enabled, volume 100, location timezone, `MiddleOfTheNight`.

## Scope

### In Scope

- One reminder switch per daily prayer (Fajr, Dhuhr, Asr, Maghrib, Isha),
  layered under the existing global notification and adhan toggles.
- A persisted adhan volume from 0 to 100, applied to playback, with a preview
  control that uses the current volume.
- An explicit timezone override (validated IANA zone) that defaults to the
  location timezone and drives every prayer surface.
- A selectable high-latitude rule: Middle of the Night (default), Seventh of the
  Night, or Twilight Angle.
- Replacement of `src/assets/audio/adhan.mp3` with the approved CC0 recording
  by Adam-synagda, plus attribution updates.
- A "Prayer reminders" card in Settings, with Today indicators for prayers whose
  reminders are off.
- Typed `get_prayer_preferences` / `set_prayer_preferences` commands and
  scheduler rescheduling on change.
- EN/ID strings, component tests, scheduler/core tests, E2E coverage, and the
  full track verification.

### Out of Scope

- Multiple selectable adhan recordings or a custom audio import. Only one
  recording ships, so a picker would have a single option.
- Per-prayer volume or per-prayer sound.
- Changing the calculation method, the seven existing methods, or the city
  database.
- Rewriting historical prayer-log rows when the timezone changes.
- OS notification sound selection, notification actions, or click handling.
- Cloud sync, accounts, telemetry, or any network call.
- A SQLite schema migration. Preferences live in the settings store.
- Mobile layouts.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Provide one persisted reminder switch per daily prayer: Fajr, Dhuhr, Asr, Maghrib, Isha. A switch gates both the OS notification and the adhan for that prayer. The existing global `notification_enabled` and `adhan_enabled` toggles remain masters: a channel fires only when its global toggle and the prayer's switch are both on. | must |
| FR-2 | A prayer with its reminder switch off still appears in Today, the full prayer list, the tray countdown, and prayer times; only its reminders are suppressed. Today marks such a prayer with a muted-bell indicator and an accessible label. | must |
| FR-3 | Provide a persisted adhan volume from 0 to 100 (default 100). The value is clamped and validated; playback uses it. Volume 0 mutes adhan audio but does not suppress the OS notification. A preview/test control plays the bundled recording at the current volume and stops when the card is closed. | must |
| FR-4 | Provide a timezone override that defaults to "Use location timezone". A chosen IANA zone is validated and persisted. It drives prayer-time display, the notification body, the tray label/countdown, and the civil date used for new prayer-log entries and "today". Prayer-time calculation remains astronomical UTC. | must |
| FR-5 | An invalid, unknown, or removed timezone value falls back to the location timezone without blocking startup or the scheduler; the UI shows the fallback rather than silently claiming the invalid zone. | must |
| FR-6 | Provide a high-latitude rule selector with `Middle of the Night` (default), `Seventh of the Night`, and `Twilight Angle`. The choice persists and is passed to prayer-time calculation. The default preserves current output. | must |
| FR-7 | Replace the bundled adhan with the approved 2:34 CC0 recording by Adam-synagda. Remove the old asset, update the root `ATTRIBUTION.md` and the audio asset note with source, license, and SHA-256, and keep the app fully offline. | must |
| FR-8 | Add a "Prayer reminders" card to Settings containing the five switches, volume slider and preview, timezone override, and high-latitude rule. Controls have visible labels, keyboard operation, and accessible names; the card explains that reminders are separate from prayer times. | must |
| FR-9 | Persist all preferences as one versioned JSON value in the existing settings store, exposed through typed `get_prayer_preferences` and `set_prayer_preferences` commands. Missing fields, corrupt JSON, or unknown fields fall back per field without losing valid siblings. | must |
| FR-10 | Reschedule the reminder thread when any preference changes. The scheduler uses an enabled-prayer target, while Today, the tray, and the prayer list keep using the all-prayer target. If every prayer is disabled, no reminder fires and the app does not spin or error. | must |
| FR-11 | Preserve the separate in-app `prayer-fired` prompt behavior for enabled prayers even when both OS notification and adhan channels are globally off, matching today's scheduler contract. | must |
| FR-12 | Keep EN and ID catalogs in parity for every new string, including prayer names, helper text, validation messages, and the muted-reminder label. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Offline and private: no network call, no telemetry, and no storage of location or timezone outside the local database. |
| NFR-2 | Preferences are validated in Rust, not only in the UI. Volume is an integer 0-100; timezone is a supported IANA identifier; high-latitude rule is a closed enum; prayer keys are stable and case-insensitive on read. |
| NFR-3 | Changing preferences must not interrupt a prayer already being logged or an adhan already playing; the next scheduling decision uses the new values. |
| NFR-4 | The settings card meets the project accessibility bar: labeled controls, visible focus, keyboard operation, and no color-only state. |
| NFR-5 | No schema change: `SCHEMA_VERSION` stays 4 and existing v4 databases open without migration. The Tauri command contract grows from 44 to 46 commands, documented in `tech-stack.md`. |
| NFR-6 | Scheduler reads remain bounded: preferences are loaded on reschedule and at wake, not per UI render; no N+1 database reads are introduced. |
| NFR-7 | The replacement audio is bundled, licensed CC0, recorded in `ATTRIBUTION.md` with its SHA-256, and keeps the installer growth near 1 MB after removing the old file. |
| NFR-8 | Behavior is identical on Windows, macOS, and Linux; timezone handling uses the platform's IANA database through the existing `jiff`/`chrono` stack. |
| NFR-9 | New Rust command wrappers and validation branches have real tests, including `tauri::test` MockRuntime IPC coverage, to satisfy the 80% changed-line gate. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | With Fajr off and the other four on, a simulated Fajr emits no OS notification and no `prayer-time` event, while Fajr still appears in Today, the list, and the tray countdown; re-enabling Fajr restores both channels. | FR-1, FR-2, FR-10 |
| AC-2 | With global notification off and global adhan on, enabled prayers produce adhan but no OS notification; with both globals off, enabled prayers still produce the in-app `prayer-fired` prompt and no OS/adhan output. | FR-1, FR-11 |
| AC-3 | Volume 0 persists, clamps values outside 0-100, mutes adhan playback, and leaves the OS notification intact; volume 55 is applied to the audio element after restart. | FR-3, NFR-2 |
| AC-4 | Selecting a valid IANA zone changes Today, the tray label, the notification body, and the civil date of a new prayer-log entry; selecting an invalid zone falls back to the location zone with a visible, accessible message and no crash. | FR-4, FR-5 |
| AC-5 | On a polar fixture, each high-latitude rule produces a distinct Fajr/Isha result, and the default rule matches the pre-track output byte-for-byte at the command boundary. | FR-6 |
| AC-6 | The packaged app plays the new recording, the old asset is absent, and `ATTRIBUTION.md` records the new source, CC0 license, and SHA-256. | FR-7, NFR-7 |
| AC-7 | The Settings card is operable by keyboard, all controls have accessible names, the preview stops on close, and EN/ID key paths plus placeholders match. | FR-8, FR-12, NFR-4 |
| AC-8 | Missing, corrupt, partial, and future-versioned preference JSON all load with per-field defaults; a valid sibling field is preserved; preferences survive an app restart. | FR-9, NFR-2 |
| AC-9 | The command contract is exactly 46 commands; `SCHEMA_VERSION` stays 4; a v4 database opens and round-trips preferences without a migration. | FR-9, NFR-5 |
| AC-10 | Toggling every prayer off leaves the scheduler idle with no error/spin; the tray and Today still show the next prayer time. | FR-10 |
| AC-11 | `pnpm verify`, `pnpm audit:ci`, `pnpm build`, `pnpm e2e`, and Windows `pnpm native:smoke` pass; real OS notification delivery and audible adhan remain the documented manual check. | all |

## Edge Cases

- All five prayer switches off, or all off while both global toggles are on.
- Global notification and adhan both off, with per-prayer switches on.
- Volume exactly 0, exactly 100, 101, -1, fractional, and non-numeric input.
- Timezone set to UTC, a half-hour offset (e.g. `Asia/Kolkata`), a 45-minute
  offset (e.g. `Asia/Kathmandu`), UTC+14, UTC-12, and a zone across a DST
  transition.
- Timezone changes between 23:00 and 01:00, and a prayer logged before and after
  the change; existing rows keep their stored civil date.
- Invalid timezone string, a zone removed from the IANA database, and a valid
  zone with an unexpected casing.
- High-latitude location where Fajr/Isha have no astronomical twilight, and a
  low-latitude location where the rule makes no difference.
- Missing or corrupt `prayer_preferences` JSON; a future version with unknown
  fields; a partial object with one valid and one invalid field.
- Preference change while an adhan is playing; preference change while a prayer
  prompt is open; app restart with the adhan mid-playback.
- Locale switch while the settings card is open.
- Audio asset missing or failing to decode (existing blocked-autoplay notice
  path must still work).

## Dependencies

- **Tracks:** none. Builds on the merged Quran notes track and the current
  scheduler/settings foundation.
- **External:** `adhaan` 0.3.0 high-latitude API (`MiddleOfTheNight`,
  `SeventhOfTheNight`, `TwilightAngle`); `jiff`/`chrono` for IANA timezone
  handling; the approved CC0 audio file
  `https://commons.wikimedia.org/wiki/File:Beautiful_adhan.ogg`
  (Adam-synagda, 2022-04-29, CC0, 1,229,032 bytes, 154.017959 s).

## Open Questions & Assumptions

- **Assumption:** One master switch per prayer gates both channels; the global
  toggles remain masters. Approved 2026-12-03.
- **Assumption:** A disabled prayer remains visible everywhere; only reminders
  are suppressed. Approved 2026-12-03.
- **Assumption:** The timezone override affects every prayer surface, including
  the civil date of new log entries, but does not rewrite historical rows.
- **Assumption:** Volume applies to adhan audio only, not to the OS notification
  sound.
- **Assumption:** Only one recording ships, so no sound picker is built; the
  "sound" change is the bundled replacement. Approved 2026-12-03.
- **Assumption:** `MiddleOfTheNight` remains the default high-latitude rule and
  must reproduce current output.
- **Assumption:** Preferences are stored as one JSON setting value rather than
  five-plus individual keys, so validation and defaults live in one place.
- **Question:** Should the settings card show the resolved location zone next to
  "Use location timezone"? Assumed yes, as read-only helper text.

## References

- `conductor/roadmap.md` RM-7, RM-8.
- `conductor/product.md` V1 Prayer Times + Adhan; Content Licensing Notes.
- `conductor/tech-stack.md` prayer/scheduler/settings notes.
- `src-tauri/src/scheduler/mod.rs`, `src-tauri/src/commands/prayer.rs`,
  `src/components/adhan-player.tsx`, `src/pages/settings.tsx`.
- `crates/rafiq-core/src/prayer/mod.rs`.
- `ATTRIBUTION.md`; `src/assets/audio/ATTRIBUTION.md`.
- `https://commons.wikimedia.org/wiki/File:Beautiful_adhan.ogg`.
- `https://docs.rs/adhaan/0.3.0/adhaan/` (high-latitude rule API).
