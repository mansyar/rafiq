# Phase R2 — Final Review Fixes

- **Status:** complete
- **Branch:** `feat/20261203-quran-bookmarks-notes-progress`
- **Phase base:** `93ccee3`
- **Commit:** `f5f10b3` (implementation and tests)
- **Evidence:** this file is intentionally uncommitted

## Findings addressed

| Finding | Fix |
| ------- | --- |
| R2-F1 | The Quran list disables each row's note action until `libraryQuery.isSuccess` and passes `loading` / `loadError` into `QuranSurahNoteDialog`, so a pending or failed snapshot cannot open a writable editor. The shared editor now seeds its draft only while untouched and ignores late `initialNote` changes once the user has typed, so a resolving snapshot cannot replace typed text. |
| R2-F2 | `topmostVisibleAyah()` accepts a card when `visibleHeight * 2 >= min(cardHeight, viewportHeight)`, otherwise returns the card with the most visible pixels; it is null only when no card has positive visibility. A 3000px card in an 800px viewport and a boundary between two tall cards now yield an ayah. |
| R2-F3 | Added a Tauri command test that serializes `QuranLibrarySnapshot` and asserts exactly the top-level `bookmarks` and `surah_notes` keys with snake_case fields (`surah_id`, `ayah_number`, `created_at`, `updated_at`, `note`). |
| R2-F4 | Added a Rust core test proving 500 astral characters are accepted and 501 rejected, and renamed the E2E astral test to describe round-tripping (its assertion is unchanged). |

## Task table

| ID    | Task | Status |
| ----- | ---- | ------ |
| R2.T1 | Gate the surah-note action on the library snapshot and protect typed drafts | done |
| R2.T2 | Make `topmostVisibleAyah()` total for tall cards and fallbacks | done |
| R2.T3 | Pin the library snapshot's serialized shape and cover astral note limits | done |
| R2.T4 | Run the phase gate and record evidence | done |

## Files changed

- `crates/rafiq-core/src/storage/quran_notes.rs`
- `src-tauri/src/commands/quran_notes.rs`
- `src/lib/quran-notes.ts`, `src/lib/quran-notes.test.ts`
- `src/pages/quran-list.tsx`, `src/pages/quran-list.test.tsx`
- `src/components/quran-note-dialog.tsx`, `src/components/quran-note-dialog.test.tsx`
- `e2e/quran-notes.spec.ts`
- `conductor/tracks/20261203-quran-bookmarks-notes-progress/verification/phase-R2.md`
  (this evidence file, uncommitted)

No Tauri command, schema, version, dependency, or contract change was made.

## Contract

`src-tauri/src/commands.rs` still freezes 44 commands; `list_quran_bookmarks`
remains the only library command and returns
`QuranLibrarySnapshot { bookmarks, surah_notes }`. Schema stays at 4 and the app
version stays at 1.4.1.

## Tests

- `quran-list.test.tsx`: a rejected snapshot disables the row action and cannot
  open a dialog or a writable note textbox; a pending snapshot keeps the action
  disabled.
- `quran-note-dialog.test.tsx`: an untouched draft is seeded when a note arrives
  late; typed text survives a pending note resolving with different content.
- `quran-notes.test.ts`: a 3000px card in an 800px viewport is selected; two
  adjacent 1000px cards with roughly 390px visible each fall back to the most
  visible ayah instead of null. Existing sliver and half-visible tests remain
  green.
- Rust core: `bookmark_note_limits_count_astral_characters_as_single_code_points`
  accepts 500 🌙 characters, rejects 501 with `NoteTooLong { limit: 500, actual:
  501 }`, and writes no row on rejection.
- Tauri commands: `library_snapshot_serializes_only_snake_case_top_level_fields`
  pins the exact serialized key sets.
- E2E: the astral test is now `ayah notes round-trip astral Unicode across a
  reload`; its save/reload assertion is unchanged.

## Final gate

Command (working tree also contains this uncommitted evidence file):

```text
pnpm verify && pnpm e2e && git diff --check
```

Result: exit **0** for each stage.

- `pnpm verify`: exit 0. Biome checked 174 files with no fixes; `tsc --noEmit`
  clean; Vitest **42 files / 391 tests passed**; audit, diff-coverage,
  native-smoke, and schema-compat suites passed; rustfmt and Clippy
  `-D warnings` clean; Rust **134 app + 6 integration + 188 core tests passed**.
- `pnpm e2e`: exit 0; **53 passed**, including 7 `quran-notes.spec.ts` tests.
- `git diff --check`: no output, exit 0.

An earlier verify run failed only on a Biome formatting preference in the new
`quran-list.test.tsx` assertion; the file was reformatted and the full gate was
rerun from scratch with exit 0.

## Primary verification

I inspected the complete R2 delta before accepting: 9 files, +182/−11, all in
Touches. `quran-list.tsx` now enables the note action only when the library read
succeeded, and the shared note dialog seeds its draft once so a late snapshot
cannot replace typed text. `topmostVisibleAyah` compares against
`min(cardHeight, viewportHeight)` with a most-visible fallback, so tall ayahs can
still report progress. The Rust serialization test pins the top-level and
snake_case keys, and the astral limit test accepts 500 Unicode code points and
rejects 501 without writing a row.

I reran the exact gate at `f5f10b3`; log
`.conductor/evidence/phase-R2-primary-gate.log` ends
`SUMMARY verify=0 e2e=0 diff=0 HEAD=f5f10b3`:

- `pnpm verify`: exit 0. Biome 174 files; tsc clean; Vitest 42 files / 391 tests.
- `pnpm e2e`: exit 0, 53 tests.
- `git diff --check`: exit 0.

The extended release-shaped gate also passed at state HEAD `df419ce` in
`.conductor/evidence/phase-R2-extended-gate.log`:
`SUMMARY build=0 tauri=0 native=0 compat=0`. It rebuilt the production bundle,
produced the unsigned MSI/NSIS pair, re-ran the real v2-to-v4 native smoke
(bookmark IPC, restart read-back, zero console/page errors), and re-ran the real
v3-to-v4 compatibility proof with `ok: true` and no failures.

## Round-3 follow-up (same Phase R2)

The round-3 review closed R2-F1 through R2-F4 but found two Low implementation
gaps plus documentation drift. They were completed inside Phase R2 rather than
opening a third fix round.

- **Async focus:** `quran-note-dialog.tsx` now focuses the textarea when the
  dialog transitions from loading to ready, and the reader disables its
  surah-note trigger while the note query is loading. The regression test opens
  in loading state, tabs to Cancel, resolves the note, and asserts focus lands
  on the named textarea inside the dialog.
- **Code-point units:** the textarea ceiling is `maxLength * 2` (the maximum
  UTF-16 extent of N code points) and the visible counter uses
  `Array.from(draft).length`. Save-time validation remains authoritative. A UI
  test accepts 500 astral characters at 500/500 and a core test rejects 501.
- **Documentation:** R1/R2 Touches lists were completed, the R2 evidence task
  table was renumbered to the plan's four tasks, and the metadata verdict was
  aligned to the recorded `PASS WITH FINDINGS`.

Code commit `d688c9d`; documentation alignment `3bd3009`. Exact final gate at
`d688c9d`, log `.conductor/evidence/phase-R2-final-gate.log`:
`SUMMARY verify=0 e2e=0 diff=0` with 42 Vitest files / 394 tests, Rust 134 app +
6 integration + 188 core, and 53 Playwright tests.

The extended gate was rerun at `d688c9d`, log
`.conductor/evidence/phase-R2-final-extended.log`:
`SUMMARY build=0 tauri=0 native=0 compat=0`, including a fresh unsigned
MSI/NSIS build, the v2-to-v4 native smoke, and the v3-to-v4 compatibility
proof.
