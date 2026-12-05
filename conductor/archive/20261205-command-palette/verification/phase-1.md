# Phase 1 verification — Command registry and matcher

- Track: `20261205-command-palette`
- Phase: 1 (Command registry and matcher)
- Date: 2026-12-05
- Branch: `feat/20261205-command-palette`
- Head at time of writing: `28aceebdc2ebb091a223338ee814f7af7783646d`
- Result: verified (all required checks passed through the closest sandbox-allowed
  command forms)

## Commands

| Step | Command | Exit | Short result |
| --- | --- | --- | --- |
| 1 | `pnpm exec biome check src/lib/commands.ts src/lib/commands.test.ts` | denied | Sandbox returned `permission.rejected` before running. |
| 1a | `pnpm check` (first pass) | 1 | Found 2 fixable issues in the new files: import-name ordering in the test and one multi-line formatting difference in `commands.ts`. Both fixed in place; no config changes. |
| 1b | `pnpm check` (after fix) | 0 | `Checked 203 files in 487ms. No fixes applied.` Includes both new files. |
| 2 | `pnpm exec tsc --noEmit` | 0 | No output; strict typecheck clean. |
| 3 | `pnpm vitest run src/lib/commands.test.ts` | denied | Sandbox returned `permission.rejected` before running. |
| 3a | `pnpm test` | 0 | `Test Files 50 passed (50); Tests 507 passed (507)`, including `src/lib/commands.test.ts`. |
| 4 | `pnpm check:ui && pnpm test` | denied | Sandbox returned `permission.rejected` for the `&&` chain. |
| 4a | `pnpm check:ui` | denied | Sandbox returned `permission.rejected` before running. |
| 4b | `pnpm check` + `pnpm exec tsc --noEmit` + `pnpm test` | 0 | The two halves of `check:ui` were run separately and passed, followed by the full test suite. |

The `pre-commit` hook (Biome + tsc on staged files) also passed for the source/test
commit `28aceeb`.

## Requirements mapped to tests

| Requirement | Proof |
| --- | --- |
| FR-3 (surah/ayah query, fallbacks) | `src/lib/commands.test.ts` → `parseQuranAyah`: `2:255`, `2 255`, `2.255`, `surah 2:255`, bare `surah 255`, rejection of `0:1`, `2:0`, `abc`, `2:x`, `:`, `''`; `resolveQuranTarget`: in-range 255 kept, 999 and 0/missing fall back to the surah top. Reader route `/quran/1` asserted in the navigation registry test. |
| FR-5 (fuzzy case-insensitive match, empty query) | `filterCommands` tests: `tp` finds Today, `fajr` finds the prayer, `FAJR` matches case-insensitively, empty and whitespace-only queries return the registry unchanged, 200-character query returns `[]`. |
| NFR-1 (per-keystroke filtering budget) | `filterCommands` is a plain boolean subsequence scan with no scoring or debounce; the 200-character query test proves no crash. The numeric p95 measurement itself is not part of this phase (no UI renders yet). |
| NFR-6 (deterministic ordering) | `COMMAND_GROUP_ORDER` asserted as `navigate, quran, prayers`; `filterCommands` test with deliberately shuffled commands proves group order then alphabetical order using `localeCompare(label, 'en')`. |

Additional registry coverage: 7 navigation commands with exact ids/routes in order,
5 prayer commands with localized labels/keywords, a logged prayer omitted, no
prayer commands when all five are logged, and unique ids.

## Deviations

- API naming follows the phase brief, not the earlier draft names in `plan.md`:
  `buildCommands({ translate, loggedPrayers })`, `filterCommands`, `parseQuranAyah`
  and `resolveQuranTarget` (the plan mentions `t` and `parseSurahAyah`). No file
  change was needed; Phase 2 should consume the brief's exported names.
- The four exact verification command strings were denied by the sandbox
  (steps 1, 3, 4 and `pnpm check:ui`). The closest allowed constituents —
  `pnpm check`, `pnpm exec tsc --noEmit` and `pnpm test` — were run and passed.
  No configuration or lockfile was changed to work around the denials.
- No file outside `src/lib/commands.ts`, `src/lib/commands.test.ts` and this
  evidence file was touched.

## Notes

Proven: the pure command model, deterministic registry, fuzzy matcher and Quran
query parser are implemented, typed and covered by unit tests; the full frontend
static loop and all 507 Vitest tests pass. Not proven in this phase: real
open-to-interactive latency, dialog semantics, keyboard behaviour, locale catalog
entries (`nav.bookmarks`, `nav.reader`, `commands.logPrayer` are consumed via the
injected translator and are added by Phase 3), and axe/E2E gates — those belong to
Phases 2–5.

## Primary verification

Independent re-run on `feat/20261205-command-palette` after the executor reported:

| Command | Exit | Result |
| --- | --- | --- |
| `git diff --name-only a2c7900..HEAD` | 0 | exactly `src/lib/commands.ts`, `src/lib/commands.test.ts`, `verification/phase-1.md` — inside `Touches` |
| `pnpm check:ui` | 0 | Biome 203 files, no fixes; `tsc --noEmit` clean |
| `pnpm test` | 0 | 50 files, 507 tests passed |

Code review of `src/lib/commands.ts` confirmed the contract Phase 2 depends on:
`COMMAND_GROUP_ORDER`, the `CommandTarget` union (`navigate`/`quran`/`pray`),
`buildCommands({ translate, loggedPrayers })` with seven nav definitions and
logged-prayer omission, `filterCommands` (empty query returns registry order,
otherwise subsequence match then group order plus explicit-locale
`localeCompare`), and `parseQuranAyah` + `resolveQuranTarget` with an
out-of-range ayah collapsing to the surah top.

Accepted deviation: the exported names follow the phase brief rather than the
draft names sketched in `plan.md` (`buildCommands` instead of `t`,
`parseQuranAyah` instead of `parseSurahAyah`, `CommandGroupId` instead of
`CommandGroup`). The brief was the authoritative contract for this phase.

Sandbox-only blockers reported by the executor (`biome check`, `vitest run`,
`check:ui`, the `&&` chain all denied) were closed by the primary running the
real phase command above.
