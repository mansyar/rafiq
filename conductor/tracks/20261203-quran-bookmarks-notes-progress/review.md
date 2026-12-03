# Review - Quran Bookmarks, Notes, and Reading Progress

- **Track:** `20261203-quran-bookmarks-notes-progress`
- **Type:** feature
- **Branch:** `feat/20261203-quran-bookmarks-notes-progress`
- **Range:** `1278a575ac5d20b2650aa48dff57bde94d02fe15..d37d057`
- **Date:** 2026-12-03T16:10:00+11:00
- **Verdict:** PASS WITH FINDINGS

## Summary

The round-1 findings F1-F7 are closed without expanding the frozen 44-command
contract. The library snapshot is consistent under one connection lock, note-only
surahs survive empty state and last-bookmark deletion, Continue at ayah 1 does
not auto-jump, millisecond ordering is proven, and the library query is shared by
the reader, list, and bookmarks page. Two Medium issues and two Low test-evidence
gaps remain in the fix delta: failed/pending snapshot state can overwrite a note
from the list, the total-visibility rule can stall on ayahs taller than twice the
viewport, the changed command wire shape lacks a real serde assertion, and the
astral limit path is not exercised.

Strict mode requires all four findings fixed before the PR. Phase R2 has been
appended.

## Verification

| Layer | Command | Result | Evidence |
| ----- | ------- | ------ | -------- |
| Verify | `pnpm verify` | PASS at `19fbc48` | `.conductor/evidence/phase-R1-primary-gate.log` |
| E2E | `pnpm e2e` | PASS 53 tests at `19fbc48` | same |
| Build | `pnpm build` | PASS at `d37d057` | `.conductor/evidence/phase-R1-extended-gate.log` |
| Package | unsigned Tauri build | PASS at `d37d057` | same |
| Native migration | `pnpm native:smoke` | PASS at `d37d057` | same |
| Schema compatibility | `pnpm native:compat` | PASS at `d37d057` | same |
| Whitespace | `git diff --check` | PASS at `19fbc48` | phase-R1 primary gate log |

## Requirements

| ID | Status | Note |
| -- | ------ | ---- |
| FR-1 | covered | additive schema v4 and migration proof |
| FR-2 | covered | reader bookmark control and persistence |
| FR-3 | covered | note implies bookmark; clear keeps bookmark |
| FR-4 | covered | reader and Quran-list indicators and editors |
| FR-5 | partial | visibility must remain total for very tall ayahs (R2-F2) |
| FR-6 | covered | Continue at ayah 1 without auto-jump |
| FR-7 | covered | millisecond ordering and Quran-list Continue |
| FR-8 | covered | note-only groups and all view states |
| FR-9 | covered | frozen 44-command surface; wire-shape test gap R2-F3 |
| FR-10 | covered | repository and command validation |
| FR-11 | covered | references only; no scripture duplication |
| FR-12 | covered | mirror types, wrappers, keys, debounce helpers |
| FR-13 | covered | EN/ID key and placeholder parity |
| FR-14 | covered | accessible names and focus behavior |
| FR-15 | covered | reader/recitation suites green |
| FR-16 | covered | native smoke and real v3-to-v4 compatibility |
| NFR-1 | covered | no dependency or network changes |
| NFR-2 | covered | bundled data only |
| NFR-3 | covered | one snapshot read per view; no N+1 |
| NFR-4 | partial | astral 500/501 limit path unproven (R2-F4) |
| NFR-5 | covered | focus, keyboard, reduced motion |
| NFR-6 | covered | instrumentation, no side effects |
| NFR-7 | covered | configured gate and contract tests |
| NFR-8 | covered | module budget and contract tests |
| NFR-9 | covered | no new runtime dependency |
| NFR-10 | covered | controls remain outside sacred text |
| AC-1 | covered | bookmark persistence and restart |
| AC-2 | covered | bookmark/note lifecycle |
| AC-3 | covered | note implies bookmark |
| AC-4 | covered | reader and list indicators |
| AC-5 | covered | Continue at ayah 1 |
| AC-6 | covered | no progress writes during follow-scroll |
| AC-7 | covered | grouped bookmarks and all states |
| AC-8 | covered | EN/ID parity |
| AC-9 | covered | invalid ID and limit rejection |
| AC-10 | covered | v3-to-v4 migration proof |
| AC-11 | covered | keyboard-only flows |
| AC-12 | covered | full gate, package, native proofs, 44-command test |

## Findings

### R2-F1 - Medium - Pending or failed library read can overwrite a surah note

- **File:** `src/pages/quran-list.tsx:237-303`
- **What:** The list note button is enabled while the library snapshot is
  loading or errored, and the dialog receives `note={null}` with no loading or
  load-error state.
- **Why:** A failed read presents "Add note" over an existing note and a save
  overwrites it. A typed draft can also be re-seeded when a pending snapshot
  resolves.
- **Fix:** Disable note actions unless the snapshot succeeded and pass loading
  and load-error state to the dialog; add pending and rejected tests.
- **Requirement:** FR-4
- **Test gap:** Rejected snapshot cannot open a writable dialog or overwrite a
  note; pending snapshot cannot lose typed input.

### R2-F2 - Medium - Tall ayahs can never satisfy the visibility rule

- **File:** `src/lib/quran-notes.ts:228-247`
- **What:** Visibility is compared only with the card's full height, so a card
  taller than twice the viewport can never be substantially visible and
  `topmostVisibleAyah` can return null.
- **Why:** Progress silently stops while the viewport is inside a long ayah such
  as 2:282, regressing from the previous any-overlap behaviour.
- **Fix:** Make the function total: accept a card covering at least half of
  `min(cardHeight, viewportHeight)`, otherwise return the card with the largest
  visible height after the loop.
- **Requirement:** FR-5
- **Test gap:** A 3000px card in an 800px viewport selects the card; adjacent
  tall cards each under half select a definite ayah.

### R2-F3 - Low - The changed command wire shape lacks a real assertion

- **File:** `src-tauri/src/commands/quran_notes.rs:17-30`
- **What:** `list_quran_bookmarks` changed from an array to
  `QuranLibrarySnapshot`, but only command names and mock payloads are tested.
- **Why:** A serde field-name or shape drift in the real IPC payload would pass
  the gate.
- **Fix:** Add a serde serialization test asserting exactly `bookmarks` and
  `surah_notes` keys with snake_case fields.
- **Requirement:** FR-9
- **Test gap:** Real response serialization.

### R2-F4 - Low - Astral note-limit path is untested

- **File:** `e2e/quran-notes.spec.ts:112-126`
- **What:** The test named for code-point counting only round-trips a short
  astral string, so neither the mock limit branch nor the Rust limit path runs.
- **Why:** Reverting the mock to UTF-16 length would leave the suite green.
- **Fix:** Add a Rust core test accepting 500 astral characters and rejecting
  501; rename the E2E test to describe round-tripping unless it exercises the
  limit.
- **Requirement:** NFR-4
- **Test gap:** Astral boundary at 500/501.

## Closed from round 1

F1 list note indicator, F2 per-group note queries, F3 note-only surahs, F4
1-pixel sliver, F5 ayah-1 Continue, F6 second-precision ties, and F7 UTF-16 mock
counting are closed in `19fbc48` with tests.

## Overrides

None.

## Plan compliance

Phases 1-5 and R1 are verified. Phase R2 has been appended for the four findings
above and is in progress.

## Out of scope

Tags/colors, note search, backup/export, network sync, release/version work.

## Debt

None; strict mode requires every finding fixed before the PR.

## Doc sync

Pending.

## History

| Round | Verdict | Counts | Fixed |
| ----- | ------- | ------ | ----- |
| 1 | BLOCK | 0 Critical, 1 High, 2 Medium, 4 Low | 0 |
| 2 | PASS WITH FINDINGS | 0 Critical, 0 High, 2 Medium, 2 Low | 7 |
