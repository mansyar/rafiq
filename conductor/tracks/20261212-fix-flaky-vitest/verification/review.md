# Review — 20261212-fix-flaky-vitest

## Round 1 — BLOCK (2026-12-12)

Reviewer verdict: BLOCK. One high finding; no critical findings.

### High (blocking)

- `verification/integrated.md`: post-fix integrated run 1 on the final code
  tree failed in Lane A `pnpm test` (the failure class this track exists to
  eliminate) and the failing test was not captured (output piped through
  `Select-Object -Last 15`). Root cause for that instance is unverified — it
  could be the same aria-activedescendant race, a timeout beyond the new
  ceilings, or an unrelated async test on RTL's 1s default wait budget.
  Carrying it as residual risk without a captured name/message does not
  satisfy the zero-flakes Goal / AC-2 root-cause verification.

### Medium

- `vite.config.ts`: 30s `hookTimeout` is extrapolated, not measured (no
  per-hook durations recorded; the original worker-timeout incident was never
  captured, so which timer fired is unidentified). The ceilings should be
  described as plausible hardening bounds, not measured root cause.
- `command-palette.test.tsx`: `openAndReady()` hard-requires non-empty
  Prayers AND Quran groups (no current caller breaks; latent 10s-timeout
  failure mode for future empty/error mocks). The two sequential `findByRole`
  waits are not an atomic both-groups-present snapshot.
- `verification/phase-1.md`: FR-3 timing-parity conclusion rests on a single
  warm baseline sample (29.43s) vs post-fix mean ~33.3s — asserted, not
  demonstrated, with no serial Lane A + Lane B sum recorded.

### Low / style

- Aggregate helper wait budget (3 × 10s sequential) could exceed the 15s
  `testTimeout`, surfacing as a generic timeout instead of the intended
  diagnostic. Repeated inline `10000` literals; a named budget sized against
  the ceiling would keep the aggregate coherent.

### Reviewer-confirmed sound

- FR-1 non-reproduction honestly recorded (B0–B4 exact commands/loop sizes).
- Primary helper race is real (static Navigate renders before async groups;
  index-based option ids) and the fix strengthens readiness.
- Diff hygiene: only `vite.config.ts` (+8) and the test helper changed in
  code; no `.skip`, no loosened assertions, gate set and coverage thresholds
  unchanged, `scripts/verify.mjs` untouched with justification, no new
  dependencies, no product-code change (FR-4/NFR-1 satisfied).

## Fix round 1 disposition (primary)

1. High: atomic `waitFor` settle in `openAndReady()` (both groups populated +
   active descendant resolves) with named budgets (5s + 8s < 15s ceiling).
2. High: larger fully-captured consecutive `pnpm verify` loop
   (`.conductor/evidence/reviewfix-loop-*.txt`) to identify any recurring
   failure by test name; any implicated test fixed minimally within spec
   scope, else the uncaptured instance is dispositioned as non-reproducing
   under a stated loop size.
3. Medium/low: evidence addenda downgrade the `hookTimeout` claim to
   extrapolated hardening and the timing-parity claim to single-sample
   caveat; helper documents its non-empty-groups precondition.

Round 2 review pending the loop outcome.

### Fix round 1 outcome (primary, 2026-12-12)

- Helper settle is now one atomic `waitFor` (both groups populated +
  active descendant resolves to an existing option) with named budgets
  `READY_TIMEOUT_MS = 5000` + `GROUP_SETTLE_TIMEOUT_MS = 8000` (< 15s
  `testTimeout`) and a documented non-empty-groups precondition.
- Fully-captured loop: 10/10 consecutive `pnpm verify` exit 0 (10/10
  steps; `.conductor/evidence/reviewfix-loop-1..10.txt`) on the final
  atomic-waitFor tree; plus 6 captured greens on the pre-atomic tree from
  integrated verification (the operative final-tree count is 10). The
  uncaptured instance did not reproduce and remains unidentified —
  dispositioned as residual risk for round-2 review per the reviewer's
  "substantially larger fully-captured loop" alternative.
- Evidence downgrades recorded in `phase-1.md` addendum (`hookTimeout`
  extrapolated; timing parity single-sample caveat) and `integrated.md`
  addendum (loop-10 per-step conclusions named individually).

## Round 2 — PASS (2026-12-12)

Reviewer verdict: PASS. Critical 0, high 0, medium 0, style 0.

- High dispositioned acceptably: atomic `waitFor` settle replaces the
  options>0 race; 10/10 fully-captured consecutive `pnpm verify` greens
  on the final tree satisfy the round-1 larger-loop alternative. The
  uncaptured instance is honestly carried as residual risk with a
  capture-first rule — explicitly acceptable, not a remaining finding.
- Mediums adequately addressed (hookTimeout downgrade, precondition
  documented, timing parity caveated).
- Remaining lows (non-blocking, accepted): helper budgets total 13s vs
  15s `testTimeout` (tight at the edge; typical settle is sub-second);
  `listbox` captured once outside the retrying `waitFor` (safe today —
  combobox and listbox co-render); `toBeEmptyDOMElement` redundant but
  harmless; raw loop logs are gitignored (committed summaries stand);
  the uncaptured failure remains permanently unidentified (irreducible
  gap, carried as residual risk, not filled by speculation).
