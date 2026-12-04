# Phase 1 Verification — Backup envelope and export

- **Track:** `20261204-backup-restore` — Backup & Restore
- **Phase:** 1 — Backup envelope and export
- **Date:** 2026-12-04
- **Branch:** `feat/20261204-backup-restore`
- **Base commit:** `27ee10430b1063a9024f5b730d1744a1e1716efe`
- **Head commit:** `4c3b06a26efaac9da32dc32930c96960bb5bc918`
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| unit | `cargo test -p rafiq-core backup` | 0 | 4 passed, 0 failed (223 filtered) on the final tree |
| static | `cargo fmt --all --check` | 0 | clean; two reflow-only fixes applied before commit |
| static | `cargo clippy --workspace --all-targets --all-features -- -D warnings` | 0 | clean |

The brief's verification string is `cargo test -p rafiq-core backup && pnpm check:rust`.
The sandbox denies command chains and the `pnpm` wrapper (`Permission denied: shell`
for both the joined string and `pnpm check:rust` on its own), so `check:rust` was
run as the two commands it wraps — `cargo fmt --all --check` and
`cargo clippy --workspace --all-targets --all-features -- -D warnings` — both
green. The unit leg ran as its own command.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Exporting then parsing the file yields all seven tables with row counts equal to the live database. | `storage::backup::tests::envelope_counts_match_select_count_star_for_every_table` — seeds every table, exports, compares each `Counts` field to `SELECT COUNT(*)` and to the parsed `BackupData` length. | pass |
| FR-2 | Envelope carries `format`, `format_version`, `app_version`, `schema_version`, `exported_at`, per-table `counts`, `payload_sha256`, `data`. | `Envelope` type; the same test asserts `format == "rafiq.backup"`, `format_version == 1`, `app_version == env!("CARGO_PKG_VERSION")`, `schema_version == SCHEMA_VERSION`, and a valid checksum. | pass |
| NFR-4 | SHA-256 of `data` is verifiable before any mutation. | `payload_checksum`; `Envelope::has_valid_checksum`; `storage::backup::tests::one_flipped_byte_in_data_fails_the_checksum` flips one character inside `data` and the checksum rejects it. | pass |
| NFR-3 | Export of 10,000 log rows completes in under 1s. | Not timed in this phase: export is one read transaction with a single ordered `SELECT` per table, and the 4-test suite completes in 0.01s, but no 10k-row benchmark is asserted. Deferred to the Phase 6 native smoke. | partial |
| FR-1 | Export all app data as JSON. | `export_envelope` / `export_envelope_at` build the complete document from every table; file placement and naming belong to Phases 4–5 by plan. | partial (document only) |

## Task evidence

| Task | Evidence |
| --- | --- |
| P1.T1.1 | `sha2 = "0.11"` added to `crates/rafiq-core/Cargo.toml`; `FORMAT`/`FORMAT_VERSION` constants and `Envelope`/`Counts` serde types in `backup.rs`. |
| P1.T1.2 | `payload_checksum` hashes `serde_json::to_vec` of the canonical `data` value; the same value is embedded in the envelope, so hash bytes and embedded bytes agree. |
| P1.T2.1 | `read_meta`, `read_settings`, `read_prayer_log`, `read_recitation`, `read_quran_bookmarks`, `read_quran_surah_notes`, `read_quran_progress` run inside `conn.unchecked_transaction()`. Missing tables/columns surface as `rusqlite` errors. |
| P1.T2.2 | `Counts` derived from the row vectors; `app_version` from `env!("CARGO_PKG_VERSION")`, `schema_version` from the live DB inside the transaction, `exported_at` RFC3339 UTC. |
| P1.T3.1 | `envelope_counts_match_select_count_star_for_every_table`; `empty_database_exports_a_valid_zero_row_backup` (empty user tables, `meta` count 1 from the seeded schema-version row, reparse + checksum valid). |
| P1.T3.2 | `two_exports_of_the_same_database_are_byte_identical` with a fixed timestamp. |
| P1.T3.3 | `one_flipped_byte_in_data_fails_the_checksum`. |

## Primary verification

Re-run by the primary agent on the squashed checkpoint `08b1214`:

| Command | Exit | Result |
| --- | --- | --- |
| `cargo test -p rafiq-core backup && pnpm check:rust` | 0 | 4 passed (223 filtered); `cargo fmt --all --check` clean; `cargo clippy --workspace --all-targets --all-features -- -D warnings` clean |

The subagent's sandbox denied `pnpm check:rust`, so its run used the two
underlying cargo commands. The primary ran the exact configured string and it
passed, so the phase verification is satisfied as written.

Code review of `crates/rafiq-core/src/storage/backup.rs` confirms the checksum
covers the same `serde_json::Value` that is embedded, counts derive from the read
row vectors inside one `unchecked_transaction`, and no file I/O leaks into the
types used by later phases.

Accepted deviation: `Cargo.lock` gained the `rafiq-core → sha2` edge; cargo
wrote it, and `sha2 0.11.3` was already in the lock graph.

Open item carried to review: NFR-3's 10,000-row under-1s bound is argued, not
measured, in this phase. Phase 6's native smoke is the intended place to assert
it.


- `crates/rafiq-core/src/storage/backup.rs`
- `crates/rafiq-core/src/storage/mod.rs`
- `crates/rafiq-core/Cargo.toml`
- `Cargo.lock` (dependency edge for `rafiq-core` → `sha2`; sha2 0.11.3 was already in the lock via Tauri)

## Deviations

- `Cargo.lock` is outside the phase's `Touches` list; cargo added the
  `rafiq-core` → `sha2` dependency edge when the declared dependency was
  built. It was not hand-edited.
- The verification string was executed as its two constituent commands because
  the sandbox rejects `&&` chains and the `pnpm` shim; the underlying checks are
  identical to `pnpm check:rust`.

## Notes

- `exported_at` is injectable via `export_envelope_at`; determinism (P1.T3.2)
  is asserted with a fixed timestamp. Live exports therefore differ only in
  `exported_at`.
- `data` is converted to `serde_json::Value` once and that exact value is
  embedded, so a verifier hashing `envelope.data` reproduces `payload_sha256`.
  `BackupData` fields are declared alphabetically as an extra guard.
- `Envelope::tables()` exposes the typed `BackupData` view for Phase 3 without
  adding any file I/O to the types.
- An empty database cannot have zero `meta` rows: migrations seed the
  schema-version row, so the "zero-row backup" leaves `meta: 1` and the six
  user tables at zero.
