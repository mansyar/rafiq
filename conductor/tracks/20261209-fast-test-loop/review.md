# Review — Fast inner test loop (`20261209-fast-test-loop`)

- **Range reviewed:** `cbbc19a..48c846a` (code diff excluding `conductor/`: 4 files, 23 insertions, 9 deletions — `package.json`, `playwright.config.ts`, `src/test/setup.ts`, `vite.config.ts`)
- **Reviewer:** delegated read-only review (inherit target) — [Fast test loop review](t3-thread://v2/512bcbe5-ab17-47ed-ab1f-eb057d85059d/thread:delegated-task:command%3Amcp%3A1ea1384e-e766-40d1-8a30-9e11ddf157ea%3Adelegate-task%3A36c488d2-9981-4354-80f7-97b29d1c1773)
- **Verdict:** PASS WITH FINDINGS — no Critical/High; both findings validated and resolved by the primary before PR (below).
- **Checks reused:** integrated verification (`verification/integrated.md`, fresh against this code diff — only `conductor/` prose changed since). Primary reruns: `pnpm test` 614/614 (Duration 25.64s), coverage exit 0 (80.15%), diff-coverage 21/21, `pnpm e2e` 76/76, `pnpm verify` JS steps all pass (Rust leg deferred to PR CI, local rustc 1.92 < 1.94 — see integrated.md).

## Findings

### F1 (Medium) — `test:fast` false-green on a clean tree — FIXED by primary (`31f351a`)

Bare `vitest run --changed` only collects staged+unstaged files; on a clean/post-commit tree it exits 0 with "No test files found" and zero tests run — a silent-green trap in exactly the pre-PR state where the lane is used. Validated empirically by reviewer and primary (clean tree, exit 0, 0 tests). Fix: script pinned to `vitest run --changed origin/main` (includes committed branch changes; config changes widen to the full suite — verified 614/614, Duration 15.52s), and the lane table in `conductor/tech-stack.md` now documents the semantics and warns against bare `--changed` as a gate. `pnpm verify` and CI are untouched by the lane either way.

### F2 (Low) — a11y project never run under the parallel config — CLOSED by primary

The `a11y` Playwright project inherits `fullyParallel: true` + `workers: 4` (local) but evidence had only run the chromium project. Primary ran `pnpm test:a11y` under the shipped config: **21/21 passed** (39.6s wall). No config change needed; CI accessibility job remains a second confirmation.

## Reviewer "needs" disposition

| Need | Disposition |
|---|---|
| Timed `pnpm test` on the tower machine (AC-1 ≤60s vs 184.5s baseline) | Cannot run on this machine; this-machine evidence projects ~55–65s. Carried to the tower report with the evidence pointers; if the tower run lands above 60s, the named bottleneck (jsdom env+import for 23 tsx suites) is in `verification/phase-1.md` per AC-1's alternative clause. |
| PR CI incl. Rust leg, e2e matrix, native-smoke, accessibility | Runs in §8 (push + PR + watch per `pr.watch_ci=true`); authoritative gate for the locally-unrunnable Rust leg. |
| `pnpm test:a11y` | Done by primary (21/21) — closes F2. |

## Coverage (reviewer table, primary-validated)

FR-1/AC-1 partial (tower timing pending), FR-2/AC-2 partial→covered-by-F1-fix locally (CI unchanged by construction), FR-3/AC-3 partial (CI pending; a11y closed locally), FR-4/AC-4 covered locally (PR CI pending for Rust), NFR-1/NFR-2/NFR-4 covered, NFR-3 partial (CI durations pending). No findings against `src/test/setup.ts` lazy-DOM gating (reviewer independently grepped: all 23 `.tsx` suites carry the jsdom annotation; no node-env suite uses RTL/jest-dom) or the threads pool (isolation kept on; `--no-isolate` measured slower and rejected).
