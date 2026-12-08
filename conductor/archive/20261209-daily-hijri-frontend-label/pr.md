## Summary

Completes the frontend contract for the third signed content pack
(`daily_hijri`, shipped in `20261209-daily-hijri-packs`): the TypeScript
`PackId` union now includes `'daily_hijri'` and both i18n catalogs carry the
`names.daily_hijri` label, so Settings renders the localized pack name
("Daily & Hijri events" / "Peristiwa harian & Hijri") instead of the raw
i18n key. The E2E mock mirrors the real three-pack backend, and pack
mutations now invalidate each pack's own query keys through an exhaustive
record so daily/Hijri installs, rollbacks, and resets refresh the daily
content instead of city data.

## Track

- **ID:** `20261209-daily-hijri-frontend-label`
- **Type:** `bug`
- **Spec:** [`conductor/archive/20261209-daily-hijri-frontend-label/spec.md`](conductor/archive/20261209-daily-hijri-frontend-label/spec.md)
- **Plan:** [`conductor/archive/20261209-daily-hijri-frontend-label/plan.md`](conductor/archive/20261209-daily-hijri-frontend-label/plan.md)
- **Review:** [`conductor/archive/20261209-daily-hijri-frontend-label/review.md`](conductor/archive/20261209-daily-hijri-frontend-label/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Add daily_hijri to the frontend pack contract | Widen `PackId`, add EN/ID labels + hint copy, mirror three packs in the E2E mock, regression-test the raw-key bug | verified | `92b9739` | Fail-before regression recorded (raw key in DOM) |
| R1: Review Fixes | F1: route `daily_hijri` mutations to daily/Hijri query keys; F2: exercise mock daily-path detection in E2E | verified | `6087c9b` | New `src/lib/packs.test.ts` (recorded deviation outside Phase 1 Touches) |

## Requirements

- [x] `FR-1` — `PackId` includes `'daily_hijri'`; every `PackId` branch handles it (test: `src/lib/packs.test.ts`)
- [x] `FR-2` — EN/ID `names.daily_hijri` labels rendered in Settings (test: `e2e/content-packs.spec.ts`, `e2e/a11y/settings.a11y.spec.ts`)
- [x] `FR-3` — E2E mock lists/inspects/installs/resets all three packs (test: `e2e/content-packs.spec.ts`)
- [x] `FR-4` — Regression test fails before, passes after (evidence: `verification/phase-1.md`)
- [x] `FR-5` — Hint copy covers all three packs in EN/ID (test: `src/lib/locale.test.ts`)
- [x] `NFR-1` — Catalog key parity (test: `src/lib/locale.test.ts`)
- [x] `NFR-2` — Settings a11y audits pass in both locales
- [x] `NFR-3` — Frontend/mock/tests only; no Rust/IPC/schema change
- [x] `AC-1`..`AC-6` — Typecheck clean; labels render in both locales; three-pack mock parity; fail-before regression; hint copy; full gates green

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| unit | `pnpm test` (589 passed) + `pnpm test:packs` (7 passed) | pass | `verification/integrated.md` |
| lint/typecheck | `pnpm check:ui` (Biome 225 files + `tsc --noEmit`) | pass | `verification/phase-1.md` |
| gates | `pnpm test:audit`, `test:diff-coverage`, `test:native-smoke`, `test:schema-compat` | pass | `verification/phase-1.md` |
| Rust | `pnpm check:rust` + `cargo test --workspace` (194 + 6 + 297) | pass | `verification/phase-1.md` |
| build | `pnpm build` | pass | `verification/integrated.md` |
| e2e | `pnpm e2e` (69 passed); content-packs 8/8 and a11y 1/1 after R1 | pass | `verification/integrated.md`, `verification/phase-R1.md` |

## Review

- **Verdict:** `PASS`
- **Rounds:** 2
- **Fixed:** 2 findings (F1 High — invalidation routing; F2 Medium — unexercised mock daily path)
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- `src/lib/packs.test.ts` is outside Phase 1's six-file Touches; it was added
  by review-fix Phase R1 as the recorded deviation required to test F1.
  No behavior risk: the exhaustive `PACK_QUERY_KEYS` record preserves quran
  and cities routing exactly (unit-tested for all three packs).

## Follow-ups

- Roadmap RM-21 (`min_app_version` enforcement for quran/cities packs) —
  pre-planned, out of scope here; no new issues.

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

Frontend/mock/test-only change; no migrations, flags, or data to roll back.
