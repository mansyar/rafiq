## Summary

Lands the Dependabot pile-up (RM-16) on one branch behind green gates: all 12 npm minor/patch updates from PR #44, PR #33's Cargo companions, and PR #32's `actions/cache` v6. The native-smoke breakage in PRs #44/#33 was the unpaired `tauri-plugin-dialog` JS/Rust minor mismatch — this PR lands both sides together at 2.9.0 and documents the pairing cadence so it cannot recur silently.

## Track

- **ID:** `20261209-dependency-sweep`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261209-dependency-sweep/spec.md`](conductor/archive/20261209-dependency-sweep/spec.md)
- **Plan:** [`conductor/archive/20261209-dependency-sweep/plan.md`](conductor/archive/20261209-dependency-sweep/plan.md)
- **Review:** [`conductor/archive/20261209-dependency-sweep/review.md`](conductor/archive/20261209-dependency-sweep/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Triage Dependabot PRs and land the sweep | Every open Dependabot PR and outdated patch triaged, bisected where red, landed or excluded with rationale, gates green, cadence documented | verified | `8aa58e4` | Dialog JS/Rust paired at 2.9.0 (MSRV 1.94 via CI stable + local override); no harness change — root cause was the version mismatch, not `scripts/native-smoke/**`; no `.github/dependabot.yml` change (per-ecosystem groups cannot pair npm+cargo) |

Review round 1 (`PASS WITH FINDINGS`) fixed two Low findings: biome `$schema` 2.6.9 → 2.6.10 (`9400aa3`) and the explicit sweep trigger in the cadence note.

## Requirements

- [x] `FR-1` — Bisect PR #44's 12 updates against native-smoke; land safe updates with per-update dispositions (evidence: `verification/phase-1.md`)
- [x] `FR-2` — Triage PR #32 (`actions/cache` v6) and PR #33 (dialog 2.9.0); contents landed here, supersede/close postings follow green CI on this PR
- [x] `FR-3` — Apply remaining `pnpm outdated` patches; local gates green incl. native-smoke harness suite and `pnpm audit:ci` (GitHub CI on this PR is the AC-3 confirmation)
- [x] `FR-4` — Cadence documented in `conductor/tech-stack.md` (2026-12-09 note): monthly/red-PR trigger, pairing rule, one-cycle bisect rule
- [x] `NFR-1` — No feature/behavior changes, no version bump (stays 1.7.1)
- [x] `NFR-2` — Nothing lands red; excluded majors carry written reasons (vitest 5.1.2, @vitest/coverage-v8 5.1.2, @testing-library/jest-dom 8.0.0)
- [x] `NFR-3` — Smoke harness untouched (`scripts/native-smoke/**` unchanged)
- [x] `AC-1` — Per-update dispositions recorded in `verification/phase-1.md`
- [ ] `AC-2` — PR #32/#33 (and #44) closed as superseded with rationale — postings after this PR's CI is green
- [ ] `AC-3` — Track-PR CI fully green incl. all native-smoke jobs — confirmed by CI on this PR
- [x] `AC-4` — Recurring cadence documented with trigger and bisect rule

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `pnpm verify` (614 vitest, packs, native-smoke harness 89, schema-compat 13, cargo test 194+6+303+1) | pass | `conductor/archive/20261209-dependency-sweep/verification/phase-1.md` |
| lint/typecheck | `pnpm check:ui` (biome + tsc) | pass | same; schema notice cleared in review fix `9400aa3` |
| audit | `pnpm audit:ci` | pass (0 vulns) | same |
| CI | GitHub Actions on this PR (incl. real packaged native-smoke) | pending | this PR |

## Review

- **Verdict:** `PASS WITH FINDINGS`
- **Rounds:** 1
- **Fixed:** 2 findings (F1 biome `$schema`, F2 cadence trigger)
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- `Cargo.lock` is the workspace-root lockfile (no `src-tauri/Cargo.lock` exists); the dialog update also re-resolved `syn` 2.0.119 → 3.0.10 via cssparser-macros (already present in PR #33's lock tip, CI-green there).
- `pnpm install` resolved react-query 5.108.6, radix-ui 1.8.4, lefthook 2.3.2 — later patches than PR #44 froze, still within the new specifiers; fontsource specifiers were raised by `pnpm update` as intended sweep outcome.
- `tauri-plugin-dialog` 2.9.0 requires Rust 1.94: CI's `dtolnay/rust-toolchain@stable` satisfies it; locally verified with the stable toolchain override in the sweep worktree. The old "=2.8.4 because toolchain is 1.92" pin comment is replaced with the lockstep rule.

## Follow-ups

- Deferred majors (`vitest` 5, `@testing-library/jest-dom` 8) need their own evaluation track; recorded in `conductor/tech-stack.md`, no issues filed by review.

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No data migration or schema change; reverting restores the previous dependency set and the dialog 2.8.4 pin.
