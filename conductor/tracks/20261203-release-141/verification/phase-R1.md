# Phase R1 Verification — Review Fixes

- **Track:** 20261203-release-141 — Release 1.4.1 - Security Baseline
- **Phase:** R1 — Review Fixes
- **Date:** 2026-12-03
- **Branch:** `chore/20261203-release-141`
- **Result:** verified

## Findings

| ID | Severity | Fix |
| --- | --- | --- |
| F1 | Low | Phase 1 evidence now cites `56f4af7..480e552`, states the work commits were folded into `480e552`, and describes the seventh file as the evidence file. |
| F2 | Low | Added tracked `scripts/schema-compat.mjs` and `pnpm native:compat`; Phase 2 evidence references the tracked command instead of the gitignored driver. |

## Changes

- `conductor/tracks/20261203-release-141/verification/phase-1.md` — commit provenance corrected.
- `conductor/tracks/20261203-release-141/verification/phase-2.md` — compatibility proof now points at the tracked driver and command.
- `scripts/schema-compat.mjs` — tracked compatibility driver: copies a source 1.4.0 data directory, reads schema/tables/row counts, launches the 1.4.1 executable with an isolated app-data directory, verifies the binary version, kills the process tree, then re-reads and asserts schema 3, unchanged tables, and unchanged row counts.
- `package.json` — adds `"native:compat": "node --experimental-sqlite scripts/schema-compat.mjs"`.
- This evidence file.

## Command

```text
pnpm verify && pnpm native:compat && git diff --check
```

Log: `.conductor/evidence/phase-R1-141-gate.log`

| Step | Exit | Result |
| --- | --- | --- |
| `pnpm verify` | 0 | 161 Biome files; tsc clean; Vitest 36 files / 293 tests; audit 25/25; diff-coverage 21/21; native-smoke 18/18; rustfmt/Clippy clean; Rust 303 (173 core + 124 app + 6 integration). |
| `pnpm native:compat` | 0 | source `%APPDATA%\com.rafiqcompanion.app`; binary 1.4.1; before/after schema 3; tables `meta`, `prayer_log`, `recitation`, `settings`; 4 prayer rows; 11 settings rows; `ok:true`. |
| `git diff --check` | 0 | clean. |

## Notes

- The compatibility source directory is machine-local by nature; the tracked command makes the procedure and assertions reproducible from a clone.
- No product, schema, command, UI, dependency, or behaviour source changed.
