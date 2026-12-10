# Phase 1 Verification — Restore green accessibility gate

- **Track:** `20261210-fix-a11y-calendar-contrast` (Fix red accessibility gate: calendar dark-theme color-contrast violation)
- **Phase:** Phase 1 — Restore green accessibility gate
- **Date:** 2026-12-10
- **Branch:** `bugfix/20261210-fix-a11y-calendar-contrast`
- **Phase base:** `2ea6cc321e462453b7a9c5ee58fdedb192bd3725`
- **Head sha:** `0895881a73ca7ed727ee1fbaa4d9749f62a9c0a0` (`fix(a11y): use foreground for calendar today caption on gold tint`, at the
  time this evidence was written; this evidence file is committed in the following commit, whose sha is listed in the
  executor's final report)
- **Result:** pass (local gates; AC-2 / P1.T3.2 deferred to primary post-PR — see Acceptance Criteria)

## Commands run

| # | Command | Exit code | Key output |
| --- | --- | --- | --- |
| 1 | `$env:CI='true'; $env:TAURI_E2E='1'; pnpm test:a11y` (baseline, before the fix, at phase base) | 1 | 3 failed / 18 passed. Failures are the three baseline violations in the table below. |
| 2 | `$env:CI='true'; $env:TAURI_E2E='1'; pnpm test:a11y` (after the fix) | 0 | 21 passed (47.4s), zero blocking violations across all a11y specs, including `arabic.a11y.spec.ts` completing its full surface sequence. |
| 3 | `pnpm verify` | 0 | 10/10 steps passed in 259.78s (versions, Biome + `tsc`, Vitest 65 files / 733 tests, packs, audit, diff-coverage, native-smoke, schema-compat, Rust check, `cargo test --workspace`). |
| 4 | `git diff 2ea6cc321e462453b7a9c5ee58fdedb192bd3725 --stat` | 0 | Before this evidence file: `src/pages/calendar.tsx \| 17 +++++++++++++++--`, 1 file changed, 15 insertions(+), 2 deletions(-). No `e2e/` changes. |
| 5 | `git diff 2ea6cc321e462453b7a9c5ee58fdedb192bd3725 -- e2e/` | 0 | Empty output — `e2e/helpers/a11y.ts`, all a11y specs, and gate config unchanged. |

The a11y gate command and env match `.github/workflows/ci.yml` (accessibility job, ~lines 123-156):
`pnpm test:a11y` (= `playwright test --project=a11y`) with `CI=true`, `TAURI_E2E=1`.

## Baseline violations (P1.T1.1, before any code change)

Every blocking violation from the unchanged gate at phase base. All three failures are the same element and rule.

| # | Spec / test | Step | Rule | Impact | Target(s) |
| --- | --- | --- | --- | --- | --- |
| 1 | `e2e/a11y/arabic.a11y.spec.ts:55` — Arabic semantics accessibility | `en-calendar` | `color-contrast` | serious | `.border-gold-500/60 > .mt-0.5.text-[11px].text-muted-foreground` |
| 2 | `e2e/a11y/harmonized-pages.a11y.spec.ts:73` — calendar passes in en and id | `en-calendar` | `color-contrast` | serious | `.border-gold-500/60 > .mt-0.5.text-[11px].text-muted-foreground` |
| 3 | `e2e/a11y/harmonized-pages.a11y.spec.ts:101` — calendar passes in dark theme | `en-calendar-dark` | `color-contrast` | serious | `.border-gold-500/60 > .mt-0.5.text-[11px].text-muted-foreground` |

Notes:

- Failures 1 and 2 are the **light** theme; failure 3 is the **dark** theme. A dark-token-only change cannot clear the
  light-theme failures.
- No foreground/background/contrast values are shown: `e2e/helpers/a11y.ts` (`scanPage`) normalizes axe results to
  `id` / `impact` / `targets` only, and `expectNoBlockingViolations` blocks serious/critical.
- The Arabic spec scans reflection (`/`), quran-list (`/quran`), calendar (`/calendar`), then quran-bookmarks in
  sequence and fails fast: reflection and quran-list passed, it failed at the calendar step, and the bookmarks step
  was not reached pre-fix. Failure 1 is therefore the same calendar element, not a distinct Arabic-bearing element.
- In failure 2's test the `id` locale step is inside the same test after `en`, so it was not reached pre-fix.

Executions: baseline run exit 1 (3 failed / 18 passed), matching the expected CI failures exactly (no local/CI
divergence).

## Owners found (P1.T1.2)

- **Flagged element:** the Gregorian day caption in `CalendarCell` in `src/pages/calendar.tsx` — pre-fix:
  `className="mt-0.5 text-[11px] tabular-nums text-muted-foreground"` rendering `gregorian_day`. It is flagged only
  when rendered inside the today cell, whose container carries
  `border-gold-500/60 bg-gold-500/10 ring-1 ring-gold-500/40` (`day.is_today`). Muted-foreground on that gold tint
  (`bg-gold-500/10` over the card surface) falls below WCAG AA in both themes; the same caption on ordinary cells
  passes.
- **Month label in the same caption subtree:** `className="ml-0.5 font-medium text-foreground/70"` (shown when
  `showGregMonth`). Not separately flagged in the baseline run, but it sits on the same gold-tinted today cell at
  reduced opacity, so it was strengthened together with the caption for margin.
- **Tokens (context, unchanged):** `src/index.css` — `--muted-foreground: oklch(0.55 0.015 85)` in `:root` and
  `--muted-foreground: oklch(0.65 0.01 85)` in `.dark`, exposed as `--color-muted-foreground`. No other element was
  flagged.
- **Arabic-pages failure owner:** the same calendar caption (see baseline notes). Post-fix, the Arabic spec passes
  end-to-end including the previously unreached quran-bookmarks surface, confirming there is no separate
  Arabic-pages owner in this gate.

## Fix applied (P1.T2.1)

One file: `src/pages/calendar.tsx` (`CalendarCell`). Element-scoped, per the brief's "token and/or element classes"
option. Rationale: the light theme fails as well as dark, so a dark `--muted-foreground` change alone cannot clear
every flagged element; raising the global dark muted token enough to clear contrast on the gold tint would bring it
close to the foreground token everywhere in the app. Using the full foreground token on just the flagged
(gold-tinted) cell is the smallest change and is, by construction, the strongest text/background pairing available
on that surface (foreground is `oklch(0.21 0.01 85)` light / `oklch(0.9 0.01 85)` dark, versus muted-foreground at
0.55 / 0.65), giving margin rather than a borderline pass.

| Element | Before | After |
| --- | --- | --- |
| Gregorian caption (outer span), today cell | `text-muted-foreground` (unconditional) | `cn('mt-0.5 text-[11px] tabular-nums', day.is_today ? 'text-foreground' : 'text-muted-foreground')` |
| Gregorian month label (inner span), today cell | `text-foreground/70` (unconditional) | `cn('ml-0.5 font-medium', day.is_today ? 'text-foreground' : 'text-foreground/70')` |

Non-today cells are unchanged. A short JSX comment above the caption records why (muted-foreground falls below
WCAG AA on the gold-tinted today cell in both themes). No axe rule was disabled or loosened; `e2e/helpers/a11y.ts`,
all a11y specs, and gate configuration are untouched (command 5 above). The fix passed on the first post-fix gate
run — no rework attempts were needed.

**Measured contrast margin:** not available from the gate — the helper strips fg/bg/ratio details (see baseline
notes), so no numeric ratio is claimed. Margin is by construction: the caption now uses the foreground token (the
highest-contrast text token on the same surfaces) instead of muted-foreground, and axe reports zero violations in
light (`en-calendar`), dark (`en-calendar-dark`), and the Arabic calendar step after the change.

## Acceptance criteria

| ID | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| AC-1 | Local axe gate green (0 blocking violations, every a11y spec) | **Pass** | Baseline exit 1, 3 failed / 18 passed (all the same serious `color-contrast` target); post-fix exit 0, 21 passed / 0 failed, including Arabic spec end-to-end. |
| AC-2 | PR-branch CI accessibility job green, cited | **Pending — deferred to primary** | P1.T3.2 is owned by the primary after the PR opens. The executor does not push. Recorded as pending, not done. |
| AC-3 | `pnpm verify` exits 0 | **Pass** | Exit 0, 10/10 steps (command 3 above). |
| AC-4 | Diff confined to token CSS / caption classes + evidence; helper and specs unchanged | **Pass** | Code diff is `src/pages/calendar.tsx` only (caption classes on the today cell); the only other change is this evidence file. `git diff <base> -- e2e/` is empty; no axe rule disabled or loosened. |

## Evidence artifacts

- Playwright failure attachments (screenshots/traces) for the three baseline failures were generated under
  `test-results/` during the baseline run (gitignored working artifacts; not committed).
- No `playwright-report/` artifact is relied upon; the pass/fail counts and violation tables above are taken from
  the synchronous gate output recorded in this file.

## Deviations

None. The element-scoped fix is within the brief's allowed options ("adjust dark `--muted-foreground` … and/or
element classes"); the global token was deliberately left unchanged, as documented under Fix applied. No file
outside the brief's Touches list was edited.

## Notes

- P1.T3.2 / AC-2 remains pending the primary's post-PR PR-branch CI citation; nothing was pushed.
- Fix attempts used: 1 (passed first post-fix run).
- Test coverage note: `src/pages/calendar.test.tsx` has no class-level assertions on the caption, and the change is
  presentational only, so no unit test was added (per the general styleguide, tests are for logic-bearing code).
