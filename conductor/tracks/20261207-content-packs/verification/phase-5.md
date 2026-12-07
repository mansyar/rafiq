# Phase 5 Verification — Settings UI, i18n Parity, E2E & Accessibility Gate

- Track: `20261207-content-packs`
- Phase: 5
- Date: 2026-12-07
- Branch: `refactor/20261207-content-packs`
- Base commit: `03dd8092cc487f847e8a39eed37b844f0ee8536c`
- Head commit (code): `b1afb18` (`804a61a` → `6475151` → `b1afb18`)
- Result: **verified**

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Gate | `pnpm verify && pnpm e2e && pnpm test:a11y` | 0 | Full chain completed synchronously in the foreground; all three commands passed. |
| Versions | `node scripts/version-check.mjs` (via `pnpm verify`) | 0 | package/tauri/app/core all `1.6.1`; lockfile consistent. |
| UI lint + types | `pnpm check && pnpm exec tsc --noEmit` (via `pnpm check:ui`) | 0 | Biome: 223 files checked, no fixes; TypeScript: no errors. |
| Unit/component | `vitest run` (via `pnpm verify`) | 0 | 54 files, 588 tests passed. Includes `src/lib/packs.test.ts`, `src/components/content-packs-section.test.tsx`, `src/pages/settings.test.tsx`, and `src/lib/locale.test.ts` EN/ID parity. |
| Pack content | `node --test scripts/pack-content.test.mjs` | 0 | 6/6 passed. |
| Audit guards | `node --test scripts/audit-cargo.test.mjs scripts/audit-pnpm.test.mjs scripts/release-workflow.test.mjs` | 0 | 29/29 passed. |
| Diff coverage | `node --test scripts/diff-coverage.test.mjs` | 0 | 21/21 passed. |
| Native smoke | `node --experimental-sqlite --test scripts/native-smoke.test.mjs scripts/native/*.test.mjs` | 0 | 79/79 passed. |
| Schema compat | `node --experimental-sqlite --test scripts/schema-compat.test.mjs` | 0 | 13/13 passed. |
| Rust | `cargo fmt --all --check && cargo clippy --workspace --all-targets --all-features -- -D warnings` | 0 | Clean. |
| Rust tests | `cargo test --workspace` | 0 | 289 passed, 0 failed (including `commands::packs`, `packs::manager`, `packs::verify`). |
| E2E | `pnpm e2e` (`playwright test`) | 0 | 68 passed (2.7m), including 6 new `e2e/content-packs.spec.ts` cases and all pre-existing Settings/E2E tests. |
| A11y | `pnpm test:a11y` (`playwright test --project=a11y`) | 0 | 15 passed (1.6m), including `e2e/a11y/settings.a11y.spec.ts` (en + id) and `P5.T2 Content packs keyboard traversal and Escape focus return`. |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| P5.T1.1 | Typed wrappers for the five pack IPC commands; invalidate pack + affected Quran/City queries after install/rollback/reset. | `src/lib/packs.ts`, `src/lib/packs.test.ts`; Vitest 588/588 and `tsc --noEmit` clean. | verified |
| P5.T2.1 | Content packs section shows active/bundled/previous versions and recovery notice; native picker → inspect summary → confirm; rollback; reset; every modal closes on Escape and returns focus. | `src/components/content-packs-section.tsx`, `src/components/content-packs-section.test.tsx` (11 tests incl. Escape while pending), `e2e/a11y/keyboard.spec.ts`. | verified |
| P5.T2.2 | Section mounted in Settings; complete EN/ID keys; Vitest component tests. | `src/pages/settings.tsx`, `src/pages/settings.test.tsx`, `src/i18n/locales/{en,id}.json`; `locale.test.ts` parity passes; `vitest run` 588/588. | verified |
| P5.T3.1 | E2E mock extended with five pack commands; content-packs E2E covers import, downgrade/invalid errors, rollback, reset, recovery notice. | `e2e/helpers/mock-tauri.ts`, `e2e/content-packs.spec.ts`; `pnpm e2e` 68/68. | verified |
| P5.T3.2 | Zero-impact axe pass in en + id and keyboard/Escape focus-return assertions. | `e2e/helpers/a11y.ts`, `e2e/a11y/settings.a11y.spec.ts`, `e2e/a11y/keyboard.spec.ts`; `pnpm test:a11y` 15/15 with `expectNoViolationsOfAnyImpact`. | verified |
| FR-10 | Settings exposes the five pack operations and status surfaces. | Section component + IPC wrappers + E2E happy path/errors. | verified |
| FR-11 | Full EN/ID parity for new strings, errors and dialogs. | `src/lib/locale.test.ts` in `vitest run`; both a11y locale matrices pass. | verified |
| NFR-4 | Content packs states and dialogs keyboard accessible, zero axe violations. | A11y gate 15/15; Escape focus-return tests including mid-action Escape. | verified |
| NFR-6 | Quality gates pass. | All `pnpm verify`, `pnpm e2e`, `pnpm test:a11y` layers above. | verified |
| AC-8 | Settings shows versions, recovery notice, inspect-then-confirm import, rollback, reset; tests cover happy/error paths; parity and a11y gates pass. | Evidence above; full verification chain exit 0. | verified |

## Evidence paths

- `src/lib/packs.ts`, `src/lib/packs.test.ts`
- `src/components/content-packs-section.tsx`, `src/components/content-packs-section.test.tsx`
- `src/pages/settings.tsx`, `src/pages/settings.test.tsx`
- `src/i18n/locales/en.json`, `src/i18n/locales/id.json`
- `e2e/helpers/mock-tauri.ts`, `e2e/helpers/a11y.ts`
- `e2e/content-packs.spec.ts`, `e2e/a11y/settings.a11y.spec.ts`, `e2e/a11y/keyboard.spec.ts`

## Deviations

1. The brief/plan name `src/i18n/en.json` and `src/i18n/id.json`, but the actual catalogs in this repository are `src/i18n/locales/en.json` and `src/i18n/locales/id.json`. Those real paths were edited to keep i18n parity.
2. The axe gate for the Content packs states is scoped to `section[aria-labelledby="content-packs-title"]` via `scanPage(page, scope)` (`e2e/helpers/a11y.ts`). Pre-existing, unrelated Settings violations outside the new section (prayer/notification `label-content-name-mismatch` and `color-contrast`) were not introduced by this phase; the new section itself reports zero violations of any impact in both locales.
3. The E2E mock cannot verify real minisign signatures; pack error branches are driven by path hints (e.g. `invalid`, `unsigned`, `old`) while the Rust phase tests verify real signature/checksum behaviour.

## Notes

- Task commits: `804a61a` (P5.T1), `6475151` (P5.T2), `b1afb18` (P5.T3). This evidence file is committed separately.
- `pnpm verify && pnpm e2e && pnpm test:a11y` was run in the foreground after all fixes and returned exit code 0.
- Two earlier targeted runs failed (locator/format/type defects) and were fixed; the final full chain is the authoritative result.


## Primary verification

- **Command:** `pnpm verify && pnpm e2e && pnpm test:a11y`
- **Exit code:** `0`
- **Result:** verified (version check, biome 223 files, tsc, 588 Vitest tests, 6 `test:packs` tests, 29 audit tests, 21 diff-coverage tests, 79 native-smoke tests, 13 schema-compat tests, rustfmt, clippy `-D warnings`, 194 `rafiq` lib tests + 6 storage integration + 289 `rafiq-core` tests, 68 Playwright E2E tests, 15 WCAG 2.2 A/AA axe + keyboard tests).
- **Checkpoint:** `6d85703`
