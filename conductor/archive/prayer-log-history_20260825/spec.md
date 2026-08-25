# Specification: Prayer Log History & Monthly Trends

## Overview

Extend Rafiq's existing Log screen so users can browse their locally stored prayer history by month and understand a selected month's practice without adding cloud sync, export, or gamification.

The current seven-day logging and correction behavior remains unchanged. Older records are browseable but read-only.

## Functional Requirements

### FR-1: Month navigation

- The Log screen defaults to the current local calendar month.
- Users can navigate to any previously stored or empty past month.
- A **Today** action returns to the current month.
- Previous-month navigation remains available.
- Next-month navigation is disabled when the current month is selected.
- Future dates in the current month are displayed as unavailable and excluded from metrics.

### FR-2: Monthly prayer history grid

- Display one row per day and one column for each obligatory prayer: Fajr, Dhuhr, Asr, Maghrib, and Isha.
- Each cell displays one of:
  - On time
  - Qada
  - Missed/unlogged
  - Unavailable for future dates
- Include a visible legend and accessible text labels; status must not rely on color alone.
- Past months are read-only.
- The existing seven-day logging/correction controls remain unchanged and are not expanded by this track.

### FR-3: Selected-month summary

- Show metrics for the selected month:
  - Complete days
  - Completion percentage
  - On-time prayers and percentage
  - Qada prayers and percentage
  - Missed prayers and percentage
- For the current month, calculate metrics only through the current local date.
- For past months, calculate metrics across the full calendar month.
- Preserve current and best streak semantics as all-history values; do not redefine or gamify them.

### FR-4: Local data and command surface

- Reuse the existing local SQLite prayer-log records and date-range query capability.
- Add only the backend/domain logic needed to calculate a selected month's summary and return its history.
- Validate month/date input at the Rust command boundary.
- Preserve existing database compatibility and the seven-day write restriction.

### FR-5: Localization and accessibility

- Add all new user-facing strings to both English and Indonesian catalogs.
- Localize month names, dates, labels, legends, empty states, and navigation controls.
- Support keyboard navigation, semantic table/grid structure, screen-reader labels, visible focus, and sufficient contrast.

## Non-Functional Requirements

- **Offline-first:** No network calls are introduced.
- **Privacy:** Prayer history remains local to the existing SQLite database.
- **Performance:** A month view and summary remain responsive with years of stored history.
- **Design:** Use existing gold/emerald/ink tokens and calm, reverent presentation; no guilt-inducing or competitive language.
- **Compatibility:** Preserve existing Tauri, React/TypeScript, Rust, SQLite, TanStack Query, and i18n patterns.
- **Testing:** Use TDD for new date/summary/backend logic, with more than 80% coverage for new logic-bearing modules. Add focused UI/E2E coverage where behavior is user-facing.

## Acceptance Criteria

1. The Log screen opens on the current month and displays correct prayer statuses for stored entries.
2. Users can navigate to past months, return to Today, and cannot navigate into future months.
3. A fixture month produces correct complete-day, on-time, qada, missed, and percentage metrics.
4. Current-month metrics exclude future dates; past-month metrics include the full month.
5. Historical months expose no controls that allow logging or modifying entries outside the existing seven-day rule.
6. Existing seven-day logging and current-day correction behavior continues to work.
7. Empty months have a clear localized empty state without errors.
8. English and Indonesian catalogs remain structurally aligned.
9. The view is keyboard accessible, screen-reader understandable, and status is not conveyed by color alone.
10. Frontend checks/build/tests and Rust formatting, Clippy, and tests pass.

## Out of Scope

- Data export, import, backup, or restore.
- Cloud sync, accounts, telemetry, or remote history.
- Charts, rankings, badges, streak gamification, or pressure-oriented messaging.
- Extending the seven-day logging/lookback window.
- Tracking additional prayers or worship activities.
- Broad Log-screen redesign or changes to prayer classification rules.
