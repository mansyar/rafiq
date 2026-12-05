# Command Palette and Shortcut Sheet — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Add a global command palette opened with `Cmd/Ctrl+K` to the authenticated app
shell, plus a keyboard-shortcut sheet opened with `?`. The palette navigates all
seven routes, jumps to a surah (optionally to a specific ayah through the
reader's existing `?ayah=` deep link), and logs one of today's prayers as
prayed. It is built as an accessible combobox/listbox dialog and ships under the
project's existing axe and keyboard gate.

## Problem / Motivation

Rafiq has seven routes reachable only through the sidebar, and its only global
keyboard affordance today is per-dialog Escape handling. A keyboard-first user
still has to reach for the mouse to change screen, and the accessibility gate
proves that controls are operable but provides no fast path between them.
Without this feature the app cannot claim keyboard-first use, and RM-13 (the
1.6.0 release) stays blocked on it.

## Goals & Success Metrics

- **Goal:** any route, surah, or today's-prayer action is reachable in three
  keystrokes or fewer from any authenticated screen.
- **Metric:** palette open-to-interactive under 100 ms; zero axe violations of
  any impact in `en` and `id`; the keyboard accessibility spec stays green.

## Scope

### In Scope

- Global `Cmd/Ctrl+K` palette mounted in the authenticated layout.
- Navigation commands for all seven routes.
- Quran commands matching surah name, transliteration or number, with an
  optional ayah that deep-links to `/quran/<id>?ayah=<n>`.
- Five prayer commands that log today as `on_time`, hidden once logged.
- Fuzzy subsequence matching over localized labels and keywords.
- Grouped default list (Navigate / Quran / Prayers), no recents.
- Full keyboard model: arrows, Home/End, Enter, Escape with focus return.
- `?` shortcut sheet documenting global bindings, palette keys and the
  Escape-closes-dialog convention.
- `en` and `id` localization with key parity.
- Unit tests, component tests, an axe spec and keyboard E2E cases.

### Out of Scope

- Recently used commands, session-only or persisted.
- Route hotkeys such as `g`-sequences or `Alt+1..7`.
- `qada` or missed statuses, and logging any date other than today.
- Settings, locale, location or backup commands.
- User-customizable key bindings.
- Availability during onboarding.
- Mobile layouts.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | `Cmd+K` on macOS and `Ctrl+K` elsewhere opens the palette on any authenticated route; Escape closes it and returns focus to the element focused before opening. | must |
| FR-2 | The palette exposes one navigation command per route (Today, Quran, Bookmarks, Reader, Log, Calendar, Settings); Enter navigates and closes. | must |
| FR-3 | Quran commands match a surah by localized name, transliteration or number; an optional ayah suffix (`2:255`, `2 255`, `<surah> 255`) opens `/quran/<id>?ayah=<n>`; a malformed or out-of-range ayah falls back to the surah top. | must |
| FR-4 | Five prayer commands log *today* through the existing `logPrayer`; the app's window rule decides the recorded status (`on_time` inside the prayer's window, `qada` after), a prayer already logged today is not offered, and after execution the palette closes, a localized confirmation that names the recorded status appears in an `aria-live` region, and log/today queries are invalidated. | must |
| FR-5 | Matching is case-insensitive fuzzy subsequence over label plus keywords; an empty query shows the grouped list; no match shows a localized empty state. | must |
| FR-6 | ArrowUp/ArrowDown move the active option, Home/End jump, Enter executes, Escape closes; the active option is scrolled into view and reflected in `aria-activedescendant`; focus stays in the input. | must |
| FR-7 | `?` opens the shortcut sheet when focus is not in a text field; the sheet lists `Cmd/Ctrl+K`, `?`, the palette keys and the Escape convention; Escape closes it and restores focus. | must |
| FR-8 | Every label, keyword, group name, empty state and confirmation exists in both `en` and `id` with identical key sets. | must |
| FR-9 | Palette and sheet are modal dialogs with an accessible name; the input is a combobox with `aria-expanded`, `aria-controls` and `aria-activedescendant`; Tab is contained while open. | must |
| FR-10 | The palette does not open while another modal dialog is open, and `?`/`Cmd+K` are ignored during IME composition. | should |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Open-to-interactive under 100 ms p95 and per-keystroke filtering under 50 ms with roughly 126 commands, measured on the development machine. |
| NFR-2 | No new runtime dependency and no new Tauri command; the IPC contract stays at 51 commands. |
| NFR-3 | Palette and sheet produce zero axe violations of any impact in both locales under `pnpm test:a11y`. |
| NFR-4 | Keyboard-only operable with visible focus, correct focus return, no focus escape, and no dependence on animation. |
| NFR-5 | `en`/`id` locale key parity is preserved and enforced by the existing locale test. |
| NFR-6 | Deterministic ordering: fixed group order, alphabetical within a group using an explicit-locale `localeCompare`. |
| NFR-7 | Opening or closing the palette persists nothing: no settings write and no `prayer_log` row. Only an explicit prayer command writes, exactly one row. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `Ctrl+K` opens the palette on all seven routes; Escape restores focus to the opener. | FR-1 |
| AC-2 | Typing a route label and pressing Enter lands on that route. | FR-2 |
| AC-3 | `2:255` opens `/quran/2?ayah=255` with that ayah scrolled into view; `yasin` opens the surah top; `2:999` falls back to the surah top. | FR-3 |
| AC-4 | `log fajr` records today's Fajr through the window rule (`on_time` when logged inside the window), the command then disappears from the palette, the confirmation names the recorded status, and `/log` shows the row. | FR-4 |
| AC-5 | `tp` matches the Today command; gibberish shows the localized empty state. | FR-5 |
| AC-6 | Arrows, Home/End, Enter and Escape behave as specified, with `aria-activedescendant` tracking and scroll-into-view. | FR-6 |
| AC-7 | `?` on a settled page opens the sheet listing the documented bindings; Escape closes it and restores focus. | FR-7 |
| AC-8 | Every new string renders in both `en` and `id`; the locale parity test passes. | FR-8 |
| AC-9 | axe returns zero violations of any impact for the open palette and sheet in `en` and `id`, and the keyboard traversal audit passes. | FR-9, NFR-3 |
| AC-10 | Opening the palette 20 times leaves `settings` and `prayer_log` counts unchanged; one prayer command adds exactly one row. | NFR-7, FR-4 |

## Edge Cases

- All five prayers already logged: the Prayers group is absent.
- Whitespace-only query: the grouped default list is shown.
- Palette requested while the prayer prompt or a note dialog is open: ignored.
- `?` typed inside the Quran search box, a note textarea or a contenteditable:
  ignored, the character is inserted normally.
- 200-character query: no crash, empty state.
- Executing the command for the route already displayed: closes without a
  navigation loop.
- IME composition in progress: Enter commits the composition, it does not
  execute a command.
- Ayah `0`, a negative number, or one beyond the surah length: surah top.

## Dependencies

- **Tracks:** `20261203-prayer-preferences` (complete, PR #20) supplies prayer
  names, today resolution and `logPrayer`.
- **External:** none.

## Open Questions & Assumptions

- **Assumption:** `logPrayer(prayer, date)` writes status `on_time`, confirmed by
  its signature in `src/lib/log.ts` and the Log page call site.
- **Assumption:** `parseAyahParam` in the reader already rejects out-of-range
  ayahs, so the palette passes only a validated number.
- **Assumption:** the app has no toast system, so confirmation uses an
  `aria-live` region instead of a new dependency.

## References

- Roadmap item RM-11.
- `conductor/archive/20261205-accessibility-audit/` for the axe and keyboard
  gate this track extends.
- `conductor/product.md` V1 features.
## Amendments

- **2026-12-05 — FR-4 / AC-4 (user-approved).** The original text promised
  ``on_time`` for all five prayer commands, which the backend cannot guarantee:
  ``logPrayer`` classifies by the prayer's real window (logged before sunrise is
  ``qada``) and the Log page deliberately allows logging outside the window.
  Forcing ``on_time`` would either hide most prayers or change the IPC contract,
  so the requirement now says the recorded status follows the window rule and the
  confirmation announces it. The five commands stay, and an end-to-end spec
  (``e2e/command-palette.spec.ts``) proves a palette log appears on ``/log``.
  No other ID changed.