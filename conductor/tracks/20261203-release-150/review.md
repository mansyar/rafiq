# Review: Release 1.5.0 - Quran and Prayer

- **Track:** `20261203-release-150`
- **Type:** `chore`
- **Branch:** `chore/20261203-release-150`
- **Range:** `e15b968d5a911c470b4ff602ad7fe8aac538d9ca..5e490ed`
- **Date:** `2026-12-04`
- **Verdict:** `PASS`

## Summary

Versions, changelog content, gate evidence, schema-v4/46-command compatibility,
and plan/metadata counts are correct. Round 1 found one High release-path defect:
`tauri-action@v1` updates an existing published release with `body: bodyFileContent || body`,
and the workflow supplied no `releaseBody`, so it would have erased the pre-created
changelog notes. Phase R1 passes the extracted notes as `releaseBody`, adds a
wired guard test, and fixes the Low traceability findings. Round 2 found two Low
test-rigor/evidence-head gaps, closed by Phase R2. Round 3 re-reviewed the delta
`f6aaf10..5e490ed`: L1/L2 are closed, F1-F3 remain closed, and the delta changes
only the guard test and Conductor evidence/plan files. Two non-blocking Low notes
remain: N1 (the guard's redirection assertion is not step-scoped) is explicitly
overridden, and N2 (stale review counts) is corrected in this record.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| versions | `pnpm check:versions` | pass | six 1.5.0 values, `ok:true` |
| test | `pnpm test` | pass | 43 files / 429 tests |
| coverage | `pnpm coverage:diff --base e15b968...` | pass | no coverage-relevant changes |
| lint | `pnpm check` | pass | Biome 179 files |
| typecheck | `pnpm exec tsc --noEmit` | pass | clean |
| build | `pnpm build` | pass | one adhan asset |
| E2E | `pnpm e2e` | pass | 58/58 |
| native | `pnpm native:smoke` | pass | `Rafiq v1.5.0`, v2->v4, restart read-back |
| workflow | v1 `create-release.ts` and `action.yml` inspected | pass | notes exported and passed as `releaseBody`; guard test wired into `test:audit` |

The primary exact gate at `df8f11f` exited 0, and `pnpm verify` at `80269e1`
also passed with audit 28. The workflow guard executes in `pnpm test:audit`; the
redirection-removal mutation fails with exit 1.

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 | `react-i18next@18.0.3`, `i18next@27.2.10`, settings E2E | covered |
| FR-2 | P1.T2 | `pnpm check:versions` six values | covered |
| FR-3 | P1.T3 | `CHANGELOG.md` dated section | covered |
| FR-4 | P1.T3 | changelog feature/dependency/unsigned notes | covered |
| FR-5 | P1.T3.4, P1.T4 | extraction step; published body at risk (F1) | partial |
| FR-6 | P1.T4 | `tauri-action@v1`, valid inputs | covered |
| FR-7 | P2.T1, P2.T3 | exact gate, packaging, native smoke | covered |
| FR-8 | P2.T2 | coverage reports and diff gate | covered |
| FR-9 | P3.T1, P3.T2 | Phase 3 pending | deferred |
| FR-10 | P4.T1, P4.T2 | Phase 4 pending approval | deferred |
| FR-11 | P4.T3 | Phase 4 pending | deferred |
| FR-12 | P2.T3.1, P4.T3.3 | unsigned local proven; signed assets Phase 4 | partial |
| FR-13 | P4.T4 | Phase 4 pending | deferred |
| FR-14 | P2.T3.3, P2.T4 | schema 4, contract 46, compat | covered |
| FR-15 | P1.T1.3 | PR #18 merged at `e15b968`; no duplicate PR | covered |
| FR-16 | P4.T5 | Phase 4 pending | deferred |
| NFR-1 | P2.T1 | exact gate and zero advisories | covered |
| NFR-2 | P1.T2, P2.T1 | tracked commands and scripts | covered |
| NFR-3 | P1.T4 | secrets only in workflow env | covered |
| NFR-4 | P1.T3 | changelog reviewed | covered |
| NFR-5 | P2.T1 | no production source changes | covered |
| NFR-6 | P4.T1 | tag-driven rollback documented | covered |
| NFR-7 | P1.T6.1 | locale parity and E2E | covered |
| NFR-8 | P1.T4, P4.T2 | tag-only workflow trigger | covered |
| NFR-9 | P3.T2, P4.T1, P4.T2 | archive -> merge -> tag order | deferred |
| AC-1 | P1.T2.3 | six 1.5.0 values | covered |
| AC-2 | P1.T3 | dated notes, unsigned disclosure | covered |
| AC-3 | P1.T1 | i18n versions and language-switch E2E | covered |
| AC-4 | P1.T4 | v1 inputs; notes body at risk (F1) | partial |
| AC-5 | P2.T1 | full gate and packaging | covered |
| AC-6 | P2.T2 | changed-line coverage | covered |
| AC-7 | P3.T2, P3.T3 | Phase 3 pending | deferred |
| AC-8 | P4.T2.2 | Phase 4 pending | deferred |
| AC-9 | P4.T3 | Phase 4 pending | deferred |
| AC-10 | P4.T4 | Phase 4 pending | deferred |
| AC-11 | P2.T4 | schema v4, 46 commands, native smoke | covered |
| AC-12 | P4.T5 | Phase 4 pending | deferred |

## Findings

### Critical

- None.

### High

- **F1 — v1 action blanks the pre-created release body**
  - **File:** `.github/workflows/release.yml:101-117`
  - **What:** v1 updates an existing published release with
    `body: bodyFileContent || body`. The workflow pre-creates the release with
    changelog notes at lines 85-99, then supplies neither `releaseBody` nor
    `body_path`, so every matrix job replaces the notes with an empty body.
  - **Why:** The published 1.5.0 release loses its feature notes, defeating
    FR-5 and the published-notes intent of FR-4/AC-4. Reruns cannot restore them
    because the idempotent `gh release view` branch only echoes.
  - **Fix:** Export the extracted notes as a step output and pass
    `releaseBody: ${{ steps.release_notes.outputs.body }}` to the action; add a
    workflow guard test that asserts the body is supplied.
  - **Requirement:** FR-5, AC-4
  - **Test gap:** No test asserts that the v1 action step supplies the release
    body.

### Medium

- None.

### Low

- **F2 — Evidence rows cite shifted acceptance criteria**
  - **File:** `conductor/tracks/20261203-release-150/verification/integrated.md:71-94`
  - **What:** FR-5, AC-3, AC-4, AC-6, AC-7, AC-8, and AC-10 rows are attached
    to the wrong spec definitions, and `phase-2.md:76` mislabels AC-6.
  - **Why:** PR and archive evidence would be cited under the wrong criteria.
  - **Fix:** Relabel each row to the spec: AC-3 i18n, AC-4 workflow/notes,
    AC-6 coverage, AC-7 registry/archive/PR merge, AC-8 three-OS workflow,
    AC-9 assets, AC-10 installer smoke; fix the AC-6 label in phase 2.
  - **Requirement:** none
  - **Test gap:** none
- **F3 — Tech-stack note claims unperformed validation**
  - **File:** `conductor/tech-stack.md:220-222`
  - **What:** The note says the tagged 1.5.0 release validated v1 inputs and
    asset naming before moving to v1, but no tag exists and the move precedes
    the validation.
  - **Why:** The baseline record asserts a check that has not happened.
  - **Fix:** Reword to state that 1.5.0 moves to v1 and its first tagged release
    validates the changed inputs and asset/`latest.json` naming.
  - **Requirement:** none
  - **Test gap:** none
- **L1 — Guard does not assert the output redirection**
  - **File:** `scripts/release-workflow.test.mjs:24-32` (round 2)
  - **What:** The guard asserts the heredoc markers and body expression as free
    text but not `>> "$GITHUB_OUTPUT"`, or that `releaseBody` is inside the action
    `with` block.
  - **Why:** Dropping the redirection or moving the block would recreate F1 while
    the test still passed.
  - **Fix:** Assert the redirection and the action-step `with` placement.
  - **Requirement:** AC-4, FR-5
  - **Test gap:** Assert the exact regression path, not token presence.
- **L2 — Integrated evidence cites the pre-fix head**
  - **File:** `conductor/tracks/20261203-release-150/verification/integrated.md:6-7`
  - **What:** Header and gate line cite `6a138af`/`6166505`, but FR-5/AC-4 rows
    claim behavior introduced at `bc8dcb6`/`df8f11f`.
  - **Why:** The integrated record is not self-traceable for the fix.
  - **Fix:** Point the header and gate line at `df8f11f`, audit 28, and note the
    Phase R1 rerun.
  - **Requirement:** AC-4, FR-5
  - **Test gap:** none
- **N1 — Guard's redirection assertion is not step-scoped** (round 3, overridden)
  - **File:** `scripts/release-workflow.test.mjs:25-28`
  - **What:** The heredoc markers and `>> "$GITHUB_OUTPUT"` are asserted against
    the whole workflow, so relocating that export block into the neighbouring
    release step (while keeping `id: release_notes`) would leave the test green
    while `steps.release_notes.outputs.body` is empty.
  - **Why:** That mutation recreates the F1 empty-body regression without a test
    failure.
  - **Fix:** Slice the `release_notes` step and assert the three lines inside it.
  - **Requirement:** AC-4, FR-5
  - **Test gap:** A relocated-export mutation case.
- **N2 — Review counts stale against head** (round 3, fixed here)
  - **File:** `conductor/tracks/20261203-release-150/review.md:156-161`
  - **What:** Plan compliance said Phase R2 was in progress and metadata reported
    3 verified / 15 done, while head has 4 verified / 18 done.
  - **Why:** The record contradicted the plan and metadata it claimed to match.
  - **Fix:** Updated the plan-compliance paragraph and history to head.
  - **Requirement:** none
  - **Test gap:** none

## Overrides

- **N1** — Accepted as a non-blocking test-rigor limitation. The required L1
  remediation is implemented: the redirection and action-step placement are
  asserted, and removing `>> "$GITHUB_OUTPUT"` fails the guard with exit 1. The
  residual relocation weakness does not affect the shipped workflow, which
  currently writes the output from the `release_notes` step. Deferred to the next
  dependency/release-hardening track rather than adding a third code-fix round.

## Plan compliance

Phases 1, 2, R1, and R2 are verified with results, checkpoints, and evidence.
Phase 3 (archive/PR) and Phase 4 (merge/tag/publish/installer) are intentionally
pending post-review release operations. Metadata reports 6 phases, 4 verified,
27 tasks, 18 done, matching the plan. The Phase 2 timeout deviation is documented
in `plan.md` and `phase-2.md`; it changes only the per-test timeout, not
assertions.

## Out of scope

- Test-stack majors, backup/restore, accessibility, command palette, macOS/Linux
  packaged smoke, and OS code signing.

## Debt

- N1 residual guard scoping (Low, overridden) is deferred to the next
  dependency/release-hardening track.

## Doc sync

`updated` — `conductor/tech-stack.md` records the 1.5.0 `tauri-action@v1`
baseline and the release-notes guard after the review fixes.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | BLOCK | 0 | 1 | 0 | 2 | 0 |
| 2 | PASS WITH FINDINGS | 0 | 0 | 0 | 2 (L1, L2) | 3 (F1-F3) |
| 3 | PASS | 0 | 0 | 0 | 2 (N1, N2) | 2 (L1, L2); N2 fixed, N1 overridden |
