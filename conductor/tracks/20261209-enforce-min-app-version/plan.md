# Enforce min_app_version in verify_contents for quran/cities packs — Implementation Plan

> **Branch:** `chore/20261209-enforce-min-app-version`
> **Base:** `main` @ `4a23b34235df6fe6e7c44fe16806feb4c7e578e8`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Shared min_app_version gate

- **Goal:** Uniform `min_app_version` enforcement for quran, cities, and daily-hijri packs, proven by fixture tests
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-4, NFR-1, NFR-2, NFR-3, AC-1, AC-2, AC-3, AC-4, AC-5, AC-6
- **Touches:** `crates/rafiq-core/src/packs/verify.rs`
- **Verification:** `cargo test -p rafiq-core`
- **Status:** pending

- [ ] **P1.T1: Hoist shared min_app_version gate in verify_contents** — covers: FR-1, FR-3, NFR-2, NFR-3
  - [ ] **P1.T1.1:** Move the version comparison above the `manifest.pack_id` match; build the message from `PackId` Display so daily-hijri wording is byte-identical; remove the daily-only block
  - [ ] **P1.T1.2:** Confirm equal/lower versions still fall through to payload validation (`Ordering::Greater` only rejects)
- [ ] **P1.T2: Quran/cities min-version fixture tests** — covers: FR-1, FR-2, FR-4, AC-1, AC-2, AC-3, AC-4, AC-5
  - [ ] **P1.T2.1:** Add signed quran and cities fixtures (above/equal/below current) using the existing throwaway-key pattern
  - [ ] **P1.T2.2:** Assert high fixtures return `PackError::Domain` naming the pack with "requires app version"; equal/low verify; daily-hijri and baseline tests stay green
