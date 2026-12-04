# Accessibility Audit and Gate — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Audit the four surfaces that carry the most accessibility risk — onboarding, the
Quran reader, the prayer log, and Arabic text semantics — fix every finding, and
add an automated axe gate to CI so the fixes cannot silently regress. The track
turns accessibility from a one-off manual effort into an enforced property of
the four surfaces before the 1.6.0 command palette adds another keyboard-heavy
one.

## Problem / Motivation

The app ships an Arabic-first reading experience and a daily-use logging flow
with 213 accessibility attributes across `src`, yet there is no automated
accessibility check anywhere in the pipeline: `package.json` has no axe
dependency, and CI runs Biome, `tsc`, Vitest, Playwright, Rust and the native
smoke, none of which inspect roles, names, contrast or focus order. Nothing
prevents a regression, and no recorded audit proves the current state. Users of
screen readers, keyboard-only navigation, or low vision are the ones who feel
the gap, and 1.6.0 would ship a new palette on top of it.

## Goals & Success Metrics

- **Goal:** Every audited surface passes a WCAG 2.2 A/AA axe scan at
  serious/critical impact, with all findings of any impact fixed.
- **Metric:** `pnpm test:a11y` reports zero serious or critical violations across
  the four surfaces in both locales, and CI job "Accessibility (axe)" is green
  and required.
- **Goal:** Keyboard operation of each audited surface is demonstrably possible.
- **Metric:** Playwright keyboard specs prove tab traversal, visible focus,
  and Escape-to-close on the four surfaces.

## Scope

### In Scope

- Onboarding flow, Quran reader, prayer log, and Arabic text semantics (the
  RM-10 surface list), including the shared shell components those screens
  render.
- An axe-based gate (`@axe-core/playwright`) scanning WCAG 2.2 A/AA rules, run
  in both `en` and `id` locales.
- Fixes for every violation found in scope, at any impact level.
- Explicit keyboard/focus specs for the four surfaces.
- `lang="ar"` / `dir="rtl"` enforcement on every rendered Arabic run, and `lang`
  on the document for the active locale.
- A `pnpm test:a11y` script and a single-OS CI job.
- A regression guard proving the gate fails when a violation is introduced.
- Documentation of the rule set, threshold, and how to add a new screen.

### Out of Scope

- The command palette and shortcut sheet (RM-11).
- macOS/Linux packaged smoke coverage (RM-12).
- Manual screen-reader passes with NVDA, JAWS or VoiceOver; these stay a
  human task recorded as a release checklist item.
- Visual redesign, colour-palette changes, or new themes. Contrast failures are
  fixed by adjusting tokens or weights, not by restyling.
- Screens outside the four listed surfaces (today, calendar, prayer preferences,
  settings, recitation) — they are audited only if a shared component fix
  requires it.
- Native window chrome, tray menu and OS-level dialogs.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | A reusable axe scan helper scans a Playwright page against the WCAG 2.2 A/AA tag set and returns violations with rule id, impact, and target selectors. | must |
| FR-2 | The audit spec visits onboarding, the Quran reader, the prayer log, and an Arabic-semantics view, and fails on any violation at serious or critical impact. | must |
| FR-3 | The audit runs for both `en` and `id` locales so text length and direction changes are covered. | must |
| FR-4 | Every violation found in scope, at any impact, is fixed rather than suppressed; the final scan reports zero violations of any impact on the four surfaces. | must |
| FR-5 | Keyboard specs prove that each surface's primary actions are reachable by Tab, that focus is visible on every reachable control, and that Escape closes any open dialog while returning focus to its opener. | must |
| FR-6 | Every Arabic text run carries `lang="ar"` and `dir="rtl"`; Latin content embedded inside an Arabic run is isolated so it keeps LTR ordering; the document `lang` matches the active locale. | must |
| FR-7 | A test asserts the Arabic-semantics contract across every component that renders Arabic, so a new unlabelled Arabic run fails. | must |
| FR-8 | `pnpm test:a11y` runs the gate locally, and CI gains an "Accessibility (axe)" job on a single OS that runs it on every pull request. | must |
| FR-9 | A guard test injects a known violation and asserts the gate fails, proving the check is not silently skipped. | must |
| FR-10 | `conductor/tech-stack.md` and `conductor/product-guidelines.md` record the rule set, the serious/critical threshold, the locale matrix, and the steps to add a new screen to the gate. | should |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | The gate completes in under three minutes on CI for the four surfaces in both locales. |
| NFR-2 | `@axe-core/playwright` and `axe-core` are development dependencies only; the production bundle and Tauri binary are unchanged in size and dependency set. |
| NFR-3 | The gate is deterministic: no arbitrary sleeps, no dependence on animation timing, and CI retries must not be the reason it passes. |
| NFR-4 | Fixes are minimal and behavioural: no redesign, no new visual language, no change to user-facing copy beyond what a fix requires (and any copy change lands in both locales). |
| NFR-5 | The axe version is pinned in `package.json` so a rule-set change is a deliberate upgrade. |
| NFR-6 | Locale parity holds: any new key exists in both `en.json` and `id.json`. |
| NFR-7 | No new runtime dependency, no Rust change, and no change to the 51-command IPC contract. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `pnpm test:a11y` exits 0 and reports zero violations on the four surfaces in `en`. | FR-1, FR-2, FR-4 |
| AC-2 | The same run in `id` exits 0. | FR-3 |
| AC-3 | Keyboard specs fail if Tab order skips a primary action, if a focused control has no visible focus indicator, or if Escape does not close a dialog. | FR-5 |
| AC-4 | Every rendered Arabic run in the audited components has both `lang="ar"` and `dir="rtl"`, asserted by a test that would fail for a new Arabic string without them. | FR-6, FR-7 |
| AC-5 | The document `lang` attribute matches the active locale during the audit. | FR-6 |
| AC-6 | CI shows an "Accessibility (axe)" job that runs on pull requests and is required alongside the existing checks. | FR-8 |
| AC-7 | A deliberate violation (for example `role="button"` without an accessible name) makes the gate fail; removing it makes it pass. | FR-9 |
| AC-8 | `pnpm verify` stays green and the full Playwright suite still passes. | NFR-4, NFR-7 |
| AC-9 | `pnpm audit:ci` reports no new advisory from the two added dev dependencies. | NFR-2 |
| AC-10 | `tech-stack.md` and `product-guidelines.md` describe the gate well enough that a new screen can be added without reading the spec. | FR-10 |

## Edge Cases

- Screens that only exist behind Tauri IPC: the audit uses the existing mocked
  invoke harness, so it must not require a native build.
- Quran text arrives asynchronously; the scan waits for the Arabic content to
  render and for `aria-busy` to clear, without fixed sleeps.
- Empty and error states (no log entries, offline quran data) must also scan
  clean, since they often omit headings or labels.
- Dialogs rendered in a portal still need a trapped tab order and focus return.
- `prefers-reduced-motion` users: animations must not be required for a control
  to become focusable.
- Arabic runs mixed with ayah numbers or Latin transliteration: numerals stay
  legible and ordering does not reverse.
- High-contrast OS modes and zoomed text (200%) are checked manually once and
  recorded; they are not part of the automated gate.

## Dependencies

- **Tracks:** RM-7 (accessibility groundwork) — complete and merged.
- **External:** `@axe-core/playwright` and `axe-core` as dev dependencies; no
  service, credential, or API.

## Open Questions & Assumptions

- **Assumption:** Headless Chromium is sufficient for automated checking;
  focus-visible and contrast are computable there, while screen-reader speech
  remains a manual release check.
- **Assumption:** `aria-live` regions and portal dialogs can be scanned once
  settled; the gate waits on content, not on timers.
- **Assumption:** Fixing violations does not require a design decision beyond
  existing tokens; if a contrast fix needs a new colour, it is raised rather
  than invented.
- **Question:** Should the gate later expand to every screen? Deferred to a
  follow-up after 1.6.0.

## References

- RM-10 in `conductor/roadmap.md`.
- WCAG 2.2 A/AA, axe-core rule metadata, `@axe-core/playwright` docs.
- `e2e/` harness and `e2e/helpers/mock-tauri.ts`.
- `conductor/archive/20261204-backup-restore/review.md` (AC-10 override shows
  where packaged-UI automation gaps are recorded).
