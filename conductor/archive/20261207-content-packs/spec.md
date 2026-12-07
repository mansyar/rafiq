# Move Quran and city data into content packs with signed manifests and rollback — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Extract the bundled Quran dataset (`quran.json`, ~4.9 MB) and city dataset (`cities.json`, ~644 KB) out of Rust `include_str!` binary embeds into versioned, minisign-signed content packs shipped as Tauri application resources. Add a verified local pack engine in `rafiq-core` with atomic activation, live in-memory reload, 1-step rollback, reset-to-bundled, and startup corruption recovery, exposed through Tauri IPC commands and a **Content packs** section in Settings.

## Problem / Motivation

Today, `crates/rafiq-core/src/quran/mod.rs` and `crates/rafiq-core/src/city/mod.rs` embed ~5.5 MB of JSON directly into the compiled binary via `include_str!` and memoize it in immutable `OnceLock` statics. Updating a translation typo, city coordinate, or timezone requires a full application rebuild and release, bloats the Rust binary and incremental link times, and offers no structured integrity verification or rollback path for content updates.

## Goals & Success Metrics

- **Goal:** Remove `include_str!` embeds for `quran.json` and `cities.json` from the Rust binary while preserving 100% offline-first startup.
- **Metric:** Neither `quran.json` nor `cities.json` is referenced by `include_str!` / `include_bytes!`; bundled signed packs ship in Tauri resources and load cleanly on fresh install across Windows, macOS, and Linux.
- **Goal:** Guarantee cryptographic authenticity, integrity, and domain validity of every loaded pack (bundled or user-imported).
- **Metric:** 100% of pack loads and imports verify minisign signature (against the dedicated embedded public key), SHA-256 payload digest, anti-downgrade version policy, and domain schema invariants before activation.
- **Goal:** Support zero-restart live updates, safe rollback, and automatic corruption recovery.
- **Metric:** Installing, rolling back, or resetting a pack updates active Quran/City queries immediately without restarting; a corrupted active pack on disk falls back automatically to the previous valid pack or bundled baseline on startup.

## Scope

### In Scope

- Single-file `.rafiqpack` (`.zip`) archive format containing `manifest.json`, `manifest.json.minisig`, and the dataset payload (`quran.json` or `cities.json`).
- Separate pack types: `quran` and `cities`, independently versioned and managed.
- Dedicated minisign content-pack keypair: public key committed in Rust; private key kept outside git; repository packing & signing CLI script (`scripts/pack-content.mjs`) to build and sign packs.
- Bundled signed baseline packs shipped via Tauri `bundle.resources` (replacing `include_str!`).
- Core pack manager in `rafiq-core` (`crates/rafiq-core/src/packs/`):
  - Minisign signature verification + SHA-256 payload checksum verification + zip-slip/size-limit hardening.
  - Strict anti-downgrade policy on import (version must be strictly greater than currently active version for that pack ID).
  - Domain validation before activation (`quran`: 114 surahs, 6,236 ayahs, valid Mushaf IDs/order; `cities`: non-empty, unique IDs, finite coordinates in range, non-empty required fields).
  - Atomic staged installation under `<app_data_dir>/content-packs/<pack_id>/`, retaining **active** + **previous** installed version + **bundled baseline**.
  - Live in-memory reload (`RwLock<Arc<...>>`) for `quran` and `city` modules, preserving all existing domain function signatures where possible and returning identical data.
  - Startup verification with automatic fallback (active → previous → bundled) and structured recovery status notice.
- New Tauri IPC commands (`src-tauri/src/commands/packs.rs`) for listing pack statuses, inspecting an importable `.rafiqpack`, installing a pack, rolling back to previous, and resetting to bundled.
- Settings UI **Content packs** section (using existing native file picker dialog, inspect-before-confirm modal, rollback/reset confirmations, calm recovery notice banner, full `en`/`id` i18n parity, and WCAG 2.2 A/AA axe + keyboard coverage).

### Out of Scope

- Remote / network downloading of content packs (stays 100% offline-first; no new network calls).
- User-configurable custom trust keys in Settings.
- Moving `daily/` or `hijri-events/` assets into content packs.
- Including installed content packs inside `rafiq.backup` SQLite backup files (content packs remain independent on disk, like `recitation/`).
- SQLite schema changes (database stays at schema v4).

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Define a versioned content-pack manifest (`format_version: 1`, `pack_id` in `{"quran", "cities"}`, monotonic semver `version`, `created_at`, `payload_file`, `payload_sha256`, `payload_bytes`, `min_app_version`, `license`) packaged with `manifest.json.minisig` and the payload JSON inside a `.rafiqpack` (zip) archive. | must |
| FR-2 | Provide a repository CLI script to build and minisign-sign `.rafiqpack` archives (and produce the bundled baseline `quran` and `cities` packs) using a private key supplied via environment variable or file path outside git. | must |
| FR-3 | Ship signed baseline `quran` and `cities` content packs as Tauri bundled resources and remove `include_str!` embeds for `quran.json` and `cities.json` from `crates/rafiq-core`. | must |
| FR-4 | Verify every pack (both bundled baseline and user-imported) using the embedded dedicated content-pack minisign public key, SHA-256 payload digest, archive safety checks (no path traversal, bounded uncompressed size), and domain invariants (`quran`: 114 surahs / 6,236 ayahs in Mushaf order; `cities`: valid unique entries & coordinates) before loading or activating. | must |
| FR-5 | Reject importing a pack whose `version` is less than or equal to the currently active version for that `pack_id`, returning a clear typed error directing the user to Rollback or Reset instead. | must |
| FR-6 | Stage and activate imported packs atomically under `<app_data_dir>/content-packs/<pack_id>/`, retaining at most the active installed version and the immediately previous installed version alongside the read-only bundled baseline; a failed import leaves the active pack untouched. | must |
| FR-7 | Reload `quran` and `city` in-memory stores live (`RwLock<Arc<...>>`) upon install, rollback, or reset so all subsequent queries reflect the new pack immediately without restarting the app. | must |
| FR-8 | Support 1-step **Rollback** (switch active back to the previous installed version, when one exists) and **Reset to bundled** (clear installed active/previous overrides and reload the bundled baseline), each verified before activation. | must |
| FR-9 | On startup, if the active installed pack is missing, corrupted, tampered with, or fails signature/checksum/domain verification, automatically fall back to the previous valid installed pack (or bundled baseline if none is valid) and record a non-blocking recovery status surfaced in Settings. | must |
| FR-10 | Expose Tauri IPC commands (`list_content_packs`, `inspect_content_pack`, `install_content_pack`, `rollback_content_pack`, `reset_content_pack`) and add a **Content packs** section in Settings showing active/bundled/previous versions, any startup recovery notice, an **Import pack** flow with pre-install summary + confirmation, **Rollback**, and **Reset to bundled**. | must |
| FR-11 | Keep `en.json` and `id.json` in full i18n parity for all new Settings strings, errors, and confirmation dialogs. | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | **Offline-first & privacy:** Zero new network calls, zero telemetry, zero external runtime dependencies beyond pure-Rust signature/zip verification crates with zero high/critical advisories (`pnpm audit:ci` passes). |
| NFR-2 | **Tauri-free core:** All pack verification, staging, activation, rollback, recovery, and store reload logic lives in `crates/rafiq-core` without depending on `tauri` or `tauri-plugin-*`. |
| NFR-3 | **Security & hardening:** Reject zip-slip paths, symlinks, unexpected archive entries, malformed manifests, tampered signatures, payload hash mismatches, and oversized payloads (>32 MB uncompressed). Private signing keys are never committed or logged. |
| NFR-4 | **Accessibility:** The Settings Content packs section and its dialogs pass `pnpm test:a11y` in both `en` and `id` with zero violations of any impact, full keyboard traversal, and Escape-closes-with-focus-return. |
| NFR-5 | **Backward compatibility & performance:** Existing Quran, City, Prayer, Bookmark, Note, Progress, and Backup/Restore behavior is unchanged; SQLite remains schema v4; startup pack load + verification completes in <500 ms on desktop hardware. |
| NFR-6 | **Quality gates:** 80%+ changed-line coverage in Rust and TypeScript, all workspace tests, E2E suite, and 3-OS native smoke tests pass. |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Packing script builds valid signed `.rafiqpack` archives for `quran` and `cities` with `manifest.json` (`format_version: 1`, semver, SHA-256, byte count, license) and `manifest.json.minisig`, and fails cleanly if the signing key is missing. | FR-1, FR-2 |
| AC-2 | Neither `quran.json` nor `cities.json` is embedded via `include_str!` / `include_bytes!`; Tauri bundles both signed baseline packs as resources and the packaged app starts and serves Quran and City queries offline. | FR-3, NFR-5 |
| AC-3 | Unit tests prove pack verification rejects invalid minisign signatures, wrong public keys, modified payloads (SHA-256 mismatch), zip-slip paths, oversized entries, and invalid domain payloads (e.g., missing surah/ayah or out-of-range city coordinates). | FR-4, NFR-3 |
| AC-4 | Importing a validly signed pack with a version `<=` the currently active version is rejected with a typed downgrade error and leaves the active pack unchanged. | FR-5 |
| AC-5 | Importing a validly signed newer pack stages and activates it atomically, preserves the previous version for rollback, and immediately updates `quran` / `city` query results in-memory without an app restart. | FR-6, FR-7 |
| AC-6 | Executing **Rollback** restores the previous installed version live; executing **Reset to bundled** restores the bundled baseline live and clears installed overrides. | FR-7, FR-8 |
| AC-7 | Corrupting or tampering with the active installed pack on disk before startup causes Rafiq to automatically fall back to the previous valid pack (or bundled baseline) without crashing and report a recovery notice via `list_content_packs`. | FR-9 |
| AC-8 | Settings displays the **Content packs** section with active/bundled versions, recovery notice (when present), inspect-then-confirm import flow, rollback, and reset actions; E2E and Vitest cover happy path + error states, `locale.test.ts` passes EN/ID parity, and `pnpm test:a11y` passes with zero violations in both `en` and `id`. | FR-10, FR-11, NFR-4 |

## Edge Cases

- **Missing or corrupted bundled resource:** If the bundled resource itself is missing or fails verification (corrupted installation), surface a clear initialization error rather than panicking silently with an opaque message.
- **Interrupted/partial write during install:** Staging into a temporary directory and renaming atomically ensures a crash mid-install never corrupts the active pack or `state.json`.
- **Same-pack concurrent operations:** Serialize install/rollback/reset behind a process-wide pack mutex (matching the backup mutex pattern) so concurrent UI actions cannot race.
- **Backup/Restore independence:** Restoring a `rafiq.backup` SQLite file does not alter installed content packs; because Quran pack validation enforces the 114-surah / 6,236-ayah Mushaf structure, existing bookmarks, notes, and reading progress remain valid across Quran pack updates.
- **Invalid archive or wrong file extension:** Selecting a non-zip file, a `.rafiqpack` missing `manifest.json` or `.minisig`, or a pack with an unknown `pack_id` or `format_version > 1` fails cleanly during `inspect_content_pack` before any disk mutation.
- **Rollback when no previous installed pack exists:** Rollback button is disabled in UI and rejected by backend with a clear error.
- **Dev / test environments without Tauri resource dir:** `rafiq-core` supports explicit initialization from a resource path (and workspace tests can initialize from the repo's signed baseline packs or ephemeral test keypairs).

## Dependencies

- **Tracks:** `20261206-release-160`
- **External:** Dedicated minisign keypair for content packs (user holds private key outside git; public key committed to repo). Pure-Rust `minisign-verify` and `zip` crates added to `crates/rafiq-core/Cargo.toml`.

## Open Questions & Assumptions

- **Assumption:** The dedicated content-pack minisign keypair will be generated once during the baseline-packing phase (with the private key stored securely outside git, and only the public key + signed baseline packs committed).
- **Assumption:** Semantic versioning (`MAJOR.MINOR.PATCH`, e.g., `1.0.0` for initial bundled baselines) is used for monotonic pack version comparison.
- **Assumption:** Existing `src-tauri/assets/quran/quran.json` and `src-tauri/assets/cities.json` remain the source JSON inputs from which the baseline `.rafiqpack` archives are built.

## References

- `conductor/roadmap.md` (`RM-14`)
- `conductor/tech-stack.md`
- `ATTRIBUTION.md`
