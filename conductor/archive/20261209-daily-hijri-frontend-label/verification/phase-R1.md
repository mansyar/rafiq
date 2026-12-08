# Phase R1 Verification — Review Fixes

Branch: `fix/20261209-daily-hijri-frontend-label`

## R1.T1 (F1) — pre-fix regression test failure

Added `it('refreshes pack status and only daily/Hijri data for daily_hijri', ...)`
to `src/lib/packs.test.ts` (inside the `invalidateAfterPackChange` describe), then
ran it against the unmodified `src/lib/packs.ts`.

Command:

```bash
pnpm exec vitest run src/lib/packs.test.ts
```

Exit code: `1`

Key output:

```
 ❯ src/lib/packs.test.ts (19 tests | 1 failed) 20ms
     × refreshes pack status and only daily/Hijri data for daily_hijri 6ms

AssertionError: expected [ [ 'content-packs' ], …(3) ] to deep equally contain [ 'daily-content' ]

- Expected
+ Received

  [
-   "daily-content",
+   [
+     "content-packs",
+   ],
+   [
+     "city-search",
+   ],
+   [
+     "resolved-location",
+   ],
+   [
+     "prayer-times",
+   ],
  ]

 ❯ src/lib/packs.test.ts:118:18
    116|     const keys = client.invalidateQueries.mock.calls.map(([options]) =…
    117|     expect(keys).toContainEqual([...CONTENT_PACKS_QUERY_KEY]);
    118|     expect(keys).toContainEqual(['daily-content']);
       |                  ^

 Test Files  1 failed (1)
      Tests  1 failed | 18 passed (19)
```

This confirmed the binary ternary routed `daily_hijri` to `CITY_QUERY_KEYS`, so no
daily/Hijri keys were invalidated and city keys were invalidated incorrectly.

After the fix, the same command exited `0`: 1 test file passed, 19/19 tests passed.

## R1.T2 (F2) — E2E test

Added `inspects and installs a daily/Hijri pack chosen by its daily path` to
`e2e/content-packs.spec.ts`: chooses
`/tmp/packs/daily-hijri-1.1.0.rafiqpack`, clicks `Import pack Daily & Hijri events`,
asserts the inspect dialog heading, the localized pack name `Daily & Hijri events`,
`version 1.1.0`, and `Newer than the active version`, confirms install, then
asserts `Pack installed.` and `Active version 1.1.0 (installed)` on the daily row.
The button name and dialog pack name only resolve if `packIdFromPath` classified
the path as `daily_hijri` and `packName` rendered that label.

## Full verification (foreground)

Command:

```bash
pnpm check:ui && pnpm exec vitest run src/lib/packs.test.ts src/lib/locale.test.ts && pnpm exec playwright test e2e/content-packs.spec.ts && pnpm exec playwright test --project=a11y e2e/a11y/settings.a11y.spec.ts
```

Exit code: `0`

Per-suite results:

| Suite | Result |
| --- | --- |
| `pnpm check:ui` (biome check + `tsc --noEmit`) | passed — 225 files checked, no fixes applied |
| `vitest run src/lib/packs.test.ts src/lib/locale.test.ts` | 2 files passed, 25 tests passed (25 total) |
| `playwright test e2e/content-packs.spec.ts` | 8 passed (chromium), 0 failed |
| `playwright test --project=a11y e2e/a11y/settings.a11y.spec.ts` | 1 passed (a11y), 0 failed |

No stale Vite lock workaround was needed; both Playwright web servers started
normally.

## Findings resolved

- **F1 (High):** replaced `packId === 'quran' ? QURAN_QUERY_KEYS : CITY_QUERY_KEYS`
  in `invalidateAfterPackChange` with an exhaustive `PACK_QUERY_KEYS:
  Record<PackId, readonly (readonly string[])[]>` mapping over `quran`, `cities`,
  and `daily_hijri`; added `DAILY_HIJRI_QUERY_KEYS` for `['daily-content']`,
  `['hijri-grid']`, `['upcoming-hijri-events']`; retained `['daily-content']` in
  `QURAN_QUERY_KEYS`; updated the two stale comments to describe three-pack
  routing. Grep found no other binary `PackId` branch in `packs.ts`.
- **F2 (Medium):** added the E2E inspect/install case above for the daily path,
  proving `packIdFromPath` classification and localized `packName` rendering,
  plus the end-to-end install success/active state.

## Commits

- `db21f5d` — `fix(frontend): route daily_hijri pack changes to daily/Hijri query keys`
- `5c127ab` — `test(e2e): cover the daily_hijri pack inspect/install flow`

## Primary verification

Run by the primary agent on the subagent's tree (`5c127ab`), 2026-12-09:

- Phase R1 verification command: exit `0` (`check:ui` clean, 225 files;
  Vitest 2 files / 25 tests passed; content-packs E2E 8/8 passed including
  `inspects and installs a daily/Hijri pack chosen by its daily path`;
  settings a11y 1/1 passed en+id).
- Configured `verify_phase`: exit `0` (versions 1.6.1 consistent; Vitest
  589 passed; audit 29, diff-coverage 21, native-smoke 79, schema-compat
  13 passed; clippy clean; Rust 194 + 6 + 297 passed).
- Diff `46fc3a7..HEAD` is exactly the three R1 Touches files; no secret or
  state violations. The phase guard's stale Phase-1 `phase_base` made its
  squash check range over primary commits; the manual §4.8.1 comparison
  against `46fc3a7` confirms both reported commits and no merges, so the
  two commits were squashed into one checkpoint.
