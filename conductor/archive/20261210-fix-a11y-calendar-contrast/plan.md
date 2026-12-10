# Fix red accessibility gate — Implementation Plan

> **Branch:** `bugfix/20261210-fix-a11y-calendar-contrast`
> **Base:** `main` @ `fa0228eaae935c47ce66b53dcc40d492ac8cffb5`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Restore green accessibility gate

- **Goal:** Accessibility (axe) gate passes locally and on the PR-branch CI run;
  `main` goes green on the merge push.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, AC-1, AC-2, AC-3, AC-4
- **Touches:** `src/index.css` (dark token, if the fix lands there), calendar component file(s) owning the flagged caption (worker locates in P1.T1), `conductor/tracks/20261210-fix-a11y-calendar-contrast/**`
- **Verification:** `pnpm verify` plus the exact CI axe-gate command from `.github/workflows/ci.yml`
- **Status:** verified

- [ ] **P1.T1: Reproduce and locate** — covers: FR-1
  - [ ] **P1.T1.1: Run the CI gate at base** — extract the accessibility-job command from `.github/workflows/ci.yml`, run it locally unchanged, record every blocking violation (id, impact, step, targets) in evidence
  - [ ] **P1.T1.2: Locate owners** — find the component(s)/token(s) behind each flagged target (calendar caption, any Arabic-pages flags) and note the exact files/classes to change
- [ ] **P1.T2: Fix contrast with margin** — covers: FR-2, FR-3
  - [ ] **P1.T2.1: Apply the fix** — adjust the dark `--muted-foreground` token and/or element classes so each flagged element clears WCAG AA with margin; no helper/spec edits
  - [ ] **P1.T2.2: Re-run the gate locally** — zero blocking violations across all a11y specs; record post-fix output
- [ ] **P1.T3: Verify and cite CI** — covers: FR-4, AC-1, AC-2, AC-3, AC-4
  - [ ] **P1.T3.1: Local gates** — `pnpm verify` exit 0; confirm diff scope (no `e2e/helpers/a11y.ts` or spec changes)
  - [ ] **P1.T3.2: PR-branch CI evidence** — after pushing/opening the PR, cite the CI run id/URL and the Accessibility job's actual conclusion in evidence (never a summarized claim)

**Result:** verified (local gates; P1.T3.2 / AC-2 PR-branch CI citation pending primary, post-PR)
**Checkpoint:** 4048fa9
**Evidence:** conductor/tracks/20261210-fix-a11y-calendar-contrast/verification/phase-1.md
