# Integrated Verification — 20261210-ci-walltime-linux-smoke

- **Date:** 2026-12-10
- **Branch:** chore/20261210-ci-walltime-linux-smoke
- **Head at verification:** 3cddeca (single squashed Phase 1 commit on base 963a94a)
- **Primary verifier:** conductor-implement orchestrator (independent of the phase subagent)

## Result: pass (local sets; Rust toolchain sets covered by PR CI — see note)

## Commands

| Command | Exit | Summary |
| --- | ---: | --- |
| `pnpm check:versions` | 0 | All versions 1.7.1, lock consistent |
| `pnpm check:ui` | 0 | Biome clean (253 files); tsc --noEmit clean |
| `pnpm test` | 0 | 65 files, 733 tests passed |
| `pnpm test:audit` | 0 | 29/29 pass (incl. release-workflow guards) |
| `pnpm test:diff-coverage` | 0 | 21/21 pass |
| `pnpm test:native-smoke` | 0 | 89/89 pass (incl. scripts/native/linux.test.mjs) |
| `pnpm test:schema-compat` | 0 | 13/13 pass |
| `pnpm check:rust` | 101 | Local env only: rustc 1.92.0 vs tauri-plugin-dialog/fs requiring 1.94. Zero Rust files in this diff; PR CI runs check:rust + cargo test on the pinned toolchain. |
| `cargo test --workspace` | — | Not run locally for the same toolchain reason; covered by PR CI. |
| `python phase_guard.py --track 20261210-ci-walltime-linux-smoke --phase 1 --phase-base 963a94a...` | 0 | ok:true; changed files all in Touches; no state/secret violations; can_squash:true (pre-squash run) |
| `git diff --exit-code 963a94a -- release.yml src-tauri/Cargo.toml scripts/native-smoke-linux.mjs` | 0 | Shipped profile/workflow/script byte-identical |
| YAML parse of ci.yml Linux job env | 0 | CARGO_INCREMENTAL=0 + four CARGO_PROFILE_RELEASE_* overrides only |

## Cross-phase acceptance

| ID | Criterion | Status |
| --- | --- | --- |
| AC-1 / FR-2 / FR-4 / NFR-1 / NFR-2 | Diff confined to Linux job env in ci.yml (+ conductor artifacts); shipped profile, release.yml, script untouched | verified locally |
| AC-2 / FR-3 | PR-run Linux job green 15/15 with evidence artifact | pending PR CI (P1.T2) |
| AC-3 | PR-run Linux job ≤ 3m30s vs 6.97m baseline | pending PR CI (P1.T2) |
| AC-4 | Native smoke self-tests + check:ui clean | verified locally |

## Doc sync

No product.md change: this track changes CI job configuration only; no user-facing behavior, no architecture invariant. conductor/index.md unchanged (index already lists the track).

## Notes

- Phase commits squashed to one (3cddeca) after guard `can_squash:true`.
- P1.T2 (PR-run timing/15-15/artifact evidence) is appended to phase-1.md by the primary after PR CI completes, before the completion commit — same ordering as the archived Windows/macOS wall-time tracks.
