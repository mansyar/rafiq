# Review — 20261209-mihrab-redesign (Round 1)

- **Verdict:** PASS WITH FINDINGS
- **Reviewed:** `4a23b34235df6fe6e7c44fe16806feb4c7e578e8..29559b3` on `t3/mihrab-redesign`
- **Reviewer:** conductor-reviewer delegate (read-only), 2026-12-09
- **Checks:** reviewer diff/log inspection + targeted vitest (33/33); integrated gates primary-run all exit 0 (`verification/integrated.md`)

## Requirements coverage (reviewer summary)

Covered: FR-2, FR-3, FR-4, FR-7, FR-8, NFR-1, NFR-4, NFR-5, AC-2, AC-3, AC-6.
Partial: FR-1/AC-1 (structural evidence only, F-3), FR-5/FR-6/AC-4/AC-5 (hero flips at
boundaries; parent list/midnight do not recompute, F-1), NFR-2 (F-2, F-5), NFR-3/AC-7
(80% changed-line gate deferred to PR CI; local `coverage:diff` run pending).

## Findings and dispositions

| ID | Severity | Finding | Disposition |
| --- | --- | --- | --- |
| F-1 | Medium | `src/pages/today.tsx:94` — tick local to `NextPrayerHero`; list `next`/`isDone` and location-local date in parent never recompute at prayer boundaries or midnight, so hero and list contradict until an unrelated rerender. | **Fix round 1:** hero reports a boundary key (local date + target identity/time) via callback; parent stores boundary `now`, recomputes `next`/`isDone` from it, and re-derives the date on boundary change only. Per-second tick stays hero-local. Add fake-timer tests: list `aria-current`/done flip across the Dhuhr boundary; midnight rollover updates date/list. |
| F-2 | Low | `src/pages/today.tsx:368` — done state is an `aria-hidden` Check icon only; no programmatic state. | **Fix round 1:** add sr-only localized done text (`today.done` EN/ID) per done row, mirroring the BellOff pattern; assert in tests. |
| F-3 | Low | `verification/integrated.md:28` — AC-1 claims e2e stationary-sidebar proof at 900×600; added e2e tests are 900px-wide/800px-high overflow-only, no scroll/stationarity assertion. | **Fix round 1:** add e2e case at 900×600 scrolling `[data-scroll-region]` on a long page, asserting the sidebar/footer bounding box is unchanged; update integrated AC-1 evidence. |
| F-4 | Low | `verification/integrated.md:31-32` — AC-4/AC-5 rows restate spec criteria incorrectly (spec.md:104-105). | **Fix round 1 (primary):** rewrite both rows to spec wording; mark pass only with F-1 test evidence. |
| F-5 | Low | `src/pages/today.tsx:143` — with tomorrow's times unavailable, eyebrow and fallback heading both render "All prayers completed for today" (duplicate visible + announced). | **Fix round 1:** completed state renders the message exactly once; tomorrow-failure test asserts exactly one occurrence. |

## Reviewer `needs` tracking

- `pnpm coverage:diff --base origin/main` — primary runs locally after fix round 1;
  the PR diff-coverage CI job remains the authoritative NFR-3/AC-7 gate either way.
- Targeted/layered test runs for F-1/F-3 are encoded in the fix-round brief.

## Fix-round verification

Round 1 landed at `969f698` (F-1/F-2/F-5) and `1b4e177` (F-3); F-4 fixed by the primary in
`verification/integrated.md` (AC-1/AC-4/AC-5 rows rewritten to spec wording). Evidence:
`verification/review-fix.md`.

Primary re-runs on the fix tree (head `1b4e177`):

| Command | Exit | Summary |
| --- | --- | --- |
| `pnpm exec vitest run src/pages/today.test.tsx src/components/layout.test.tsx` | 0 | 38 passed — F-1 list flip at boundary, F-2 sr-only done text, F-5 single completed message |
| `pnpm verify` | 0 | biome, tsc, vitest 614, script gates, cargo 194 + 6 + 297 |
| `pnpm exec playwright test e2e/today.spec.ts e2e/harmonized-pages.spec.ts` | 0 | 10 passed — incl. F-3 900×600 stationary-sidebar test |
| `pnpm test:coverage` + `pnpm coverage:diff --base origin/main` | 0 | 81/85 (95.3%) — NFR-3 local PASS (reviewer `needs` item closed; PR CI remains authoritative) |

Final dispositions: F-1 resolved, F-2 resolved, F-3 resolved, F-4 resolved, F-5 resolved.
Verdict stands: **PASS WITH FINDINGS** (all findings fixed in round 1; no round 2 needed).

### Post-PR CI fix (F-2 follow-up)

- First PR CI run: 11/12 checks pass; Windows native smoke fails validation (`Today UI is missing the Fajr prayer row`). Root cause: the Windows smoke parser takes the first span's textContent in each prayer row as the prayer name, and the F-2 sr-only `done` span sat inside that name span (`Fajrdone`). Fix: the sr-only span moves out of the name span to a sibling (still inside the row for assistive technology); the first span's text is again exactly the prayer name. Verified locally: targeted vitest `today.test.tsx` 25/25, `pnpm native:smoke` exit 0 ("All native smoke assertions passed"). PR CI re-run is the authority.
