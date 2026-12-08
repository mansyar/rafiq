# Integrated verification — 20261209-daily-hijri-packs

- Date: 2026-12-09
- Track: 20261209-daily-hijri-packs
- Code tree: checkpoint `db20281` (identical non-`conductor/` tree at HEAD; freshness check `git diff --name-only db20281..HEAD -- . ':!conductor'` empty)
- Strategy: full configured verification layers reused from Phase 1 primary verification (single-phase track; final phase ran the complete `verify_phase` gate on this exact tree). No additional layers configured beyond the phase gate.

## Commands (reused)

Source: `conductor/tracks/20261209-daily-hijri-packs/verification/phase-1.md`, `## Primary verification` (checkpoint `db20281`, exit 0).

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Phase verification | `pnpm test:packs && cargo test -p rafiq-core` | 0 | pack scripts 7/7; rafiq-core 295 passed |
| Versions / UI contracts | `pnpm check:versions && pnpm check:ui` | 0 | passed (part of gate) |
| Unit | `pnpm test` | 0 | vitest 588 passed |
| Audit | `pnpm test:audit` | 0 | passed (part of gate) |
| Diff coverage | `pnpm test:diff-coverage` | 0 | passed (part of gate) |
| Native smoke scripts | `pnpm test:native-smoke` | 0 | passed (part of gate) |
| Schema compat | `pnpm test:schema-compat` | 0 | passed (part of gate) |
| Rust check | `pnpm check:rust` | 0 | passed (part of gate) |
| Workspace tests | `cargo test --workspace` | 0 | tauri lib 194, storage 6, core 295 passed |
| Manual smoke (AC-4) | dev build GUI checklist (Daily tab, hijri events, observance override, locale switch) | pass | run and reported by the user 2026-12-09; see phase-1.md |

Full gate command: `pnpm test:packs && cargo test -p rafiq-core && pnpm check:versions && pnpm check:ui && pnpm test && pnpm test:audit && pnpm test:diff-coverage && pnpm test:native-smoke && pnpm test:schema-compat && pnpm check:rust && cargo test --workspace` — exit 0.

## Result

Pass. All phases verified; the full configured verification strategy is green on the checkpoint tree, and AC-1 through AC-5 are satisfied (AC-4 by manual user smoke).
