# Add frontend `PackId` member and `names.daily_hijri` i18n label for the new pack status — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Track `20261209-daily-hijri-packs` (RM-18, PR #36) moved daily ayah/hadith and
Hijri-event data into a third signed content pack (`daily_hijri`) on the Rust
side, but the frontend was never updated: the `PackId` union still lists only
`'quran' | 'cities'`, and the `contentPacks.names` locale catalogs have no
`daily_hijri` label. This track closes that gap (roadmap RM-20) so the third
pack renders, labels, and tests correctly in Settings.

## Problem / Motivation

`list_content_packs` now returns three packs, but
`src/components/content-packs-section.tsx` names each row with
`t('names.' + packId)`. With no `names.daily_hijri` key in en/id, i18next
falls back to rendering the raw key, so Settings → Content packs shows the
literal text `names.daily_hijri` for the third pack. The E2E mock
(`MockPackId`, `DEFAULT_MOCK_PACKS`, the `list_content_packs` handler) also
knows only two packs, so no automated test exercises the third row — which is
how the defect shipped. Until this is fixed, every `daily_hijri` surface
(import/inspect/install dialogs, rollback/reset confirmations, recovery
banner) shows the raw key, and the typed frontend contract disagrees with the
Rust IPC payload.

## Goals & Success Metrics

- **Goal:** The `daily_hijri` pack is a first-class citizen of the frontend
  type union, the en/id locale catalogs, and the E2E mock, with a regression
  test that fails without the fix.
- **Metric:** The new regression E2E fails on the pre-fix code (raw key
  rendered) and passes after; `pnpm check:ui`, the locale unit tests, and the
  targeted Playwright specs (content-packs + settings a11y, both locales) pass.

## Scope

### In Scope

- Add `'daily_hijri'` to the frontend `PackId` union in `src/lib/packs.ts`.
- Add `names.daily_hijri` labels: EN "Daily & Hijri events", ID "Peristiwa
  harian & Hijri".
- Mirror the three-pack backend in the E2E mock (`MockPackId`, defaults,
  list handler, path detection, bundled-version/license mappings).
- Add a regression E2E in `e2e/content-packs.spec.ts` and a per-locale label
  assertion in `e2e/a11y/settings.a11y.spec.ts`.
- Update the `contentPacks.hint` copy (en/id) to mention daily/Hijri data.

### Out of Scope

- RM-21: enforcing `min_app_version` for the quran/cities packs in
  `verify_contents` (separate future track).
- Any Rust, IPC, schema, or pack-format change; the backend already returns
  `daily_hijri` correctly.
- The 1.7.0 release (version bump, changelog promotion) — a later release
  track ships this fix with the content-pack tracks.
- Generic fallback rendering for unknown future pack IDs.

## Bug Details

- **Reproduction steps:**
  1. Run the app (or the E2E mock with a `daily_hijri` status) so
     `list_content_packs` returns `{ pack_id: "daily_hijri", ... }`.
  2. Open Settings → Content packs.
  3. Observe the third pack row's heading.
- **Expected behavior:** The row is labelled "Daily & Hijri events" (en) /
  "Peristiwa harian & Hijri" (id), like the Quran and Cities rows.
- **Actual behavior:** The row heading is the raw i18n key
  `names.daily_hijri`.
- **Root-cause hypothesis:** PR #36 added `PackId::DailyHijri` in Rust and
  the third signed pack, but the frontend `PackId` union, the
  `contentPacks.names` catalogs, and the E2E mock were left at two packs
  (confirmed by inspection of `origin/main` at `0bbc062`).
- **Regression test:** An E2E in `e2e/content-packs.spec.ts` where the mock
  returns three packs and the test asserts the third row shows the localized
  label and the section text never contains `names.daily_hijri`. It must fail
  before the locale/type fix and pass after.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | The frontend `PackId` union includes `'daily_hijri'`, matching the Rust serde value across `PackStatus`, `RecoveryNotice`, inspection results, and rollback/reset arguments | must |
| FR-2 | Settings renders the localized `daily_hijri` label everywhere `packName` is used (pack row, import/inspect/install/rollback/reset dialogs, recovery banner) in en and id; the raw key `names.daily_hijri` is never shown | must |
| FR-3 | The E2E mock mirrors the three-pack backend: `MockPackId` includes `daily_hijri`, `DEFAULT_MOCK_PACKS` has a bundled `daily_hijri` entry (version `1.0.0`, matching the Rust bundled version), `list_content_packs` returns three entries, path detection recognizes daily/hijri pack paths, and bundled-version/license mappings cover `daily_hijri` | must |
| FR-4 | A regression E2E proves the fix: with the three-pack mock it fails before FR-1/FR-2 and passes after, asserting the localized third-row label and the absence of the raw key | must |
| FR-5 | The `contentPacks.hint` copy mentions daily/Hijri data alongside Quran and city data, in both en and id | should |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Locale key parity: the en and id catalogs keep identical key sets (enforced by `src/lib/locale.test.ts`) |
| NFR-2 | Accessibility: the settings a11y spec passes in both locales with all three pack rows rendered (zero blocking violations, per the existing gate) |
| NFR-3 | No Rust/backend/IPC changes; the diff is confined to the frontend type, locale catalogs, and E2E mock/specs |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `pnpm check:ui` passes with `'daily_hijri'` in the `PackId` union and used by the section and mock typings | FR-1 |
| AC-2 | Regression E2E asserts the third row shows "Daily & Hijri events" (en) and the section contains no `names.daily_hijri` text; the settings a11y spec asserts the per-locale label (en + id) | FR-2, FR-4 |
| AC-3 | The mock `list_content_packs` returns quran, cities, and daily_hijri (bundled `1.0.0`), and daily/hijri pack paths inspect as `daily_hijri` | FR-3 |
| AC-4 | The regression E2E is recorded failing before the type/locale fix and passing after, in the phase evidence | FR-4 |
| AC-5 | Both locale hints mention daily/Hijri data | FR-5 |
| AC-6 | `pnpm exec vitest run src/lib/locale.test.ts` and the targeted Playwright specs (content-packs, settings a11y) pass | NFR-1, NFR-2 |

## Edge Cases

- A `daily_hijri` recovery notice (`RecoveryNotice.pack_id`) must render the
  localized label through the same `packName` path; seeding one in the mock
  exercises the typed union.
- Rollback/reset buttons for `daily_hijri` derive their accessible names from
  `packName`, so the label fix covers them without component changes.
- An unknown future pack ID would still render its raw key; that generic
  fallback is out of scope (see Scope).

## Dependencies

- **Tracks:** `20261209-daily-hijri-packs` (merged via PR #36; verified
  complete and an ancestor of the base `0bbc062`)
- **External:** none

## Open Questions & Assumptions

- **Assumption:** The mock's bundled `daily_hijri` version is `1.0.0`,
  mirroring the Rust bundled version asserted in
  `crates/rafiq-core/src/packs/manager.rs`. The mock license string for
  `daily_hijri` is test-only cosmetic and may reuse an existing mapping value.
- **Assumption:** No component logic changes are needed —
  `content-packs-section.tsx` already derives every label from `packName`.

## References

- Roadmap RM-20 (`conductor/roadmap.md` on `origin/main`)
- PR #36 review, `conductor/archive/20261209-daily-hijri-packs/review.md`
- `src/lib/packs.ts`, `src/components/content-packs-section.tsx`,
  `src/i18n/locales/en.json`, `src/i18n/locales/id.json`,
  `e2e/helpers/mock-tauri.ts`
