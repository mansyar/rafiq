# Review: Dependency and toolchain sweep (RM-16)

- **Track:** `20261209-dependency-sweep`
- **Type:** `chore`
- **Branch:** `chore/20261209-dependency-sweep`
- **Range:** `c34abdd174cc837a0eeab35e943cef4d1d71fb99..5b84541`
- **Date:** `2026-12-09`
- **Verdict:** `PASS WITH FINDINGS`

## Summary

The sweep is version-consistent: the paired `tauri-plugin-dialog` 2.9.0 bump (JS `~2.9.0` + Rust `=2.9.0`), lockfiles matching manifests, and the `actions/cache` v6 scope all check out, with local gates fully green. Two Low findings remain — a stale biome `$schema` version and a missing sweep-trigger sentence in the cadence note — both mechanical and fixed via the trivial-fix fast path. Track-PR GitHub CI and Dependabot PR close/supersede postings are pending primary steps, not findings.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| test | `pnpm verify` (vitest 614, packs, audit-script, diff-coverage, native-smoke harness 89, schema-compat, cargo test 194+6+303+1) | pass | `verification/phase-1.md` Primary verification at `8aa58e4`; no code changed since |
| coverage | `pnpm test:diff-coverage` (inside `pnpm verify`) | pass | `verification/phase-1.md` |
| lint | `pnpm check:ui` (biome + `tsc --noEmit`) | pass (info-only `$schema` notice → F1) | `verification/phase-1.md` |
| typecheck | `tsc --noEmit` (inside `pnpm check:ui`) | pass | `verification/phase-1.md` |
| build | `cargo test --workspace`, `cargo fmt --check`, clippy `-D warnings` | pass | `verification/phase-1.md`; packaged native-smoke on GH CI pending push |
| audit | `pnpm audit:ci` | pass (0 vulns) | `verification/phase-1.md` |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 | `verification/phase-1.md` disposition tables | covered |
| FR-2 | P1.T2 | `verification/phase-1.md` PR #32/#33 sections | partial — close/supersede postings pending primary |
| FR-3 | P1.T3 | `verification/phase-1.md` + primary `pnpm verify && pnpm audit:ci` | partial — track-PR GH CI pending push |
| FR-4 | P1.T3 | `conductor/tech-stack.md` 2026-12-09 note; `src-tauri/Cargo.toml` pin comment | partial — trigger sentence per F2 |
| NFR-1 | P1.T1–T3 | diff stat: dependency/config only; version stays 1.7.1 | covered |
| NFR-2 | P1.T3 | local gates + `audit:ci` exit 0; GH CI pending | partial |
| NFR-3 | P1.T1 | no `scripts/native-smoke/**` files touched | covered |
| AC-1 | P1.T1 | `verification/phase-1.md` per-update dispositions | covered |
| AC-2 | P1.T2 | rationale lines prepared in evidence Notes | partial — postings pending primary |
| AC-3 | P1.T3 | local pass; track-PR GH CI incl. real native-smoke pending | partial |
| AC-4 | P1.T3 | `conductor/tech-stack.md` cadence note | partial — trigger sentence per F2 |

## Findings

### Critical

- <none>

### High

- <none>

### Medium

- <none>

### Low

- **F1 — Stale biome `$schema` version**
  - **File:** `biome.json:2`
  - **What:** `$schema` points at 2.6.9 while `@biomejs/biome` was bumped to `^2.6.10`.
  - **Why:** `check:ui` emits info-only schema-version noise on every run; the config is inconsistent with the landed CLI.
  - **Fix:** Update `$schema` to `https://biomejs.dev/schemas/2.6.10/schema.json`; re-run `pnpm check:ui`.
  - **Requirement:** FR-3
  - **Test gap:** none

- **F2 — Cadence note lacks an explicit sweep trigger**
  - **File:** `conductor/tech-stack.md:359`
  - **What:** The 2026-12-09 note documents the pairing rule and deferred majors but states no trigger (monthly / Dependabot count / red PR) and no bisect-within-one-cycle rule.
  - **Why:** FR-4 requires the trigger and the one-cycle bisect rule; "sweep regularly" does not tell the next maintainer when to act.
  - **Fix:** Add one sentence naming the trigger (monthly, or sooner when open Dependabot PRs exceed five or any goes red) and that red dependency PRs are bisected within that sweep cycle.
  - **Requirement:** FR-4
  - **Test gap:** none

## Overrides

- <none>

## Plan compliance

Phase 1 has Result, Checkpoint (`8aa58e4`), and Evidence; all three tasks are marked `[x]` and implemented. The diff stays within the union of Touches except for deviations recorded in the evidence (root `Cargo.lock` path; fontsource specifiers raised by `pnpm update`; later-than-frozen patch resolutions inside the new specifiers). No task was silently dropped.

## Out of scope

- Track-PR GitHub CI confirmation (AC-3) and Dependabot PR #44/#33/#32 close/supersede postings — pending primary steps after push, not deferred findings.

## Debt

- <none — F1 and F2 are fixed in review round 1 via the trivial-fix fast path; the three deferred majors are recorded spec dispositions, not findings.>

## Doc sync

`updated` — the 2026-12-09 tech-stack note was committed before review (`5b84541`) and amended with the review fixes: F2 trigger sentence added, biome follow-up wording now records the F1 schema bump.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 0 | 2 | 2 |
