# Accessibility Audit and Gate — Implementation Plan

**Branch:** `chore/20261205-accessibility-audit`
**Base:** `main`

> Phase state is one of `not started`, `in progress`, `verified`. The primary
> records `Result`, `Checkpoint`, and `Evidence` after independent acceptance.
> Tasks and sub-tasks are checkbox items; a phase is complete only when every
> task under it is `[x]` and the phase verification command has passed on the
> phase's final commit.

## Phase 1: Gate foundation

**Goal:** Land the axe harness, the `pnpm test:a11y` entry point, and the
single-OS CI job, proving the wiring on the onboarding surface.
**Depends on:** nothing.
**Covers:** FR-1, FR-8, NFR-1, NFR-2, NFR-5.
**Touches:** `package.json`, `pnpm-lock.yaml`, `playwright.config.ts`,
`e2e/helpers/a11y.ts`, `e2e/a11y/onboarding.a11y.spec.ts`,
`.github/workflows/ci.yml`.
**Verification:** `pnpm test:a11y`
**Status:** verified

**Result:** verified
**Checkpoint:** 7527b39
**Evidence:** conductor/tracks/20261205-accessibility-audit/verification/phase-1.md

- [x] **P1.T1: Add the axe dev dependencies and the scan helper** — covers: FR-1, NFR-2, NFR-5
  - [x] P1.T1.1 Pin `@axe-core/playwright` and `axe-core` as dev dependencies; confirm the production bundle graph is untouched (`pnpm build` output size unchanged, no new entry in `src-tauri/Cargo.lock`).
  - [x] P1.T1.2 Implement `scanPage(page)` in `e2e/helpers/a11y.ts`: run axe with tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, return violations as `{ id, impact, targets }`, and expose `expectNoBlockingViolations()` that fails on `serious` or `critical`.
  - [x] P1.T1.3 Wait for content without sleeps: helper waits for `aria-busy` to clear and for a caller-supplied locator before scanning.
- [x] **P1.T2: Isolate the a11y project in Playwright** — covers: FR-8
  - [x] P1.T2.1 Add a Playwright project `a11y` with `testDir: './e2e/a11y'` and exclude that directory from the default project's `testMatch` so the 3-OS E2E job is unaffected.
  - [x] P1.T2.2 Add `"test:a11y": "playwright test --project=a11y"` and make it run the audit plus the guard project-wide.
- [x] **P1.T3: Prove the wiring on onboarding** — covers: FR-2
  - [x] P1.T3.1 `e2e/a11y/onboarding.a11y.spec.ts` drives onboarding with the existing mocked invoke harness and asserts no blocking violations.
  - [x] P1.T3.2 Record the initial violation inventory for onboarding, at every impact level, in the phase evidence file so Phase 2 has a baseline.
- [x] **P1.T4: Add the CI job** — covers: FR-8, NFR-1
  - [x] P1.T4.1 New job `accessibility` on `ubuntu-latest` running `pnpm test:a11y`, with the same dependency caching and browser install the E2E job uses.
  - [x] P1.T4.2 Confirm the job's wall-clock time is under three minutes, and that it runs only on pull requests and `main` pushes like the other checks.



**Goal:** Fix every violation in onboarding and the prayer log, at every impact
level, and leave both surfaces scanning clean.
**Depends on:** Phase 1.
**Covers:** FR-2, FR-4, NFR-4.
**Touches:** `src/pages/onboarding.tsx`, `src/pages/log.tsx`,
`e2e/a11y/onboarding.a11y.spec.ts`, `e2e/a11y/prayer-log.a11y.spec.ts`,
`src/i18n/locales/en.json`, `src/i18n/locales/id.json`.
**Verification:** `pnpm test:a11y && pnpm test`
**Status:** verified
**Result:** verified
**Checkpoint:** 8323de8
**Evidence:** conductor/tracks/20261205-accessibility-audit/verification/phase-2.md

- [x] **P2.T1: Add the prayer-log audit spec** — covers: FR-2
  - [x] P2.T1.1 Scan the log with entries and with no entries (empty state), asserting no blocking violations in each.
- [x] **P2.T2: Fix onboarding findings** — covers: FR-4
  - [x] P2.T2.1 Fix roles, names, labels, heading order and contrast reported for onboarding; prefer existing tokens and semantics over new styles.
  - [x] P2.T2.2 Confirm screen-reader-visible labels exist for every step's primary and secondary action.
- [x] **P2.T3: Fix prayer-log findings** — covers: FR-4
  - [x] P2.T3.1 Fix the reported log violations (status toggles, list semantics, date headings, tap targets).
  - [x] P2.T3.2 Re-run both scans until the phase reports zero violations of any impact, and record the before/after counts.
- [x] **P2.T4: Regressions in the existing unit tests** — covers: NFR-4
  - [x] P2.T4.1 Update `src/pages/log.test.tsx` and any onboarding test affected by role or label changes; no behaviour change is allowed to slip in under a semantic fix.

## Phase 3: Quran reader, Arabic semantics, locale matrix

**Goal:** Make the Quran reader scan clean and enforce the Arabic `lang`/`dir`
contract across every component that renders Arabic; run the whole gate in both
locales.
**Depends on:** Phase 2.
**Covers:** FR-3, FR-4, FR-6, FR-7, NFR-6.
**Touches:** `src/pages/quran-reader.tsx`, `src/pages/quran-list.tsx`,
`src/pages/quran-bookmarks.tsx`, `src/components/daily-reflection-card.tsx`,
`src/pages/calendar.tsx`, `e2e/a11y/quran-reader.a11y.spec.ts`,
`e2e/a11y/arabic.a11y.spec.ts`, `src/test/arabic-semantics.test.tsx`,
`src/i18n/locales/en.json`, `src/i18n/locales/id.json`.
**Verification:** `pnpm test:a11y && pnpm test`
**Status:** verified
**Result:** verified
**Checkpoint:** cd89e7a
**Evidence:** conductor/tracks/20261205-accessibility-audit/verification/phase-3.md

- [x] **P3.T1: Complete the Arabic attribute contract** - covers: FR-6, FR-7
  - [x] P3.T1.1 Audit every Arabic render path and add the missing `lang="ar"` / `dir="rtl"`; isolate embedded Latin (transliteration, ayah numbers) with `dir="ltr"` wrappers or `bdi`.
  - [x] P3.T1.2 Add `src/test/arabic-semantics.test.tsx` that renders each Arabic-bearing component and fails if any Arabic text node lacks both attributes, so a new unlabelled run cannot land.
  - [x] P3.T1.3 Ensure the document `lang` follows the active locale and assert it in the audit.
- [x] **P3.T2: Audit the Quran reader** - covers: FR-2
  - [x] P3.T2.1 Scan the reader with a surah loaded and with the loading state, waiting on Arabic content rather than timers.
  - [x] P3.T2.2 Fix reported violations in the reader (heading structure, reading order, scroll region semantics, contrast of Arabic typography).
- [x] **P3.T3: Run the whole gate in both locales** - covers: FR-3
  - [x] P3.T3.1 Parameterise the four surface specs over `en` and `id`, and make the gate fail if a locale is skipped.
  - [x] P3.T3.2 Fix locale-specific findings (truncated labels, overflowed controls, direction-sensitive layout).
- [x] **P3.T4: Keep locale parity** - covers: NFR-6
  - [x] P3.T4.1 Any copy added or changed in a fix exists in both locale files with identical keys.

## Phase 4: Keyboard and focus specs

**Goal:** Prove keyboard operation of all four surfaces: tab reachability,
visible focus, and dialog escape with focus return.
**Depends on:** Phase 3.
**Covers:** FR-5, NFR-4.
**Touches:** `e2e/a11y/keyboard.spec.ts`, `e2e/helpers/a11y.ts`,
`src/pages/onboarding.tsx`, `src/pages/log.tsx`,
`src/pages/quran-reader.tsx`.
**Verification:** `pnpm test:a11y && pnpm test`
**Status:** verified
**Result:** verified
**Checkpoint:** 2457d8b
**Evidence:** conductor/tracks/20261205-accessibility-audit/verification/phase-4.md

- [x] **P4.T1: Tab traversal** - covers: FR-5
  - [x] P4.T1.1 For each surface, Tab from the top of the page to each primary action and assert it becomes focused within a bounded number of presses; fail on focus entering a hidden or inert subtree.
- [x] **P4.T2: Visible focus** — covers: FR-5
  - [x] P4.T2.1 For every reachable control, assert a visible focus indicator (outline, ring or equivalent) is rendered while focused; skip nothing silently.
- [x] **P4.T3: Dialog escape and focus return** — covers: FR-5
  - [x] P4.T3.1 Open each dialog on the four surfaces, press Escape, and assert it closes exactly once and focus returns to the opener; include a case where the dialog is mid-action.
- [x] **P4.T4: Fix keyboard findings** — covers: FR-4
  - [x] P4.T4.1 Fix any focus trap, missing indicator, or non-focusable control the specs expose, reusing the `ConfirmDialog` pattern already proven in the backup section.

## Phase 5: Regression guard, documentation, and full verification

**Goal:** Prove the gate can fail, document how to extend it, and close the
track with the full suite green.
**Depends on:** Phase 4.
**Covers:** FR-9, FR-10, AC-7, NFR-3, NFR-7.
**Touches:** `e2e/a11y/guard.spec.ts`, `e2e/helpers/a11y.ts`,
`conductor/tech-stack.md`, `conductor/product-guidelines.md`,
`.github/workflows/ci.yml`.
**Verification:** `pnpm verify && pnpm exec playwright test && pnpm test:a11y`
**Status:** verified
**Result:** verified
**Checkpoint:** 1cd690b
**Evidence:** conductor/tracks/20261205-accessibility-audit/verification/phase-5.md

- [x] **P5.T1: Guard the gate** - covers: FR-9
  - [x] P5.T1.1 `guard.spec.ts` injects a violation (an unnamed button and a low-contrast text block), asserts the scan reports it, then removes it and asserts a clean scan.
  - [x] P5.T1.2 Assert the blocking filter: a `moderate` violation is reported but does not fail `expectNoBlockingViolations()`, while the same violation at `serious` does.
- [x] **P5.T2: Document the gate** - covers: FR-10
  - [x] P5.T2.1 `conductor/tech-stack.md`: dated note with the rule set, threshold, locale matrix, job name, and the exact steps to add a new screen.
  - [x] P5.T2.2 `conductor/product-guidelines.md`: the accessibility expectations a new feature must meet (labels, focus, Arabic attributes, keyboard reachability) and what the gate does not cover (screen readers, native chrome).
- [x] **P5.T3: Prove no collateral damage** - covers: NFR-3, NFR-7
  - [x] P5.T3.1 Full `pnpm verify`, full Playwright suite on all existing specs, and a green "Accessibility (axe)" job on the branch.
  - [x] P5.T3.2 Confirm no runtime dependency, no Rust change, and the IPC contract still at 51 commands.
