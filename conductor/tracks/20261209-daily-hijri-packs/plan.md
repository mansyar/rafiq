# Implementation Plan: Move daily and hijri-events data into a combined signed content pack

**Track:** `20261209-daily-hijri-packs`
**Spec:** [spec.md](./spec.md)
**Type:** refactor · **Priority:** medium · **Branch:** `refactor/20261209-daily-hijri-packs`

## Phase 1: Daily/Hijri Packs Migration

- [ ] 1.1 Build the combined pack
  - Add `PackId::DailyHijri` to `crates/rafiq-core/src/packs/manifest.rs` (payload `daily-hijri.json`, display `daily-hijri`), mirroring `Quran`/`Cities`.
  - Aggregate the four source JSONs (`src-tauri/assets/daily/hadiths.json`, `ayahs.json`; `src-tauri/assets/hijri-events/events.json`, `content.json`) into the single payload document and build+sign `src-tauri/assets/packs/daily-hijri.rafiqpack` via `scripts/pack-content.mjs`.
  - Register the baseline like quran/cities: `BASELINES` in `src-tauri/src/lib.rs` and the bundled-baseline path used by `src-tauri/src/commands/packs.rs`.
  - Verify: built pack passes `PackVerifier` against the embedded public key; `pnpm test:packs` green.

- [ ] 1.2 Wire pack-first loading with embedded fallback
  - Update `crates/rafiq-core/src/daily/mod.rs` and `crates/rafiq-core/src/hijri_events/mod.rs` loaders: try the verified installed `DailyHijri` pack payload first (mirroring how quran/cities payloads are accessed through the packs manager); fall back to the embedded `include_str!` statics on missing/invalid/unparseable pack. Public APIs and selection logic unchanged.
  - Refresh module doc comments describing the loader pattern.
  - Verify: `cargo test -p rafiq-core` green, including new tests — pack-present serves pack (fixture) content; pack-absent/corrupt serves embedded-identical data.

- [ ] 1.3 Verification and smoke
  - Run configured checks (`pnpm verify` subsets per `conductor/workflow.md`: `check:rust`, `cargo test --workspace`, `test:packs`).
  - Manual smoke in the dev app: Daily tab ayah/hadith with locale switch, Hijri Events list and special dates, observance-day override if feasible — compared against embedded-only behavior.
  - Verify: all checks green; smoke outcome recorded for `conductor-review`.

## Review Checkpoint

Run `conductor-review` after Phase 1 completes (single-phase track).
