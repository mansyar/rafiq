# Integrated Verification — macOS opt-level 0

- Track: `20261210-ci-walltime-macos-smoke`
- Date: 2026-12-10
- Branch: `chore/20261210-ci-walltime-macos-smoke`
- Base: `a386ed8e7bcceb555ff0280eb9fa9a11b69c7da9` (`main`)
- Phase commit: `7d0f83b` (`ci: build macOS native smoke at opt-level 0`, squashed from `34a1803` + evidence `41a835e` on setup `05ad068`)
- Result: **verified (local side)** — PR-run keep/rollback verdict pending-by-design (primary records after PR CI, below).

## Scope check (primary, independent)

- `git diff --numstat <base>..HEAD -- .github/workflows/ci.yml` → `1 1` (one line).
- The single changed line is the `native-smoke-macos` job env (line 331):
  `CARGO_PROFILE_RELEASE_OPT_LEVEL: "1"` → `"0"`.
- `grep CARGO_PROFILE_RELEASE_OPT_LEVEL .github/workflows/ci.yml` after the
  change: 4 occurrences, all `"0"` (lines 226 Windows, 280 Windows installed,
  331 macOS, 406 Linux). Every other job, step, timeout, and
  `.github/workflows/release.yml` byte-identical (no diff).
- `conductor/workflow.md` does not document the macOS opt-level (grep: no
  matches for `CARGO_PROFILE_RELEASE_OPT_LEVEL` / `native-smoke-macos`), so no
  doc update applies — same conclusion as the linux precedent.

## Baseline (FR-2) — primary spot-check

Phase evidence (`phase-1.md`) records 5 main-branch CI runs, Build-step
durations 256 / 201 / 175 / 101 / 114 s → median **175 s**, keep threshold
≤ 148.75 s (≥15% below median). Primary independently re-derived run
`48470972054` via `gh run view --json jobs`: macOS job `success`,
04:18:37Z→04:25:22Z (405 s); `Build, launch and verify migration`
04:20:48Z→04:25:04Z (256 s); `Restore sccache cache` 8 s;
`Run Swatinem/rust-cache@v2` 11 s; `Post Restore sccache cache` 12 s — all
match the evidence table exactly.

## Verification (AC-4)

- Phase delegate: `pnpm verify` attempt 1 failed on an unrelated
  load-related `command-palette` UI flake (passes 22/22 in isolation);
  attempt 2 passed exit 0, 10/10 steps.
- Primary re-run (foreground, after squash): `pnpm verify` **exit 0**,
  10/10 steps passed in 26.83 s (versions, rust check, ui check,
  cargo test 194+303+6+1, pnpm test 733, packs, audit, diff-coverage,
  native-smoke 89, schema-compat).

## Acceptance criteria (local side)

| ID | Criterion | Status |
|----|-----------|--------|
| FR-1 | macOS env `1`→`0` only | pass (1-line diff) |
| FR-2 | ≥3 baseline durations recorded | pass (5 runs, median 175 s) |
| FR-3 | Keep iff PR Build step ≥15% below median + job green, else rollback | pending PR run |
| FR-4 | macOS job `success` on PR run | local side pass; PR side pending |
| AC-1 | Diff limited to macOS env | pass |
| AC-2 | Baselines + PR duration + verdict in evidence | baseline pass; PR pending-by-design |
| AC-3 | PR macOS job conclusion `success` named | pending PR run |
| AC-4 | `pnpm verify` exit 0 | pass (primary re-run) |

## PR-run verdict (P1.T3.2): pending-by-design

Primary appends after PR CI: run id, per-job conclusions (macOS job named),
macOS job duration, Build-step duration, cache-step durations, saving vs the
175 s median, and keep/rollback verdict per FR-3. Rollback (env back to `"1"`)
if the saving is <15% or the macOS job is not `success`. Spec edge-case guards
(spec.md Edge Cases) govern the decision:

- Ambiguous (±15% band): if the PR run falls inside the ±15% band around the
  threshold, re-run once via an empty push before deciding (judge on the Build
  step against the baseline median, not a single job total).
- Drive balloon: the launch/migration drive portion ballooning >1m vs baseline
  counts as criterion unmet → rollback (job must pass without timeout edits).
- sccache anomaly: judge the Build step net of gross cache misses only if the
  restore steps show an anomaly, and state it explicitly in evidence.
