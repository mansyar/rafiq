# Enforce min_app_version in verify_contents for quran/cities packs — Specification

> Requirements are stable. Once an `FR`, `NFR`, or `AC` ID is approved, do not
> renumber it. If a requirement is removed, mark it `Withdrawn` instead of
> deleting it.

## Overview

`PackVerifier::verify_contents` in `crates/rafiq-core/src/packs/verify.rs`
enforces `manifest.min_app_version` only inside the daily-hijri arm of the
pack match (added by `20261209-daily-hijri-packs` R1). This track hoists that
check into one shared gate above the pack match so quran and cities packs
enforce their declared minimum app version identically, with signed fixture
tests for all three pack types.

## Problem / Motivation

A future quran or cities pack declaring `min_app_version` above the running
app version would currently pass verification and install on an older app,
defeating the manifest's version floor. Only daily-hijri packs are protected
today, so the anti-downgrade/version-strictness story from the content-pack
tracks (20261207, 20261209) has a gap on two of three pack types. Left
unfixed, the first quran/cities pack that relies on a newer app would fail
at runtime instead of being rejected cleanly at verify time.

## Goals & Success Metrics

- **Goal:** Every pack type enforces `min_app_version` through one shared,
  fail-closed gate in `verify_contents`.
- **Metric:** `cargo test -p rafiq-core` green, including new quran/cities
  min-version fixtures (rejected above current, accepted at/below current)
  and the unchanged daily-hijri and baseline-pack tests.

## Scope

### In Scope

- One shared `min_app_version` check in `verify_contents`, placed above the
  `manifest.pack_id` match. Rejection is `PackError::Domain` with message
  `"<pack-id> pack requires app version >= <min> (running <app>)"` using
  `PackId`'s `Display` — daily-hijri wording stays byte-identical.
- Signed test fixtures for quran and cities packs at high/equal/low
  `min_app_version` relative to the current app version, reusing the existing
  dedicated throwaway-key fixture pattern (`MINAPP_*`).
- Assertions that high fixtures fail with `PackError::Domain` naming the pack
  and containing "requires app version", and equal/low fixtures verify.

### Out of Scope

- Manifest format or `min_app_version` semantics (`compare_versions` rules).
- `scripts/pack-content.mjs` and bundled baseline pack contents/manifests.
- Pack-manager install/startup flows, IPC commands, frontend, i18n.
- New `PackError` variants; error surfacing in Settings stays unchanged.

## Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-1 | Any pack (quran, cities, daily-hijri) whose `manifest.min_app_version` is greater than the running app version is rejected with `PackError::Domain` naming the pack (`"<pack-id> pack requires app version >= <min> (running <app>)"`) | must |
| FR-2 | A pack whose `min_app_version` is equal to or lower than the app version proceeds to per-pack payload validation unchanged | must |
| FR-3 | The gate runs after manifest parsing, signature, checksum, and byte-length checks, and before per-pack domain payload validation, for every pack type | must |
| FR-4 | All three bundled baseline packs still verify successfully | must |

## Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | No SQLite schema, Tauri command-count, or frontend changes (schema v4, 56 commands unchanged) |
| NFR-2 | Fail-closed by construction: the check sits above the pack match, so no current or future `PackId` arm can bypass it |
| NFR-3 | Malformed `min_app_version` handling and `compare_versions` semantics unchanged (rejection only on `Greater`) |

## Acceptance Criteria

| ID | Criterion | Verifies |
| --- | --- | --- |
| AC-1 | Quran fixture with `min_app_version` above current is rejected with `PackError::Domain` containing the pack name and "requires app version" | FR-1 |
| AC-2 | Cities fixture with `min_app_version` above current is rejected the same way | FR-1 |
| AC-3 | Quran and cities fixtures with equal and lower `min_app_version` verify successfully | FR-2 |
| AC-4 | Existing daily-hijri min-version test (`daily_hijri_min_app_version_above_current_is_rejected`) passes unchanged | FR-1, FR-2 |
| AC-5 | Existing baseline test (`embedded_key_verifies_real_baseline_packs`) passes for all three packs | FR-4 |
| AC-6 | Diff is limited to `crates/rafiq-core/src/packs/verify.rs`; `cargo test -p rafiq-core` green | FR-3, NFR-1 |

## Edge Cases

- Malformed `min_app_version` is already rejected by `PackManifest` semver
  parsing before the gate; behavior unchanged.
- Prerelease/build-metadata comparison semantics in `compare_versions` are
  untouched.
- A bundled pack whose declared minimum exceeds a future downgraded app
  falls under the existing startup corruption fallback; no new handling here.

## Dependencies

- **Tracks:** none (promotes roadmap RM-21; user sequencing places it before
  the planned 1.7.0 release track, but it has no merge dependency)
- **External:** none

## Open Questions & Assumptions

- **Assumption:** The dedicated throwaway-key fixture pattern used for the
  daily-hijri `MINAPP_*` fixtures is reused for the new quran/cities fixtures.
- **Assumption:** The error kind stays `PackError::Domain`, so Settings error
  display is unchanged.
- **Question:** none remaining.

## References

- Roadmap RM-21 (`conductor/roadmap.md`)
- `crates/rafiq-core/src/packs/verify.rs` (`verify_contents`, `MINAPP_*` fixtures)
- `crates/rafiq-core/src/packs/manifest.rs` (`PackId` Display, `min_app_version` parsing)
- Track `20261209-daily-hijri-packs` R1 (daily-hijri-only enforcement)
- `scripts/pack-content.mjs` (`minAppVersion` default `1.6.0`)
