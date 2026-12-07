# Move Quran and city data into content packs with signed manifests and rollback — Implementation Plan

> **Branch:** `refactor/20261207-content-packs`
> **Base:** `main` @ `f2607f1166577146579c349f5a6cbb67f42eb875`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Manifest, Signature Verification & Packing CLI

- **Goal:** Define the `.rafiqpack` manifest/archive schema, implement pure-Rust minisign + SHA-256 + archive-hardening + domain-invariant verification in `crates/rafiq-core/src/packs/`, and ship the repository packing/signing CLI with tests.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-4, NFR-1, NFR-2, NFR-3, AC-1, AC-3
- **Touches:** `crates/rafiq-core/Cargo.toml`, `Cargo.lock`, `crates/rafiq-core/src/lib.rs`, `crates/rafiq-core/src/packs/**`, `scripts/pack-content.mjs`, `scripts/pack-content.test.mjs`, `package.json`
- **Verification:** `pnpm verify && pnpm audit:ci`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `47dc524`
- **Evidence:** `conductor/tracks/20261207-content-packs/verification/phase-1.md`

- [x] **P1.T1: Add pure-Rust `minisign-verify` and `zip` dependencies to `rafiq-core`** — covers: FR-4, NFR-1, NFR-2
  - [x] **P1.T1.1: Add `minisign-verify` and `zip` (minimal features, no network/OS glue) to `crates/rafiq-core/Cargo.toml` and verify `pnpm audit:ci` stays at zero high/critical advisories**
- [x] **P1.T2: Implement manifest schema, semver ordering, and hardened `.rafiqpack` archive reader** — covers: FR-1, FR-4, NFR-3
  - [x] **P1.T2.1: Define `PackId` (`quran` | `cities`), `PackManifest` (`format_version: 1`, semver `version`, `created_at`, `payload_file`, `payload_sha256`, `payload_bytes`, `min_app_version`, `license`), and typed `PackError`**
  - [x] **P1.T2.2: Implement zip extraction with zip-slip path rejection, symlink/unexpected-entry rejection, and 32 MB uncompressed size cap**
- [x] **P1.T3: Implement minisign signature, SHA-256 digest, and Quran/City domain validators** — covers: FR-4, NFR-3, AC-3
  - [x] **P1.T3.1: Verify `manifest.json.minisig` against an injected/embedded minisign public key and verify `payload_sha256` and `payload_bytes`**
  - [x] **P1.T3.2: Validate Quran payload (114 surahs, 6,236 ayahs, valid Mushaf IDs/order) and Cities payload (non-empty, unique IDs, finite coordinates in range, non-empty required fields)**
  - [x] **P1.T3.3: Write unit tests covering valid packs, invalid signatures, wrong key, tampered payloads, zip-slip, oversized archives, and malformed domain payloads**
- [x] **P1.T4: Build repository content-pack builder & signer script** — covers: FR-2, AC-1
  - [x] **P1.T4.1: Add `scripts/pack-content.mjs` (builds `.rafiqpack` with `manifest.json`, SHA-256, and minisign signature from external key env/path) and `scripts/pack-content.test.mjs`**

## Phase 2: Local Pack Manager, Atomic Install, Rollback & Startup Recovery

- **Goal:** Implement stateful pack lifecycle management in `crates/rafiq-core/src/packs/` with atomic staged installation, anti-downgrade enforcement, 1-step rollback, reset-to-bundled, and automatic startup corruption recovery.
- **Depends on:** Phase 1
- **Covers:** FR-5, FR-6, FR-8, FR-9, NFR-2, NFR-3, AC-4, AC-5, AC-6, AC-7
- **Touches:** `crates/rafiq-core/src/packs/**`
- **Verification:** `pnpm verify`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `1137a97`
- **Evidence:** `conductor/tracks/20261207-content-packs/verification/phase-2.md`

- [x] **P2.T1: Implement on-disk pack store layout and `state.json` persistence** — covers: FR-6, NFR-2
  - [x] **P2.T1.1: Define `<app_data_dir>/content-packs/<pack_id>/` layout (`active.rafiqpack`, `previous.rafiqpack`, `state.json`) and process-wide mutex serialization**
- [x] **P2.T2: Implement `inspect_pack` and atomic `install_pack` with anti-downgrade policy** — covers: FR-5, FR-6, AC-4, AC-5
  - [x] **P2.T2.1: Reject imports with `version <= active_version` using a typed downgrade error**
  - [x] **P2.T2.2: Stage and verify imported archive into a temp path, rotate current active to previous, and atomically swap active + `state.json` (leaving active untouched on any failure)**
- [x] **P2.T3: Implement `rollback_pack` and `reset_to_bundled`** — covers: FR-8, AC-6
  - [x] **P2.T3.1: Verify previous pack before activating on rollback; reject cleanly if no previous version exists**
  - [x] **P2.T3.2: Clear installed active/previous overrides on reset and re-verify bundled baseline**
- [x] **P2.T4: Implement startup loader with automatic corruption recovery** — covers: FR-9, AC-7
  - [x] **P2.T4.1: Verify active → previous → bundled on initialization; auto-fallback on corruption/tampering and record structured recovery notice**
  - [x] **P2.T4.2: Write unit tests for atomic install, downgrade rejection, rollback, reset, and startup corruption fallback**

## Phase 3: Live-Reload Stores & Bundled Signed Baseline Packs

- **Goal:** Replace `include_str!` / `OnceLock` in `quran` and `city` modules with live-reloadable `RwLock<Arc<...>>` stores, commit the dedicated content-pack public key + signed baseline `.rafiqpack` resources, and configure Tauri resource bundling.
- **Depends on:** Phase 2
- **Covers:** FR-3, FR-7, NFR-5, AC-2, AC-5
- **Touches:** `crates/rafiq-core/src/quran/**`, `crates/rafiq-core/src/city/**`, `crates/rafiq-core/src/packs/**`, `src-tauri/assets/packs/**`, `src-tauri/tauri.conf.json`, `src/lib/tauri-config.test.ts`
- **Verification:** `pnpm verify`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `a0aa2bb`
- **Evidence:** `conductor/tracks/20261207-content-packs/verification/phase-3.md`

- [x] **P3.T1: Generate and commit the dedicated content-pack minisign public key and signed baseline `.rafiqpack` files** — covers: FR-2, FR-3, AC-1, AC-2
  - [x] **P3.T1.1: Commit the public key constant in `crates/rafiq-core/src/packs/` (private key stays strictly outside git)**
  - [x] **P3.T1.2: Generate signed baseline `quran.rafiqpack` and `cities.rafiqpack` (`version: "1.0.0"`) under `src-tauri/assets/packs/`**
- [x] **P3.T2: Refactor `quran` and `city` stores from `include_str!` + `OnceLock` to `RwLock<Arc<...>>`** — covers: FR-3, FR-7, NFR-5, AC-2, AC-5
  - [x] **P3.T2.1: Remove `include_str!` for `quran.json` and `cities.json`; initialize stores from the pack manager (with workspace-asset/test initialization helper for `rafiq-core` tests)**
  - [x] **P3.T2.2: Wire `install_pack`, `rollback_pack`, and `reset_to_bundled` to reload the live `quran` / `city` store immediately and prove live reload in unit tests**
- [x] **P3.T3: Configure Tauri `bundle.resources` for baseline packs** — covers: FR-3, AC-2
  - [x] **P3.T3.1: Add `assets/packs/*.rafiqpack` to `bundle.resources` in `src-tauri/tauri.conf.json` and update `src/lib/tauri-config.test.ts`**

## Phase 4: Tauri IPC Commands, App Startup Wiring & MockRuntime Tests

- **Goal:** Initialize the pack manager at Tauri startup from bundled resources + app data dir, expose the 5 content-pack IPC commands, and cover them with MockRuntime IPC tests.
- **Depends on:** Phase 3
- **Covers:** FR-10, NFR-5, AC-2, AC-5, AC-6, AC-7
- **Touches:** `src-tauri/src/lib.rs`, `src-tauri/src/commands.rs`, `src-tauri/src/commands/packs.rs`, `src-tauri/tests/**`
- **Verification:** `pnpm verify`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `8ba1cd6`
- **Evidence:** `conductor/tracks/20261207-content-packs/verification/phase-4.md`

- [x] **P4.T1: Initialize content packs during Tauri app setup** — covers: FR-3, FR-9, NFR-5
  - [x] **P4.T1.1: Resolve bundled packs directory via Tauri resource resolver (with dev fallback to `src-tauri/assets/packs/`) and initialize `PackManager` in managed state**
- [x] **P4.T2: Add `src-tauri/src/commands/packs.rs` and register 5 IPC commands** — covers: FR-10
  - [x] **P4.T2.1: Implement `list_content_packs`, `inspect_content_pack`, `install_content_pack`, `rollback_content_pack`, and `reset_content_pack` (growing the contract from 51 to 56 commands)**
  - [x] **P4.T2.2: Register commands in `src-tauri/src/commands.rs` and verify live reload reaches existing `quran` and `location` commands**
- [x] **P4.T3: Add MockRuntime IPC tests for pack commands and startup recovery** — covers: AC-5, AC-6, AC-7
  - [x] **P4.T3.1: Test list, inspect, install (valid + downgrade rejection), rollback, reset, and startup corruption fallback over Tauri MockRuntime**

## Phase 5: Settings UI, i18n Parity, E2E & Accessibility Gate

- **Goal:** Add the **Content packs** section in Settings with native file picking, pre-install inspection/confirmation, rollback, reset, and recovery notice banner, plus EN/ID parity, Vitest tests, Playwright E2E, and zero-violation WCAG 2.2 A/AA coverage.
- **Depends on:** Phase 4
- **Covers:** FR-10, FR-11, NFR-4, NFR-6, AC-8
- **Touches:** `src/lib/packs.ts`, `src/lib/packs.test.ts`, `src/components/content-packs-section.tsx`, `src/components/content-packs-section.test.tsx`, `src/pages/settings.tsx`, `src/pages/settings.test.tsx`, `src/i18n/en.json`, `src/i18n/id.json`, `e2e/helpers/**`, `e2e/content-packs.spec.ts`, `e2e/a11y/settings.a11y.spec.ts`, `e2e/a11y/keyboard.spec.ts`
- **Verification:** `pnpm verify && pnpm e2e && pnpm test:a11y`
- **Status:** verified
- **Result:** verified
- **Checkpoint:** `6d85703`
- **Evidence:** `conductor/tracks/20261207-content-packs/verification/phase-5.md`

- [x] **P5.T1: Add typed frontend IPC wrappers and React Query invalidation helpers** — covers: FR-10
  - [x] **P5.T1.1: Create `src/lib/packs.ts` and `src/lib/packs.test.ts` wrapping the 5 pack commands and invalidating Quran/City queries after install, rollback, or reset**
- [x] **P5.T2: Build Settings Content packs section with accessible modals and EN/ID i18n** — covers: FR-10, FR-11, NFR-4
  - [x] **P5.T2.1: Add `src/components/content-packs-section.tsx` showing `quran` and `cities` status (active/bundled/previous versions, recovery notice), **Import pack** (native dialog → inspect summary → confirm), **Rollback**, and **Reset to bundled** (with Escape-to-close + focus return)**
  - [x] **P5.T2.2: Mount in `src/pages/settings.tsx`, add complete `en.json` and `id.json` keys, and cover with Vitest component tests**
- [x] **P5.T3: Add Playwright E2E and WCAG 2.2 A/AA axe + keyboard coverage** — covers: AC-8, NFR-4, NFR-6
  - [x] **P5.T3.1: Extend E2E mock Tauri layer with the 5 pack commands and add `e2e/content-packs.spec.ts` (import happy path, downgrade/invalid error, rollback, reset, recovery notice)**
  - [x] **P5.T3.2: Ensure Settings Content packs states pass `pnpm test:a11y` in both `en` and `id` at zero violations of any impact and add keyboard/Escape focus-return assertions**
