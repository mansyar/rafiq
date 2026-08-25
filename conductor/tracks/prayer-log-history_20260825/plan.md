# Implementation Plan: Prayer Log History & Monthly Trends

**Track:** Prayer Log History & Monthly Trends
**Track ID:** `prayer-log-history_20260825`
**Type:** Feature

## Sequencing Rationale

First establish and test selected-month semantics in Rust, then add typed frontend date/query seams, then build the monthly UI and verify it through the deterministic E2E harness and full project gates. The existing seven-day write boundary remains intact throughout.

## Phase 1: Selected-month domain logic and Tauri command [checkpoint: 5b28184]

- [x] Task: Write failing Rust tests for selected-month summary semantics [74ddbfe]
  - [x] Past month includes every calendar day in the month.
  - [x] Current month includes dates only through the local “today” date.
  - [x] Future dates are excluded from current-month totals.
  - [x] On-time, qada, missed, complete-day, and percentage values are correct.
  - [x] Empty months, month boundaries, leap years, and invalid month inputs are covered.
- [x] Task: Implement selected-month summary logic and command [e8a39b7]
  - [x] Extend the existing log domain model with a selected-month summary operation.
  - [x] Reuse the existing SQLite range repository and preserve all-history streak behavior.
  - [x] Validate year/month inputs at the Rust command boundary.
  - [x] Expose the typed command through `commands.rs` and `lib.rs`.
  - [x] Preserve the existing seven-day restriction in `log_prayer_impl`.
- [x] Task: Refactor and verify new Rust logic [cf32e52]
  - [x] Keep the implementation aligned with existing `MonthlySummary` semantics.
  - [x] Add documentation for public command/domain behavior.
  - [x] Verify new logic coverage exceeds 80% and Clippy remains clean.
- [x] Task: Phase Verification & Checkpoint (Refer to `workflow.md`)

## Phase 2: Frontend month navigation and monthly history UI [checkpoint: 05d1352]

- [x] Task: Write failing frontend tests for month/date helpers [002a54c]
  - [x] Generate inclusive ranges for past and current months.
  - [x] Exclude future dates from the current-month range.
  - [x] Verify previous-month, next-month, and Today navigation boundaries.
  - [x] Cover year transitions and leap-year February.
- [x] Task: Implement typed frontend month-query seams [b3ff45b]
  - [x] Add the selected-month summary wrapper to `src/lib/log.ts`.
  - [x] Add tested month/range helpers to the existing log library.
  - [x] Use stable TanStack Query keys for selected-month history and summary.
  - [x] Invalidate selected-month data after existing seven-day writes/deletions.
- [x] Task: Implement the monthly Log experience [1fcc28c]
  - [x] Default to the current local month.
  - [x] Add previous-month, disabled-next-at-current-month, and Today controls.
  - [x] Render the monthly prayer grid for Fajr, Dhuhr, Asr, Maghrib, and Isha.
  - [x] Show on-time, qada, missed, and future-unavailable states with non-color indicators.
  - [x] Keep older history read-only and preserve existing Today/seven-day controls.
  - [x] Show selected-month completion, complete-day, on-time, qada, and missed metrics.
  - [x] Preserve current/best streaks as all-history values.
  - [x] Add loading, retryable error, and empty-month states.
  - [x] Maintain responsive layout, keyboard access, focus visibility, and semantic labels.
- [x] Task: Add and verify English/Indonesian translations [2308a5f]
  - [x] Add navigation, month heading, legend, status, unavailable, empty, and metric strings to both catalogs.
  - [x] Preserve placeholder parity and localized date/month formatting.
- [x] Task: Phase Verification & Checkpoint (Refer to `workflow.md`)

## Phase 3: Integration, regression gates, and cross-surface verification [checkpoint: 02b9123]

- [x] Task: Write failing E2E coverage for monthly history [4d0e0eb]
  - [x] Browse a seeded prior month and verify stored prayer statuses.
  - [x] Verify selected-month metrics and empty-month behavior.
  - [x] Verify Today returns to the current month and future navigation is disabled.
  - [x] Verify historical cells do not expose edit controls.
  - [x] Verify existing seven-day logging behavior remains available.
- [x] Task: Extend the deterministic Tauri mock and complete E2E integration [1f6c993]
  - [x] Support selected-month summary responses and historical fixture dates.
  - [x] Preserve localStorage persistence and deterministic clock behavior.
  - [x] Make the new E2E scenarios pass without weakening product constraints.
- [x] Task: Run automated regression and build gates [1f6c993]
  - [x] Run `pnpm check`.
  - [x] Run `pnpm exec tsc --noEmit`.
  - [x] Run `pnpm build`.
  - [x] Run `pnpm test`.
  - [x] From `src-tauri`, run `cargo fmt --check`.
  - [x] From `src-tauri`, run `cargo clippy --all-targets --all-features -- -D warnings`.
  - [x] From `src-tauri`, run `cargo test`.
  - [x] Run the relevant Playwright E2E suite and the full configured E2E command.
  - [x] Run a packaged Windows build if the environment permits, without changing repository signing configuration.
- [x] Task: Perform manual cross-surface verification [1f6c993]
  - [x] Launch `pnpm tauri dev` and open Log.
  - [x] Verify current-month defaults, past-month navigation, Today, and disabled future navigation.
  - [x] Verify statuses, summaries, empty states, retry behavior, EN/ID labels, keyboard navigation, and screen-reader labels.
  - [x] Verify recent seven-day logging/correction behavior remains unchanged.
  - [x] Confirm no network request is introduced by historical browsing.
- [x] Task: Phase Verification & Checkpoint (Refer to `workflow.md`)

## Review Fixes: Principal-engineer follow-ups

- [x] Task: Apply review findings [b77fac8, 900c48c]
  - [x] Align the E2E analytics fixture with the complete `LogAnalytics` contract.
  - [x] Mark completed track metadata with its final status.
