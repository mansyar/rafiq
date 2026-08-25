# Implementation Plan: Quran Bookmarks & Reading Notes

**Track:** `quran-bookmarks-notes_20260825`
**Track ID:** `quran-bookmarks-notes_20260825`
**Type:** Feature
**Spec:** [./spec.md](./spec.md)

## Sequencing Rationale

Follow the existing backend → frontend-seams → UI → integration ordering used by
prior feature tracks: establish and test storage semantics + commands in Rust
first (Phase 1), add typed frontend wrappers and helpers (Phase 2), build the
reader UI on those seams (Phase 3), then the list view and Quran-list
integration (Phase 4), and finally i18n, E2E, regression gates, and manual
verification (Phase 5). TDD applies throughout: every phase opens with failing
tests before implementation.

## Phase 1: Backend — migration 4, domain logic, Tauri commands (Rust, TDD)

- [ ] Task: Write failing Rust tests for storage semantics
  - [ ] `quran_bookmarks` upsert: add is idempotent; add with note; note on an
    unbookmarked ayah creates the bookmark
  - [ ] remove returns rows removed (0/1); removing a missing row returns 0
  - [ ] set/clear note preserves the bookmark; empty note treated as clear
  - [ ] `quran_surah_notes` set/get/clear roundtrip
  - [ ] `quran_progress` upsert bumps `updated_at`; summary orders most recently
    updated first
  - [ ] Validation: surah 0/115 rejected; ayah out of bounds rejected; note
    length limits enforced; errors are friendly strings
- [ ] Task: Implement migration 4 (`SCHEMA_VERSION` 3→4) with the three tables
  - [ ] `quran_bookmarks` (PK `(surah_id, ayah_number)`, nullable note, timestamps)
  - [ ] `quran_surah_notes` (PK `surah_id`, note, updated_at)
  - [ ] `quran_progress` (PK `surah_id`, last_ayah, updated_at)
- [ ] Task: Implement repos + pure `*_impl` logic and `#[tauri::command]`
  wrappers, register in `lib.rs`
- [ ] Task: Phase Verification & Checkpoint (Refer to `workflow.md`)

## Phase 2: Frontend seams — typed library (TS, TDD)

- [ ] Task: Write failing frontend tests for `quran-notes` helpers
  - [ ] Types + invoke wrappers match the Rust contract
  - [ ] Debounced progress reporter (coalesces; suppressed during follow-scroll)
  - [ ] Bookmark toggle/note semantics and query-key helpers
- [ ] Task: Implement `src/lib/quran-notes.ts` (mirrors `quran.ts` pattern)
- [ ] Task: Phase Verification & Checkpoint (Refer to `workflow.md`)

## Phase 3: Reader UI — bookmarks, notes, progress, resume

- [ ] Task: Write failing component tests (jsdom) for the new reader controls
  - [ ] Bookmark toggle renders and reflects persisted state; not nested inside
    the click-to-play button
  - [ ] Note editor add/edit/clear; note on an unbookmarked ayah bookmarks it
  - [ ] Surah-note editor + header indicator
  - [ ] "Continue at ayah N" pill appears with saved progress, jumps, and
    dismisses on manual scroll
- [ ] Task: Restructure the ayah card so bookmark/note controls are siblings of
  the click-to-play surface
- [ ] Task: Implement per-ayah bookmark toggle + note editor
- [ ] Task: Implement surah-note editor in the reader header
- [ ] Task: Wire debounced progress reporting + resume pill
  (`prefers-reduced-motion` aware)
- [ ] Task: Phase Verification & Checkpoint (Refer to `workflow.md`)

## Phase 4: Bookmarks & notes list view + Quran list integration

- [ ] Task: Write failing tests for list grouping/ordering helpers
- [ ] Task: Implement route `/quran/bookmarks`: grouped by surah, jump-to-ayah,
  delete, loading/error/empty states
- [ ] Task: Quran list: most-recent-surah "Continue" card + surah-note
  indicators
- [ ] Task: Phase Verification & Checkpoint (Refer to `workflow.md`)

## Phase 5: i18n, E2E, regression gates, manual verification

- [ ] Task: Add EN/ID strings under the `quran.*` namespace with placeholder
  parity; keep the locale parity test green
- [ ] Task: Extend the deterministic E2E mock with the new commands; add E2E
  scenarios covering AC-1..AC-6
- [ ] Task: Run all gates: `pnpm check`, `pnpm exec tsc --noEmit`, `pnpm build`,
  `pnpm test`, `cargo fmt --check`, `cargo clippy --all-targets --all-features --
  -D warnings`, `cargo test`, and the E2E suite
- [ ] Task: Manual cross-surface verification via `pnpm tauri dev` (sacred-text
  separation, light/dark, keyboard access, EN/ID labels)
- [ ] Task: Phase Verification & Checkpoint (Refer to `workflow.md`)
