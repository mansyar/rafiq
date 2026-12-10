## Summary

Fixes the red `Accessibility (axe, Chromium)` CI job: serious `color-contrast` violations on the calendar today caption (Gregorian date + month label inside the gold-tinted today cell), apparent in light theme, dark theme, and the Arabic spec's calendar step. The today cell now uses the `foreground` text token instead of `muted-foreground` / `foreground/70`, restoring the axe gate to green with maximum contrast margin and no change to the gate itself.

## Track

- **ID:** `20261210-fix-a11y-calendar-contrast`
- **Type:** bugfix
- **Spec:** [`conductor/archive/20261210-fix-a11y-calendar-contrast/spec.md`](conductor/archive/20261210-fix-a11y-calendar-contrast/spec.md)
- **Plan:** [`conductor/archive/20261210-fix-a11y-calendar-contrast/plan.md`](conductor/archive/20261210-fix-a11y-calendar-contrast/plan.md)
- **Review:** [`conductor/archive/20261210-fix-a11y-calendar-contrast/review.md`](conductor/archive/20261210-fix-a11y-calendar-contrast/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Restore green accessibility gate | Pass the axe gate with margin; no gate weakening | verified | `4048fa9` | Light theme also failed, so a dark-token-only change was insufficient → element-scoped fix in both themes (FR-2 allows token and/or element classes) |

## Requirements

- [x] `FR-1` — Reproduce at base and record every blocking violation before changing code (evidence: `verification/phase-1.md` — 3 serious `color-contrast` failures, rule/impact/step/targets)
- [x] `FR-2` — Fix every flagged element to WCAG AA with margin (today caption + month label use `text-foreground` on the gold-tinted today cell, both themes)
- [x] `FR-3` — Gate not weakened: `e2e/helpers/a11y.ts`, specs, and gate config unchanged; all a11y specs pass
- [x] `FR-4` — PR-branch CI conclusions cited per job by the primary (run id/URL + Accessibility job actual conclusion) in `verification/integrated.md` (completion commit); merge-push Accessibility conclusion likewise verified per-job before cleanup
- [x] `NFR-1` — Minimal diff: only `src/pages/calendar.tsx` under `src/` (15 insertions, 2 deletions)
- [x] `NFR-2` — `pnpm verify` exits 0 (10/10 steps)
- [x] `AC-1` — Local axe gate green (21/21, zero blocking violations) + pre-fix failures recorded
- [x] `AC-2` — PR-branch CI Accessibility job success cited per-job in `verification/integrated.md`
- [x] `AC-3` — `pnpm verify` exits 0
- [x] `AC-4` — Diff confined to caption classes + track artifacts; helper/specs unchanged

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| axe gate (exact CI command) | `$env:CI='true'; $env:TAURI_E2E='1'; pnpm test:a11y` | pass — exit 0, 21/21, zero blocking violations (baseline: exit 1, 3 failed / 18 passed) | `conductor/archive/20261210-fix-a11y-calendar-contrast/verification/phase-1.md`, `.../verification/integrated.md` |
| verify | `pnpm verify` | pass — exit 0, 10/10 steps (Biome + tsc, Vitest 733 tests, Rust suites) | `.../verification/integrated.md` |
| build | `pnpm build` | pass — exit 0 | `.../verification/integrated.md` |
| diff scope | `git diff fa0228e..HEAD --stat -- src/ e2e/` | pass — only `src/pages/calendar.tsx`; `e2e/` empty | `.../verification/integrated.md` |

## Review

- **Verdict:** `PASS`
- **Rounds:** 1
- **Fixed:** 0 findings
- **Accepted/deferred:** 0 (FR-4/AC-2 partial at review time by design; completed by the primary's post-PR per-job CI citation)

## Deviations and risks

- Element-scoped class change instead of a dark `--muted-foreground` token change: the light theme also failed the gate, so a dark-only token fix could not pass FR-2. Scoping to the flagged today cell keeps light-theme side effects at zero (NFR-1).
- No numeric contrast ratio is claimed: the gate helper strips fg/bg details from violations. The foreground token gives the maximum available margin on the gold-tinted surface in both themes.
- Residual risk: local/CI renderer divergence — mitigated by the maximal-margin token choice; proven by the PR-branch Accessibility job conclusion cited in `verification/integrated.md` (FR-4) and re-verified on the merge push.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No migrations, feature flags, or data changes — presentational class change only.
