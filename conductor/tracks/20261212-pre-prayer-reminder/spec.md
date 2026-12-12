# Pre-prayer reminder notification (customizable lead) — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Add an optional pre-prayer reminder: a desktop notification fired a
user-configurable number of minutes before each prayer ("Dhuhr in 10 minutes
— 12:30 (Asia/Jakarta)"), so users get heads-up time to finish work and make
wudu instead of being surprised at the adhan. It reuses the existing Rust
scheduler, notification plugin, per-prayer switches, and settings plumbing;
default off.

## Problem / Motivation

Today the scheduler only signals *at* the prayer instant (in-app prompt,
optional at-time notification, optional adhan). At-time is too late for the
common case: finishing a task, making wudu, and getting ready take several
minutes. A lead-time reminder is the standard pattern in prayer apps and is
the natural third channel on the existing `FireChannels` model.

## Goals & Success Metrics

- **Goal:** with lead N enabled, every per-prayer-enabled prayer produces
  exactly one reminder notification at instant−N, independent of the at-time
  notification/adhan masters.
- **Metric:** AC-1…AC-5 pass; scheduler unit tests cover the two-stage
  target logic, dedupe, and stale-skip; settings UI round-trips the value.

## Scope

### In Scope

- New `reminder_lead_minutes` setting (existing key-value settings store).
- Rust scheduler: reminder target computation and notification-only firing,
  following the existing pure-logic `fire_channels` pattern.
- Settings UI control: Off + presets (5/10/15/30) + custom minutes (1–60),
  en+id strings, immediate reschedule on change.
- Unit tests (Rust) and component/helper tests (TS) for the new behavior.

### Out of Scope

- Per-prayer leads (single global lead only) and snooze/repeat reminders.
- Adhan or in-app prompt at reminder time; at-time behavior unchanged.
- Scheduled OS notifications while the app is closed (same limitation as
  existing notifications; tray/autostart remain the mitigation).
- Quiet hours / DND windows, new dependencies, CI changes.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Setting `reminder_lead_minutes` (integer string in the existing settings store): absent, `0`, negative, or unparseable = off; values `1..=60` = lead in minutes; values `>60` clamp to 60 in Rust. | must |
| FR-2 | For each prayer enabled by its per-prayer switch, when lead > 0 the scheduler fires exactly one desktop notification at `instant − lead`, notification-only (no prompt, no adhan), body naming the prayer, the lead, and the prayer wall-clock time/zone in the existing `notification_body` style. The reminder is independent of the `notification_enabled` master. At-time channels (prompt/notification/adhan) are unchanged. | must |
| FR-3 | No duplicates, no late fires: each (prayer, instant) reminders at most once; if the app starts or resumes at/after `instant − lead`, the missed reminder is skipped (never fired late), while the at-time firing still occurs; when lead exceeds the gap to the previous prayer, events resolve earliest-first with no double-fire of the same instant. | must |
| FR-4 | Settings UI exposes the lead as Off + presets 5/10/15/30 + custom numeric input clamped to 1–60; changing it persists via the existing settings helpers and triggers the existing reschedule path immediately; en+id i18n strings. | must |
| FR-5 | Enabling a non-zero lead goes through the existing notification-permission flow (same as enabling `notification_enabled` today), so the OS prompt appears when the user opts in, not at startup. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | No new dependencies (notification plugin and settings store already present); scheduler additions follow the existing pure-logic + unit-test pattern. |
| NFR-2 | The standard local gate stays green: `pnpm verify` exits 0. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Rust unit tests pass covering: lead parsing/clamping (off cases, 1, 60, >60), two-stage target ordering, once-per-instant dedupe, stale-reminder skip, per-prayer-switch gating. | FR-1, FR-2, FR-3 |
| AC-2 | Reminder notification body format matches the “\<Prayer\> in N minutes — HH:MM (\<zone\>)” pattern (test asserted); at-time title/body unchanged. | FR-2 |
| AC-3 | Settings UI: presets + custom input round-trip the setting (0/5/10/15/30/custom), input clamped 1–60, reschedule triggered on change; en+id strings present; TS tests pass. | FR-4 |
| AC-4 | Enabling lead > 0 invokes the existing permission-request path (code-inspectable call site). | FR-5 |
| AC-5 | `pnpm verify` exits 0. | NFR-2 |

## Edge Cases

- Lead larger than the gap between consecutive prayers (e.g. Maghrib→Isha):
  earliest upcoming event (reminder or prayer) is the retained target; after
  it fires, the next is computed fresh — no instant fires twice.
- App launches inside the lead window: reminder skipped as stale; the prayer
  itself still fires at its instant (FR-3).
- Lead changed while a reminder target is retained: existing reschedule
  signal recomputes the target; an already-fired reminder for the same
  instant does not re-fire after a lead change (watermark).
- Fajr with lead late the previous evening is prevented by the 60-minute cap.

## Dependencies

- **Tracks:** none. Builds on the scheduler from earlier prayer/notification
  work; no prerequisite track.
- **External:** `tauri-plugin-notification` (already a dependency).

## Open Questions & Assumptions

- **Assumption:** `conductor/roadmap.md` Now/Next/Later buckets are empty
  (checked recently); this feature was proposed directly by the user.
- **Assumption:** Rust-side notification strings remain English, matching the
  existing at-time title/body precedent; only Settings UI strings get en+id.

## References

- `src-tauri/src/scheduler/mod.rs` (`FireChannels`, `fire_channels`, `notification_body`, `compute_next_reminder`)
- `src-tauri/src/commands/prayer.rs` (`reschedule_prayer_notifications`, permission flow)
- `src/lib/prayer.ts` (settings toggle helpers, lines ~160–176)
- `src-tauri/Cargo.toml` (`tauri-plugin-notification`), `src-tauri/capabilities/default.json`
