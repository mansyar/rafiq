# Integrated Verification — Stabilize load-flaky Vitest gate

- **Track:** 20261212-fix-flaky-vitest
- **Branch:** `fix/20261212-fix-flaky-vitest`
- **Head (code):** `42d5845` (fix + phase evidence); **head (state):** `e3b825718d050785e254efb4ac53a9d6809435dc` (checkpoint commit; no code change)
- **Date:** 2026-12-12
- **Result:** pass with residual risk recorded (see "Observed failure" below)

## Commands run (primary, after all phases checkpointed)

All runs are the track verification command `pnpm verify` on the final tree unless noted. Per-step conclusions are named from the captured logs; no run is summarized as "green" without its step lines.

| # | Command | Exit | Evidence |
| --- | --- | --- | --- |
| 0 | `pnpm verify` (primary independent phase verification, HEAD `42d5845`) | 0 | `[verify] summary: 10/10 steps passed in 29.69s` |
| 1 | `pnpm verify` (first integrated attempt, HEAD `e3b8257`, output piped through `Select-Object -Last 15`) | **1** | `[verify] summary: FAILED 1 step(s) after 5/10 executed in 30.87s: lane A pnpm test (exit 1)` — failing test name **not captured** (tail-truncated pipeline); see residual below |
| 2 | `pnpm test` alone | 0 | no `FAIL`/`AssertionError` lines; exit 0 |
| 3 | `pnpm verify` captured to `.conductor/evidence/integrated-verify-1.txt` | 0 | `10/10 steps passed in 33.06s` |
| 4–8 | `pnpm verify` ×5 captured to `.conductor/evidence/integrated-loop-1..5.txt` | 0 each | loop-1 `10/10 in 30.91s`; loop-2 `10/10 in 30.12s`; loop-3 `10/10 in 31.32s`; loop-4 `10/10 in 33.82s`; loop-5 `10/10 in 33.97s` |

## Per-step conclusions (run loop-5, representative; every captured log carries all ten lines)

- `pnpm check:versions` — ok (1.09s)
- `pnpm check:rust` — ok (3.04s)
- `pnpm check:ui` — ok (5.38s)
- `pnpm test` — ok (19.28s; 65 files / 763 tests)
- `cargo test --workspace` — ok (23.49s)
- `pnpm test:packs` — ok (1.21s)
- `pnpm test:audit` — ok (1.17s)
- `pnpm test:diff-coverage` — ok (2.16s)
- `pnpm test:native-smoke` — ok (2.50s)
- `pnpm test:schema-compat` — ok (1.17s)
- Summary: `10/10 steps passed in 33.97s`

CI: no CI jobs have run yet (branch not pushed; phase rules forbid push). Per-job CI conclusions are therefore not claimed here; they will be named individually in the PR evidence after push, never summarized unchecked.

## Observed failure and residual risk

Run 1 failed in Lane A `pnpm test` under parallel-lane load — the failure class this track targets. Because that attempt's output was tail-truncated, the failing test was not identified; it is recorded here rather than hidden. Subsequent evidence: `pnpm test` alone exit 0, then **6 consecutive captured `pnpm verify` runs exit 0** (runs 3–8 above, 30.12–33.97s, 10/10 steps each), satisfying AC-3's ≥5-consecutive bar after the failure. Phase evidence also records 20/20 targeted command-palette iterations beside cargo and 5/5 post-fix verifies from the phase delegate.

Residual: one uncaptured Lane A failure occurred on the final tree. If it recurs, capture the full log first (as in runs 3–8) and identify the test before further hardening; candidates are another load-sensitive async test or a worker-startup timeout beyond the new ceilings. This residual is carried into review.

## Evidence root check

- `conductor/tracks/20261212-fix-flaky-vitest/verification/phase-1.md` — exists (committed `42d5845`)
- `.conductor/evidence/integrated-verify-1.txt`, `.conductor/evidence/integrated-loop-1.txt` … `integrated-loop-5.txt` — exist (gitignored raw logs)
- Phase raw logs under `.conductor/evidence/` (`baseline-*`, `postfix-*`) — exist per phase-1.md listing

## Addendum — review round 1 fix loop (2026-12-12)

Review round 1 BLOCKED on the uncaptured Lane A failure above (see
`review.md`). Fix round 1: `openAndReady()` settle made atomic (single
`waitFor`: both groups populated + active descendant resolves; named
budgets 5s + 8s < 15s `testTimeout`), then a larger fully-captured loop:

- `.conductor/evidence/reviewfix-loop-1.txt` .. `reviewfix-loop-10.txt` —
  10/10 `pnpm verify` runs exit 0, 10/10 steps passed (55.57s–72.04s).
  No failure reproduced; nothing to identify by test name. The operative
  count on this final tree is 10 consecutive fully-captured greens (plus
  6 captured greens on the pre-atomic tree from the first integrated
  pass). Disposition: non-reproducing under a stated loop size; the
  uncaptured instance remains unidentified and is carried as residual
  risk into round-2 review (capture-first rule stands if it recurs).
- Per-step conclusions (loop-10, representative; all 10 runs identical
  10/10): `pnpm check:versions` ok (1.57s); `pnpm check:rust` ok (4.78s);
  `pnpm check:ui` ok (7.71s); `pnpm test` ok (38.70s, Tests 763 passed);
  `cargo test --workspace` ok (43.24s); `pnpm test:packs` ok (1.59s);
  `pnpm test:audit` ok (1.81s); `pnpm test:diff-coverage` ok (2.56s);
  `pnpm test:native-smoke` ok (2.83s); `pnpm test:schema-compat` ok (1.43s).
- Targeted sanity before the loop: `pnpm vitest run
  src/components/command/command-palette.test.tsx` — 22/22 passed (5.43s).

## Addendum — PR CI (2026-12-12)

PR https://github.com/mansyar/rafiq/pull/60, head `6f8fdba`. Per-job
conclusions named individually (not summarized as unchecked "green"):

- Attempt 1: 12 success, 1 failure, 1 pending. Failure:
  `E2E (macos-15-intel · Vite + mock · shard 2/2)` — Playwright
  predicate/visibility timeouts (quran-notes viewport poll 10s; Quran
  Reader `بِسْمِ` visibility 5s) on the macOS runner. Unrelated to this
  track: Vitest `testTimeout`/`hookTimeout` cannot affect the Playwright
  runner, and `Frontend (biome, tsc, vitest)` passed.
- Attempt 2 (failed-job rerun only): all 14 checks success —
  `Rust lint (fmt, clippy)` success; `E2E (windows-latest · Vite + mock)`
  success; `E2E (ubuntu-latest · Vite + mock)` success;
  `E2E (macos-15-intel · Vite + mock · shard 1/2)` success;
  `E2E (macos-15-intel · Vite + mock · shard 2/2)` success (rerun);
  `Rust test + coverage` success; `Frontend (biome, tsc, vitest)`
  success; `Accessibility (axe, Chromium)` success;
  `Dependency audit (Cargo, npm)` success;
  `Windows native smoke (migration + IPC)` success;
  `Windows native smoke (installed package)` success;
  `macOS native smoke (launch + migration)` success;
  `Linux native smoke (WebDriver, Xvfb)` success;
  `Changed-line coverage (80%)` success.
