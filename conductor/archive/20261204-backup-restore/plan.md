# Backup & Restore — Implementation Plan

> **Branch:** `feat/20261204-backup-restore`
> **Base:** `main` @ `902b19baf2690d65b2f4b39c75304faba21d34e9`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.
>
> **Carried risk:** the Windows swap in P3.T3 is the only genuinely tricky step —
> the connection must be fully closed before `rafiq.db` is replaced. If
> `rusqlite` cannot release it cleanly, the fallback is copy-over-live inside an
> exclusive lock, recorded as a deviation.

## Phase 1: Backup envelope and export

- **Goal:** `storage::backup::export_envelope` produces a format-v1 document whose per-table counts and SHA-256 verify against the live database.
- **Depends on:** none
- **Covers:** FR-1, FR-2, NFR-3, NFR-4, AC-1
- **Touches:** `crates/rafiq-core/src/storage/backup.rs`, `crates/rafiq-core/src/storage/mod.rs`, `crates/rafiq-core/Cargo.toml`
- **Verification:** `cargo test -p rafiq-core backup && pnpm check:rust`
- **Status:** verified

**Result:** verified
**Checkpoint:** 08b1214
**Evidence:** conductor/tracks/20261204-backup-restore/verification/phase-1.md

- [x] **P1.T1: Envelope types** — covers: FR-2
  - [x] **P1.T1.1:** Add `sha2` to `rafiq-core`; define `Envelope`/`Counts` with `serde`, plus `format` and `format_version` constants.
  - [x] **P1.T1.2:** Compute `payload_sha256` over the serialized `data` value; `serde_json` map ordering keeps it deterministic.
- [x] **P1.T2: Table export** — covers: FR-1
  - [x] **P1.T2.1:** Read all seven tables in one read transaction into typed row vectors.
  - [x] **P1.T2.2:** Populate `counts`, `app_version`, `schema_version`, `exported_at`.
- [x] **P1.T3: Export tests** — covers: AC-1, NFR-3, NFR-4
  - [x] **P1.T3.1:** Envelope counts equal `SELECT COUNT(*)` per table; an empty database yields a valid zero-row backup.
  - [x] **P1.T3.2:** Two exports of the same database are byte-identical.
  - [x] **P1.T3.3:** One flipped byte in `data` fails the checksum.

## Phase 2: Snapshots and the migration hook

- **Goal:** Every schema-changing migration leaves a restorable snapshot, retention holds at five, and listing returns only integrity-checked files.
- **Depends on:** Phase 1
- **Covers:** FR-6, NFR-2, NFR-4, AC-6, AC-7
- **Touches:** `crates/rafiq-core/src/storage/snapshot.rs`, `crates/rafiq-core/src/storage/db.rs`, `crates/rafiq-core/src/storage/mod.rs`
- **Verification:** `cargo test -p rafiq-core snapshot && cargo test -p rafiq-core db && pnpm check:rust`
- **Status:** verified

**Result:** verified
**Checkpoint:** a9914b1
**Evidence:** conductor/tracks/20261204-backup-restore/verification/phase-2.md

- [x] **P2.T1: Snapshot store** — covers: FR-6
  - [x] **P2.T1.1:** Resolve the snapshot directory under app data; filename `rafiq-<timestamp>-<reason>.db`.
  - [x] **P2.T1.2:** Create with `VACUUM INTO` so the copy is consistent with an open WAL.
- [x] **P2.T2: Retention** — covers: AC-6
  - [x] **P2.T2.1:** Prune to the newest five by timestamp; never delete the snapshot currently being restored.
- [x] **P2.T3: Migration hook** — covers: AC-7
  - [x] **P2.T3.1:** In `run_migrations`, snapshot when `current < SCHEMA_VERSION` before applying, reason `pre-migration v{from}-to-v{to}`.
  - [x] **P2.T3.2:** Test seeds a v2 database, migrates, asserts the snapshot exists and opens at v2.
- [x] **P2.T4: Integrity gate** — covers: NFR-4
  - [x] **P2.T4.1:** `PRAGMA integrity_check` before a snapshot is listed or offered for restore; corrupt files are excluded.

## Phase 3: Restore pipeline

- **Goal:** A backup restores completely or not at all; every failure path leaves the live DB and snapshot set unchanged.
- **Depends on:** Phase 1, Phase 2
- **Covers:** FR-4, FR-5, FR-10, NFR-2, AC-2, AC-3, AC-4, AC-5
- **Touches:** `crates/rafiq-core/src/storage/restore.rs`, `crates/rafiq-core/src/storage/backup.rs`, `crates/rafiq-core/src/storage/db.rs`, `crates/rafiq-core/src/storage/mod.rs`
- **Verification:** `cargo test -p rafiq-core restore && pnpm check:rust`
- **Status:** verified

**Result:** verified
**Checkpoint:** 247063b
**Evidence:** conductor/tracks/20261204-backup-restore/verification/phase-3.md

- [x] **P3.T1: Parse and validate** - covers: FR-5, FR-10
  - [x] **P3.T1.1:** Typed `BackupError` with stable codes: `E_PARSE`, `E_CHECKSUM`, `E_FORMAT_TOO_NEW`, `E_SCHEMA_TOO_NEW`, `E_COUNT_MISMATCH`, `E_INTEGRITY`, `E_TOO_LARGE`, `E_BUSY`.
  - [x] **P3.T1.2:** Reject files over 64 MiB; verify format, checksum, counts, and `schema_version <= SCHEMA_VERSION`.
- [x] **P3.T2: Staging database** - covers: FR-4
  - [x] **P3.T2.1:** Create a temp DB, migrate to current, insert all rows in one transaction with foreign keys enforced.
  - [x] **P3.T2.2:** Verify counts and `PRAGMA integrity_check` on staging before any swap.
- [x] **P3.T3: Atomic swap** - covers: NFR-2, AC-5
  - [x] **P3.T3.1:** Take the pre-restore snapshot, close the connection, rename staging over `rafiq.db`, reopen.
  - [x] **P3.T3.2:** Injected mid-insert failure leaves the original DB and snapshot count untouched.
- [x] **P3.T4: Snapshot restore** - covers: FR-7
  - [x] **P3.T4.1:** Reuse the swap path for a snapshot file, with its own pre-restore snapshot.
- [x] **P3.T5: Round trip** - covers: AC-2, AC-4
  - [x] **P3.T5.1:** Export → clear tables → restore → compare every row of every table.
  - [x] **P3.T5.2:** A v2 backup restores with all rows preserved.

## Phase 4: Tauri commands and IPC contract

- **Goal:** Five commands and one event are exposed, serialized behind a backup mutex, and the dialog plugin is registered in Rust, JS, and capabilities.
- **Depends on:** Phase 3
- **Covers:** FR-1, FR-3, FR-7, FR-9, NFR-5, AC-10
- **Touches:** `src-tauri/src/commands/backup.rs`, `src-tauri/src/commands.rs`, `src-tauri/src/lib.rs`, `src-tauri/Cargo.toml`, `src-tauri/capabilities/`, `package.json`, `src/lib/ipc.ts`
- **Verification:** `pnpm check:ui && pnpm check:rust && cargo test --workspace && pnpm test`
- **Status:** verified

**Result:** verified
**Checkpoint:** 594c952
**Evidence:** conductor/tracks/20261204-backup-restore/verification/phase-4.md

- [x] **P4.T1: Dialog plugin** - covers: FR-1
  - [x] **P4.T1.1:** Add `tauri-plugin-dialog` (Rust + JS), register in `lib.rs`, add the capability entry.
- [x] **P4.T2: Commands** - covers: FR-1, FR-3, FR-7
  - [x] **P4.T2.1:** `export_backup`, `inspect_backup`, `restore_backup`, `list_snapshots`, `restore_snapshot`.
  - [x] **P4.T2.2:** Map `BackupError` to `{ code, message }` IPC payloads.
- [x] **P4.T3: Serialization and refresh** - covers: NFR-5, FR-9
  - [x] **P4.T3.1:** A `Mutex` guards export/restore/snapshot mutations; contention returns `E_BUSY` after the configured wait.
  - [x] **P4.T3.2:** Emit `backup:restored` after a successful swap.
- [x] **P4.T4: Contract bookkeeping** - covers: FR-1
  - [x] **P4.T4.1:** `ipc.ts` typed wrappers.
  - [x] **P4.T4.2:** Update every command-count assertion and the "46 commands" references to 51.

## Phase 5: Settings UI and localization

- **Goal:** The Data & Backup section exports, shows a restore summary, confirms, restores, and lists snapshots — with `en`/`id` key parity intact.
- **Depends on:** Phase 4
- **Covers:** FR-1, FR-3, FR-7, FR-8, FR-9, NFR-6, AC-8, AC-9, AC-10
- **Touches:** `src/pages/settings.tsx`, `src/components/backup/`, `src/i18n/locales/en.json`, `src/i18n/locales/id.json`, `src/test/`
- **Verification:** `pnpm check:ui && pnpm test`
- **Status:** verified

**Result:** verified
**Checkpoint:** 8e17012
**Evidence:** conductor/tracks/20261204-backup-restore/verification/phase-5.md

- [x] **P5.T1: Section component** — covers: FR-8
  - [x] **P5.T1.1:** Extract `DataBackupSection` into its own component so `settings.tsx` does not keep growing.
  - [x] **P5.T1.2:** Privacy note stating backups contain private worship data.
- [x] **P5.T2: Export flow** — covers: FR-1
  - [x] **P5.T2.1:** Save dialog with default `rafiq-backup-YYYYMMDD-HHmm.json`; success and failure states.
- [x] **P5.T3: Restore flow** — covers: FR-3, AC-8
  - [x] **P5.T3.1:** Open file → `inspect_backup` → summary dialog (date, versions, counts) → explicit confirm.
  - [x] **P5.T3.2:** Cancel leaves state untouched; success reloads the app.
- [x] **P5.T4: Snapshot list** — covers: FR-7, AC-10
  - [x] **P5.T4.1:** Timestamp, reason, and restore with its own confirm.
- [x] **P5.T5: Localization and tests** — covers: FR-8, AC-9, NFR-6
  - [x] **P5.T5.1:** Add matching keys to both locales; assert parity.
  - [x] **P5.T5.2:** Unit tests for each flow including cancel and error-code rendering.

## Phase 6: End-to-end and documentation

- **Goal:** The real database round-trips through export and restore in native smoke, the Playwright spec passes, and the tech-stack doc matches reality.
- **Depends on:** Phase 5
- **Covers:** AC-1, AC-2, AC-3, AC-4, AC-7, NFR-1
- **Touches:** `e2e/backup-restore.spec.ts`, `e2e/support/`, `scripts/native-smoke.mjs`, `scripts/schema-compat.mjs`, `conductor/tech-stack.md`
- **Verification:** `pnpm verify`
- **Status:** verified

**Result:** verified
**Checkpoint:** 57d7488
**Evidence:** conductor/tracks/20261204-backup-restore/verification/phase-6.md

- [x] **P6.T1: Mock extension** - covers: FR-1
  - [x] **P6.T1.1:** Add the five commands and the event to the IPC mock.
- [x] **P6.T2: E2E** - covers: AC-2, AC-3
  - [x] **P6.T2.1:** Export → restore → data intact.
  - [x] **P6.T2.2:** A corrupt file surfaces its code; cancel changes nothing.
- [x] **P6.T3: Native smoke** - covers: AC-1, AC-4
  - [x] **P6.T3.1:** Seed → export → wipe → restore → assert row counts with `node --experimental-sqlite`.
  - [x] **P6.T3.2:** Extend schema-compat to assert the pre-migration snapshot appears.
- [x] **P6.T4: Docs** - covers: NFR-1
  - [x] **P6.T4.1:** `tech-stack.md`: 51 commands, backup format v1, snapshot retention 5, plaintext decision.
- [x] **P6.T5: Export budget** - covers: NFR-3
  - [x] **P6.T5.1:** Measure a 10,000-row `prayer_log` export and assert it completes in under one second.
