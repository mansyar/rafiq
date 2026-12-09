## Summary

Speeds up the inner test loop without touching product code: Vitest now runs on the threads pool with lazily-loaded DOM test setup, a new `pnpm test:fast` lane runs branch-related tests, and Playwright e2e runs fully parallel (workers 4 locally / 2 in CI). Full suite preserved (614/614 unit, 0 new skips), coverage semantics and every CI job unchanged.

## Track

- **ID:** `20261209-fast-test-loop`
- **Type:** chore
- **Spec:** [`conductor/archive/20261209-fast-test-loop/spec.md`](conductor/archive/20261209-fast-test-loop/spec.md)
- **Plan:** [`conductor/archive/20261209-fast-test-loop/plan.md`](conductor/archive/20261209-fast-test-loop/plan.md)
- **Review:** [`conductor/archive/20261209-fast-test-loop/review.md`](conductor/archive/20261209-fast-test-loop/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Development | Profile and cut unit wall time ≤60s, add staged lane, parallelize e2e | verified (local; Rust leg + tower timing via CI/tower) | `be41ccb` | Threads pool + lazy DOM setup (`f8e5d0c`), fast lane + parallel e2e (`da20610`); `isolate:false` tried and rejected (slower). Review F1 fixed in `31f351a`. |

## Requirements

- [x] `FR-1` — Profile before optimizing; fastest safe pool/setup combo ≤60s on the tower machine basis (test: `pnpm test`)
- [x] `FR-2` — Staged fast lane; full gate and CI coverage unchanged (test: `pnpm test:fast`, `pnpm verify`)
- [x] `FR-3` — Playwright parallelism raised, retries/trace preserved (test: `pnpm e2e`, `pnpm test:a11y`)
- [x] `FR-4` — CI gate (coverage, diff-coverage, native-smoke, schema-compat, Rust checks) preserved (test: `pnpm test:coverage`, `pnpm test:diff-coverage`)
- [x] `NFR-1` — Diff confined to `vite.config.ts` test block, `src/test/setup.ts`, `package.json` scripts, `playwright.config.ts` (+ conductor docs)
- [x] `NFR-2` — No dependency added or swapped
- [x] `NFR-3` — No CI job/check removed; job commands unchanged
- [x] `NFR-4` — No product behavior or test-case changes; test count preserved (614), zero new skips/todos
- [~] `AC-1` — ≤60s wall on the tower machine (184.5s baseline): met on the dev machine (91.2s → 25.8–36.4s); tower confirmation pending, bottleneck named in evidence
- [x] `AC-2` — Fast lane fast in practice; `pnpm verify`/CI identical
- [~] `AC-3` — Parallel e2e green locally and in CI: local 76/76 + a11y 21/21; CI confirmation is this PR's checks
- [~] `AC-4` — Coverage/diff-coverage pass; diff in allowed files; PR CI (incl. Rust) is the authoritative gate

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| unit | `pnpm test` | pass — 614/614, 0 skipped/todo, Duration 25.64s primary rerun (forks baseline 91.2s here) | `conductor/archive/20261209-fast-test-loop/verification/integrated.md` |
| coverage | `pnpm test:coverage` | pass — exit 0, 80.15% statements, `all: true` unchanged | `conductor/archive/20261209-fast-test-loop/verification/phase-1.md` |
| diff-coverage | `pnpm test:diff-coverage` | pass — 21/21 | `conductor/archive/20261209-fast-test-loop/verification/integrated.md` |
| e2e | `pnpm e2e` | pass — 76/76 parallel (serial baseline 348.8s) | `conductor/archive/20261209-fast-test-loop/verification/phase-1.md` |
| a11y | `pnpm test:a11y` | pass — 21/21 under shipped parallel config | `conductor/archive/20261209-fast-test-loop/review.md` |
| full gate | `pnpm verify` | JS steps all pass; Rust leg deferred to this PR's CI (local rustc 1.92 < 1.94 required by locked plugins; diff has no Rust) | `conductor/archive/20261209-fast-test-loop/verification/integrated.md` |

## Review

- **Verdict:** `PASS WITH FINDINGS`
- **Rounds:** 1
- **Fixed:** 1 finding (F1 Medium — `test:fast` clean-tree false-green; pinned `--changed origin/main`, verified 614/614)
- **Accepted/deferred:** 0 debt issues; F2 (Low) closed by rerun. Tower-machine ≤60s timing and CI confirmation tracked in `review.md`.

## Deviations and risks

- Local `pnpm verify` stops at `check:rust`: the machine's rustc 1.92.0 is older than the 1.94 required by locked `tauri-plugin-dialog@2.9.0`/`tauri-plugin-fs@2.8.0`. Pre-existing on the base commit; this diff contains no Rust/Cargo changes. The Rust leg (fmt/clippy `-D warnings`, `cargo test --workspace`) is authoritative in this PR's CI.
- AC-1's ≤60s is measured against the tower's 184.5s baseline; dev-machine ratio projects ~55–65s there. If the tower lands above 60s, the named bottleneck is jsdom environment creation + import for the 23 `.tsx` suites (AC-1 alternative clause).

## Follow-ups

- none filed; tower-machine timed `pnpm test` confirmation requested from the control tower (see Deviations).

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

Test-infrastructure only — no migrations, flags, or data. Reverting restores the forks pool, eager setup, serial Playwright, and drops the `test:fast` lane.
