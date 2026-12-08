# Review: Add frontend `PackId` member and `names.daily_hijri` i18n label for the new pack status

- **Track:** `20261209-daily-hijri-frontend-label`
- **Type:** `bug`
- **Branch:** `fix/20261209-daily-hijri-frontend-label`
- **Range:** `0bbc062..f81d79b`
- **Date:** `2026-12-09`
- **Verdict:** `BLOCK`

## Summary

The daily_hijri label, PackId union, locale hints, and three-pack mock are
implemented as specified, and every configured check is green. However,
widening `PackId` in `src/lib/packs.ts` left `invalidateAfterPackChange`
routing `daily_hijri` to the city query keys (High, F1), and the mock's
daily-path detection is never exercised by a test (Medium, F2). Both findings
are objective, local, and in scope; they go to the Review Fixes phase (R1).

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `pnpm test` (588 passed) + `pnpm test:packs` (7 passed) | pass | `verification/phase-1.md`, `verification/integrated.md` |
| coverage-adjacent gates | `pnpm test:audit`, `pnpm test:diff-coverage`, `pnpm test:native-smoke`, `pnpm test:schema-compat` | pass | `verification/phase-1.md` (verify_phase exit 0) |
| lint | `pnpm check` (Biome, 225 files) | pass | `verification/phase-1.md` |
| typecheck | `pnpm exec tsc --noEmit` (via `pnpm check:ui`) | pass | `verification/phase-1.md` |
| Rust | `cargo test --workspace` (194 + 6 + 297) + clippy | pass | `verification/phase-1.md` |
| build | `pnpm build` | pass | `verification/integrated.md` |
| e2e | `pnpm e2e` (69 passed) | pass | `verification/integrated.md` |

Freshness reuse applied: zero non-Conductor changes after checkpoint
`92b9739` at integrated verification; the reviewer did not rerun the suite.

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T2.1 | `src/lib/packs.ts:6`; but `invalidateAfterPackChange` mishandles the new member (F1) | partial |
| FR-2 | P1.T2.2, P1.T3.2 | `en.json:209`, `id.json:209`, `e2e/content-packs.spec.ts:31-37`, a11y spec | covered |
| FR-3 | P1.T1.1 | `mock-tauri.ts:4,26-31,439-453,1590`; daily-path branch unverified (F2) | partial |
| FR-4 | P1.T1.2 | `e2e/content-packs.spec.ts:31-37`; fail-before/pass-after in `phase-1.md:36-79` | covered |
| FR-5 | P1.T3.1 | `en.json:203`, `id.json:203` | covered |
| NFR-1 | P1.T2.2 | `src/lib/locale.test.ts` (6 passed) | covered |
| NFR-2 | P1.T3.2 | a11y spec en+id passed | covered |
| NFR-3 | P1.T1..T3 | diff stat: six product files, no Rust/IPC | covered |
| AC-1 | P1.T2.1 | `src/lib/packs.ts:6`, `check:ui` exit 0 | covered |
| AC-2 | P1.T1.2, P1.T2.2, P1.T3.2 | content-packs spec, a11y spec lines 45-48 | covered |
| AC-3 | P1.T1.1 | mock code inspected; daily path behavioral gap (F2) | partial |
| AC-4 | P1.T1.2 | `phase-1.md:36-79` | covered |
| AC-5 | P1.T3.1 | `en.json:203`, `id.json:203` | covered |
| AC-6 | P1.T2.2, P1.T3.2 | locale Vitest + targeted Playwright passed | covered |

## Findings

### Critical

- <none>

### High

- **F1 — `invalidateAfterPackChange` routes `daily_hijri` to city query keys**
  - **File:** `src/lib/packs.ts:101-110`
  - **What:** The function still uses the binary ternary
    `packId === 'quran' ? QURAN_QUERY_KEYS : CITY_QUERY_KEYS`, so the newly
    admitted `'daily_hijri'` falls through to `CITY_QUERY_KEYS` (city-search,
    resolved-location, prayer-times) and never invalidates the daily/hijri
    stores (daily-content, hijri-grid, upcoming-hijri-events). The stale
    "both pack types" comments at `packs.ts:72` and `packs.ts:97-100` show
    the assumption was not revisited. Confirmed by the review lead.
  - **Why:** `ContentPacksSection` calls `invalidateAfterPackChange` with
    `result.pack_id` after install and after rollback/reset. Installing,
    rolling back, or resetting a `daily_hijri` pack therefore refreshes city
    data instead of the pack's own data: the daily ayah/hadith query
    (staleTime 1h) and upcoming-hijri-events query (staleTime 30m) keep
    showing the previous pack's content, violating the function's own
    contract ("only the live store this pack owns") and leaving FR-1's new
    union member mishandled on every mutation path.
  - **Fix:** Replace the ternary with an exhaustive
    `Record<PackId, readonly (readonly string[])[]>` (or a switch with a
    `never` check) and add
    `DAILY_HIJRI_QUERY_KEYS = [['daily-content'], ['hijri-grid'], ['upcoming-hijri-events']]`;
    update the stale comments. Keeping `daily-content` in `QURAN_QUERY_KEYS`
    as well is harmless.
  - **Requirement:** FR-1
  - **Test gap:** Add an `invalidateAfterPackChange` unit test for
    `'daily_hijri'` in a new `src/lib/packs.test.ts` asserting
    `CONTENT_PACKS_QUERY_KEY`, `['daily-content']`, `['hijri-grid']`, and
    `['upcoming-hijri-events']` are invalidated and `['city-search']` /
    `['quran-surah']` are not; it must fail on the current ternary. This file
    is outside Phase 1's Touches — recorded as the R1 deviation.

### Medium

- **F2 — Mock daily-path detection is never exercised by a test**
  - **File:** `e2e/helpers/mock-tauri.ts:449-453`
  - **What:** `packIdFromPath`'s daily/hijri branch is implemented but no
    spec exercises it: every `choosePack` path in
    `e2e/content-packs.spec.ts` and `e2e/a11y/settings.a11y.spec.ts` is a
    quran or invalid path (confirmed), and the new regression test only
    asserts the default list. AC-3's "daily/hijri pack paths inspect as
    `daily_hijri`" clause has no behavioral verification. The daily install
    dialog — the one `packName` surface rendering
    `inspection.pack_id` — is never rendered for `daily_hijri` in tests.
  - **Why:** A regression in the regex or its ordering vs the cities branch
    would keep every gate green.
  - **Fix:** Add an E2E case in `e2e/content-packs.spec.ts` that chooses
    `/tmp/packs/daily-hijri-1.1.0.rafiqpack`, clicks
    `Import pack Daily & Hijri events`, and asserts the install dialog shows
    the localized daily pack name (optionally confirming the install).
  - **Requirement:** FR-3 / AC-3
  - **Test gap:** The daily-path inspect/install E2E above; it must fail if
    `packIdFromPath` misclassifies the path as quran/cities.

### Low

- <none>

## Overrides

- <none>

## Plan compliance

Phase 1 is fully accounted for: all 9 task checkboxes done with checkpoint
`92b9739` and evidence in `verification/phase-1.md`; the product diff stays
within the six Touches files; no task was dropped. The FR-3/AC-3 "Pass" marks
in `phase-1.md` rest on code inspection for the daily-path branch — F2 closes
that gap in R1.

## Out of scope

- RM-21 (`min_app_version` enforcement for quran/cities packs) — roadmap
  Later; explicitly excluded by the spec.
- Release/version bump and CHANGELOG entries — separate release track. (The
  missing daily-hijri-packs `[Unreleased]` entry is pre-existing debt from
  the predecessor track, not this diff.)

## Debt

- <none deferred — F1 and F2 are fixed in Phase R1>

## Doc sync

`pending` — post-review sync updates this line after the R1 fixes.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | BLOCK | 0 | 1 | 1 | 0 | 0 |
