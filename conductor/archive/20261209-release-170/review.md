# Review: Ship v1.7.0 "Signed Content Packs and Mihrab" release

- **Track:** `20261209-release-170`
- **Type:** `chore`
- **Branch:** `t3/6c770d31`
- **Range:** `5ff3d4e1d17412faa1303d04d4736e1215ca856c..f95bae39ade173774212986ea727e415393077e5`
- **Date:** `2026-12-09T11:47:10+11:00`
- **Verdict:** `PASS WITH FINDINGS` (one Low finding, fixed; no blocking issues)

## Summary

The v1.7.0 release diff is clean: exactly the six version bumps, an accurate changelog promotion whose PR #35–#39, schema-v4, 56-command, and signing claims all check out against merged history and code, and a correct tech-stack baseline note. No shipped surface remains at 1.6.1 outside intentional test fixtures and pack minimum-version floors. Round 1 identified one Low cosmetic finding (`F1`: em-dash separators on the pre-existing Mihrab registry line in `conductor/tracks.md` rewritten to hyphens); it was fixed immediately in `54dd260`. FR-5 (PR/CI) and FR-6 (tag/publish) remain correctly pending their post-review phases.

## Verification

Checks were reused from `verification/integrated.md` (primary rerun `2026-12-09T11:44+11:00`, all exit 0; zero non-conductor changes since the integrated commit `7258529`).

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| versions | `pnpm check:versions` (via `pnpm verify`) | pass | `verification/integrated.md`, `verification/phase-2.md` (all six `1.7.0`, `ok: true`) |
| static + unit | `pnpm verify` | pass | Biome 231 files; Vitest 614 + script 149 + Rust 499 tests |
| coverage | `pnpm coverage:diff --base 5ff3d4e1d17412faa1303d04d4736e1215ca856c` | pass | `verification/integrated.md` (PASS, no coverage-relevant changes; TS lines 82.7%) |
| audit | `pnpm audit:ci` | pass | `verification/integrated.md` (0 advisories) |
| build + packaging | `pnpm build && pnpm tauri build --config scripts/tauri-unsigned.json` | pass | `verification/phase-2.md` (`Rafiq_1.7.0_x64-setup.exe` 9.34 MiB, `Rafiq_1.7.0_x64_en-US.msi` 11.51 MiB) |
| e2e & a11y | `pnpm e2e && pnpm test:a11y` | pass | `verification/integrated.md` (76 E2E + 21 a11y `en`+`id`, 0 violations) |
| native & compat | `pnpm native:smoke && pnpm native:compat` (isolated schema-v3 fixture) | pass | `.conductor/evidence/phase-2-schema-compat.json` (`ok: true`, binaryVersion 1.7.0) |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 (`85c6aff`) | `pnpm check:versions`; repo grep finds no other shipped 1.6.1 surface (remaining hits are test fixtures, signed pack `min_app_version` floors, history prose, a third-party lockfile entry) | covered |
| FR-2 | P1.T2 (`3a4e66c`) | `CHANGELOG.md` `[1.7.0]` section cross-checked against merges #35 `7c0fc2d`, #36 `0bbc062`, #37 `670b1df`, #38 `9092fbc`, #39 `5ff3d4e`; 56 commands (`src-tauri/src/commands.rs:167`), schema v4, signing restatement, empty `[Unreleased]` | covered |
| FR-3 | P1.T3 (`bfbe47f`) | `conductor/tech-stack.md` dated v1.7.0 baseline note (version, schema v4, 56 commands, packs, PR #38/#39) | covered |
| FR-4 | P2.T1, P2.T2 (`7944ed8`) | Full local gate, primary rerun `2026-12-09T11:44+11:00` all exit 0; unsigned bundles present; isolated-fixture `native:compat` `ok: true` | covered |
| FR-5 | Phase 3 | PR creation, archive, 11/11 CI | pending (Phase 3) |
| FR-6 | Phase 4 | Tag `v1.7.0`, publish, asset verification | pending (Phase 4) |
| NFR-1 | P1.T1–T3 | Diff inventory: versions/changelog/conductor docs only; `Cargo.lock` exactly two version lines | covered |
| NFR-2 | `pnpm verify` | `check:versions` fails fast on any mismatch | covered |
| NFR-3 | Phase 4 precondition | `TAURI_SIGNING_PRIVATE_KEY` present by name (verified 2026-12-09); publication unsigned-artifact halt applies at publish time | covered (precondition) |
| NFR-4 | Phase 4 | No tag pushed yet | pending (Phase 4) |
| NFR-5 | P2.T2 | `coverage:diff` PASS no-relevant-changes at 80% threshold vs base `5ff3d4e` | covered |

## Findings

### Critical

- None.

### High

- None.

### Medium

- None.

### Low

- `F1` — `conductor/tracks.md:31` (and `:32`): em-dash separators on the pre-existing Mihrab registry line rewritten to hyphens, inconsistent with neighboring lines. Cosmetic only; fixed in `54dd260` (both lines restored to em-dash separators; formatting-only, no executable surface).

## Overrides

- None.

## Plan compliance

Phases 1 and 2 are `verified` with all 5 implemented tasks checked `[x]`, checkpoints recorded, and evidence files committed. Phase 1 commits are confined to its Touches plus evidence; Phase 2 is evidence-only. Documented deviations: absent `phase_guard.py` handled by manual equivalent (`verification/phase-1.md`, `verification/phase-2.md`), execution branch `t3/6c770d31` (`metadata.json` branch field updated), and the isolated-fixture `native:compat` workaround (`verification/phase-2.md` Deviations 1–2). Phases 3 and 4 remain `pending` by design until PR creation, CI verification, and post-merge release steps.

## Out of scope

- FR-5 surfaces at Phase 3 (PR/CI pending by design at this pre-PR review stage).
- FR-6 / NFR-4 surfaces at Phase 4 (tag/publish pending by design).

## Debt

- None.

## Doc sync

`updated` — recorded in `verification/integrated.md` (commit `f95bae3`); registry completion flip and RM-22 retirement ride the Phase 3 completion commit.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 0 | 1 | 1 (F1 in `54dd260`) |
