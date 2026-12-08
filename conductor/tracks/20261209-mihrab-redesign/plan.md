# Mihrab UI redesign: frozen shell, Today hero, all-pages harmonization — Implementation Plan

> **Branch:** `t3/mihrab-redesign`
> **Base:** `main` @ `4a23b34235df6fe6e7c44fe16806feb4c7e578e8`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Frozen shell + sidebar glanceables

- **Goal:** Fixed-height shell with pinned sidebar (Hijri chip, ⌃K hint, version footer) and one shared wider content measure defined for all pages
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-8, NFR-1, NFR-2, NFR-5, AC-1, AC-2, AC-6
- **Touches:** `src/components/layout.tsx`, `src/index.css`, i18n catalogs (EN/ID), `src/components/layout.test.tsx`
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **P1.T1: Frozen shell restructure** — covers: FR-1, FR-3, NFR-5
  - [x] **P1.T1.1:** Make the app root fixed-height (`h-screen` flex); sidebar pinned full-height with its own column layout; `<main>` gains `overflow-y-auto` as the sole scroll region; verify no page-level horizontal overflow at 900px
  - [x] **P1.T1.2:** Define the shared content measure (width token/utility) and apply it in `Layout`'s main region so pages inherit it; Quran reader keeps its own readable measure
- [x] **P1.T2: Sidebar glanceables** — covers: FR-1, FR-2, NFR-2
  - [x] **P1.T2.1:** Add the Hijri chip using existing `src/lib/hijri.ts` conversion; Arabic string carries `lang="ar"`/`dir="rtl"` with Latin line below; EN+ID catalog entries
  - [x] **P1.T2.2:** Add visible ⌃K palette hint and pin the version footer to the sidebar bottom; keep palette/shortcut wiring and focus behavior unchanged
- [x] **P1.T3: Shell tests** — covers: AC-1, AC-2
  - [x] **P1.T3.1:** Update/extend layout tests: sidebar present with Hijri chip + hint, main is the scroll region, version pinned

## Phase 2: Today hero + live countdown

- **Goal:** Today leads with the next-prayer hero (live countdown, progress ring), two-column layout, larger prayer numerals
- **Depends on:** Phase 1
- **Covers:** FR-4, FR-5, FR-6, FR-8, NFR-2, NFR-5, AC-4, AC-5, AC-6
- **Touches:** `src/pages/today.tsx`, new countdown hook under `src/lib/`, `src/pages/today.test.tsx`, i18n catalogs (EN/ID)
- **Verification:** `pnpm verify` (incl. fake-timer countdown tests)
- **Status:** verified

- [x] **P2.T1: Countdown hook** — covers: FR-5, NFR-5
  - [x] **P2.T1.1:** Pure helper computing seconds-to-next-prayer + day progress from existing prayer-times data (incl. after-Isha → tomorrow's Fajr semantics from `getNextPrayer`)
  - [x] **P2.T1.2:** Hook ticking at 1s with interval cleanup on unmount; ticking state isolated to the hero so the list does not re-render every second
- [x] **P2.T2: Hero + two-column Today** — covers: FR-4, FR-6, FR-8
  - [x] **P2.T2.1:** Hero panel per `design-reference.html` option A: serif prayer name, large tabular time, countdown text, SVG progress ring, emerald surface in both themes; location/method/timezone demoted to quiet meta under the hero
  - [x] **P2.T2.2:** Two-column body: prayer list card (done/next/upcoming states, larger numerals) left; daily reflection + upcoming events right, stacking below at narrow widths; existing loading/error states preserved
- [x] **P2.T3: Boundary tests** — covers: AC-4, AC-5
  - [x] **P2.T3.1:** Fake-timer tests: countdown decrements, flips at the prayer boundary, after-Isha completed state; hero renders correct next prayer from fixtures

## Phase 3: All-pages harmonization + gates

- **Goal:** Log, Calendar, Quran list/bookmarks on the shared measure and display scale; full a11y/e2e evidence
- **Depends on:** Phase 2
- **Covers:** FR-3, FR-7, FR-8, NFR-2, NFR-3, NFR-4, AC-3, AC-6, AC-7
- **Touches:** `src/pages/log.tsx`, `src/pages/calendar.tsx`, `src/pages/quran-list.tsx`, `src/pages/quran-bookmarks.tsx`, related page tests, `e2e/`
- **Verification:** `pnpm verify` + `pnpm e2e` + `pnpm test:a11y` (integrated verification in conductor-implement)
- **Status:** verified

- [x] **P3.T1: Page harmonization** — covers: FR-3, FR-7
  - [x] **P3.T1.1:** Replace per-page `max-w-2xl`/`3xl mx-auto` columns with the shared measure; align page-title display scale; no content/feature changes
  - [x] **P3.T1.2:** Confirm Quran reader measure and plain sacred presentation untouched (NFR-4); onboarding untouched
- [x] **P3.T2: A11y + viewport evidence** — covers: AC-3, AC-6, NFR-2
  - [x] **P3.T2.1:** Axe EN+ID green on Today + harmonized pages; keyboard cases for any changed interactive elements; no horizontal overflow at 900px/1600px (e2e today spec extended or equivalent evidence)
  - [x] **P3.T2.2:** Light + dark visual check of hero/shell on Today and one harmonized page
- [x] **P3.T3 (remediation): Frozen-shell scroll compatibility + dark axe** — covers: FR-1, FR-6, FR-8, AC-6, AC-7
  - [x] **P3.T3.1:** Reader scroll listeners retargeted to the `[data-scroll-region]` `<main>` (commits `d1d1638`); no reader presentation change
  - [x] **P3.T3.2:** E2e scroll helpers target the shell region (commit `03eec73`)
  - [x] **P3.T3.3:** Dark-theme axe EN+ID for Today + Calendar (commits `de95b2f`, `f12042b`)
