# Fix red accessibility gate: calendar dark-theme color-contrast violation — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Bugfix that restores a green `main`: the CI `Accessibility (axe, Chromium)` job
fails on the last two merge pushes with a serious axe `color-contrast`
violation on the calendar page in dark theme. The track reproduces the failure
with the exact CI gate locally, fixes the marginal-contrast styling with
margin above threshold, and proves the fix with cited CI conclusions.

## Problem / Motivation

Main CI runs `48425896482` (2026-12-09T22:59Z, PR #54 merge) and `48462060266`
(2026-12-10T03:08Z, PR #55 merge) both conclude `failure`, solely because the
Accessibility job fails; every run before them passed that job. The axe gate
reports a `color-contrast` violation (`impact: serious`) at step
`en-calendar-dark` on `.border-gold-500/60 > .mt-0.5.text-[11px].text-muted-foreground`.
Three specs fail — calendar pages (en/id), calendar in dark theme, and
Arabic-bearing pages — while 18 pass. PR #54 changed no `src/` code, so runner
/ axe strictness drift exposed a genuinely marginal-contrast element; either
way `main` is red and every future merge stacks on a red base. The two workers
also reported their merge-push CI "green" while this job was red, so this
track's evidence must cite actual per-job conclusions instead of summaries.

## Bug Details

- **Reproduction:** Run the CI accessibility gate command (from the
  `accessibility` job in `.github/workflows/ci.yml`) at base `fa0228e`. The
  calendar dark-theme check fails at `e2e/helpers/a11y.ts:68`
  (`expectNoBlockingViolations`), called from
  `e2e/a11y/harmonized-pages.a11y.spec.ts:109`; the Arabic-pages spec
  (`e2e/a11y/arabic.a11y.spec.ts:55`) fails as well.
- **Expected:** Zero blocking violations across all a11y specs, as on every
  `main` run before `48425896482`.
- **Actual:** `color-contrast` serious violation on the 11px
  `text-muted-foreground` caption inside the gold-bordered element
  (`en-calendar-dark`); 3 failed, 18 passed.

## Goals & Success Metrics

- **Goal:** Accessibility job green on the PR run and on the post-merge `main`
  push, with the calendar caption comfortably above WCAG AA contrast.
- **Metric:** AC-1…AC-4 pass; evidence cites the local gate output and the
  PR-branch CI run's per-job conclusions (accessibility named explicitly).

## Scope

### In Scope

- Reproduce the failure with the exact CI axe-gate command and record all
  blocking violations (ids, steps, targets) before changing code.
- Fix contrast for every flagged element (calendar caption and any
  Arabic-pages flags) via the owning token (`--muted-foreground`) and/or
  element classes.
- Prove green: local axe gate, `pnpm verify`, and cited PR-branch CI
  accessibility conclusion.

### Out of Scope

- Weakening the gate: no axe rule disables, no spec skips/deletions, no
  threshold or helper edits (`e2e/helpers/a11y.ts` untouched).
- Visual redesign beyond restoring text legibility/contrast.
- Unrelated CI failures or dependency bumps.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Before any code change, the CI accessibility gate command is run locally at base and every blocking violation (id, impact, step, targets) is recorded in evidence. | must |
| FR-2 | Every flagged element meets WCAG AA contrast in the flagged theme(s) with margin above the threshold (not borderline), via the dark `--muted-foreground` token and/or the element's own classes; the fix covers the Arabic-pages failure too, not only calendar-dark. | must |
| FR-3 | The gate is not weakened: no axe rule disables, no a11y spec is skipped, deleted, or re-scoped, and `e2e/helpers/a11y.ts` is unchanged; all a11y specs pass. | must |
| FR-4 | Evidence cites the PR-branch CI run (id/URL) with the accessibility job's actual conclusion; post-merge, the merge-push run's accessibility conclusion is verified green before the `cleaned` report (per-job conclusions named, not summarized). | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Minimal diff: only the contrast-bearing token(s)/classes change; no unrelated UI or behavior changes. |
| NFR-2 | The standard local gate stays green: `pnpm verify` exits 0. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Local axe gate exits 0 with zero blocking violations across all a11y specs; pre-fix failure output is recorded in evidence. | FR-1, FR-2, FR-3 |
| AC-2 | The PR-branch CI run's Accessibility job conclusion is `success`, cited by run id/URL in evidence. | FR-4 |
| AC-3 | `pnpm verify` exits 0. | NFR-2 |
| AC-4 | Diff is confined to the contrast fix (token CSS and/or caption classes) plus track artifacts; `e2e/helpers/a11y.ts` and a11y specs are unchanged. | FR-3, NFR-1 |

## Edge Cases

- Local Chromium passes but CI still flags it (environment strictness drift):
  increase contrast margin and iterate on PR runs; record both environments in
  evidence rather than declaring victory locally.
- A global dark-token change degrades light theme or other surfaces: scope the
  fix to the dark token value or the specific element classes instead.
- Arabic-pages failure is a different element than the calendar caption: fix
  every recorded violation in FR-1's list, not just the first.

## Dependencies

- **Tracks:** none. Red on `main` since PR #54's merge push (`3b2870d`);
  base is PR #55's merge (`fa0228e`).
- **External:** GitHub Actions CI (accessibility job) for the FR-4 proof.

## Open Questions & Assumptions

- **Assumption:** `conductor/roadmap.md` Now/Next/Later buckets are empty
  (checked this cycle); nothing queued competes with restoring green `main`.
- **Assumption:** The flagged caption is styled via the shared
  `--muted-foreground` token (per the axe target classes); the worker locates
  the owning component/token in P1.T1 and may scope the fix accordingly.

## References

- Failing runs: https://github.com/mansyar/rafiq/actions/runs/48425896482 ,
  https://github.com/mansyar/rafiq/actions/runs/48462060266
- `e2e/helpers/a11y.ts:68`, `e2e/a11y/harmonized-pages.a11y.spec.ts:101-109`,
  `e2e/a11y/arabic.a11y.spec.ts:55`
- `.github/workflows/ci.yml` (accessibility job)
