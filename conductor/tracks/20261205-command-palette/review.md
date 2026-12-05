# Review — Command Palette and Shortcut Sheet

## Round 1 — independent `conductor-reviewer` over `9778d4a..HEAD`

**Verdict: BLOCK** — no critical or high finding; 2 major, 3 minor, 4 nit.

The reviewer confirmed the configured gates were green and that the accessibility
gate is non-vacuous (no axe rule, impact threshold, viewport or helper weakened;
the keyboard spec uses real `page.keyboard.press` events). The blocking findings
were contract gaps the green gates could not see.

| # | Severity | Finding | Resolution |
|---|---|---|---|
| F1 | major | FR-3/plan P1.T3.1's `<surah name> <ayah>` form (`al-baqarah 255`, `yasin 255`) was not implemented; the parser only accepted numeric references. | `resolveQuranQuery(text, surahs)` now resolves a transliterated/English/Indonesian name (case-, space- and punctuation-insensitive) with an optional trailing ayah, and `quranResults` uses it before falling back to fuzzy. `commands.test.ts` covers `al-baqarah 255`, `al baqarah 255`, `yasin 5`, `the opening`; `command-palette.test.tsx` deep-links `al-baqarah 255` to `/quran/2?ayah=255`. |
| F2 | major | AC-4's "logs today as `on_time`" is not guaranteed: the backend classifies by the prayer window, so logging Fajr after sunrise stores `qada` while the palette announced success. Five commands and a guaranteed `on_time` are mutually exclusive. | **Spec amended with user approval (2026-12-05).** FR-4/AC-4 now say the recorded status follows the app's window rule and the `aria-live` confirmation names that status. `use-command-actions.ts` announces `Logged <prayer> · <status>` from the returned entry; `e2e/command-palette.spec.ts` writes a real row through the palette and asserts `/log` shows it. |
| F3 | minor | No in-flight guard: a second Enter before the first write settled called `logPrayer` twice and could surface a spurious failure. | `writingRef` guards the prayer branch; `command-palette.test.tsx` press Enter twice while the first write is pending and asserts one call. |
| F4 | minor | The palette fetched the full surah payload (and the log) on Layout mount, duplicating the Quran list cache and paying that cost on every launch. | Queries are `enabled: open`, and the surah query now shares the Quran list page's `['quran-list']` key. |
| F5 | minor | FR-3's "ayah 0 / negative → surah top" edge was unmet (`2:0` showed the empty state). | `parseQuranAyah` keeps the surah and yields ayah `0`/negative for `2:0`, `2:-1`, `2:x`; `resolveQuranTarget` maps those to the surah top. Tests cover all three plus `2:999` and `al-baqarah 999`. |
| F6 | nit | NFR-6's alphabetical-within-group ordering did not hold for the empty-query list. | `filterCommands` sorts the empty and whitespace-only lists with the same group-then-`localeCompare` comparator; `commands.test.ts` asserts the full sorted order. |
| F7 | nit | The verification claimed the browser spec pressed ArrowUp/Home/End; it only pressed ArrowDown. | `keyboard.spec.ts` now presses End, Home, ArrowUp (wrap to last) and ArrowDown with `aria-activedescendant`/`aria-selected` assertions; the claim is true. |
| F8 | nit | `commands.resultCount` had no plural forms, so one result announced "1 results". | `resultCount_one` / `resultCount_other` added in `en` and `id` (parity preserved). |
| F9 | nit | FR-10's "palette ignored while the prayer prompt is open" edge was unmet - the prompt is `role="status"`, not a modal. | The prompt renders `data-prayer-prompt="open"`, `use-global-shortcuts` ignores Ctrl/Cmd+K while it exists, and `layout.test.tsx` proves the palette does not open. |

### Review-round fixes outside the plan's `Touches`

| File | Reason |
|---|---|
| `conductor/tracks/20261205-command-palette/spec.md` | FR-4/AC-4 amendment, user-approved (recorded in the spec's Amendments section). |
| `src/components/prayer-prompt.tsx` | F9 needs a stable marker on the non-modal prompt. |
| `src/components/layout.test.tsx` | F9 regression test. |
| `e2e/command-palette.spec.ts` | F2's end-to-end write proof (the reviewer asked for one). |

### Verification after the fix round

| Command | Result |
|---|---|
| `pnpm check:ui` | exit 0 — Biome 211 files, `tsc` clean |
| `pnpm test` | **52 files / 539 tests passed** |
| `pnpm exec playwright test` | **62 passed (2.2m)** (61 pre-existing + the new palette spec) |
| `pnpm test:a11y` | **13 passed (1.2m)** |
| `pnpm verify` | **exit 0** |
| diff-coverage | **PASS — TypeScript 229/237 (96.6%)** |

Fix commit: `fix(command): close the review findings on deep links, writes and gating`.

## Round 2 — re-review

_Pending._

## Doc sync

- `tech-stack.md` (palette internals) and `product-guidelines.md` (`## Keyboard Model`)
  were written in Phase 5 under the approved plan.
- `product.md` unchanged: its "Accessible by contract" item already covers keyboard
  reachability, and editing it would need explicit approval. Recorded as `doc_sync: none`.
