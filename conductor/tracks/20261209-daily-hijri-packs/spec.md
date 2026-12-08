# Spec: Move daily and hijri-events data into a combined signed content pack

## Overview

The 20261207-content-packs track moved the Quran text and city data out of the binary into signed `.rafiqpack` bundles, but explicitly deferred the remaining embedded JSON assets: daily ayahs/hadiths (`src-tauri/assets/daily/`) and hijri-events definitions/content (`src-tauri/assets/hijri-events/`), still loaded via `include_str!` in `crates/rafiq-core/src/daily/mod.rs` and `crates/rafiq-core/src/hijri_events/mod.rs` (~107 KB total).

This track completes that migration for the remaining datasets. The four source JSON files are packaged into one new combined signed pack (`DailyHijri`). At runtime the `daily::` and `hijri_events::` loaders become pack-first — a verified installed pack payload wins — with the existing embedded copies kept as fallback, so the Daily and Hijri Events features never break if the pack is missing or invalid. The refactor is behavior-preserving: no public API, selection-logic, command, or UI changes.

## Functional Requirements

- **FR-1 — New pack identity.** Add `PackId::DailyHijri` (serde `snake_case`: `daily_hijri`) to `crates/rafiq-core/src/packs/manifest.rs`, with payload file name `daily-hijri.json` and display name `daily-hijri`, following the existing `Quran`/`Cities` pattern. The manifest model (single `payload_file` + SHA-256 per pack) is unchanged.
- **FR-2 — Combined payload.** The pack payload is a single aggregate JSON document containing all four datasets (`hadiths`, `ayahs`, `events`, `content`), built and signed with the existing tooling (`scripts/pack-content.mjs`). The built `daily-hijri.rafiqpack` is bundled at `src-tauri/assets/packs/daily-hijri.rafiqpack` alongside `quran.rafiqpack` and `cities.rafiqpack`, and registered as a baseline exactly like the existing packs (`BASELINES` in `src-tauri/src/lib.rs`, baseline install/recovery path), so first-run extraction and missing-pack recovery cover it.
- **FR-3 — Pack-first loading with embedded fallback.** `daily::` and `hijri_events::` loaders resolve their data pack-first: when a verified `DailyHijri` pack payload is available it is parsed and used; when the pack is missing, fails verification, or its payload is unparseable, the loaders fall back to the current embedded `include_str!` copies. Public APIs (`all_hadiths()`, `all_ayahs()`, `load_hadiths()`, `load_ayahs()`, `all_event_defs()`, `all_event_content()`, daily content assembly, hijri event matching) keep their signatures and semantics.
- **FR-4 — Payload contract.** The existing serde shapes are the contract: `Hadith`, `AyahRef`, `HijriEventDef`, `EventContent`. The aggregate payload must deserialize into exactly these types; anything else triggers the embedded fallback (never a panic on the pack path).

## Non-Functional Requirements

- **NFR-1 Offline-first.** No network access; the pack ships in the installer as a bundled baseline resource.
- **NFR-2 No interface changes.** No new or changed Tauri commands, no frontend changes, no SQLite schema change (packs engine schema unchanged).
- **NFR-3 Backup compatibility.** Content packs remain excluded from backup/restore payloads (existing rule): after a restore, the daily/hijri pack is re-provisioned from the bundled baseline like quran/cities.
- **NFR-4 Accepted binary cost.** The ~107 KB embedded fallback copies stay in the binary by design (resilience over size). The source JSON files remain the single source of truth for both the pack build and the fallback.
- **NFR-5 No user-visible change.** Behavior, content, and rendering are identical before and after; therefore no `CHANGELOG.md` entry (internal refactor).

## Acceptance Criteria

- **AC-1** `cargo test -p rafiq-core` passes, including new tests proving: (a) with a valid pack payload present, loaders serve pack content (fixture aggregate, e.g. a sentinel entry); (b) with the pack absent or corrupt, loaders serve data identical to today's embedded content.
- **AC-2** `pnpm test:packs` passes; the built `daily-hijri.rafiqpack` verifies against the embedded public key via the existing `PackVerifier`.
- **AC-3** The configured check suite passes (`pnpm verify` or its relevant `check:rust` / `cargo test --workspace` / `test:packs` subsets per `conductor/workflow.md`).
- **AC-4** Manual smoke: Daily tab (ayah + hadith, locale switching) and Hijri Events / special dates render identically to the pre-change build, including the observance-day thematic override where feasible.
- **AC-5** The four source JSON files are byte-identical to today (migration only, no content edits), and pack manifest license/attribution fields mirror the existing assets (`src-tauri/assets/ATTRIBUTION.md`).

## Dependencies & Constraints

- Depends on `20261207-content-packs` (complete, archived): packs engine (`crates/rafiq-core/src/packs/`), builder (`scripts/pack-content.mjs`), baseline install/recovery machinery.
- Constrained by the existing single-payload manifest model (`PackManifest` in `manifest.rs`); no manifest schema change in this track.

## Out of Scope

- Remote pack downloads or update delivery for daily/hijri data.
- Removing the embedded fallback (pack-only strict mode).
- Separate per-dataset packs (`daily` and `hijri-events` as two packs).
- Manifest multi-payload redesign.
- Any edits to the dataset contents themselves.
- Version bump or release work (the deferred 1.7.0 release is separate; this track is release-independent).

## Open Questions & Assumptions

- **A-1** Single aggregate JSON payload (vs. a multi-entry archive) keeps the manifest model untouched. Assumed acceptable; revisit only if pack tooling cannot emit it.
- **A-2** Source JSONs in `src-tauri/assets/daily/` and `src-tauri/assets/hijri-events/` remain in place as the single source of truth feeding both the pack build and the runtime fallback.
- **A-3** Initial pack version follows the existing pack versioning scheme used by quran/cities builder defaults.
