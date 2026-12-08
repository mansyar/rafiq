# Move daily and hijri-events data into a combined signed content pack with embedded fallback — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

Move the last four embedded JSON datasets — daily ayahs/hadiths (`src-tauri/assets/daily/`) and hijri-events definitions/content (`src-tauri/assets/hijri-events/`), still loaded via `include_str!` in `crates/rafiq-core/src/daily/mod.rs` and `crates/rafiq-core/src/hijri_events/mod.rs` (~107 KB total) — into one new combined signed content pack (`DailyHijri`). At runtime the `daily::` and `hijri_events::` loaders become pack-first, with the existing embedded copies kept as fallback. The track completes the packs migration that `20261207-content-packs` deliberately deferred for these datasets, and is behavior-preserving.

## Problem / Motivation

Quran text and city data already ship as signed, recoverable content packs, but daily and hijri-events data are still compiled into the binary. Updating those datasets requires an app release instead of a pack revision, and content serving follows two different architectures depending on the feature. If unsolved, the deferred remainder of the content-packs migration stays open indefinitely and the two loading paths drift further apart.

## Goals & Success Metrics

- **Goal:** Daily and hijri-events data are served from a verified combined pack with embedded fallback, with zero observable behavior change.
- **Metric:** AC-1 through AC-5 pass; manual smoke output is identical to the pre-change build.

## Scope

### In Scope

- New `PackId::DailyHijri` and a combined signed pack built from the four source JSON files (FR-1, FR-2).
- Baseline bundling/registration mirroring quran/cities (FR-2).
- Pack-first loading with embedded fallback behind unchanged public APIs (FR-3, FR-4).

### Out of Scope

- Remote pack downloads or update delivery for daily/hijri data.
- Removing the embedded fallback (pack-only strict mode).
- Separate per-dataset packs (`daily` and `hijri-events` as two packs).
- Manifest multi-payload redesign.
- Any edits to the dataset contents themselves.
- Version bump or release work (the deferred 1.7.0 release is separate; this track is release-independent).

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Add `PackId::DailyHijri` (serde `snake_case`: `daily_hijri`) to `crates/rafiq-core/src/packs/manifest.rs` with payload file `daily-hijri.json` and display name `daily-hijri`, following the existing `Quran`/`Cities` pattern. The manifest model (single `payload_file` + SHA-256 per pack) is unchanged. | must |
| FR-2 | Build one combined signed pack whose payload is a single aggregate JSON document containing all four datasets (`hadiths`, `ayahs`, `events`, `content`), built and signed via `scripts/pack-content.mjs`. Bundle it as a baseline at `src-tauri/assets/packs/daily-hijri.rafiqpack` and register it exactly like quran/cities (`BASELINES` in `src-tauri/src/lib.rs`, baseline install/recovery path) so first-run extraction and missing-pack recovery cover it. | must |
| FR-3 | `daily::` and `hijri_events::` loaders resolve pack-first: a verified installed `DailyHijri` payload is parsed and used; when the pack is missing, fails verification, or is unparseable, loaders fall back to the current embedded `include_str!` copies. Public APIs (`all_hadiths()`, `all_ayahs()`, `load_hadiths()`, `load_ayahs()`, `all_event_defs()`, `all_event_content()`, daily content assembly, hijri event matching) keep their signatures and semantics. | must |
| FR-4 | The existing serde shapes are the payload contract: `Hadith`, `AyahRef`, `HijriEventDef`, `EventContent`. The aggregate payload must deserialize into exactly these types; anything else triggers the embedded fallback (never a panic on the pack path). | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Offline-first: no network access; the pack ships in the installer as a bundled baseline resource. |
| NFR-2 | No interface changes: no new or changed Tauri commands, no frontend changes, no SQLite schema change (packs engine schema unchanged). |
| NFR-3 | Backup compatibility: content packs remain excluded from backup/restore payloads (existing rule); after a restore the daily/hijri pack is re-provisioned from the bundled baseline like quran/cities. |
| NFR-4 | Accepted binary cost: the ~107 KB embedded fallback copies stay in the binary by design (resilience over size). The source JSON files remain the single source of truth for both the pack build and the fallback. |
| NFR-5 | No user-visible change: behavior, content, and rendering are identical before and after; therefore no `CHANGELOG.md` entry (internal refactor). |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | `cargo test -p rafiq-core` passes, including new tests proving: (a) with a valid pack payload present, loaders serve pack content (fixture aggregate, e.g. a sentinel entry); (b) with the pack absent or corrupt, loaders serve data identical to today's embedded content. | FR-3, FR-4 |
| AC-2 | `pnpm test:packs` passes; the built `daily-hijri.rafiqpack` verifies against the embedded public key via the existing `PackVerifier`. | FR-1, FR-2 |
| AC-3 | The workflow `verify_phase` command passes: `pnpm check:versions && pnpm check:ui && pnpm test && pnpm test:audit && pnpm test:diff-coverage && pnpm test:native-smoke && pnpm test:schema-compat && pnpm check:rust && cargo test --workspace`. | FR-1, FR-2, FR-3, FR-4 |
| AC-4 | Manual smoke: Daily tab (ayah + hadith, locale switching) and Hijri Events / special dates render identically to the pre-change build, including the observance-day thematic override where feasible; outcome recorded in `verification/phase-1.md`. | FR-3 |
| AC-5 | The four source JSON files are byte-identical to today (migration only, no content edits), and pack manifest license/attribution fields mirror the existing assets (`src-tauri/assets/ATTRIBUTION.md`). | FR-2 |

## Edge Cases

- Pack absent (fresh install before extraction, or deleted): embedded fallback serves today's data.
- Pack signature invalid or payload SHA-256 mismatch: fallback served; pack-manager recovery reinstalls the baseline.
- Aggregate payload unparseable, or a dataset key missing: fallback served; no panic on the pack path.
- Aggregate parses but a dataset does not deserialize into the contract shapes, or a dataset is empty: fallback served.
- Pack requires a newer app (`min_app_version`): fallback served; never serve an unverified or too-new payload.
- Concurrency: existing `OnceLock` initialization semantics are unchanged; loaders remain safe for concurrent command calls.

## Dependencies

- **Tracks:** `20261207-content-packs` (complete; merge commit `7c0fc2d` verified as an ancestor of base `79579ef`). Constrained by its single-payload manifest model (`PackManifest` in `manifest.rs`); no manifest schema change in this track.
- **External:** none (existing embedded minisign public key; Node built-ins builder in `scripts/pack-content.mjs`).

## Open Questions & Assumptions

- **Question:** none open — scope, fallback behavior, pack layout, and priority were decided in the spec interview.
- **Assumption (A-1):** Single aggregate JSON payload (vs. a multi-entry archive) keeps the manifest model untouched.
- **Assumption (A-2):** Source JSONs in `src-tauri/assets/daily/` and `src-tauri/assets/hijri-events/` remain in place as the single source of truth feeding both the pack build and the runtime fallback.
- **Assumption (A-3):** Initial pack version follows the existing pack versioning scheme used by quran/cities builder defaults.

## References

- `conductor/archive/20261207-content-packs/spec.md` (predecessor track; merged via PR #35)
- `crates/rafiq-core/src/packs/manifest.rs` (`PackId`, `PackManifest`)
- `scripts/pack-content.mjs` (pack builder/signer), `scripts/pack-content.test.mjs`
- `src-tauri/assets/ATTRIBUTION.md` (license/attribution fields)
