# Review - Quran Bookmarks, Notes, and Reading Progress

- **Track:** `20261203-quran-bookmarks-notes-progress`
- **Type:** feature
- **Branch:** `feat/20261203-quran-bookmarks-notes-progress`
- **Range:** `1278a575ac5d20b2650aa48dff57bde94d02fe15..b47688b`
- **Date:** 2026-12-03T16:55:00+11:00
- **Verdict:** PASS

## Summary

The track adds schema v4, ten Quran-note commands, reader bookmark and note
controls, automatic reading progress, Continue entry points, and a bookmarks
view without expanding scope beyond the approved feature. The frozen command
contract is exactly 44 entries, and stored positions and notes reference Quran
content rather than duplicating scripture or translation text.

Review round 1 found seven issues, including a missing Quran-list surah-note
indicator and a per-group query fan-out. Round 2 found four follow-on issues in
the fix delta. Round 3 found three Low issues in async dialog focus, UI
code-point units, and documentation alignment. All fourteen findings were fixed
inside the two allowed review-fix phases (R1 and R2, with the round-3 items
completed as an R2 follow-up). The final round confirmed all findings closed and
no code regression. No overrides are required.

## Verification

The final exact gate ran at code head `d688c9d`; log
`.conductor/evidence/phase-R2-final-gate.log` ended
`SUMMARY verify=0 e2e=0 diff=0`.

| Layer | Command | Result |
| ----- | ------- | ------ |
| Verify | `pnpm verify` | PASS: 42 Vitest files / 394 tests; Rust 134 app + 6 integration + 188 core; audit, diff-coverage, native-smoke, and schema-compat suites; Biome, tsc, rustfmt, Clippy |
| E2E | `pnpm e2e` | PASS: 53 Playwright tests |
| Build | `pnpm build` | PASS |
| Package | `pnpm tauri build --config scripts/tauri-unsigned.json` | PASS: unsigned MSI and NSIS |
| Native smoke | `pnpm native:smoke` | PASS: seeded v2 to v4; real IPC; bookmark and prayer restart read-back |
| Schema compatibility | `pnpm native:compat` | PASS: real v3 to v4; preserved prayer/settings rows; `ok: true` |
| Whitespace | `git diff --check` | PASS |

The extended gate at `d688c9d` is `.conductor/evidence/phase-R2-final-extended.log`
with `SUMMARY build=0 tauri=0 native=0 compat=0`.

## Requirements

| ID | Status | Evidence |
| -- | ------ | -------- |
| FR-1 | covered | Additive schema v4 and v3-to-v4 migration proof |
| FR-2 | covered | Reader bookmark control and persistence |
| FR-3 | covered | Note implies bookmark; clearing keeps bookmark; 500/501 Unicode limits |
| FR-4 | covered | Reader and Quran-list note indicators and editors |
| FR-5 | covered | Topmost-visible progress including tall cards and follow-scroll suppression |
| FR-6 | covered | Continue at ayah 1 without auto-jump; manual-scroll dismissal |
| FR-7 | covered | Millisecond progress ordering and Quran-list Continue card |
| FR-8 | covered | Bookmarks view grouping, note-only groups, jump, delete, and states |
| FR-9 | covered | Frozen 44-command surface and snapshot wire shape |
| FR-10 | covered | Repository and command validation with friendly errors |
| FR-11 | covered | References only; no scripture duplication |
| FR-12 | covered | Frontend types, wrappers, query keys, and debounce helpers |
| FR-13 | covered | EN/ID key and placeholder parity |
| FR-14 | covered | Accessible names, focus trap, and async-load focus |
| FR-15 | covered | Existing reader, recitation, and follow-scroll behavior preserved |
| FR-16 | covered | Native smoke and real v3-to-v4 compatibility |
| NFR-1 | covered | Offline operation; no network or runtime dependency |
| NFR-2 | covered | Bundled Quran data only |
| NFR-3 | covered | One library snapshot per view; no per-group N+1 |
| NFR-4 | covered | SQLite checks and command/core limits agree |
| NFR-5 | covered | Focus trap and loading-to-ready focus tested |
| NFR-6 | covered | Transactional migration; existing rows preserved |
| NFR-7 | covered | Exact phase and final gates pass |
| NFR-8 | covered | Command module remains under the 400-line cap |
| NFR-9 | covered | No schema-breaking or unrelated config changes |
| NFR-10 | covered | Bookmark controls are siblings to the play control |
| AC-1 | covered | Bookmark persistence and reload tests |
| AC-2 | covered | Bookmark delete in reader and bookmarks view |
| AC-3 | covered | Ayah and surah note roundtrips and clear semantics |
| AC-4 | covered | Reader and list indicators/editors |
| AC-5 | covered | Continue at ayah 1 without auto-jump |
| AC-6 | covered | No progress writes during recitation follow-scroll |
| AC-7 | covered | Bookmarks view grouping and all states |
| AC-8 | covered | Locale parity tests |
| AC-9 | covered | Invalid IDs and over-limit notes rejected |
| AC-10 | covered | Real v3-to-v4 native compatibility |
| AC-11 | covered | Keyboard and accessible-name coverage |
| AC-12 | covered | Final gate, build, E2E, package, and native proofs pass |

## Findings

No open findings.

### History

| Round | Verdict | Counts | Fixed |
| ----- | ------- | ------ | ----- |
| 1 | BLOCK | 0 Critical, 1 High, 2 Medium, 4 Low | 0 |
| 2 | PASS WITH FINDINGS | 0 Critical, 0 High, 2 Medium, 2 Low | 7 |
| 3 | PASS WITH FINDINGS | 0 Critical, 0 High, 0 Medium, 3 Low | 4 |
| 4 | PASS | 0 Critical, 0 High, 0 Medium, 0 Low | 3 |

Round-1 closures: Quran-list surah-note indicator, per-group query fan-out,
note-only surah groups, 1-pixel progress sliver, ayah-1 Continue, timestamp
ordering ties, and mock UTF-16 counting.

Round-2 closures: stale note overwrite risk, tall-ayah progress stalling, real
snapshot serialization assertion, and astral limit coverage.

Round-3 closures: async dialog focus, textarea/counter code-point units, and
plan/evidence/metadata alignment.

## Overrides

None.

## Plan compliance

All seven phases are verified, including Phases 1-5 and review phases R1 and R2.
All 33 tasks are complete. The review-fix phases were appended after review and
did not alter the original phase scope.

## Out of scope

Tags/colors, note search, backup/export, network sync, release/version work, and
changes to Quran text or translations.

## Debt

None.

## Doc sync

Updated during Phases 5 and R1/R2: README, tech-stack, product, E2E notes, and
the CHANGELOG reflect schema v4, 44 commands, bookmarks/notes/progress, and the
new test counts.
