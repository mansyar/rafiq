# Phase 1 Verification — Flake root-cause and stabilization

- **Track:** 20261212-fix-flaky-vitest — Stabilize load-flaky Vitest gate
- **Phase:** 1 — Flake root-cause and stabilization
- **Date:** 2026-12-12
- **Branch:** `fix/20261212-fix-flaky-vitest`
- **Base commit:** `83dc5768c7cdaac25ebb6bbbaab681e407b64b50`
- **Head commit:** `34ba3acf0b7bb1e1f575d1db1cc7aee2fd935a71` (fix; this evidence file is committed on top)
- **Result:** verified

## Baseline characterization (P1.T1 / FR-1)

Machine: Windows, 20 logical CPUs, Node v24.22.2, pnpm 11.21.0, Vitest 5.1.2.
The flake **did not reproduce** in the recorded baseline loops (honest
non-reproduction, per FR-1); the fix therefore hardens the weak points
identified by inspection, sized from the measured baseline data below.

| # | Command | Exit | Summary |
| --- | --- | --- | --- |
| B0 | `pnpm exec vitest run src/components/command/command-palette.test.tsx --reporter=verbose` (isolated) | 0 | 22/22 passed; slowest test 190ms; Duration 11.18s (environment 77%) |
| B1 | `pnpm verify` (run 1, cold worktree target) | 0 | 10/10 steps in 200.73s; `pnpm test` ok 20.40s (65 files / 763 tests; ~1.83s worker startup per file while Lane B clippy compiled) |
| B2 | `pnpm verify` (run 2, warm) | 0 | 10/10 steps in 29.43s; `pnpm test` ok 17.72s (Vitest Duration 15.82s) |
| B3 | targeted stress: `cargo test --workspace` ×3 in a background job beside 10× `pnpm exec vitest run src/components/command/command-palette.test.tsx` | 0 | 10/10 iterations green (22/22 each); 3.8–12.3s per iteration |
| B4 | full suite verbose beside `cargo test --workspace` ×2: `pnpm exec vitest run --reporter=verbose` | 0 | 763/763 passed, Duration 19.15s (environment 40%, import 24%, setup 17%, tests 13%); slowest tests: quran-asset verbatim 1325ms, settings cache-clear 1049ms, location-picker double-save 792ms |

Baseline findings that size the fix:

- No test failed in 2× `pnpm verify`, 10× targeted-under-cargo, and 1×
  full-suite-verbose-under-cargo. The reported flakes are load-spike
  phenomena, not deterministic failures.
- Test bodies are fast (max 190ms isolated, 1325ms under concurrent cargo),
  but per-file fixed costs dominate: environment+import+setup is ~80% of
  suite wall time, and worker startup measured ~1.83s/file under compile
  load. Vitest's implicit defaults (5s test / 10s hook timeout) leave only
  ~3.8× headroom over the slowest observed test under load, and RTL's
  default `waitFor`/`findBy*` budget is 1s.
- No evidence of CPU starvation severe enough to blame lane concurrency:
  the full suite stayed green beside cargo in every baseline loop, so per
  FR-2's condition `scripts/verify.mjs` lane semantics are **unchanged**.

## Root cause and fix (P1.T2 / FR-2, FR-4)

**Primary root cause (command-palette `aria-activedescendant` flake) — test
settling race.** `openAndReady()` in
`src/components/command/command-palette.test.tsx` waited only until the
listbox contained *any* option. The static Navigate group renders
synchronously, before the async prayer-log and surah queries resolve, so
the helper returned while Prayers/Quran options were still about to join
the results (component: `availablePrayers` is empty until the log query
succeeds and is not fetching; Quran options appear when the surah query
lands). Callers then captured option ids / `aria-activedescendant` state
that a late query resolution could shift — invisibly when the machine is
fast enough for the queries to settle during the helper's first poll, and
as a timing failure under Lane-B load when they do not.

Fix: `openAndReady()` now settles on both async groups (`Prayers` and
`Quran`) before returning, so every caller's captured ids are stable. All
test assertions are unchanged.

**Secondary root cause (Vitest worker timeouts under load) — implicit
timeout defaults sized for an unloaded machine.** `vite.config.ts` set no
`testTimeout`/`hookTimeout`, inheriting 5s/10s. Baseline B4 shows the
slowest test at 1325ms under concurrent cargo and ~80% of wall time in
environment/import/setup, so a load spike (cold compile beside the suite,
as in B1) can push a test or a `beforeAll` hook past the default ceilings
even though no test body is anywhere near 5s of actual work.

Fix: explicit `testTimeout: 15000` and `hookTimeout: 30000` in the Vitest
block of `vite.config.ts`, with the sizing rationale recorded in a comment.
These remain real bounds (~11× the slowest observed test; a hung hook is
still caught at 30s) — they absorb contention spikes, they do not mask
hangs. The helper's RTL waits likewise use an explicit 10s budget instead
of RTL's 1s default.

Diff (2 files, +18/−5): `vite.config.ts`,
`src/components/command/command-palette.test.tsx`. No `.skip`, no loosened
or removed assertions, no gate changes, no new dependencies, no
`scripts/verify.mjs` change, no `src/` product-code change.

## Stability evidence (P1.T3 / FR-3, AC-3)

Post-fix targeted stress — 20 iterations of the previously flaking file
beside `cargo test --workspace` ×4 in a background job: **20/20 green**
(22/22 tests each, 4.3–7.2s per iteration, zero failures).

Post-fix `pnpm verify` — **5/5 consecutive green**, each 10/10 steps:

| Run | Exit | Summary line | `pnpm test` step |
| --- | --- | --- | --- |
| 1 | 0 | 10/10 steps passed in 30.75s | ok (18.78s) |
| 2 | 0 | 10/10 steps passed in 35.79s | ok (21.69s) |
| 3 | 0 | 10/10 steps passed in 37.18s | ok (23.32s) |
| 4 | 0 | 10/10 steps passed in 31.93s | ok (18.16s) |
| 5 | 0 | 10/10 steps passed in 30.86s | ok (17.88s) |

Timing vs baseline: warm baseline B2 was a single 29.43s sample; post-fix
runs span 30.86–37.18s (mean ~33.3s) with the Vitest step at 17.88–23.32s
vs 17.72s baseline. The ranges overlap within normal run-to-run variance
on this machine; the parallel-lane benefit is preserved (each verify's
wall time remains far below the sum of its serial Lane A + Lane B steps).
The 200.73s cold B1 is not comparable (first cargo compile in this
worktree) and is excluded from the before/after comparison.

No CI jobs were run in this phase (phase rules forbid push); per-job CI
conclusions are therefore not claimed. The local gate above is the
evidence, and `pnpm verify` is green on the final tree (`34ba3ac` plus
this evidence file).

## Commands table

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit | `pnpm exec vitest run src/components/command/command-palette.test.tsx --reporter=verbose` (B0, isolated baseline) | 0 | 22/22; max test 190ms; Duration 11.18s |
| gate | `pnpm verify` (B1, cold baseline) | 0 | 10/10 in 200.73s |
| gate | `pnpm verify` (B2, warm baseline) | 0 | 10/10 in 29.43s |
| unit (stress) | 10× targeted vitest beside cargo ×3 (B3) | 0 | 10/10 iterations green |
| unit (stress) | `pnpm exec vitest run --reporter=verbose` beside cargo ×2 (B4) | 0 | 763/763; slowest 1325ms |
| static | `pnpm exec tsc --noEmit` (after fix) | 0 | clean (one iteration fixed a `findByRole` arity error in the new helper) |
| static | `pnpm exec biome check vite.config.ts src/components/command/command-palette.test.tsx` | 0 | 2 files checked, no fixes |
| unit | `pnpm exec vitest run src/components/command/command-palette.test.tsx` (after fix) | 0 | 22/22 |
| unit (stress) | 20× targeted vitest beside cargo ×4 (post-fix) | 0 | 20/20 iterations green |
| gate | `pnpm verify` ×5 consecutive (post-fix) | 0 | 5/5, 10/10 steps each; 30.75–37.18s |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Baseline characterization recorded | B0–B4 above; honest non-reproduction with loop sizes (2× verify, 10× targeted-under-cargo, 1× full-suite-verbose-under-cargo) | pass |
| FR-2/AC-2 | Root-cause fix in test infra/test code; no `.skip`, no loosened assertions, gate unchanged | Diff `34ba3ac`: helper settling + explicit timeouts only; `scripts/verify.mjs` untouched; every `expect(` in the palette suite unchanged | pass |
| AC-3 | ≥5 consecutive `pnpm verify` exit 0; ≥20 targeted stress green; before/after timing | 5/5 verify (30.75–37.18s vs 29.43s warm baseline single sample); 20/20 targeted beside cargo ×4 | pass |
| AC-4 | `pnpm verify` exits 0 on the final tree | Post-fix runs 1–5 on `34ba3ac` (evidence-file commit does not touch code); lefthook biome+tsc also passed at commit | pass |

## Evidence paths

- This report: `conductor/tracks/20261212-fix-flaky-vitest/verification/phase-1.md`
- Raw run logs (gitignored): `.conductor/evidence/baseline-verify-2.txt`,
  `baseline-stress-summary.txt`, `baseline-fullsuite-verbose.txt`,
  `postfix-stress-summary.txt`, `postfix-verify-1.txt` … `postfix-verify-5.txt`

## Deviations

None. Changes stayed within Touches (`vite.config.ts`,
`src/components/command/command-palette.test.tsx`); `scripts/verify.mjs`
was left unchanged because baseline evidence showed no starvation failure
to justify a concurrency limit (FR-2 condition). No `src/` product-code
change was needed — inspection found no component bug: the component
renders correct `aria-activedescendant` once its async groups settle; the
race was entirely in the test helper's readiness predicate.

## Notes

- The one baseline limitation: the flake never reproduced locally, so the
  primary fix is justified by the demonstrated race in the helper's
  predicate (static group renders before async groups settle) plus the
  measured timeout headroom, not by a captured red run. Loop sizes are
  stated honestly above per FR-1.
- `pnpm test:coverage` thresholds (90/84/91/93) are untouched; the config
  change adds only timeout ceilings, which do not affect coverage.
- Follow-up (not in scope): if a future cycle captures a red run under
  load, re-check whether Lane-B contention on smaller machines warrants
  the `verify.mjs` concurrency limit this phase deliberately did not add.

## Addendum — review round 1 corrections (2026-12-12)

Recorded after conductor-review round 1 (see `review.md`). These downgrade
two claims above to match the evidence actually captured:

- `hookTimeout: 30000` is extrapolated hardening, not measured root cause:
  no per-hook durations were recorded (B4 measured per-test durations and
  suite phase shares), and environment/import/setup time is not governed by
  test/hook timeouts. The original worker-timeout incident was likewise
  never captured, so which timer fired (test vs hook vs worker startup)
  remains unidentified. The 15s/30s ceilings are real bounds (~11x the
  slowest observed test) that absorb load spikes without masking hangs
  indefinitely; the timeout-only secondary-cause claim should be read as
  plausible hardening. The primary fix remains the helper settle race.
- FR-3 timing parity is asserted from a single warm baseline sample
  (29.43s, B2) against a post-fix mean of ~33.3s over 5 runs; no serial
  Lane A + Lane B sum was recorded to quantify preserved parallel benefit.
  Timing was recorded as AC-3 requires; the comparative conclusion is
  provisional pending larger samples (integrated runs ranged 30–34s).
