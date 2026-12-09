# Integrated verification — 20261209-ci-packaged-smoke

Track: `20261209-ci-packaged-smoke` · Date: 2026-12-09 · Branch: `chore/20261209-ci-packaged-smoke`
Base: main @ `9ab29e0` · Integrated head at verification: `6b7316c7cf2c8ca8ce877683bd9f5febd9f79606`
(commit `feat(smoke): gate installed NSIS startup on Windows PRs`, squashed from the two phase commits).
Single-phase track — this file records the post-squash integrated check.

## Commands (orchestrator, foreground)

| Command | Exit | Summary |
|---|---|---|
| `phase_guard.py --track 20261209-ci-packaged-smoke --phase 1 --phase-base 6ecd23e... --reported-commits 9093e56...,02bf4ea...` | 0 | `ok: true`, `can_squash: true`, no state/secret violations, changed files = `.github/workflows/ci.yml`, `package.json`, `scripts/native-smoke-installed.mjs`, `scripts/native-smoke-installed.test.mjs`, `scripts/native-smoke.mjs` (no `crates/`, no `src-tauri/src/`) |
| `pnpm verify` | 0 | versions 1.7.1 ok; biome 233 files; tsc clean; 614 vitest pass; packs 7; audit 29; diff-coverage 21; native-smoke 87 (incl. 8 new installed-harness tests); schema-compat 13; rustfmt/clippy clean; `cargo test --workspace` 194 + 6 + 301 + 1 pass |

Phase evidence (subagent-run, preserved in `phase-1.md`): GREEN installed run
exit 0 from prefix under `%TEMP%\rafiq-installed-smoke-...` (outside workspace),
RED scratch-worktree run exit 1 with exit-101 panic signature
(`committed quran.rafiqpack baseline must be readable: NotFound`).

## Acceptance criteria

| AC | Evidence |
|---|---|
| AC-1 PR gate red/green by installed layout | Local GREEN + RED runs in `phase-1.md`; required `native-smoke-installed` job wired in `ci.yml` (PR CI run confirms remotely) |
| AC-2 installed exe outside workspace, isolated, green on current code | GREEN run: temp-prefix install, isolated data dir, Today/db_status=4/Quran bookmark assertions pass |
| AC-3 failure diagnostics in job log | Harness prints bounded `app.log` tail + `result.json` on failure; RED run shows panic tail in output; CI uploads evidence `if: always()` |
| AC-4 `pnpm verify` passes | Orchestrator re-run exit 0 (above) |

## Result

`verified` — integrated head `6b7316c` passes the configured verification
command; no regressions observed. Review and PR follow (review verdict recorded
in `review.md` / metadata after the review pass).
