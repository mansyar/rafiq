## Summary

Redesigns Rafiq's presentation around the approved Direction A "Mihrab" mockup (`design-reference.html`): a frozen app shell with glanceable identity in the sidebar, a Today hero that answers "what prayer is next and how long until it" at a glance, and one shared content measure across every page. The information architecture, data flow, prayer calculations, and IPC surface are unchanged; this is presentation and motion only.

## Changes

**Phase 1 — Frozen shell + sidebar glanceables**
- App root is now a fixed-height shell: the 208px sidebar never scrolls, `<main>` is the single scroll region (with `data-scroll-region` for targeted listeners), and a shared bounded content measure (`--content-measure: 72rem`) caps page width at wide widths.
- Sidebar footer pins a Hijri date chip (Arabic line with `lang="ar" dir="rtl"`, Latin line below, optional resolved-city suffix) via the existing `todayHijri` computation, a non-interactive `Ctrl K` hint matching the existing shortcut, and the app version.
- Palette, shortcut wiring, and focus/aria behavior untouched; EN + ID strings added.

**Phase 2 — Today hero + live countdown**
- Hero card with eyebrow, next-prayer name (serif), large tabular countdown time, ticking "in H:MM:SS" line, and an SVG day-progress ring, styled with dark/light token parity.
- New pure helper + `useNow` hook in `src/lib/prayer-countdown.ts`; the 1s tick state is isolated in the hero so page list/state never rerenders every second. After Isha the hero shows the completed state and counts to tomorrow's Fajr via the existing `getPrayerTimes` command (no invented times while loading/error). Fake-timer tests cover decrement, boundary flip, after-Isha paths, and interval cleanup.

**Phase 3 — All-pages harmonization + gates**
- Log, Calendar, Quran list, and Quran bookmarks drop their per-page width caps so the single Layout measure governs; page titles aligned; Quran reader and onboarding presentation untouched (zero diff, plus a listener-only scroll-region retarget below).
- `pnpm verify`, `pnpm e2e`, and `pnpm test:a11y` all pass, including new axe coverage for Today/Calendar/Quran list/Quran bookmarks in EN + ID in light and dark themes, and stationary-sidebar/no-horizontal-overflow checks at 900px and 1600px widths.
- Phase 3 initially surfaced two scrolling regressions (reading-progress pill, recitation follow-scroll) caused by the Phase 1 frozen shell: the root no longer scrolls, so the reader's window scroll listeners never fired. Fixed by retargeting those listeners to the `<main>` scroll region (`data-scroll-region`) and updating the e2e helpers; see the remediation section in `verification/phase-3.md`.

## Verification

- `pnpm verify` — biome, `tsc`, 614 vitest tests, cargo fmt/clippy + workspace tests: pass.
- `pnpm e2e` — 75/75 pass; `pnpm test:a11y` — 21/21 pass (incl. dark-theme axe).
- `pnpm audit:ci`, `pnpm build`, `pnpm test:native-smoke` (Windows): pass.
- Local diff-coverage vs `origin/main`: TypeScript 95.3% (threshold 80%) — the PR CI coverage job is authoritative.
- Review: PASS WITH FINDINGS; all five findings resolved in fix round 1 (boundary-change resync between hero tick and prayer list, sr-only "done" text, single completed message, 900×600 stationary-sidebar e2e proof, corrected AC evidence rows). See `review.md`.

Full evidence: `verification/integrated.md`, `verification/phase-1.md` … `phase-3.md`, `verification/review-fix.md`.

## Media

![Today page in dark theme](.conductor/media/20261209-mihrab-redesign/today.png#Today page in dark theme — frozen sidebar with Hijri chip, next-prayer hero with countdown and progress ring, prayer list, daily reflection)

Dark theme, mock Tauri data (Jakarta), captured at the head commit of this PR. The app's default system theme is used at runtime; light-theme parity is covered by the dark/light token variants and axe checks above.

## Notes

- No new IPC commands, schema, or dependencies; Quran reader and onboarding flows are presentation-untouched (reader diff is listener-target only).
- Doc sync: no `conductor/product.md` edits needed — presentation-only change, no product statements invalidated. The track metadata records this.
- The design reference's "Coming up" rail strip was deliberately not built (plan decision); Today keeps its existing reflection + upcoming-events content below the hero.
