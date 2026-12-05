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
| `pnpm test` | **52 files / 545 tests passed** |
| `pnpm exec playwright test` | **62 passed (2.2m)** (61 pre-existing + the new palette spec) |
| `pnpm test:a11y` | **13 passed (1.2m)** |
| `pnpm verify` | **exit 0** |
| diff-coverage | **PASS — TypeScript 245/253 (96.8%)** |

Fix commit: `fix(command): close the review findings on deep links, writes and gating`.

## Round 2 — re-review

**Verdict: PASS WITH FINDINGS** — no critical, major or blocker. The reviewer verified
all nine round-1 fixes on the tree (resolver, spec amendment, in-flight guard, query
gating, surah-top fallback, sort, real key presses, plurals, prompt guard) and confirmed
no regression from the shared `['quran-list']` key or the sort. It raised one Medium and
four Low findings, all fixed in the second (final) fix round:

| # | Severity | Finding | Resolution |
|---|---|---|---|
| R2-F1 | Medium | `<surah> <ayah>` only resolved for exact or prefix names, so `baqara 255` / `kahf 10` / `fatiha 7` fell to the empty state even though the bare name matched. | Name matching now uses a transliteration-tolerant skeleton (vowels dropped, doubled letters collapsed, trailing `h` optional) with substrings and the reverse prefix; keys under three characters stay fuzzy. Tests cover `baqara`, `baqarah`, `fatiha`, `yasin` against the shipped `Al-Baqara` / `Al-Faatiha` / `Yaseen` spellings. |
| R2-F2 | Low | Deep-link tests used spellings the shipped `quran.json` never contains. | Unit and component fixtures now mirror `quran.json` (`Al-Faatiha`, `Al-Baqara`, `Yaseen`, `Al-Kahf`). |
| R2-F3 | Low | `enabled: open` let the first paint offer all five prayers (and a device-timezone `today`) before the log resolved. | `buildCommands` takes `availablePrayers`; the palette passes them only once `logQuery.isSuccess`, and `['resolved-location']` is eager again (same cached query the Today page issues). |
| R2-F4 | Low | The new e2e asserted a status the mock hardcodes, overstating the window-rule claim. | Comment now says the mock records `on_time`; the row assertion accepts the app's status set (`on_time` / `qada`). |
| R2-F5 | Low | The in-flight guard's failure path had no test. | New component test: a rejected write shows `commands.logFailed`, keeps the palette open, and a second Enter retries successfully. |

Final local gate after round 2: `pnpm check:ui` 0 (Biome 211), `pnpm test` **52 files / 552 tests**,
`pnpm exec playwright test` **62 passed**, `pnpm test:a11y` **13 passed**, `pnpm verify` **0**,
diff-coverage **PASS — TypeScript 245/253 (96.8%)**.

## Round 3 — final verdict

**Verdict: PASS WITH FINDINGS (all closed) → PASS.** The third reviewer confirmed every
round-2 fix on the tree, audited the new loose matcher for collisions, and found one
Medium regression plus two Lows, all fixed before the PR:

| # | Severity | Finding | Resolution |
|---|---|---|---|
| R3-F1 | Medium | The loose matcher resolved the prayer name `dhuhr` to surah 51 (Adh-Dhaariyat), so Enter on that query navigated instead of logging. | A bare name now matches only when the skeletons are equal or one is a prefix of the other, so `yasin` still finds `Yaseen` but `dhuhr` does not find Adh-Dhaariyat. The looser substring rule runs only when the query carries an explicit ayah. Tests assert `dhuhr`, `asr`, `maghrib`, `isha` never resolve and that bare `kahf` stays fuzzy while `kahf 10` deep-links. |
| R3-F2 | Low | A stale log cache could re-offer a just-logged prayer for one frame after a write from another screen. | The prayer list is gated on `logQuery.isSuccess && !logQuery.isFetching`, so the invalidation refetch hides it until fresh data arrives; a component test invalidates `logQueryKeys.all`, reopens the palette and asserts the prayer is not offered. |
| R3-F3 | Low | The e2e comment carried a literal `\n` from an earlier edit. | Split into two real comment lines. |

Final local gate after round 3: `pnpm check:ui` 0 (Biome 211), `pnpm test` **52 files / 552 tests**,
`pnpm exec playwright test` **62 passed**, `pnpm test:a11y` **13 passed**, `pnpm verify` **0**,
diff-coverage **PASS — TypeScript 245/253 (96.8%)**.

No overrides are required: every finding from all three rounds is closed on this tree.

## Doc sync

- `tech-stack.md` (palette internals) and `product-guidelines.md` (`## Keyboard Model`)
  were written in Phase 5 under the approved plan.
- `product.md` unchanged: its "Accessible by contract" item already covers keyboard
  reachability, and editing it would need explicit approval. Recorded as `doc_sync: none`.
