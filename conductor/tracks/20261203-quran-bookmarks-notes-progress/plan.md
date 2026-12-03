# Quran Bookmarks, Notes, and Reading Progress — Implementation Plan

> **Branch:** `feat/20261203-quran-bookmarks-notes-progress`
> **Base:** `main` @ `1278a57`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Schema v4 and Quran Notes Storage

- **Goal:** A migrated v4 database stores bookmarks, surah notes, and per-surah progress through validated core operations.
- **Depends on:** none
- **Covers:** FR-1, FR-9, FR-10, FR-11, NFR-4, NFR-6, AC-9, AC-10
- **Touches:** `crates/rafiq-core/src/storage/db.rs`, `crates/rafiq-core/src/storage/mod.rs`, `crates/rafiq-core/src/storage/quran_notes.rs`, `crates/rafiq-core/src/quran/mod.rs`
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **P1.T1: Add migration 4 and the three Quran tables** — covers: FR-1
  - [x] **P1.T1.1: Add table constraints, composite/primary keys, and timestamp columns**
  - [x] **P1.T1.2: Test fresh migration and transactional v3 → v4 upgrade with existing rows preserved**
- [x] **P1.T2: Add core validation and note normalization** — covers: FR-10, NFR-4
  - [x] **P1.T2.1: Validate surah 1..=114 and ayah against bundled surah bounds**
  - [x] **P1.T2.2: Trim notes, treat whitespace-only as cleared, and enforce 500/2,000 limits**
- [x] **P1.T3: Implement repository operations** — covers: FR-9, FR-11
  - [x] **P1.T3.1: Implement bookmark list/upsert/remove/note operations with idempotent writes**
  - [x] **P1.T3.2: Implement surah-note get/set/clear operations**
  - [x] **P1.T3.3: Implement progress upsert/get/summary with deterministic ordering**
  - [x] **P1.T3.4: Test persistence, duplicate writes, boundary values, and missing rows**
- [x] **P1.T4: Run the phase gate and record evidence** — covers: FR-1, FR-9, FR-10

## Phase 2: Tauri Command Family and Contract

- **Goal:** Ten Quran-note commands are registered with friendly validation errors and the command contract is permanently updated.
- **Depends on:** Phase 1
- **Covers:** FR-9, FR-10, NFR-8, AC-9, AC-12
- **Touches:** `src-tauri/src/commands/quran_notes.rs`, `src-tauri/src/commands.rs`
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **P2.T1: Add the ten command wrappers** — covers: FR-9
  - [x] **P2.T1.1: Add `*_impl` functions and thin Tauri wrappers using the shared DB state**
  - [x] **P2.T1.2: Map invalid inputs and storage errors to friendly command errors**
- [x] **P2.T2: Register the module and update the frozen contract** — covers: FR-9, NFR-8
  - [x] **P2.T2.1: Register the commands in the existing order-preserving handler**
  - [x] **P2.T2.2: Update the 34-command contract test to the new 44-command list**
- [x] **P2.T3: Test the command boundary** — covers: FR-10, AC-9
  - [x] **P2.T3.1: Test validation failures, idempotent repeats, and successful roundtrips**
- [x] **P2.T4: Run the phase gate and record evidence** — covers: FR-9, FR-10

## Phase 3: Reader Bookmarks and Notes

- **Goal:** A reader can bookmark an ayah, attach or clear its note, and maintain one surah note from the reader.
- **Depends on:** Phase 2
- **Covers:** FR-2, FR-3, FR-4, FR-12, FR-13, FR-14, FR-15, NFR-1, NFR-2, NFR-5, NFR-10, AC-1, AC-2, AC-3, AC-4, AC-8, AC-11
- **Touches:** `src/lib/quran-notes.ts`, `src/lib/quran-notes.test.ts`, `src/pages/quran-reader.tsx`, `src/pages/quran-reader.test.tsx`, `src/components/quran-bookmark-control.tsx`, `src/components/quran-note-dialog.tsx`, `src/components/quran-surah-note-dialog.tsx`, `src/components/*.test.tsx`, `src/i18n/locales/en.json`, `src/i18n/locales/id.json`
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **P3.T1: Add the frontend data module and query keys** — covers: FR-12
  - [x] **P3.T1.1: Mirror bookmark/note/progress types and invoke wrappers**
  - [x] **P3.T1.2: Add query keys and invalidation helpers with tests**
- [x] **P3.T2: Add ayah bookmark and note controls** — covers: FR-2, FR-3, FR-14
  - [x] **P3.T2.1: Place controls as siblings of the recitation button, not nested inside it**
  - [x] **P3.T2.2: Persist bookmark toggles and reflect persisted state on every ayah**
  - [x] **P3.T2.3: Add the note editor with create-on-note, edit, clear, and limit feedback**
- [x] **P3.T3: Add the surah note editor and indicators** — covers: FR-4
  - [x] **P3.T3.1: Add the reader-header action, editor, and presence indicator**
  - [x] **P3.T3.2: Preserve existing translation and recitation controls**
- [x] **P3.T4: Add EN/ID strings and accessibility coverage** — covers: FR-13, FR-14
  - [x] **P3.T4.1: Add structurally identical EN/ID keys and placeholders**
  - [x] **P3.T4.2: Add keyboard, focus, accessible-name, and `aria-pressed` tests**
- [x] **P3.T5: Run the phase gate and record evidence** — covers: FR-2, FR-3, FR-4

## Phase 4: Reading Progress, Continue, and Bookmarks View

- **Goal:** Reading progress is captured automatically, Continue works from the reader and Quran list, and the bookmarks route is complete.
- **Depends on:** Phase 3
- **Covers:** FR-5, FR-6, FR-7, FR-8, FR-12, FR-13, FR-14, FR-15, NFR-3, NFR-5, AC-5, AC-6, AC-7, AC-8, AC-11
- **Touches:** `src/lib/quran-notes.ts`, `src/lib/quran-notes.test.ts`, `src/pages/quran-reader.tsx`, `src/pages/quran-reader.test.tsx`, `src/pages/quran-list.tsx`, `src/pages/quran-list.test.tsx`, `src/pages/quran-bookmarks.tsx`, `src/pages/quran-bookmarks.test.tsx`, `src/App.tsx`, `src/components/*.tsx`, `src/components/*.test.tsx`, `src/i18n/locales/en.json`, `src/i18n/locales/id.json`
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **P4.T1: Add the debounced progress tracker** — covers: FR-5, NFR-3
  - [x] **P4.T1.1: Observe the topmost substantially visible ayah**
  - [x] **P4.T1.2: Debounce writes and flush on unmount/visibility loss**
  - [x] **P4.T1.3: Suppress writes during recitation follow-scroll and programmatic jumps**
- [x] **P4.T2: Add the Continue pill and Quran-list continue card** — covers: FR-6, FR-7
  - [x] **P4.T2.1: Show “Continue at ayah N” without auto-jumping**
  - [x] **P4.T2.2: Jump with reduced-motion-aware behavior and dismiss after use/manual scroll**
  - [x] **P4.T2.3: Surface the most recently read surah on the Quran list**
- [x] **P4.T3: Add the bookmarks and surah-notes view** — covers: FR-8, FR-14
  - [x] **P4.T3.1: Add `/quran/bookmarks` with Mushaf-order grouping and compact entries**
  - [x] **P4.T3.2: Add jump, delete, surah-note editing, and loading/error/empty states**
  - [x] **P4.T3.3: Link the view from the Quran list header**
- [x] **P4.T4: Add EN/ID strings and component tests** — covers: FR-13, AC-8
- [x] **P4.T5: Run the phase gate and record evidence** — covers: FR-5, FR-6, FR-7, FR-8

## Phase 5: Migration Tooling, E2E, and Final Proof

- **Goal:** The v3 → v4 migration is proven on a real database, the new flows are E2E-covered, documentation is current, and the full final gate passes.
- **Depends on:** Phase 4
- **Covers:** FR-16, NFR-7, NFR-8, NFR-9, AC-6, AC-10, AC-12
- **Touches:** `scripts/native-smoke.mjs`, `scripts/native-smoke.test.mjs`, `scripts/schema-compat.mjs`, `scripts/schema-compat.test.mjs`, `e2e/*.spec.ts`, `e2e/helpers/*.ts`, `e2e/README.md`, `README.md`, `conductor/tech-stack.md`, `conductor/product.md`, `CHANGELOG.md`
- **Verification:** `pnpm verify && pnpm build && pnpm e2e && pnpm tauri build --config scripts/tauri-unsigned.json && pnpm native:smoke && pnpm native:compat && git diff --check`
- **Status:** verified

- [x] **P5.T1: Update native smoke for v4** — covers: FR-16, AC-10
  - [x] **P5.T1.1: Seed v2 and assert migration to v4 plus the three new tables**
  - [x] **P5.T1.2: Keep real IPC, prayer-log write, restart read-back, and startup evidence**
- [x] **P5.T2: Convert schema compatibility into a forward-migration proof** — covers: FR-16, AC-10
  - [x] **P5.T2.1: Prove a real v3 database becomes v4 and preserves all existing rows**
  - [x] **P5.T2.2: Update focused tests and the negative startup control**
- [x] **P5.T3: Add E2E coverage for the new flows** — covers: AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7
  - [x] **P5.T3.1: Cover bookmark persistence, note roundtrip, resume, and bookmarks-view navigation**
  - [x] **P5.T3.2: Assert no progress write occurs during recitation follow-scroll**
- [x] **P5.T4: Update documentation and changelog** — covers: NFR-7
  - [x] **P5.T4.1: Record the 44-command surface, schema v4, and migration behavior**
  - [x] **P5.T4.2: Add an Unreleased changelog entry; do not bump the app version**
- [x] **P5.T5: Run the full final gate and record evidence** — covers: FR-16, NFR-7, AC-12

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1–F7 without expanding the frozen command count.
- **Depends on:** Phase 5
- **Covers:** F1, F2, F3, F4, F5, F6, F7
- **Touches:** src/pages/quran-list.tsx, src/pages/quran-list.test.tsx, src/pages/quran-bookmarks.tsx, src/pages/quran-bookmarks.test.tsx, src/pages/quran-reader.tsx, src/pages/quran-reader.test.tsx, src/lib/quran-notes.ts, src/lib/quran-notes.test.ts, src/components/quran-note-dialog.tsx, src/components/quran-note-dialog.test.tsx, src-tauri/src/commands/quran_notes.rs, crates/rafiq-core/src/storage/quran_notes.rs, e2e/helpers/mock-tauri.ts, e2e/quran-notes.spec.ts, verification/phase-R1.md
- **Verification:** `pnpm verify && pnpm e2e && git diff --check`
- **Status:** verified
- **Evidence:** `verification/phase-R1.md`
- **Checkpoint:** `19fbc48`

- [x] **R1.T1: Expose one library snapshot and remove per-group note queries** — covers: F1, F2
- [x] **R1.T2: Show and edit surah notes from the Quran list and include note-only surahs in the bookmarks view** — covers: F1, F3
- [x] **R1.T3: Require substantial viewport visibility and offer Continue for ayah 1** — covers: F4, F5
- [x] **R1.T4: Store millisecond timestamps and prove deterministic most-recent ordering** — covers: F6
- [x] **R1.T5: Align mock note limits with Unicode code points and cover astral text** — covers: F7
- [x] **R1.T6: Run the phase gate and record evidence** — covers: F1, F2, F3, F4, F5, F6, F7

## Phase R2: Final Review Fixes

- **Goal:** Resolve the four round-2 findings without expanding the frozen command count.
- **Depends on:** Phase R1
- **Covers:** R2-F1, R2-F2, R2-F3, R2-F4
- **Touches:** src/pages/quran-list.tsx, src/pages/quran-list.test.tsx, src/pages/quran-reader.tsx, src/pages/quran-reader.test.tsx, src/lib/quran-notes.ts, src/lib/quran-notes.test.ts, src/components/quran-note-dialog.tsx, src/components/quran-note-dialog.test.tsx, src-tauri/src/commands/quran_notes.rs, crates/rafiq-core/src/storage/quran_notes.rs, e2e/quran-notes.spec.ts, verification/phase-R2.md
- **Verification:** pnpm verify && pnpm e2e && git diff --check
- **Status:** verified
- **Evidence:** `verification/phase-R2.md`
- **Checkpoint:** `f5f10b3`

- [x] **R2.T1: Guard list note actions on snapshot state and cover pending/error** — covers: R2-F1
- [x] **R2.T2: Make topmost-visible selection total for tall ayahs** — covers: R2-F2
- [x] **R2.T3: Assert the real snapshot wire shape and astral limits** — covers: R2-F3, R2-F4
- [x] **R2.T4: Run the phase gate and record evidence** — covers: R2-F1, R2-F2, R2-F3, R2-F4
