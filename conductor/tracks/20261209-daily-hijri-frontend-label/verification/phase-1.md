# Phase 1 Verification — Frontend pack contract for `daily_hijri`

- **Track:** `20261209-daily-hijri-frontend-label`
- **Phase:** 1 — Add daily_hijri to the frontend pack contract
- **Date:** 2026-12-09
- **Branch:** `fix/20261209-daily-hijri-frontend-label`
- **Phase base:** `3d91b242b97a6ff6be0020bf69b61144f3c15f2c`
- **Head:** `60520a063f4c7e4d9a353f723297fd217f60c323`
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| e2e (fail-before, pre-fix) | `pnpm exec playwright test e2e/content-packs.spec.ts -g "lists all three packs"` | 1 | Regression fails: expected heading `Daily & Hijri events` not found; DOM shows raw key `settings.contentPacks.names.daily_hijri` (exit 1, recorded below). |
| e2e (pass-after, post-fix) | `pnpm exec playwright test e2e/content-packs.spec.ts -g "lists all three packs"` | 0 | `1 passed (4.5s)` after FR-1/FR-2 were implemented. |
| static | `pnpm check:ui` | 0 | Biome checked 225 files, no fixes; `tsc --noEmit` clean. |
| unit | `pnpm exec vitest run src/lib/locale.test.ts` | 0 | 1 file / 6 tests passed (EN/ID key-path and placeholder parity intact). |
| e2e | `pnpm exec playwright test e2e/content-packs.spec.ts` | 0 | 7 passed, including the new three-pack regression. |
| e2e/a11y | `pnpm exec playwright test --project=a11y e2e/a11y/settings.a11y.spec.ts` | 0 | 1 passed — settings content-pack audit clean in `en` and `id` with all three rows and a `daily_hijri` recovery notice. |
| gate (exact phase command) | `pnpm check:ui && pnpm exec vitest run src/lib/locale.test.ts && pnpm exec playwright test e2e/content-packs.spec.ts && pnpm exec playwright test --project=a11y e2e/a11y/settings.a11y.spec.ts` | 0 | All four chained layers succeeded in one foreground run. |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| FR-1 / AC-1 | `PackId` union includes `daily_hijri`; `check:ui` clean | `src/lib/packs.ts` union extended; static row above (exit 0) | Pass |
| FR-2 / AC-2 | Localized label everywhere `packName` is used, in en + id; raw key never shown | `names.daily_hijri` in both catalogs; E2E third-row assertion; a11y per-locale assertions incl. recovery notice | Pass |
| FR-3 / AC-3 | Mock mirrors three-pack backend (bundled `1.0.0`, path detection, list handler, version/license maps) | `e2e/helpers/mock-tauri.ts`: `MockPackId`, `DEFAULT_MOCK_PACKS`, `PACK_BUNDLED_VERSIONS`, `PACK_LICENSES`, `packIdFromPath`, `list_content_packs`; E2E row (7 passed) | Pass |
| FR-4 / AC-4 | Regression fails before the fix and passes after | Fail-before / pass-after section below | Pass |
| FR-5 / AC-5 | Both hints mention daily/Hijri data | `contentPacks.hint` updated in `en.json` and `id.json`; locale parity test passed | Pass |
| NFR-1 / AC-6 | Locale key parity | `vitest` locale row (6 passed) | Pass |
| NFR-2 / AC-6 | Settings a11y gate in both locales with three rows | a11y row (1 passed, `en` + `id`) | Pass |
| NFR-3 | No Rust/backend/IPC changes | Diff confined to the six files in `Touches` | Pass |

## Fail-before / pass-after regression (AC-4)

**Fail-before** — run after P1.T1 (mock already returning three packs) and **before** P1.T2 (no `daily_hijri` in `PackId` union or locale catalogs, no hint change):

```text
$ pnpm exec playwright test e2e/content-packs.spec.ts -g "lists all three packs"
Running 1 test using 1 worker

  x  1 [chromium] › e2e\content-packs.spec.ts:31:3 › Content packs › lists all three packs with localized names and no raw i18n keys (18.1s)

  1) [chromium] › e2e\content-packs.spec.ts:31:3 › Content packs › lists all three packs with localized names and no raw i18n keys

    Error: expect(locator).toBeVisible() failed

    Locator: locator('section[aria-labelledby="content-packs-title"]').getByRole('heading', { name: 'Daily & Hijri events' })
    Expected: visible
    Timeout: 5000ms
    Error: element(s) not found

    > 35 |     await expect(section.getByRole('heading', { name: 'Daily & Hijri events' })).toBeVisible();
         |                                                                                  ^

  1 failed
Exit code: 1
```

Playwright's generated `error-context.md` shows the rendered DOM at that moment (raw i18n key, not a label):

```text
- heading "Quran" [level=3]
- heading "Cities" [level=3]
- heading "settings.contentPacks.names.daily_hijri" [level=3]
- button "Import pack settings.contentPacks.names.daily_hijri"
- button "Roll back settings.contentPacks.names.daily_hijri" [disabled]
- button "Reset to bundled settings.contentPacks.names.daily_hijri" [disabled]
```

**Pass-after** — same command after P1.T2 added `names.daily_hijri` and the typed union member:

```text
  ok 1 [chromium] › e2e\content-packs.spec.ts:31:3 › Content packs › lists all three packs with localized names and no raw i18n keys (1.3s)

  1 passed (4.5s)
```

## Evidence paths

- This report: `conductor/tracks/20261209-daily-hijri-frontend-label/verification/phase-1.md`
- Generated (gitignored) fail-before DOM snapshot: `test-results/content-packs-Content-pack-d0969--names-and-no-raw-i18n-keys-chromium/error-context.md`
- Generated (gitignored) fail-before screenshot: `test-results/content-packs-Content-pack-d0969--names-and-no-raw-i18n-keys-chromium/test-failed-1.png`

## Deviations

None. All source and test edits stayed inside the six paths listed in `Touches`; no Conductor state, product doc, Rust file, or lockfile was changed.

## Notes

- Task commits: `f009dae` (P1.T1 — mock + fail-before regression), `eb7a3c7` (P1.T2 — `PackId` union + locale names), `60520a0` (P1.T3 — hint copy + a11y assertions).
- The mock now uses `Record<MockPackId, string>` lookups for bundled versions and licenses instead of chained ternaries. `daily_hijri` bundled version is `1.0.0`, matching the `manager-daily-hijri-1.0.0.rafiqpack` Rust fixture; its mock license reuses the existing `CC BY-SA 3.0` value (explicitly permitted by the spec). `packIdFromPath` routes paths matching `/daily|hijri/i` to `daily_hijri`; quran/cities behavior is unchanged.
- The pre-existing reset test asserted `No previous version` twice; with a third listed pack it was updated to `toHaveCount(3)` in `e2e/content-packs.spec.ts` (within `Touches`) so it continues to assert every pack's state.
- The a11y spec seeds a `daily_hijri` recovery notice alongside the quran one, proving the localized label flows through `packName` in the recovery banner as well as the row heading, for both locales.
- No component logic changed — `content-packs-section.tsx` already derives all labels from `t('names.' + packId)`.
- Environment note: the first Playwright run left a stale Vite 8 command-lock JSON in `node_modules/.vite/lock/` whose recorded PID had been recycled by an unrelated Windows `svchost`, which blocked later webServer starts. That single generated lock artifact was removed once; no source, dependency lockfile, or test was altered to make a check pass.

## Primary verification

Run independently by the primary agent on the reported tree (head `60520a0`,
before squash; the squash commit carries identical content):

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Phase verification | `pnpm check:ui && pnpm exec vitest run src/lib/locale.test.ts && pnpm exec playwright test e2e/content-packs.spec.ts && pnpm exec playwright test --project=a11y e2e/a11y/settings.a11y.spec.ts` | 0 | Biome 225 files clean, `tsc` clean; locale Vitest 6 passed; content-packs E2E 7 passed; settings a11y 1 passed (en + id) |
| Configured `verify_phase` | `pnpm check:versions && pnpm check:ui && pnpm test && pnpm test:audit && pnpm test:diff-coverage && pnpm test:native-smoke && pnpm test:schema-compat && pnpm check:rust && cargo test --workspace` | 0 | Versions 1.6.1 consistent; 588 Vitest passed; audit 29, diff-coverage 21, native-smoke 79, schema-compat 13 passed; clippy clean; Rust 194 + 6 + 297 passed |
| Deterministic guard | Phase guard for track/phase with reported commits `f009dae,eb7a3c7,60520a0` | 0 | `ok: true`, `can_squash: true`, no state or secret violations; all 6 changed files within plan `Touches`; evidence present |
