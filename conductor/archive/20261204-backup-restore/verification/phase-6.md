# Phase 6 Verification — End-to-end and documentation

- **Track:** `20261204-backup-restore` — Backup & Restore
- **Phase:** 6 — End-to-end and documentation
- **Date:** 2026-12-04
- **Branch:** `feat/20261204-backup-restore`
- **Base commit:** `a48c1682fad70f638a470b1c14d026090efe827c`
- **Head commit:** `16687b1` (last code commit; this report is committed after it)
- **Result:** blocked — `pnpm verify` is green, but the sandbox denied the
  tech-stack edit and the Playwright command, so P6.T4 is unwritten and the new
  E2E spec has not been executed here.

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| all | `pnpm verify` | 0 | version-check ok; biome 186 files clean; `tsc --noEmit` clean; Vitest 44 files / 439 tests; audit 29, diff-coverage 21, native-smoke 23, schema-compat 13 Node tests; `cargo fmt --check` + clippy `-D warnings` clean; `cargo test --workspace` 161 + 6 + 253 passed. |
| e2e | `pnpm e2e e2e/backup-restore.spec.ts` | denied | `Permission denied: shell`. The new spec is typechecked and biome-clean but has not been run in this sandbox. |
| core | `cargo test -p rafiq-core backup::tests::exporting_ten_thousand_prayer_log_rows_stays_under_one_second -- --nocapture` | 0 | `exported 10000 prayer_log rows in 107.5474ms` (debug build), asserted `< 1s`. |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Export parses and its counts equal the live database. | `scripts/native-smoke.mjs` parses the exported JSON, checks `format`/`format_version`/`schema_version`, requires `data[table].length === counts[table]` for all seven tables, then deep-compares `envelope.counts` to `readTableCounts(dbPath)` on the stopped app's SQLite file. The E2E spec also inspects the mocked export and compares `counts.prayer_log` to `get_prayer_log`. | implemented; native run pending |
| AC-2 | Export → wipe → restore reproduces every row. | Native smoke wipes every non-`meta` table (`DELETE FROM`, counts asserted zero), relaunches, calls `restore_backup`, reads the prayer log and bookmark back over IPC, then asserts the seven direct table counts equal the exported counts. E2E asserts the restored prayer log equals the pre-export set after the reload. | implemented; native run pending |
| AC-3 | Corrupt files fail with their own code and never mutate the database. | `e2e/backup-restore.spec.ts` points the dialog at a path the mock treats as corrupt, asserts the localized “This backup is damaged…” message, asserts `E_CHECKSUM` is not rendered, and compares the prayer log before/after. Rust `validate_rejects_an_edited_payload_with_e_checksum` remains green. | implemented; e2e run pending |
| AC-4 | Newer schema refused; older restored and migrated. | Rust `validate_rejects_foreign_formats_and_newer_schemas` and `a_v2_backup_is_migrated_forward_with_all_rows_preserved` pass; native smoke restores a v4 backup and requires `source_schema_version == 4`. | verified (Rust) |
| AC-7 | A schema-changing migration leaves a restorable pre-migration snapshot. | `scripts/schema-compat.mjs` reads `<data>/snapshots`, requires `rafiq-<ts>-pre-migration-v3-to-v4.db`, and opens it read-only to require schema 3. Rust `migration_takes_a_snapshot_that_opens_at_the_previous_version` passes. | implemented; compat run pending |
| NFR-1 | `tech-stack.md` records the shipped contract. | **Not written:** the sandbox denied the edit (see Blockers). | blocked |
| NFR-3 | A 10,000-row export finishes under one second. | `exporting_ten_thousand_prayer_log_rows_stays_under_one_second` measures `export_envelope` with `Instant`: **107.5 ms** in a debug build. | verified |

## Task evidence

| Task | Evidence |
| --- | --- |
| P6.T1 | `e2e/helpers/mock-tauri.ts` gains the five backup commands, the `backup:restored` emission, `plugin:dialog|save`/`open` with the FR-1 default path, and a localStorage-backed store for exported envelopes and snapshots (retention five, pre-restore snapshot on every restore). |
| P6.T2 | New `e2e/backup-restore.spec.ts`: export writes the mocked path with `rafiq-backup-YYYYMMDD-HHmm.json`, the summary matches counts, confirm restores the exported rows after reload, cancel leaves the post-export change in place, and a corrupt file shows the localized checksum message with no raw code. |
| P6.T3 | Native smoke exports through real IPC, compares counts to SQLite, wipes, relaunches a third `restore` phase (own logs; retry keeps the wiped DB), restores, and asserts IPC + direct counts. `schema-compat.mjs` adds the snapshot-directory read and the `pre-migration-v3-to-v4` filename/schema assertion. |
| P6.T4 | Blocked — see Blockers. |
| P6.T5 | Rust test in the existing `backup.rs` test module; 10,000 unique `(log_date, prayer)` rows (2,000 days × 5 prayers, respecting the unique constraint), measured at 107.5 ms. |

## Evidence paths

- `crates/rafiq-core/src/storage/backup.rs` — NFR-3 export-budget test
- `e2e/helpers/mock-tauri.ts` — backup commands, event, dialog stub, in-memory files
- `e2e/backup-restore.spec.ts` — export/restore, cancel, corrupt-file flows
- `scripts/native-smoke.mjs` — export → wipe → restore round trip on a real DB
- `scripts/schema-compat.mjs` — pre-migration snapshot assertion

## Deviations

- **Mock location:** the brief says `e2e/support/`; the harness lives in
  `e2e/helpers/mock-tauri.ts` (every existing spec imports from there), so the
  extension went into that file rather than a new helper.
- **Snapshot slug:** the live schema-compat fixture is v3→v4, not v2→v4, so the
  assertion requires `pre-migration-v3-to-v4` — the slug the app actually
  writes. The generic pattern check still enforces `rafiq-<ts>-<slug>.db`.
- **`scripts/native-smoke.test.mjs`, `scripts/schema-compat.test.mjs`:** left
  untouched. The new checks are inline assertions in the scripts (and
  `evaluateCompatibility` keeps its input shape), so the existing unit fixtures
  still describe the whole pure contract.

## Blockers

1. `edit conductor/tech-stack.md` — **Permission denied: edit.** Needed to add
   the dated 2026-12-04 note (51 commands, `rafiq.backup` v1 + SHA-256, snapshots
   in `<app_data_dir>/snapshots` with retention five, plaintext decision).
   Expected: the note inserted under the **Storage** bullet, leaving other
   sections untouched.
2. `pnpm e2e e2e/backup-restore.spec.ts` — **Permission denied: shell.** Needed
   to execute the new Playwright spec. Expected: 3 passed tests.

## Notes

- `pnpm verify` does not include Playwright, so the E2E spec is a review artifact
  until the primary runs `pnpm e2e e2e/backup-restore.spec.ts`.
- `native:smoke` requires a packaged Windows build; this phase verified its
  harness (`test:native-smoke`) and syntax, not a live exe launch.
- The export-budget test must stay at the spec's one-second bound; 107.5 ms in a
  debug build leaves ~9× headroom, so the assertion is honest and not flaky.
- The mock's `restore_snapshot` restores snapshots created during the session;
  the two fixture rows render in the list but deliberately cannot be restored by
  the mock (they represent files the core would own).

## Primary verification

The subagent's `pnpm verify` passed (exit 0, including the new NFR-3 budget test at
107.5 ms), but two actions were denied by its sandbox: the `tech-stack.md` note
and running the Playwright spec. The primary completed both.

| Command | Exit | Result |
| --- | --- | --- |
| `pnpm verify` | 0 | versions, biome/tsc, 439 Vitest, audit, diff-coverage, native-smoke unit, rustfmt/clippy, full workspace tests, schema-compat |
| `pnpm exec playwright test e2e/backup-restore.spec.ts` | 0 | 3 passed |
| `pnpm exec playwright test` | 0 | 61 passed (full suite) |
| `cargo test -p rafiq-core exporting_ten_thousand_prayer_log_rows_stays_under_one_second` | 0 | 1 passed |

The docs deliverable was written by the primary as a dated 2026-12-04 note in
`conductor/tech-stack.md` covering 51 commands, `rafiq.backup` v1 with the
SHA-256 payload checksum, snapshot location and retention of five, the
plaintext-by-decision rationale, the atomic staging swap, and the measured
export budget.

One real defect surfaced while running the spec: every `listen()` cleanup threw
`Cannot read properties of undefined (reading 'unregisterListener')` because the
E2E mock never installed `window.__TAURI_EVENT_PLUGIN_INTERNALS__`. Fixed in
`e2e/helpers/mock-tauri.ts` by registering `unregisterListener` so unlisten
prunes the mock listener map. The production path is unaffected; the mock was
incomplete. Re-ran the full Playwright suite afterwards: 61 passed, no unhandled
rejections.

Accepted deviations: the mock lives at `e2e/helpers/mock-tauri.ts` (every
existing spec imports it there) rather than `e2e/support/`; the schema-compat
fixture is v3→v4, so the asserted slug is `pre-migration-v3-to-v4`.
