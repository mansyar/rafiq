# Phase 3 verification — Quran reader, Arabic semantics, locale matrix

Branch: `chore/20261205-accessibility-audit`
Phase base: `af5640bfad00b487962134b0442586f583b757b6`
Verification command: `pnpm test:a11y && pnpm test`
Status: **blocked** — the unit half is green; Playwright execution is denied by the subagent sandbox, so the axe half must be run by the primary. The primary's first gate run produced `3 failed, 2 passed` (all three fixed in rework 1); its second run produced `3 passed, 2 failed` (both remaining findings fixed in rework 2). The axe re-run after rework 2 is denied here. No axe finding has been suppressed or downgraded, and the gate helpers were not modified.

## Commits

| Commit | Subject |
| --- | --- |
| `ddbaa6b` | `fix(a11y): sync document language and complete reader semantics` |
| `5f14a64` | `test: guard Arabic lang and dir semantics in rendered DOM` |
| `88faaed` | `test(a11y): run the gate in en and id and audit the Quran reader` |

Rework 1 (after the primary's gate run) adds these commits: `664ffa6` (`fix(a11y): name the ayah link by its visible content`), `592b171` (`test(a11y): hold the reader load through the internals invoke`), `ed1e86b` (`test(a11y): fix audit call order and reflection link lookup`), `bfee78b` (`docs(a11y): update phase 3 evidence after axe rework`).

Rework 2 (after the primary's second gate run) adds: `ce7cc40` (`fix(a11y): name ayah and note controls by their visible content`), `2f9e083` (`test: match content-derived accessible names in reader and bookmarks`).

| Cause | Fix |
| --- | --- |
| `onboarding.a11y.spec.ts:79` swapped `auditStep` arguments (`page.evaluate is not a function`) | call `auditStep(page, \`${locale}-${step.name}\`)` |
| `holdSurahLoad` wrapped only `__TAURI__.core.invoke`; Tauri v2 uses `__TAURI_INTERNALS__.invoke`, so the loading state never rendered | wrap both references with the same held invoke, keeping the flag/release mechanism |
| WCAG 2.5.3 `label-content-name-mismatch` (serious) on the daily-reflection ayah `<Link>` | remove its `aria-label` so the accessible name comes from visible content; update `e2e/today.spec.ts` to look up the link inside the "Ayah of the Day" region |
| Rework 2 — `en-quran-bookmarks`: `label-content-name-mismatch` (serious) on the surah-note button (`aria-label` "Add note for surah X" did not contain the visible "Add surah note") | drop `aria-label`; keep the visible text and append the surah as `sr-only` text (`{' '}<span className="sr-only">{surahName}</span>`), including in the edit branch |
| Rework 2 — `en-quran-loaded`: `label-content-name-mismatch` (serious) on ayah buttons 1–7 (`aria-label` "Ayah N — play from here" omitted the visible ayah, translation and caption) | drop `aria-label`; keep the grid content and append `sr-only` action context (`playing` / `play from here`); keep `data-ayah`, ref, classes and `onClick` |

The pre-commit lefthook ran Biome and `tsc` on every commit; both passed each time. Selectors that used the removed accessible names were updated in `src/pages/quran-reader.test.tsx`, `src/pages/quran-bookmarks.test.tsx` and `e2e/quran-notes.spec.ts` (contains-style regexes), never by restoring an override.

## Commands

| Command | Exit code | Result |
| --- | --- | --- |
| `pnpm check` | 1 | 4 format/import-order errors in the new/edited files (first pass) |
| `pnpm check` | 0 | 196 files checked, no fixes applied |
| `pnpm exec tsc --noEmit` | 1 | `TS2740` at `src/test/arabic-semantics.test.tsx:179` (`Element` stored as `HTMLElement`) |
| `pnpm exec tsc --noEmit` | 0 | no output |
| `pnpm test` | 1 | guard-test iteration: `consumeAutoNav is not a function` (player-store mock ignored its selector) |
| `pnpm test` | 1 | guard-test iteration: `Invalid surah id: undefined` (reader test lacked a `:id` route) |
| `pnpm test` | 1 | guard-test iteration: multiple elements matched the identical Bismillah/ayah-1 Arabic string |
| `pnpm test` | 0 | 47 files / 474 tests passed (guard-test fix: `findAllByText`) |
| `pnpm test` | 0 | 47 files / 474 tests passed (final run after all code edits, 26.20s) |
| `pnpm test:a11y` (initial attempt) | denied | `Permission denied: shell` — no Playwright run in this sandbox |
| `pnpm test:a11y` (primary's run) | 1 | `3 failed, 2 passed`: swapped `auditStep` args, wrong invoke wrapper, serious `label-content-name-mismatch` on the ayah link |
| `pnpm test` (rework 1) | 0 | 47 files / 474 tests passed, 53.07s |
| `pnpm check` (rework 1) | 0 | 196 files checked, no fixes applied |
| `pnpm exec tsc --noEmit` (rework 1) | 0 | no output |
| `pnpm test:a11y` (rework 1 attempt) | denied | `Permission denied: shell`; one attempt only, no workaround |
| `pnpm test:a11y` (primary's second run) | 1 | `3 passed, 2 failed`: remaining serious `label-content-name-mismatch` on the bookmarks surah-note button and on the reader's ayah buttons 1–7 |
| `pnpm test:a11y` (rework 2 attempt) | denied | `Permission denied: shell`; one attempt only, no workaround |
| `pnpm test` (rework 2, first pass) | 1 | one timing-dependent failure: the recitation-button test timed out while the reader was still in its loading state; all other 473 tests passed |
| `pnpm test` (rework 2, rerun) | 0 | 47 files / 474 tests passed, 57.86s |
| `pnpm check` (rework 2, first pass) | 1 | Biome wanted one-line JSX/assertion formatting in `quran-bookmarks.tsx`, `quran-bookmarks.test.tsx` and `quran-notes.spec.ts` |
| `pnpm check` (rework 2, rerun) | 0 | 196 files checked, no fixes applied |
| `pnpm exec tsc --noEmit` (rework 2) | 0 | no output |

`pnpm test:a11y && pnpm test` was not executed: the chain contains the denied Playwright command and this phase's rules forbid shell chains. Both constituents were attempted separately.

## Acceptance criteria

| AC | Proof |
| --- | --- |
| FR-3 — gate covers `en` and `id` | `e2e/helpers/locale.ts` (`AUDIT_LOCALES`, `seedLocale`, `runLocaleMatrix`); all four a11y specs now run their audits through `runLocaleMatrix`, pre-seed `localStorage['rafiq:e2e:mock'].settings.locale` before the first `goto`, assert `html[lang]` for the active locale, and finish with `expect(completed).toEqual([...AUDIT_LOCALES])`. The primary's run executed both locales (`3 failed, 2 passed`); after the rework fixes, the re-run is blocked in this sandbox. |
| FR-4 — every finding fixed, not suppressed | No gate rule, tag, impact threshold or viewport was changed. Reader fixes in `src/pages/quran-reader.tsx`: real `<h1>` in both title branches, `dir="ltr"` ayah-number span, high-contrast tokens for the metadata/status/reference/hint text and both translation-button states. The primary's real axe findings (serious `label-content-name-mismatch` on the daily-reflection ayah link, the bookmarks surah-note button and the reader's ayah buttons 1–7) were all fixed by removing `aria-label` overrides and appending screen-reader context instead; no exclusion or impact downgrade. Full axe findings are still attached as `${step}-violations` JSON in every spec. |
| FR-6 — Arabic `lang="ar"` + `dir="rtl"`, document `lang` follows locale | `src/test/arabic-semantics.test.tsx` (DOM-level guard across all five Arabic-bearing components), `e2e/a11y/arabic.a11y.spec.ts` (locates `[lang="ar"]` in the rendered page, checks `dir="rtl"` and actual Arabic content), `e2e/a11y/quran-reader.a11y.spec.ts` (title span, ayah paragraph and isolated Latin number). `src/i18n/index.ts` sets `document.documentElement.lang` on init and on `languageChanged`. |
| FR-7 — guard test for every Arabic path | `src/test/arabic-semantics.test.tsx` renders the reader (title, Bismillah, ayah), surah list, bookmarks, daily reflection card (ayah + hadith) and calendar; the shared `expectArabicSemantics()` asserts both attributes on every Arabic text node and isolation of embedded Latin. `pnpm test`: 47 files / 474 tests passed. |
| NFR-6 — en/id key parity | No locale key was added, removed or changed: `src/i18n/locales/en.json` and `id.json` are untouched by this phase. All new UI assertions reuse existing strings, so the pre-existing key sets remain identical. |

## Arabic render-path inventory

| Component / path | Arabic content | Semantics now carried |
| --- | --- | --- |
| `src/pages/quran-reader.tsx` — surah title | `surah.name_ar` | `<h1 id="quran-reader-title">` containing `<span lang="ar" dir="rtl">`; asserted in unit guard and reader E2E spec |
| `src/pages/quran-reader.tsx` — Bismillah | `quran.bismillah` | `<p lang="ar" dir="rtl" class="font-arabic">`, high-contrast ink text |
| `src/pages/quran-reader.tsx` — ayah text | `ayah.arabic` | `<p lang="ar" dir="rtl" class="font-arabic">`; embedded ayah number isolated with `<span dir="ltr">` on existing ink/gold tokens |
| `src/components/daily-reflection-card.tsx` — surah name | `surah_name_ar` | `<span lang="ar" dir="rtl">` (aria-hidden decorative label), covered by guard |
| `src/components/daily-reflection-card.tsx` — ayah and hadith | `ayah.arabic`, `hadith.arabic` | two `<p lang="ar" dir="rtl" class="font-arabic">`, covered by guard and reflection E2E surface |
| `src/pages/quran-list.tsx` | `s.name_ar` | `<span lang="ar" dir="rtl">`, covered by guard and E2E surface |
| `src/pages/quran-bookmarks.tsx` | `surah.name_ar` | `<span lang="ar" dir="rtl">`, covered by guard and seeded-bookmark E2E surface |
| `src/pages/calendar.tsx` | `calendar.monthsArabic.*` | `<span lang="ar" dir="rtl">`, covered by guard and E2E surface |
| Locale data only | `quran.bismillah`, `calendar.monthsArabic.*` in both `en.json` and `id.json` | No new keys; catalogs unchanged |
| Branding SVGs | Arabic calligraphy paths in assets | Static images, not text render paths; no attributes required |

Finalized in rework 1: the daily-reflection ayah `<Link>` no longer carries `aria-label`; its accessible name now comes from the visible surah name, `surah:ayah` reference and ayah text (WCAG 2.5.3). The hadith section's `aria-label` is unchanged — it is a labelled `<section>`, not a link, and produced no finding. `e2e/today.spec.ts` now finds that link by scoping to the "Ayah of the Day" region instead of the removed "Open … in Quran reader" name.

Finalized in rework 2: the reader's ayah play button and the bookmarks surah-note button are likewise named by their visible content. The ayah button ends with `sr-only` action text (`playing` when current, otherwise `play from here`), so screen-reader users hear the ayah itself plus the action; the note button ends with `sr-only` surah context. Neither aria override remains. No Arabic attribute path changed: `[lang="ar"]`, `[dir="rtl"]` and the embedded `dir="ltr"` number are unchanged.

No dua component exists in the codebase; no Arabic render path was found outside this inventory.

## Quran reader before/after violation counts

The reader had no axe baseline before this phase (it was not part of the Phase 1/2 gate). The primary's first gate run reported `3 failed, 2 passed`; the reader-matrix test failed because `holdSurahLoad` wrapped the wrong invoke, so no reader axe results were captured. Its second run reported `3 passed, 2 failed`: the reader loading scan passed in both locales, while the loaded scan in `en` reported seven serious `label-content-name-mismatch` findings (`button[aria-label="Ayah 1 — play from here"]` through ayah 7). The final axe re-run is denied here, so post-fix counts are recorded as a blocker, not as a pass.

| Locale | State | Before (primary's runs) | After (rework 2) | Findings identified and fixed |
| --- | --- | --- | --- | --- |
| `en` | held loading state | first run: no scan — `get_surah` resolved immediately, loading state never rendered; second run: passed, no violations reported | not measured — blocked | wrapper now holds `__TAURI_INTERNALS__.invoke` (and `__TAURI__.core.invoke`); loading text moved off the low-contrast muted token, `role="status"` retained |
| `en` | loaded surah | first run: no scan (test failed before loaded assertions); second run: 7 serious `label-content-name-mismatch` findings on ayah buttons 1–7 | not measured — blocked; no aria override remains | `CardTitle` div → real `<h1>`; ayah number isolated with `dir="ltr"` and high-contrast ink tokens; muted small text and white-on-gold translation button replaced with existing high-contrast tokens; ayah button now content-named with `sr-only` action text |
| `id` | held loading state | first run: no scan (same harness failure); second run: passed, no violations reported | not measured — blocked | same fixes; `html[lang="id"]` asserted by the spec |
| `id` | loaded surah | first run: no scan (same harness failure); second run: no reader loaded finding reported by the primary (count not supplied) | not measured — blocked; no aria override remains | same fixes; Arabic title/ayah contracts asserted by the spec |

The spec attaches full `${locale}-quran-loading` and `${locale}-quran-loaded` violation JSON for both locales, so the primary's next run yields exact counts. No rule exclusion, impact downgrade or viewport hack was used.

## Locale matrix result

| Surface | `en` | `id` | Proof no locale was skipped |
| --- | --- | --- | --- |
| Onboarding (4 steps) | scanned by `onboarding.a11y.spec.ts` | scanned by `onboarding.a11y.spec.ts` | `runLocaleMatrix` asserts `completed === ['en', 'id']`; each context asserts its own `html[lang]` |
| Prayer log (populated + empty) | scanned by `prayer-log.a11y.spec.ts` | scanned by `prayer-log.a11y.spec.ts` | same; each state is its own matrix test with fresh contexts |
| Quran reader (loading + loaded) | scanned by `quran-reader.a11y.spec.ts` | scanned by `quran-reader.a11y.spec.ts` | same; loading waits on `role="status"`, loaded waits on `[data-ayah="1"] p[lang="ar"]` |
| Arabic surfaces (reflection, surah list, bookmarks, calendar) | scanned by `arabic.a11y.spec.ts` | scanned by `arabic.a11y.spec.ts` | same; each surface asserts `html[lang]` and the Arabic attribute contract |

Cases are generated from the single `AUDIT_LOCALES` list in `e2e/helpers/locale.ts`: a removed locale shortens `completed` and fails the matrix assertion. Locale is seeded via `addInitScript` before the first `goto`, merged into any existing persisted state, and registered before `installMockTauri` so the mock snapshots the requested locale. The primary executed this matrix in both locales: first `3 failed, 2 passed`, then `3 passed, 2 failed` after rework 1. Execution is blocked for this subagent; the rework 2 specs are committed and ready for the primary's final run.

## Deviations

| File | Reason |
| --- | --- |
| `src/i18n/index.ts` | Outside Touches. P3.T1.3 requires `<html lang>` to follow the active locale; `index.html` hardcodes `lang="en"`, so the sync has to live in i18n init (`initI18n` + `languageChanged`). No `dir` change for the Latin `en`/`id` locales. |
| `e2e/helpers/locale.ts` | Outside Touches. Needed for the brief's prescribed locale bootstrapping (seed persisted settings before first navigation) and for deriving the locale matrix from one list so a skipped locale fails the gate. |
| `e2e/today.spec.ts` | Outside Touches. Rework 1: its link lookup used the `aria-label` that had to be removed to fix the serious WCAG 2.5.3 finding; updated to scope by the visible "Ayah of the Day" region instead of restoring the override. |
| `src/i18n/locales/en.json`, `id.json` | In Touches but intentionally unchanged: no fix needed new copy, preserving NFR-6 parity. |

## Blockers

| Command | Why | Expected |
| --- | --- | --- |
| `pnpm test:a11y` | Denied with `Permission denied: shell` initially, in rework 1 and in rework 2; needed to execute the axe matrix and produce measured reader findings | exit 0 with all a11y specs passing in both locales |
| `pnpm test:a11y && pnpm test` | Cannot run: it contains the denied command, and this phase forbids shell chains | exit 0; the unit constituent is already green (47 files / 474 tests) |

No alternative Playwright invocation was attempted after any denial, per the no-retry rule. The primary's two gate results (`3 failed, 2 passed`, then `3 passed, 2 failed`) are retained above; the rework 2 fixes are committed but unverified by axe here.

## Notes for the primary

Re-run `pnpm test:a11y` on this branch after `2f9e083`; expect the two remaining serious `label-content-name-mismatch` findings to be gone because no aria override remains on the note or ayah buttons. If any finding remains, send the exact rule id, impact and target back; no gate rule has been weakened, so fixes can be made in the touched product files. The unit suite (`pnpm test`: 47 files / 474 tests), `pnpm check` and `pnpm exec tsc --noEmit` are green in this sandbox. The one first-pass `pnpm test` failure was a load-timing flake and passed on rerun with no code change.

## Primary verification

Run on the phase tree on `chore/20261205-accessibility-audit`, after two rework rounds plus two residual fixes the primary made itself.

| Command | Result |
| --- | --- |
| `pnpm test:a11y` | exit 0 — `5 passed (2.1m)`; arabic 35.3 s, onboarding 9.0 s, prayer-log 19.6 s + 21.9 s, quran-reader 17.1 s |
| `pnpm test` | exit 0 — 47 files / 474 tests |
| `pnpm verify` | exit 0 |

Gate progression, all measured on this branch:

| Run | Result | Findings |
| --- | --- | --- |
| 1 | 3 failed, 2 passed | swapped `auditStep` args; `holdSurahLoad` patched the wrong invoke; `label-content-name-mismatch` on the reflection ayah link |
| 2 | 3 passed, 2 failed | `label-content-name-mismatch` on the surah-note button (`en` copy) and on all seven reader ayah buttons |
| 3 | 2 failed | `color-contrast` on the reader play control and repeat-mode toggle; arabic spec timed out at Playwright's 30 s default (matrix takes 35.3 s) |
| 4 | **5 passed** | none |

Residual fixes made by the primary, recorded here because they were found after the two subagent rework rounds:

| File | Fix | Why |
| --- | --- | --- |
| `src/components/recitation-player.tsx` | `bg-emerald-600` → `bg-emerald-700` (and hover `emerald-500` → `emerald-800`) on the play control and the active repeat-mode button | White on `emerald-600` is 3.8:1, below the 4.5:1 AA floor for small text. `emerald-700` measures 5.5:1. |
| `e2e/a11y/arabic.a11y.spec.ts` | `test.describe.configure({ timeout: 180_000 })` | Ten page loads plus settle and scan per locale pair; the 30 s suite default was a hard timeout, not a product defect. No rule, impact level or viewport was weakened. |

Accepted deviations are as listed by the executor, plus the two above. `pnpm test` is load-sensitive: `src/lib/quran-asset.test.ts` exceeded its 5 s per-test budget twice while a Playwright run was competing for CPU and passed on every isolated and unloaded run (474/474). This is the same environment flake recorded in Phase 2 and is not a regression from this phase.
