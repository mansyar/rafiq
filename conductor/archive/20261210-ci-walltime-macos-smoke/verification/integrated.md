# Integrated Verification — macOS opt-level 0

- Track: `20261210-ci-walltime-macos-smoke`
- Date: 2026-12-10
- Branch: `chore/20261210-ci-walltime-macos-smoke`
- Base: `a386ed8e7bcceb555ff0280eb9fa9a11b69c7da9` (`main`)
- Phase commit: `7d0f83b` (`ci: build macOS native smoke at opt-level 0`, squashed from `34a1803` + evidence `41a835e` on setup `05ad068`)
- Result: **verified** — FR-3 PR-run verdict **ROLLBACK** recorded by primary (env restored to `"1"`; net ci.yml diff vs base is empty). See PR-run verdict section.

## Scope check (primary, independent)

- `git diff --numstat <base>..HEAD -- .github/workflows/ci.yml` → `1 1` (one line).
- The single changed line is the `native-smoke-macos` job env (line 331):
  `CARGO_PROFILE_RELEASE_OPT_LEVEL: "1"` → `"0"`.
- `grep CARGO_PROFILE_RELEASE_OPT_LEVEL .github/workflows/ci.yml` after the
  change: 4 occurrences, all `"0"` (lines 226 Windows, 280 Windows installed,
  331 macOS, 406 Linux). Every other job, step, timeout, and
  `.github/workflows/release.yml` byte-identical (no diff).
- Post-verdict: after the FR-3 rollback (below), line 331 is `"1"` again and
  `git diff <base> -- .github/workflows/ci.yml` is empty (byte-identical).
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
| FR-3 | Keep iff PR Build step ≥15% below median + job green, else rollback | **ROLLBACK executed** — PR Build 256 s > 148.75 s threshold; env back to `"1"` |
| FR-4 | macOS job `success` on PR run | pass — `success` (336 s) on run 48495413529 |
| AC-1 | Diff limited to macOS env | pass (net diff vs base: conductor artifacts only, after rollback) |
| AC-2 | Baselines + PR duration + verdict in evidence | pass — verdict section below |
| AC-3 | PR macOS job conclusion `success` named | pass — named below with all per-job conclusions |
| AC-4 | `pnpm verify` exit 0 | pass (primary re-run) |

## PR-run verdict (P1.T3.2) — recorded by primary, 2026-12-10: ROLLBACK

- PR: https://github.com/mansyar/rafiq/pull/57 (head at CI: `a613faa42eee94800d77834bf869c47e61d94557`)
- CI run **48495413529**: conclusion `success`, all 14 checks passed. E2E (Tauri) run 48495413516 also `success`.
- Per-job conclusions (CI run 48495413529 — every job `success`, named individually):
  `Windows native smoke (migration + IPC)`, `Frontend (biome, tsc, vitest)`,
  `Dependency audit (Cargo, npm)`, `Accessibility (axe, Chromium)`,
  `Linux native smoke (WebDriver, Xvfb)`, `Rust lint (fmt, clippy)`,
  `Windows native smoke (installed package)`, `Rust test + coverage`,
  `macOS native smoke (launch + migration)`, `Changed-line coverage (80%)`.
- macOS job: **336 s**, `success`. `Build, launch and verify migration` step:
  **256 s**, `success`. Cache steps: `Restore sccache cache` 12 s,
  `Run Swatinem/rust-cache@v2` 1 s, `Post Restore sccache cache` 11 s.
- Rule application (FR-3 + spec edge cases): keep requires Build ≤ 148.75 s
  (≥15% below the 175 s median) with the job green. Job green ✓; Build 256 s
  is +46% vs median / 72% above threshold. The ±15% ambiguous band around the
  median is [148.75 s, 201.25 s] — 256 s is outside it, so no empty-push
  re-run applies. Restore-step durations sit within baseline ranges
  (8–22 s / 8–16 s / 8–17 s): no gross anomaly, so no net-of-misses
  adjustment. The drive portion lives inside the single Build step, whose
  total itself is unmet.
- **Verdict: ROLLBACK executed.** Line 331 restored to `"1"`;
  `git diff <base> -- .github/workflows/ci.yml` empty. Net branch change:
  conductor artifacts only.
