# Adhan stop control — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Scheduled adhan playback (`AdhanPlayer`, hidden `<audio>`) currently plays the
full bundled recording with no way to stop it: dismissing the prayer prompt,
pressing Esc, or dismissing the OS notification does not reach playback, and
the `adhan_enabled` master is only checked at fire time. Add explicit stop
controls — in the prayer prompt, as a minimal playing indicator, and in the
tray menu — so a user can silence the adhan immediately.

## Problem / Motivation

User-reported pain point: "when the notification is dismissed the adhan is
still going. no way to mute or turn it off." Evidence in code:
`src/components/adhan-player.tsx` is documented "No UI chrome — programmatic
playback only" with no stop path; `src/components/prayer-prompt.tsx` dismiss
(Esc/button) is independent of playback; desktop OS notifications deliver no
dismissal event to the app (the prompt docstring notes notifications cannot
carry actions on desktop). The only Stop button in the app is for the Settings
preview (`src/pages/settings.tsx`), never wired to scheduled playback.

## Goals & Success Metrics

- **Goal:** a user can stop a playing adhan within seconds from whichever
  surface they are looking at (prompt, main window, tray).
- **Metric:** AC-1…AC-5 pass; E2E demonstrates stopped (paused + reset) audio
  after invoking the stop control; no change to when adhan fires.

## Scope

### In Scope

- Frontend: shared playback state / stop wiring between `AdhanPlayer` and
  `PrayerPrompt`; minimal "adhan playing" affordance with Stop when the
  prompt is not visible.
- Prompt: Stop button while playing; Dismiss/Esc also stop playback.
- Tray: "Stop adhan" menu item emitting a stop event to the frontend.
- en/id strings; unit + E2E tests.

### Out of Scope

- Reacting to OS notification dismissal (no such event reaches the app on
  desktop — stop surfaces above cover the need).
- Changing scheduler firing semantics, per-prayer switches, volume or
  `adhan_enabled` behaviour; suppressing future prayers after a stop.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | While the adhan is playing and the prayer prompt is visible, the prompt shows a Stop adhan control; activating it pauses and resets playback (and the control disappears once stopped/ended). | must |
| FR-2 | Dismissing the prompt — its Dismiss button or Esc — also stops current adhan playback, preserving existing prompt semantics (dismissed set, no re-prompt this session). | must |
| FR-3 | When the adhan is playing but the prompt is not visible (already-logged prayer, previously dismissed, etc.), a minimal in-window affordance indicates the adhan is playing and offers Stop. | must |
| FR-4 | The tray menu gains a "Stop adhan" item that stops frontend playback via an event; it is a safe no-op when nothing is playing. Enabling it only while playing is optional if playback-state plumbing to Rust proves cheap; otherwise always enabled. | must |
| FR-5 | Stopping affects only the current playback: later prayers still fire normally; stop does not log the prayer and does not change prompt Prayed/logging behaviour. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | No new dependencies; scheduler firing semantics unchanged (Rust diff confined to the tray item + event emission). |
| NFR-2 | `pnpm verify` green; new strings in en + id locales. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | E2E: trigger prayer → adhan playing → activate prompt Stop → audio paused and reset; prompt still offers Prayed/logging afterwards. | FR-1, FR-5 |
| AC-2 | E2E or unit proof: prompt Dismiss/Esc during playback stops the audio. | FR-2 |
| AC-3 | Playing-without-prompt case shows the stop affordance and stops playback (E2E or unit proof). | FR-3 |
| AC-4 | Tray menu contains the stop item; invoking it stops playback (or, if not E2E-able, unit/Rust test + recorded manual-path evidence; no-op when idle covered). | FR-4 |
| AC-5 | `pnpm verify` exits 0. | NFR-2 |

## Edge Cases

- Adhan ends naturally (2:34) while prompt remains: stop affordances disappear.
- Blocked-autoplay notice and scheduled playback stay independent.
- Stop invoked during the pre-prayer reminder window: reminder is notification-only, unaffected.
- Rapid stop/start across two prayers: state resets cleanly per playback.

## Dependencies

- **Tracks:** none. Builds on `AdhanPlayer`/`PrayerPrompt` from the
  prayer-preferences track and the scheduler events unchanged.

## Open Questions & Assumptions

- **Assumption:** `conductor/roadmap.md` Now/Next/Later buckets are empty
  (verified this cycle); proposed from a user-reported pain point.

## References

- `src/components/adhan-player.tsx`, `src/components/prayer-prompt.tsx`
- `src-tauri/src/tray/runtime.rs` (menu items `show`/`quit`, `on_menu_event`)
- `src/pages/settings.tsx` (preview Play/Stop precedent)
- `e2e/adhan.spec.ts`, `src/i18n/locales/{en,id}.json`
