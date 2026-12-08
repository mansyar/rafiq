# Add frontend `PackId` member and `names.daily_hijri` i18n label for the new pack status — Implementation Plan

> **Branch:** `fix/20261209-daily-hijri-frontend-label`
> **Base:** `main` @ `0bbc062f4e8d8b45f0845909ee77595a9bbd732d`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Frontend pack contract for `daily_hijri`

- **Goal:** Settings renders the localized `daily_hijri` label (en + id) with a
  three-pack E2E mock and a fail-before/pass-after regression test.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, FR-5, AC-1, AC-2, AC-3, AC-4, AC-5, AC-6
- **Touches:** `src/lib/packs.ts`, `src/i18n/locales/en.json`,
  `src/i18n/locales/id.json`, `e2e/helpers/mock-tauri.ts`,
  `e2e/content-packs.spec.ts`, `e2e/a11y/settings.a11y.spec.ts`
- **Verification:** `pnpm check:ui && pnpm exec vitest run src/lib/locale.test.ts && pnpm exec playwright test e2e/content-packs.spec.ts && pnpm exec playwright test --project=a11y e2e/a11y/settings.a11y.spec.ts`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** 92b9739
- **Evidence:** conductor/tracks/20261209-daily-hijri-frontend-label/verification/phase-1.md

- [x] **P1.T1: Mirror the three-pack backend in the E2E mock and add the failing regression test** — covers: FR-3, FR-4
  - [x] **P1.T1.1: Extend the mock-tauri pack surface** — add `'daily_hijri'` to `MockPackId` and `DEFAULT_MOCK_PACKS` (bundled, active `1.0.0`); return three entries from `list_content_packs`; teach `packIdFromPath` to match daily/hijri paths; generalize the bundled-version/license ternaries into `Record<MockPackId, string>` maps covering `daily_hijri`
  - [x] **P1.T1.2: Add the regression test and record the pre-fix failure** — in `e2e/content-packs.spec.ts`, assert the third row shows the localized label and the section never contains `names.daily_hijri`; run it before P1.T2 and record the raw-key failure in the phase evidence (AC-4)
- [x] **P1.T2: Add the frontend type member and locale labels** — covers: FR-1, FR-2
  - [x] **P1.T2.1: Extend the `PackId` union** — add `'daily_hijri'` in `src/lib/packs.ts`
  - [x] **P1.T2.2: Add `names.daily_hijri` to both catalogs** — EN "Daily & Hijri events" in `en.json`, ID "Peristiwa harian & Hijri" in `id.json`, keeping key parity
- [x] **P1.T3: Update the hint copy and assert the label per locale in the a11y spec** — covers: FR-5, FR-2
  - [x] **P1.T3.1: Mention daily/Hijri data in `contentPacks.hint`** — parallel en/id copy alongside the existing Quran/city sentence (AC-5)
  - [x] **P1.T3.2: Assert the localized daily pack label in `settings.a11y.spec.ts`** — per-locale (en + id) assertion that the third pack row shows its label while the existing scans run over all three rows

<!--
The primary appends after acceptance:
**Result:** verified
**Checkpoint:** <short-sha>
**Evidence:** conductor/tracks/20261209-daily-hijri-frontend-label/verification/phase-1.md
-->
