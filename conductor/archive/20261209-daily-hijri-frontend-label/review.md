# Review: Add frontend `PackId` member and `names.daily_hijri` i18n label for the new pack status

- **Track:** `20261209-daily-hijri-frontend-label`
- **Type:** `bug`
- **Branch:** `fix/20261209-daily-hijri-frontend-label`
- **Range:** `0bbc062..6087c9b` (product delta; state commits on top)
- **Date:** `2026-12-09`
- **Verdict:** `PASS`

## Summary

Round 1 (`BLOCK`) found the daily_hijri label, `PackId` union, locale hints,
and three-pack mock implemented as specified, but two gaps: widening `PackId`
left `invalidateAfterPackChange` routing `daily_hijri` to the city query keys
(High, F1), and the mock's daily-path detection was never exercised by a test
(Medium, F2). Phase R1 fixed both (checkpoint `6087c9b`): an exhaustive
`PACK_QUERY_KEYS` Record routes each pack to its own stores, covered by a new
`src/lib/packs.test.ts` unit test, and a new E2E case exercises the daily-path
inspect/install flow. The round 2 delta re-review confirmed F1 and F2 resolved
with no scope creep; verdict `PASS`.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `pnpm test` (589 passed after R1) + `pnpm test:packs` (7 passed) | pass | `verification/phase-1.md`, `verification/integrated.md`, `verification/phase-R1.md` |
| coverage-adjacent gates | `pnpm test:audit`, `pnpm test:diff-coverage`, `pnpm test:native-smoke`, `pnpm test:schema-compat` | pass | `verification/phase-1.md` (verify_phase exit 0) |
| lint | `pnpm check` (Biome, 225 files) | pass | `verification/phase-1.md`, `verification/phase-R1.md` |
| typecheck | `pnpm exec tsc --noEmit` (via `pnpm check:ui`) | pass | `verification/phase-1.md` |
| Rust | `cargo test --workspace` (194 + 6 + 297) + clippy | pass | `verification/phase-1.md` |
| build | `pnpm build` | pass | `verification/integrated.md` |
| e2e | `pnpm e2e` (69 passed) + content-packs (8 passed after R1) + a11y (1 passed) | pass | `verification/integrated.md`, `verification/phase-R1.md` |

Phase 1 layers were freshness-reused (zero non-Conductor changes after
checkpoint `92b9739` at integrated verification). R1 layers ran fresh on the
fixed tree (`pnpm check:ui`, targeted Vitest 25/25, content-packs E2E 8/8,
settings a11y 1/1, plus configured `verify_phase` exit 0) — see
`verification/phase-R1.md`.

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T2.1, R1.T1 | `src/lib/packs.ts:6`, exhaustive `PACK_QUERY_KEYS`; `packs.test.ts` daily_hijri case | covered |
| FR-2 | P1.T2.2, P1.T3.2 | `en.json:209`, `id.json:209`, `e2e/content-packs.spec.ts:31-37`, a11y spec | covered |
| FR-3 | P1.T1.1, R1.T2 | `mock-tauri.ts:449-452`; daily-path E2E `content-packs.spec.ts:70-88` | covered |
| FR-4 | P1.T1.2 | `e2e/content-packs.spec.ts:31-37`; fail-before/pass-after in `phase-1.md:36-79` | covered |
| FR-5 | P1.T3.1 | `en.json:203`, `id.json:203` | covered |
| NFR-1 | P1.T2.2 | `src/lib/locale.test.ts` | covered |
| NFR-2 | P1.T3.2 | a11y spec en+id passed | covered |
| NFR-3 | P1.T1..T3, R1.T1, R1.T2 | diff: Phase 1 six files + R1 three files, no Rust/IPC | covered |
| AC-1 | P1.T2.1, R1.T1 | `src/lib/packs.ts:6,76-80`; `phase-R1.md` | covered |
| AC-2 | P1.T1.2, P1.T2.2, P1.T3.2, R1.T2 | content-packs spec, a11y spec | covered |
| AC-3 | P1.T1.1, R1.T2 | `content-packs.spec.ts:70-88` behavioral daily-path case | covered |
| AC-4 | P1.T1.2 | `phase-1.md:36-79` | covered |
| AC-5 | P1.T3.1 | `en.json:203`, `id.json:203` | covered |
| AC-6 | P1.T2.2, P1.T3.2 | locale Vitest + targeted Playwright passed | covered |

## Findings

### Critical

- <none>

### High

- **F1 — `invalidateAfterPackChange` routes `daily_hijri` to city query keys**
  - **File:** `src/lib/packs.ts:101-110` (at round 1)
  - **What:** The function used the binary ternary
    `packId === 'quran' ? QURAN_QUERY_KEYS : CITY_QUERY_KEYS`, so the newly
    admitted `'daily_hijri'` fell through to `CITY_QUERY_KEYS` and never
    invalidated the daily/hijri stores. Confirmed by the review lead.
  - **Why:** Installing, rolling back, or resetting a `daily_hijri` pack
    refreshed city data instead of the pack's own data, leaving stale daily
    ayah/hadith (staleTime 1h) and upcoming-hijri-events (staleTime 30m)
    content on screen.
  - **Fix:** Exhaustive `Record<PackId, readonly (readonly string[])[]>`
    (`PACK_QUERY_KEYS`) with `DAILY_HIJRI_QUERY_KEYS = [['daily-content'],
    ['hijri-grid'], ['upcoming-hijri-events']]`; stale comments updated.
  - **Requirement:** FR-1
  - **Test gap:** New `src/lib/packs.test.ts` `daily_hijri` case asserting the
    daily keys are invalidated and city/quran keys are not; failed on the old
    ternary (exit 1), passes after (`phase-R1.md`).
  - **Status:** Resolved in Phase R1 (checkpoint `6087c9b`); confirmed by the
    round 2 delta re-review.

### Medium

- **F2 — Mock daily-path detection is never exercised by a test**
  - **File:** `e2e/helpers/mock-tauri.ts:449-453`
  - **What:** `packIdFromPath`'s daily/hijri branch had no behavioral test;
    every `choosePack` path was quran or invalid. Confirmed by the review
    lead.
  - **Why:** A regression in the regex or its ordering vs the cities branch
    would keep every gate green.
  - **Fix:** E2E case choosing `/tmp/packs/daily-hijri-1.1.0.rafiqpack`,
    clicking `Import pack Daily & Hijri events`, asserting the localized
    daily name, version/upgrade state, and the installed active row.
  - **Requirement:** FR-3 / AC-3
  - **Test gap:** The daily-path inspect/install E2E above; it fails if
    `packIdFromPath` misclassifies the path as quran/cities.
  - **Status:** Resolved in Phase R1 (checkpoint `6087c9b`); confirmed by the
    round 2 delta re-review.

### Low

- <none>

## Overrides

- <none>

## Plan compliance

Phase 1 is fully accounted for: all 9 task checkboxes done with checkpoint
`92b9739` and evidence in `verification/phase-1.md`; the product diff stays
within the six Touches files; no task was dropped. Phase R1 is likewise fully
accounted for (both tasks done, checkpoint `6087c9b`, evidence in
`verification/phase-R1.md`); its new `src/lib/packs.test.ts` is the recorded
deviation outside Phase 1's Touches, approved by the finding's own fix.
`metadata.json` progress counts Phase 1 only, per the guard's R-phase
exclusion.

## Out of scope

- RM-21 (`min_app_version` enforcement for quran/cities packs) — roadmap
  Later; explicitly excluded by the spec.
- Release/version bump and CHANGELOG entries — separate release track. (The
  missing daily-hijri-packs `[Unreleased]` entry is pre-existing debt from
  the predecessor track, not this diff.)

## Debt

- <none deferred — F1 and F2 are fixed in Phase R1>

## Doc sync

`updated` — the tech-stack content-packs note records the completed
frontend contract, including R1's exhaustive `PACK_QUERY_KEYS` routing
(docs sync commit). No `product.md` or README changes needed.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | BLOCK | 0 | 1 | 1 | 0 | 0 |
| 2 | PASS | 0 | 0 | 0 | 0 | 2 (F1, F2 in R1) |
