# Integrated verification — Command Palette and Shortcut Sheet

- **Track:** `20261205-command-palette`
- **Branch:** `feat/20261205-command-palette`
- **Base:** `main` @ `9778d4ae29677d8c09e4b2fbbd32a22c9bbab76a`
- **Scope of the diff:** 26 files, +2,000-ish lines of product code, tests, specs and
  conductor artefacts (see the PR body for the exact stat).

## Phases

| Phase | Checkpoint | Acceptance gate |
|---|---|---|
| 1 — Command registry, matcher, ayah parser | `225b737` | `pnpm check:ui` 0 (Biome 203), `pnpm test` 50 files / 507 tests |
| 2 — Accessible palette and actions | `4f3bac8` | `pnpm check:ui` 0 (Biome 206), `pnpm test` 51 files / 521 tests |
| 3 — Layout wiring, global keys, sheet, locales | `235f2d8` | `pnpm check:ui` 0 (Biome 209), `pnpm test` 52 files / 528 tests, locale parity 577/577 |
| 4 — Keyboard and accessibility proof | `efd0fc7` | `pnpm test:a11y` 13 passed, `pnpm test` 528 |
| 5 — Documentation and full chain | `91f7019` | `pnpm verify` 0, Playwright 61 passed, `pnpm test:a11y` 13 passed |

## Integrated run (this branch, after all five phases)

| Layer | Command | Result |
|---|---|---|
| Configured gate | `pnpm verify` | **exit 0** — Biome 210 files, `tsc`, 528 Vitest tests, 29 audit tests, schema-compat, native smoke, rustfmt, Clippy `-D warnings`, 435 Rust tests |
| Full browser suite | `pnpm exec playwright test` | **62 passed (2.2m)** - includes the new palette-to-`/log` mutation spec |
| Accessibility gate | `pnpm test:a11y` | **13 passed (1.3m)** |
| Dependency audit | `pnpm audit:ci` | 0 cargo / 0 pnpm vulnerabilities, both gates PASS |
| Changed-line coverage | `node scripts/diff-coverage.mjs --base origin/main …` | **PASS** — TypeScript **235/243 (96.7%)**; no Rust lines changed |

## Acceptance criteria

| AC | Verdict | Evidence |
|---|---|---|
| AC-1 | met | `src/App.tsx` mounts a single `<Layout />` route wrapping all seven routes, and the shortcut hook is mounted once there — the palette therefore exists on every authenticated route and nowhere else (`/onboarding` sits outside that route). The keyboard spec exercises open/close on Today and on `/log`; Escape restores focus in both. |
| AC-2 | met | `command-palette.test.tsx` — Enter on a navigation command navigates and closes; keyboard spec types `log`, presses Enter and lands on `/log`. |
| AC-3 | met | `command-palette.test.tsx` deep-links `2:255` to `/quran/2?ayah=255`, falls back to `/quran/2` for `2:999`, and `yasin` to `/quran/36`; `commands.test.ts` covers `parseQuranAyah`/`resolveQuranTarget` edge cases. The ayah scroll itself is the reader's existing `?ayah=` behaviour, unchanged by this track. |
| AC-4 | met | `command-palette.test.tsx` asserts `logPrayer('fajr', TODAY)` exactly once, the log keys are invalidated, the palette closes, the confirmation names the recorded status, and the command disappears while the palette is still open (a refetch reports the new entry). `e2e/command-palette.spec.ts` drives the real app: `log fajr` writes today's Fajr row and `/log` shows it. FR-4/AC-4 were amended on 2026-12-05 (user-approved) to name the recorded status instead of promising `on_time`. |
| AC-5 | met | `commands.test.ts` — `tp` matches Today through the subsequence matcher; the a11y spec scans the filtered and the empty state (`vvvv`; `zzzz` legitimately matched four surahs) in both locales. |
| AC-6 | met | `e2e/a11y/keyboard.spec.ts` drives ArrowDown/Up, Home/End, Enter and Escape with real key presses, asserting `aria-activedescendant` and `aria-selected` tracking; unit tests cover wrap-around and the IME guard. |
| AC-7 | met | keyboard spec presses `?` on the settled log page, the sheet opens and lists the six bindings, Escape closes it and focus returns; `shortcut-sheet.test.tsx` covers the dialog contract. |
| AC-8 | met | `en` and `id` hold 577 flattened keys each with zero drift; palette and sheet strings render in both (a11y spec runs the matrix in both locales). |
| AC-9 | met | `pnpm test:a11y` 13 passed: `command-palette.a11y.spec.ts` scans closed page, palette default, filtered and empty states, and the sheet in `en` and `id` at **zero violations of any impact**; the keyboard traversal audit is part of the same suite. |
| AC-10 | met | `logPrayer` is never called while the palette is rendered or opened (`command-palette.test.tsx:184`) and exactly once when the command runs (`:271-272`); the palette imports no settings writer, so opening it cannot persist anything. The literal "20 opens" repetition is not exercised; the invariant it protects (open is read-only) is asserted directly. |

## Non-functional requirements

| NFR | Verdict | Evidence |
|---|---|---|
| NFR-1 (open under 100 ms) | met | Measured on the built dev server through Playwright: 10 open→visible samples **15, 17, 17, 18, 18, 19, 19, 21, 21, 22 ms → p95 = 22 ms**. Probe deleted; not committed. |
| NFR-2 (no new dependency, IPC 51) | met | `git diff --stat 9778d4a..HEAD -- package.json pnpm-lock.yaml src-tauri Cargo.lock` is empty; `EXPECTED_COMMANDS: [&str; 51]`; deps 23 / dev 21. |
| NFR-3 (axe clean) | met | See AC-9. |
| NFR-5 (locale parity) | met | 577/577 keys, zero drift. |
| NFR-7 (no persistence on open) | met | See AC-10. |

## Defects found and fixed during the track

| Finding | Where | Fix |
|---|---|---|
| `aria-required-children` (critical): each `role="group"` in the listbox contained an `<h3>` caption | `command-palette.tsx` | group named with `aria-label`; visual caption `aria-hidden` |
| First `Cmd/Ctrl+K` lost on a freshly mounted route: the window listener attaches in an effect after first paint | `keyboard.spec.ts` | retrying `toPass` + settle before asserting, documented in `tech-stack.md` |
| False empty-state assumption (`zzzz` matches four surahs by subsequence) | a11y spec | query changed to `vvvv` |
| Re-subscribed window listener on every Layout render (inline opener arrows) | `layout.tsx` | `useCallback` handlers |

## Limitations carried

- The palette cannot promise `on_time`: the recorded status follows the app's window rule (spec amendment 2026-12-05).
- The mac-specific `Cmd` label is rendered as the literal `Cmd/Ctrl+K`; no platform
  detection helper exists in the codebase and none was added (no new dependency).
- The performance figure was measured against the dev server over CDP, not the packaged
  binary; it is an upper bound for a handler that only toggles React state.
- Pre-existing, unrelated: `src/lib/quran-asset.test.ts` can exceed its 5 s budget under
  heavy parallel load (observed during earlier tracks, not on the final runs here).