## Summary

The `native-smoke-macos` job takes 16.1 min end-to-end — a 13.87-min "Build, launch and verify migration" step that is 97% cargo compile/link (13m 30s at the default opt-3 release profile, no target cache) — and since CI jobs run in parallel it alone sets PR feedback latency. On main it already breached the step's 15-min timeout once (15m14s, run 48250206457). This PR cuts the job to ≤8 min with a smoke-only cargo profile (job-scoped env in the macOS job only: opt-level 1, codegen-units 256, LTO off) plus sccache for the dependency crates, and records per-phase timings in the smoke result. The proof is unchanged: real `.app` bundle via `pnpm tauri build`, seeded schema-v2 launch, migration verification, clean SIGTERM exit, evidence artifact upload.

## Track

- **ID:** `20261209-ci-walltime-macos-smoke`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261209-ci-walltime-macos-smoke/spec.md`](conductor/archive/20261209-ci-walltime-macos-smoke/spec.md)
- **Plan:** [`conductor/archive/20261209-ci-walltime-macos-smoke/plan.md`](conductor/archive/20261209-ci-walltime-macos-smoke/plan.md)
- **Review:** [`conductor/archive/20261209-ci-walltime-macos-smoke/review.md`](conductor/archive/20261209-ci-walltime-macos-smoke/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Profile, optimize, verify the macOS smoke job | Job ≤8 min (from 16.1) with launch + migration + SIGTERM proof intact | verified locally; PR CI measuring | `6691120` (+ review fix `57e7b36`) | Baseline split from CI run 48247254973; task commits squashed pre-push; cold/warm sccache protocol per review F1 |

## Requirements

- [x] `FR-1` — baseline phase split recorded (cargo compile 13m30s / bundle ~1s / launch→migration 9.2s of the 13.87-min step; evidence: `verification/phase-1.md`)
- [x] `FR-2` / `AC-2` — job ≤8 min on the same runner class: 214s warm (628s cold first run), PR check run 48265529912
- [x] `FR-3` / `AC-3` — packaged launch + migration + SIGTERM proof green in PR CI on both attempts (12/12), evidence artifact uploaded
- [x] `NFR-1` — no product changes; touches confined to the macOS job in `ci.yml` + `scripts/native-smoke-macos.mjs`; shipped release profile unchanged (no `[profile.release]` added)
- [x] `NFR-2` — cache safety: Swatinem main-only `save-if` preserved; sccache content-addressed over the exact rustc invocation (profile flags included), so smoke artifacts cannot collide with release builds
- [x] `NFR-3` — other jobs untouched (definitions); their PR-CI durations are part of this PR's checks
- [x] `NFR-4` / `AC-4` — `pnpm test:native-smoke` 89/89 and `pnpm verify` pass locally

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| unit (self-tests) | `pnpm test:native-smoke` | pass (89/89) | `verification/phase-1.md` |
| full local gate | `pnpm verify` | pass (exit 0; run with `RUSTUP_TOOLCHAIN=stable`, see Deviations) | `verification/phase-1.md` |
| config | YAML parse of `ci.yml` + phase guard | pass (`ok: true`) | `verification/phase-1.md` |
| PR CI | all 12 checks incl. `native-smoke-macos` timing vs 16.1-min baseline | pass — 12/12 on both attempts; macOS job 628s cold / 214s warm (target ≤480s warm) | `verification/phase-1.md` → "Post-change CI"; `verification/integrated.md` |

## Review

- **Verdict:** `PASS WITH FINDINGS`
- **Rounds:** 1
- **Fixed:** 2 findings (F2 evidence wording, F3 timings on failure paths — `57e7b36`)
- **Accepted/deferred:** 2 (F1 cold/warm measurement protocol, F4 cache-quota check at PR CI — see `review.md`)

## Deviations and risks

- Sequence: this PR opens before the track archive/completion commit so AC-2's post-change timing can be measured (and iterated if needed) on PR CI; the completion commit follows once CI is green.
- Local `pnpm verify` required selecting the already-installed stable toolchain (1.98.0) via `RUSTUP_TOOLCHAIN=stable`; the machine default (1.92.0) is below the 1.94 current dependencies require. CI uses `dtolnay/rust-toolchain@stable`. No repo file changed for this.
- First PR run (and first post-merge main run) are sccache-cold and may exceed 8 min; the ≤8-min claim is for the warm steady state, with per-run cache stats recorded as evidence.
- sccache is capped at 6G with a fresh save per run against the shared 10GB repo cache quota; actual usage is checked after the first warm run (review F4) and the cap lowered if needed.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No data or migration rollback: CI/config and smoke-result instrumentation only.
