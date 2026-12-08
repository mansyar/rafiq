# Move daily and hijri-events data into a combined signed content pack with embedded fallback — Implementation Plan

> **Branch:** `refactor/20261209-daily-hijri-packs`
> **Base:** `main` @ `79579efdbd1b716a651996c76add6687199cb719`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Combined pack and pack-first loaders

- **Goal:** Daily and hijri-events datasets are served pack-first from the new verified `DailyHijri` pack with embedded fallback, with public APIs and behavior unchanged.
- **Depends on:** Track `20261207-content-packs` (complete; merge `7c0fc2d` is an ancestor of the base)
- **Covers:** FR-1, FR-2, FR-3, FR-4, NFR-1, NFR-2, NFR-3, NFR-4, NFR-5, AC-1, AC-2, AC-3, AC-4, AC-5
- **Touches:** `crates/rafiq-core/src/packs/manifest.rs`, `crates/rafiq-core/src/daily/mod.rs`, `crates/rafiq-core/src/hijri_events/mod.rs`, `crates/rafiq-core/src/packs/**` (tests/fixtures only), `scripts/pack-content.mjs`, `scripts/pack-content.test.mjs`, `src-tauri/src/lib.rs`, `src-tauri/src/commands/packs.rs`, `src-tauri/tauri.conf.json`, `src-tauri/assets/packs/daily-hijri.rafiqpack`
- **Verification:** `pnpm test:packs && cargo test -p rafiq-core`; phase gate (workflow `verify_phase`): `pnpm check:versions && pnpm check:ui && pnpm test && pnpm test:audit && pnpm test:diff-coverage && pnpm test:native-smoke && pnpm test:schema-compat && pnpm check:rust && cargo test --workspace`; plus AC-4 manual smoke (Daily tab, hijri events, observance override, locale switch) recorded in `verification/phase-1.md`
- **Status:** verified

- [x] **P1.T1: Build the combined DailyHijri pack** — covers: FR-1, FR-2, NFR-1, NFR-3
  - [x] **P1.T1.1: Add `PackId::DailyHijri`** — payload `daily-hijri.json`, display `daily-hijri`, mirroring `Quran`/`Cities` in `manifest.rs`
  - [x] **P1.T1.2: Aggregate and sign the payload** — combine the four source JSONs (`src-tauri/assets/daily/hadiths.json`, `ayahs.json`; `src-tauri/assets/hijri-events/events.json`, `content.json`) into one aggregate payload; build+sign `src-tauri/assets/packs/daily-hijri.rafiqpack` via `scripts/pack-content.mjs`; license fields mirror `src-tauri/assets/ATTRIBUTION.md`
  - [x] **P1.T1.3: Register the baseline** — `BASELINES` in `src-tauri/src/lib.rs` and the bundled-baseline path in `src-tauri/src/commands/packs.rs` (plus `src-tauri/tauri.conf.json` resources if the pack list is declared there), mirroring quran/cities
- [x] **P1.T2: Pack-first loaders with embedded fallback** — covers: FR-3, FR-4, NFR-2, NFR-4, NFR-5
  - [x] **P1.T2.1: Rewire `daily::`** — verified pack payload first (mirroring quran/cities payload access), embedded `include_str!` fallback on missing/invalid/unparseable pack; public API unchanged
  - [x] **P1.T2.2: Rewire `hijri_events::`** — same pack-first/fallback resolution; event matching and override assembly unchanged
  - [x] **P1.T2.3: Guard the pack path** — empty or non-deserializing aggregate datasets fall back instead of panicking; refresh loader doc comments in both modules
- [x] **P1.T3: Pack-present and fallback tests** — covers: AC-1, AC-2, AC-5
  - [x] **P1.T3.1: Sentinel pack-present test** — fixture aggregate content is what loaders serve when a valid pack is present
  - [x] **P1.T3.2: Fallback-identical tests** — pack absent and pack corrupt both serve data identical to the embedded copies
  - [x] **P1.T3.3: Builder/verifier coverage** — built `daily-hijri.rafiqpack` accepted by `PackVerifier` with the embedded key (via `pnpm test:packs`); four source JSONs byte-identical to pre-change

**Result:** verified
**Checkpoint:** db20281
**Evidence:** conductor/tracks/20261209-daily-hijri-packs/verification/phase-1.md

## Phase R1: Review Fixes

- **Goal:** Resolve review findings F1, F2, F3 from `review.md` round 1.
- **Depends on:** Phase 1 (verified, checkpoint `db20281`)
- **Covers:** F1 (FR-4), F2 (FR-3), F3
- **Touches:** `crates/rafiq-core/src/packs/validate.rs`, `crates/rafiq-core/src/packs/verify.rs`, `crates/rafiq-core/src/hijri_events/mod.rs`, `crates/rafiq-core/src/daily/mod.rs` (only if F3 caching requires), `crates/rafiq-core/src/packs/**` (tests/fixtures only)
- **Verification:** `pnpm test:packs && cargo test -p rafiq-core`; phase gate (workflow `verify_phase`): `pnpm check:versions && pnpm check:ui && pnpm test && pnpm test:audit && pnpm test:diff-coverage && pnpm test:native-smoke && pnpm test:schema-compat && pnpm check:rust && cargo test --workspace`; evidence in `verification/phase-R1.md`
- **Status:** verified

- [x] **R1.T1: Strengthen `validate_daily_hijri_payload`** — covers: F1
  - [x] Count-independent invariants mirroring the embedded-asset tests: unique ids in hadiths/ayahs/events, `hijri_month` 1..=12, `hijri_day` 1..=30, non-empty trimmed hadith text fields, content `event_id`s covering event defs exactly once, ayah refs resolving via `crate::quran::global_ayah`; no hard-coded 40/365/8 counts
  - [x] Tests rejecting duplicate event id, out-of-range month/day, orphan content entry, unresolvable ayah ref
- [x] **R1.T2: Enforce `min_app_version` for DailyHijri** — covers: F2
  - [x] In the DailyHijri arm of `verify_contents`, reject when `manifest.min_app_version` exceeds `env!("CARGO_PKG_VERSION")` via the existing `compare_versions` helper (covers manager and direct-loader paths through `verify_pack`)
  - [x] Test: dev-key-signed fixture with higher `min_app_version` fails verification and falls back to embedded data
- [x] **R1.T3: Cache the baseline aggregate once** — covers: F3
  - [x] `load_initial_daily_hijri` backed by a single cached load (static `OnceLock`) so the four stores do not each re-read/re-verify/re-parse under their write locks

**Result:** verified
**Checkpoint:** d5abd8e
**Evidence:** conductor/tracks/20261209-daily-hijri-packs/verification/phase-R1.md
