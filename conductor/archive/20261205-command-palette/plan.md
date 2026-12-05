# Command Palette and Shortcut Sheet — Implementation Plan

> **Branch:** `feat/20261205-command-palette`
> **Base:** `main` @ `9778d4a`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Command registry and matcher

- **Goal:** a dependency-free command model, registry and fuzzy matcher that turns any query into deterministic, grouped results.
- **Depends on:** none
- **Covers:** FR-3, FR-5, NFR-1, NFR-6
- **Touches:** `src/lib/commands.ts`, `src/lib/commands.test.ts`
- **Verification:** `pnpm check:ui && pnpm test`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 225b737
- **Evidence:** conductor/tracks/20261205-command-palette/verification/phase-1.md

- [x] **P1.T1: Command model and registry** — covers: FR-5
  - [x] **P1.T1.1:** `Command` and `CommandGroup` types with the fixed group order `navigate`, `quran`, `prayers`.
  - [x] **P1.T1.2:** `buildCommands({ t, loggedPrayers })` producing the seven navigation commands, the five prayer commands (skipping logged ones) and the Quran command factory.
- [x] **P1.T2: Fuzzy subsequence matcher** — covers: FR-5, NFR-6
  - [x] **P1.T2.1:** case-insensitive subsequence over label plus keywords, stable sort by group then explicit-locale `localeCompare`.
  - [x] **P1.T2.2:** tests for `tp`, an empty query, a 200-character query and diacritic-free labels.
- [x] **P1.T3: Surah and ayah query parser** — covers: FR-3
  - [x] **P1.T3.1:** `parseSurahAyah` handling `2:255`, `2 255`, `al-baqarah 255` and a bare number or name.
  - [x] **P1.T3.2:** out-of-range or malformed ayah yields the surah top, asserted by test.

## Phase 2: Palette component

- **Goal:** an accessible palette dialog that renders results, honours the keyboard model and executes every command type.
- **Depends on:** Phase 1
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-6, FR-9, FR-10, AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-10
- **Touches:** `src/components/command/command-palette.tsx`, `src/components/command/command-palette.test.tsx`, `src/components/command/use-command-actions.ts`
- **Verification:** `pnpm check:ui && pnpm test`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 4f3bac8
- **Evidence:** conductor/tracks/20261205-command-palette/verification/phase-2.md

- [x] **P2.T1: Dialog shell and combobox semantics** — covers: FR-9
  - [x] **P2.T1.1:** labelled modal dialog, combobox input with `aria-expanded`, `aria-controls` and `aria-activedescendant`, plus a live result count.
  - [x] **P2.T1.2:** active option scrolled into view on every move.
- [x] **P2.T2: Keyboard model** — covers: FR-6
  - [x] **P2.T2.1:** ArrowUp/Down, Home/End, Enter and Escape with focus return; focus stays in the input.
  - [x] **P2.T2.2:** component tests for wrap-around, Enter on an empty list, and Escape focus restoration.
- [x] **P2.T3: Command execution** — covers: FR-2, FR-3, FR-4
  - [x] **P2.T3.1:** route navigation and the Quran `?ayah=` deep link.
  - [x] **P2.T3.2:** `logPrayer` for today's prayer, query invalidation and an `aria-live` confirmation; the test asserts no write on open and exactly one on execute (AC-10).
- [x] **P2.T4: Open-state guards** — covers: FR-1, FR-10
  - [x] **P2.T4.1:** ignore `Cmd/Ctrl+K` while another modal is open and during IME composition.

## Phase 3: Global wiring, shortcut sheet and localization

- **Goal:** the palette and sheet open from anywhere in the app shell, fully translated, in both locales.
- **Depends on:** Phase 2
- **Covers:** FR-7, FR-8, FR-10, AC-7, AC-8
- **Touches:** `src/components/layout.tsx`, `src/components/command/shortcut-sheet.tsx`, `src/components/command/shortcut-sheet.test.tsx`, `src/components/command/use-global-shortcuts.ts`, `src/i18n/locales/en.json`, `src/i18n/locales/id.json`
- **Verification:** `pnpm check:ui && pnpm test`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 235f2d8
- **Evidence:** conductor/tracks/20261205-command-palette/verification/phase-3.md

- [x] **P3.T1: Global shortcut handler** - covers: FR-1, FR-7, FR-10
  - [x] **P3.T1.1:** a single window `keydown` listener mounted in `Layout` for `Cmd/Ctrl+K` and `?`.
  - [x] **P3.T1.2:** `?` suppressed inside inputs, textareas and contenteditable elements.
- [x] **P3.T2: Shortcut sheet** - covers: FR-7
  - [x] **P3.T2.1:** dialog listing `Cmd/Ctrl+K`, `?`, the palette keys and the Escape convention, opened from `?` and from a palette command.
  - [x] **P3.T2.2:** Escape closes and restores focus; component tests cover both entry points.
- [x] **P3.T3: Localization** - covers: FR-8
  - [x] **P3.T3.1:** all new keys in `en.json` and `id.json`: labels, keywords, empty state and confirmation.
  - [x] **P3.T3.2:** the existing locale parity test stays green.

## Phase 4: Accessibility and E2E coverage

- **Goal:** the palette and sheet are proven clean under the project's axe gate and keyboard audit in both locales.
- **Depends on:** Phase 3
- **Covers:** AC-1, AC-6, AC-7, AC-9, NFR-3, NFR-4
- **Touches:** `e2e/a11y/command-palette.a11y.spec.ts`, `e2e/a11y/keyboard.spec.ts`, `e2e/helpers/a11y.ts`
- **Verification:** `pnpm test:a11y && pnpm test`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** efd0fc7
- **Evidence:** conductor/tracks/20261205-command-palette/verification/phase-4.md

- [x] **P4.T1: axe spec** - covers: AC-9, NFR-3
  - [x] **P4.T1.1:** scan the open palette and the open sheet in `en` and `id`, asserting zero violations of any impact.
- [x] **P4.T2: Keyboard cases** - covers: AC-1, AC-6, AC-7, NFR-4
  - [x] **P4.T2.1:** open via `Ctrl+K`, arrow to a command, Enter navigates, Escape restores focus, `?` opens the sheet.
- [x] **P4.T3: Fix what the gate finds** - covers: AC-9
  - [x] **P4.T3.1:** resolve every finding in the palette or sheet instead of narrowing rules or thresholds.

## Phase 5: Documentation and full verification

- **Goal:** the palette is documented where the team looks, and the whole configured chain is green.
- **Depends on:** Phase 4
- **Covers:** NFR-2, NFR-5
- **Touches:** `conductor/tech-stack.md`, `conductor/product-guidelines.md`
- **Verification:** `pnpm verify && pnpm exec playwright test && pnpm test:a11y`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 91f7019
- **Evidence:** conductor/tracks/20261205-command-palette/verification/phase-5.md

- [x] **P5.T1: Tech-stack note** - covers: NFR-2
  - [x] **P5.T1.1:** dated note covering the palette, the registry and matcher, the shortcut sheet, and that no runtime dependency or IPC command was added.
- [x] **P5.T2: Product guidelines** - covers: NFR-5
  - [x] **P5.T2.1:** a short keyboard-first expectation stating that every screen is reachable through the palette and that bindings are documented in-app.
- [x] **P5.T3: Full chain** - covers: NFR-2
  - [x] **P5.T3.1:** `pnpm verify`, the full Playwright suite and `pnpm test:a11y` all green, with no new runtime dependency.
