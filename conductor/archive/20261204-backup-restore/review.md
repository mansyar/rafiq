# Review — Backup & Restore

- **Track:** 20261204-backup-restore
- **Range reviewed:** `902b19b...HEAD`
- **Review round:** 1 (independent reviewer subagent, static read-only)
- **Initial verdict:** BLOCK — 2 major, 3 minor, 2 nit
- **Fix round 1:** `db49d16`
- **Re-review:** round 2, see the verdict at the end of this file

## Findings and resolution

| # | Severity | Finding | Resolution |
| --- | --- | --- | --- |
| 1 | major | Backups and snapshots inherited the umask (0644 / 0755 on a typical Linux install), so other local accounts could read prayer logs and notes; the deterministic temp path was opened with `fs::write`, which follows a pre-planted symlink. | **Fixed.** `write_private` opens the temp with `create_new` and Unix mode `0o600`, re-applies `0o600` before the rename, and retries a numeric suffix instead of following an existing path. `SnapshotStore` chmods its directory to `0o700` and each snapshot to `0o600`. Tests: `write_envelope_creates_an_owner_only_file`, `write_envelope_never_writes_through_a_planted_symlink`, `snapshots_and_their_directory_are_owner_only` (`#[cfg(unix)]`, executed by the ubuntu CI job). |
| 2 | major | `swap_database` released the `conn` mutex while an empty in-memory placeholder was installed, so the scheduler and other commands could read a table-less database mid-restore and miss a prayer. | **Fixed.** The guard is taken once, the live connection is dropped, the restore and `init_db` run under that guard, and the reopened connection is installed before the guard is released. Other database users block instead of observing the placeholder. `reopen_database` was removed. Test: `swap_database_holds_the_connection_lock_while_restoring` asserts `try_lock` fails from inside the restore window. |
| 3 | minor | AC-10 has no test composing the Settings snapshot list with real state. | **Override, see below.** |
| 4 | minor | Shift+Tab from the dialog container escaped the modal, and Tab escaped entirely while the confirm was pending. | **Fixed.** The dialog now focuses its first control on open, and the trap handles the container as the origin and keeps focus when no control is focusable (pending). |
| 5 | minor | A retention-delete failure aborted snapshot creation, hence the migration or restore that requested it. | **Fixed.** `create_at` prunes best-effort; only a failed snapshot write aborts the caller. |
| 6 | nit | AC-3 promises distinct codes for truncated, edited-byte, and non-JSON input, but truncated and non-JSON both return `E_PARSE`. | **Override, see below.** |
| 7 | nit | `export_envelope_at` hand-built `Counts` instead of reusing `Counts::of`. | **Fixed.** Now `Counts::of(&data)`. |
| 8 | minor (round 2) | One undeletable snapshot silently disabled retention for every newer one, because `prune` stopped at the first failure and both callers swallow the error. | **Fixed.** `prune` skips an undeletable file (`NotFound` still counts as removed) and continues the sweep. |
| 9 | minor (round 2) | The focus-trap fix had no regression test. | **Fixed.** Three jsdom cases cover first-control focus, Shift+Tab wrapping, and Tab while pending; a pending-only effect moves focus to the dialog container so disabling both buttons cannot drop focus into the page. |

## Recorded overrides

### AC-10 — snapshot restore proven at the storage and UI layers, not in one packaged run

`restore_snapshot_returns_the_database_to_the_snapshotted_state` proves the storage
contract (restore returns the snapshotted rows and reopens at the current schema),
and the component test proves the Settings list calls `restoreSnapshot` for the
chosen file and reloads. There is no Playwright test that restores a snapshot from
the list: the spec only proves the fixture snapshots render, and the mock's fixture
entries carry no data, so they are not restorable. A packaged-UI snapshot restore is
therefore covered by neither an automated run nor the E2E mock.

Rationale for accepting the gap rather than writing it now: the missing link is the
E2E mock's ability to serve restorable fixture snapshot rows, not the feature. A
packaged Windows smoke of the same path is scheduled in RM-12, and the native smoke
script already performs export → wipe → restore against a real database. No product
risk is left unexercised, only the harness composition.

### AC-3 — truncated and non-JSON input both report `E_PARSE`

The three inputs are distinguished as the specification intends in spirit: a
malformed document cannot be parsed (`E_PARSE`), and a structurally valid document
whose payload no longer matches its checksum is refused (`E_CHECKSUM`). Splitting
`E_PARSE` into `E_PARSE` and `E_TRUNCATED` would add a code the UI would show with
the same sentence ("this file is not a Rafiq backup"), so the two cases stay merged.
The spec's AC-3 wording is the imprecise part, not the behaviour; the plan's AC-3
note already recorded the split at Phase 3.

## Gate evidence

| Command | Exit | Notes |
| --- | --- | --- |
| `pnpm check:ui` | 0 | Biome 186 files, `tsc --noEmit` |
| `pnpm test` | 0 | 44 files, 439 tests |
| `cargo test -p rafiq-core snapshot` | 0 | 15 passed |
| `cargo test -p rafiq --lib backup` | 0 | 8 passed |
| `pnpm check:rust` | 0 | rustfmt + clippy `-D warnings` |
| `pnpm verify` | 0 | full gate, 162 app + 253 core tests |

Unchanged from integrated verification: 61 Playwright tests pass; `integrated.md`
holds the AC table and the deviation log.

## Round 2 verdict

**PASS.** Both majors were re-verified against the code, not the commit message:
`write_private` cannot follow a planted path (`create_new` + suffixed retry) and
writes `0o600`, `create_at` chmods the snapshot directory `0o700` before
`VACUUM INTO` creates the file and `0o600` after, and `swap_database` holds the
`conn` guard from before the placeholder swap until after the reopened connection is
installed. The reviewer confirmed no lock-order cycle (`BACKUP_LOCK → conn` in one
direction only), no command path that opens `rafiq.db` outside `state.conn`, and no
Windows behaviour drift. The three remaining minors it raised (silent retention
stall, missing focus-trap tests, wrong AC-10 citation here) are fixed in fix round 2
— see rows 8-9 and the corrected override above. The reviewer accepted both recorded
overrides on substance.
