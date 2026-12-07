# Phase 1 Verification — Manifest, Signature Verification & Packing CLI

- **Track:** 20261207-content-packs — Move Quran and city data into content packs with signed manifests and rollback
- **Phase:** 1 — Manifest, Signature Verification & Packing CLI
- **Date:** 2026-12-07
- **Branch:** `refactor/20261207-content-packs`
- **Base commit:** `cbc1283369c56691a19016a607ea5fc1b911994b`
- **Head commit at verification:** `1e118b79c77b6235d01f04a88090ea82f9151529` (`1e118b7`, after P1.T1–P1.T4; the evidence commit follows)
- **Result:** verified

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Change | `cargo fmt --all` | 0 | Formatted the new `packs/*.rs` files; no files outside the phase Touches changed. |
| Rust | `cargo fmt --all --check && cargo clippy --workspace --all-targets --all-features -- -D warnings` | 0 | Format clean; clippy clean across workspace, all targets and all features. |
| Rust | `cargo test -p rafiq-core --lib packs::` | 0 | 18/18 pack tests passed after adding the oversized-entry guard test. |
| JS | `pnpm test:packs` | 0 | 6/6 Node packing-CLI tests passed (key format, deterministic zip, signature layout, signed manifest, fixture invariants, invalid inputs). |
| Full | `pnpm verify && pnpm audit:ci` | 0 | Final run: version check, biome + tsc, Vitest 52 files/557 tests, `test:packs` 6/6, audit tests 29/29, diff coverage 21/21, native smoke 79/79, schema compat 13/13, `check:rust` 0, `cargo test --workspace` (rafiq 186, storage 6, rafiq-core 278, doc tests 0), then Cargo + pnpm audit gates: 0 high/critical/unknown advisories. |
| Previous attempt | `pnpm verify && pnpm audit:ci` (first run) | 1 | All JS/TS gates passed; `cargo fmt --all --check` failed on the newly added `packs/*.rs` files. Fixed by `cargo fmt --all`. |
| Previous attempt | `pnpm verify && pnpm audit:ci` (second run) | 1 | All tests and formatting passed; clippy `-D warnings` found test-only imports and needless borrows. Fixed by `#[cfg(test)]`-gating imports and removing borrows; clippy confirmed clean. |

## Acceptance criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Packing script builds valid signed `.rafiqpack` archives for `quran` and `cities` with `manifest.json` (`format_version: 1`, semver, SHA-256, byte count, license) and `manifest.json.minisig`; fails cleanly if the signing key is missing. | `scripts/pack-content.mjs` (`readSigningKey` requires `--key` / `RAFIQ_PACK_SIGNING_KEY`, `buildPack` emits manifest + signature + payload); `scripts/pack-content.test.mjs` 6/6 (`buildPack writes a signed, checksummed manifest`, unknown pack id rejected); committed fixtures `quran.rafiqpack` (19,200 B) and `cities.rafiqpack` (979 B); Rust tests verify both fixtures with the embedded public key. | Pass |
| AC-3 | Unit tests prove pack verification rejects invalid minisign signatures, wrong public keys, modified payloads (SHA-256 mismatch), zip-slip paths, oversized entries, and invalid domain payloads (missing surah/ayah, out-of-range city coordinates). | `packs::verify::tests::{verifies_script_signed_quran_fixture, verifies_script_signed_cities_fixture, rejects_wrong_key_and_invalid_signature, rejects_tampered_manifest_and_payload, rejects_payload_name_mismatch}`; `packs::archive::tests::{rejects_zip_slip_and_unexpected_entries, rejects_duplicate_and_missing_entries, rejects_unsupported_compression, rejects_oversized_entries_before_reading}`; `packs::validate::tests::{quran_validation_enforces_counts_and_order, cities_validation_rejects_empty_duplicate_and_bad_coordinates}`; 18/18 pack tests and 278/278 core tests pass. | Pass |
| FR-1 | Versioned manifest schema + `.minisig` + payload inside zip. | `packs/manifest.rs` (`PackId`, `PackManifest`, `format_version = 1`, strict semver, `compare_versions`, typed `PackError`); tests cover round-trip, version ordering and unknown pack / unsafe payload name rejection. | Pass |
| FR-2 | Repository CLI builds and signs packs with an external key. | `scripts/pack-content.mjs` uses only `node:crypto`, `node:zlib`, `node:fs`; key supplied by `--key` file or `RAFIQ_PACK_SIGNING_KEY`; `--gen-key` for keypairs; no private key committed. | Pass |
| FR-4 | Verification before load uses embedded minisign key, SHA-256, archive hardening and domain invariants. | `packs/verify.rs` (`PackVerifier::embedded()` with `include_str!("fixtures/dev.pub")`, minisign legacy `Ed` verification, digest + byte count check, domain dispatch) and `packs/{archive,validate}.rs`; cross-compatibility proven by Rust verification of Node-signed fixtures. | Pass |
| NFR-1 | No new network calls; zero high/critical advisories. | `pnpm audit:ci`: Cargo 0 and pnpm 0 vulnerabilities, both gates PASS; only pure-Rust `minisign-verify` and `zip` (deflate-only) added; CLI uses Node built-ins. | Pass |
| NFR-2 | Tauri-free core. | `rafiq-core` depends on `minisign-verify`, `zip`, `sha2`, `serde`, `serde_json`, `chrono` only; no `tauri` / `tauri-plugin-*` dependency; `packs` wired through `crates/rafiq-core/src/lib.rs`. | Pass |
| NFR-3 | Reject zip-slip, symlinks, unexpected entries, malformed manifests, tampered signatures, hash mismatch, payloads >32 MB; never commit private keys. | Allowlist + path/mode/encryption/compression checks and `MAX_UNCOMPRESSED_BYTES = 32 * 1024 * 1024` in `packs/archive.rs`; signature/checksum errors in `packs/error.rs` and `packs/verify.rs`; only `dev.pub`, `other.pub` and signed packs committed under `packs/fixtures/` (temporary private key removed). | Pass |

## Evidence paths

- `crates/rafiq-core/Cargo.toml`, `Cargo.lock` — pure-Rust dependencies.
- `crates/rafiq-core/src/lib.rs` — `pub mod packs;`.
- `crates/rafiq-core/src/packs/{mod.rs,error.rs,manifest.rs,archive.rs,verify.rs,validate.rs}` — schema, verification and tests.
- `crates/rafiq-core/src/packs/fixtures/{dev.pub,other.pub,quran.rafiqpack,cities.rafiqpack}` — Node-signed fixtures verified by Rust; no secret key committed.
- `scripts/pack-content.mjs`, `scripts/pack-content.test.mjs`, `package.json` (`test:packs` chained into `verify`).
- Task commits: `0402b00` (deps), `d1f749a` (core verification), `1e118b7` (CLI + fixtures).

## Deviations

- None. Phase 1 touched only the files listed in the brief's Touches section plus this evidence file.

## Notes

- Existing `include_str!` embeds in `quran/mod.rs` and `city/mod.rs` were deliberately left untouched; removal is Phase 3.
- `quran.json` / `cities.json` domain validators reuse the existing public `Surah`, `Ayah`, `City` and `validate_coordinates`; no behavior change to existing Quran/City queries (all 278 core tests pass).
- The Node CLI produces standard legacy minisign (`Ed`) signatures; Rust `minisign-verify 0.3.0` verifies them with legacy mode enabled. The two fixture packs are the cross-compatibility proof.
- The failed verification runs were quality-gate fixes (formatting, clippy), not functional failures; the final required command passed with exit code 0.


## Primary verification

- **Command:** `pnpm verify && pnpm audit:ci`
- **Exit code:** `0`
- **Result:** verified (version check, biome, tsc, 557 Vitest tests, 6 `test:packs` tests, 29 audit tests, 21 diff-coverage tests, 79 native-smoke tests, 13 schema-compat tests, rustfmt, clippy `-D warnings`, 278 `rafiq-core` tests + 186 `rafiq` tests + 6 integration tests, 0 Cargo and 0 pnpm advisories).
- **Checkpoint:** `47dc524`
