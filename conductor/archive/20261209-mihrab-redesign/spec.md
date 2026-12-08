# Mihrab UI redesign: frozen shell, Today hero, all-pages harmonization — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Rafiq's current UI is one centered card column (`max-w-2xl`/`3xl mx-auto`
per page) inside a sidebar that scrolls away with the document, and the
Today screen leads with location/method metadata while the next prayer —
the primary reason to open the app — is a small pill. This track applies
the approved "Mihrab" direction (Direction A mockup, see References) to the
whole app: a frozen app shell with glanceable sidebar chrome, a wider
content measure, a next-prayer hero with live countdown on Today, and
harmonized widths/heading scale on Log, Calendar, and the Quran pages.
Existing gold + emerald on ink tokens, both themes, and the bundled fonts
(Geist, Source Serif 4, Noto Naskh Arabic, Amiri) are reused unchanged.

## Problem / Motivation

- At the 900×600 minimum window, the 224px sidebar + `p-8` main padding
  squeezes content into ~610px with dead margins; on large windows every
  page huddles in a narrow left-of-center column. Horizontal space is
  never used.
- The sidebar is not frozen: the root is `flex min-h-screen` with no height
  constraint, so the document scrolls, the aside stretches to full page
  height, brand/nav scroll off-screen (Quran reader, Log), and the version
  footer lands at the bottom of the page instead of the window.
- Today's hierarchy is inverted: location/method/timezone metadata sits
  above the prayer times, and the next prayer is a pill + row tint — no
  countdown, no hero. The prayer times users scan most are the smallest
  text on the page (14px).
- The brand's geometric/calligraphic identity exists only in the logo;
  surfaces are flat bordered cards and the emerald accent has almost no
  surface role outside chart tokens.

## Goals & Success Metrics

- **Goal:** Every screen sits in a frozen shell with a wider, consistent
  content measure; Today answers "what's next and when" at a glance.
- **Metric:** `pnpm verify`, `pnpm e2e`, and `pnpm test:a11y` green in EN
  and ID; sidebar provably frozen at 900×600 while main scrolls; countdown
  flips at prayer boundaries in unit tests.

## Scope

### In Scope

- Frozen shell: fixed-height app (`h-screen` or equivalent), sidebar
  pinned (brand, nav, Hijri chip, ⌃K hint, version footer), `<main>` the
  only scroll region. Palette/shortcut wiring unchanged.
- Sidebar glanceables: Hijri date chip (Arabic `lang="ar"`/`dir="rtl"` +
  Latin transliteration line, both locales) and a visible ⌃K palette hint.
- One wider content measure adopted by Today, Log, Calendar, Quran list,
  and Quran bookmarks; display heading scale on page titles.
- Today hero: next-prayer panel (serif prayer name, large time, live
  ticking countdown, day-progress ring, location/method as quiet meta),
  prayer list with done/next states, reflection + coming-up column.
- Live countdown derived from existing prayer computations; no new IPC.
- Light and dark token parity for all new surfaces (emerald gains real
  surface roles in the hero in both themes).

### Out of Scope

- Quran reader presentation: readable measure and plain, unobstructed
  sacred text unchanged; no decorative branding in the mushaf view
  (product-guidelines sacred-content separation).
- Onboarding layout and flows.
- New features, IPC commands, schema, or dependencies; content-packs
  Settings UI beyond inheriting shell widths.
- Tray, notifications, adhan behavior, and window chrome.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | The sidebar is frozen: at 900×600 and above, scrolling a long page moves only `<main>`; brand, nav, Hijri chip, ⌃K hint, and version footer stay visible | must |
| FR-2 | The sidebar shows the current Hijri date (Arabic with Latin line) in EN and ID, derived from the existing Hijri conversion, with no new IPC | must |
| FR-3 | All pages except the Quran reader and onboarding use one shared wider content measure (no per-page `max-w-2xl`/`3xl` centered columns); no horizontal scrolling at 900px or 1600px widths | must |
| FR-4 | Today leads with a next-prayer hero: prayer name, large time, live countdown ticking every second, day-progress ring, and location/method as secondary meta inside or below the hero — not above the prayer list | must |
| FR-5 | The countdown flips to the following prayer at each boundary (including after-Isha "all completed" state) and cleans up its interval on unmount | must |
| FR-6 | Today's prayer list shows done/next/upcoming states at larger, tabular numerals; reflection and upcoming-events cards sit in a right column beside the list on wide layouts and stack on narrow ones | must |
| FR-7 | Log, Calendar, Quran list, and Quran bookmarks adopt the shared measure and display heading scale with no content or feature changes | must |
| FR-8 | Light and dark themes both render the new surfaces with token parity; the hero's emerald surface treatment works in both | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | No new dependencies, fonts, IPC commands, or schema changes (schema v4, 56 commands unchanged) |
| NFR-2 | Accessibility contract holds: axe gate zero violations EN+ID, every new/changed control keyboard-reachable with visible focus, Arabic strings carry `lang`/`dir`, reduced-motion respected for non-essential animation |
| NFR-3 | ≥80% changed-line coverage (`scripts/diff-coverage.mjs`) |
| NFR-4 | Sacred-content separation preserved: no branding or decoration added to Quranic text surfaces |
| NFR-5 | Existing behavior preserved: palette (⌃K), shortcut sheet (?), prayer preferences, countdown inputs all reuse current queries/logic |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | At 900×600, scrolling the Quran reader or Log page leaves the sidebar fully visible and stationary (e2e or documented manual evidence) | FR-1 |
| AC-2 | Hijri chip matches the app's Hijri conversion for the current date in EN and ID | FR-2 |
| AC-3 | Today, Log, Calendar, Quran list/bookmarks render in the shared wider measure with no horizontal overflow at 900px and 1600px | FR-3, FR-7 |
| AC-4 | Hero shows the correct next prayer, its time, and a countdown that decreases each second and flips at the boundary (fake-timer unit tests incl. after-Isha) | FR-4, FR-5 |
| AC-5 | Prayer rows show done/next states with tabular times; reflection/events column stacks below the list at narrow widths | FR-6 |
| AC-6 | Light and dark screenshots/axe pass for Today and one harmonized page; no contrast regressions | FR-8, NFR-2 |
| AC-7 | `pnpm verify`, `pnpm e2e`, `pnpm test:a11y` green; coverage gate passes | FR-3–FR-7, NFR-3 |

## Edge Cases

- After Isha passes, the hero shows the completed state and the next
  Fajr (tomorrow) per existing `getNextPrayer` semantics — no duplicated
  day-boundary logic.
- Location/preferences still loading or errored: hero degrades to the
  existing loading/error states; no invented times.
- The countdown tick must not re-render the whole page tree wastefully;
  isolate the ticking value in the hero component/hook.
- Window narrower than sidebar + minimum content: existing 900×600
  minimum window behavior is preserved; no new responsive breakpoints
  below it.

## Dependencies

- **Tracks:** none (independent of `20261209-enforce-min-app-version`;
  disjoint files, either merge order works)
- **External:** none

## Open Questions & Assumptions

- **Assumption:** The approved Direction A mockup
  (`design-reference.html` in this track directory) is the visual
  contract; where the mockup and existing a11y rules conflict, the a11y
  rules in `conductor/product-guidelines.md` win.
- **Assumption:** Hijri chip reuses the existing calendar conversion
  (`src/lib/hijri.ts`) rather than a new query.
- **Question:** none remaining.

## References

- Approved mockup: `conductor/tracks/20261209-mihrab-redesign/design-reference.html`
  (Direction A of the UI-options exploration, 2026-12-09)
- `conductor/product-guidelines.md` (visual style, a11y expectations, keyboard model)
- `src/components/layout.tsx` (shell, nav, palette wiring)
- `src/pages/today.tsx` (current Today, metadata-first layout)
- `src/index.css` (gold/ink tokens, Geist + Source Serif + Noto Naskh/Amiri)
- `src/lib/prayer.ts` (`getNextPrayer`, formatting), `src/lib/hijri.ts`
