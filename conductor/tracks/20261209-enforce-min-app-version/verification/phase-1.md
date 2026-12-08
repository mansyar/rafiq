# Phase 1 Verification — Shared min_app_version gate

- Track: 20261209-enforce-min-app-version
- Phase: 1
- Date: 2026-12-09T07:26:16+11:00
- Branch: t3/enforce-min-app-version
- Phase base: b42ef1405ef52d6e4fcdfc324db22fcb5a5d33d7
- Head after phase: da5c00b7b345cfed8e19abf7dbe68173dc4b5106

## Result

verified

## Verification

| Command | Result | Exit code | Evidence |
|---|---|---|---|
| cargo test -p rafiq-core | pass | 0 | 299 passed; 0 failed (plus 0 doc-tests). Includes quran/cities/daily-hijri min_app_version tests and embedded_key_verifies_real_baseline_packs, all ok. |

## Acceptance criteria

| ID | Criterion | Result | Evidence |
|---|---|---|---|
| AC-1 | Quran fixture with `min_app_version` above current is rejected with `PackError::Domain` containing the pack name and "requires app version" | pass | `quran_min_app_version_above_current_is_rejected` ok — signed 99.0.0 fixture rejected as Domain containing "quran" and "requires app version" (not a signature/checksum error, so the gate fired after signature, checksum, and byte-length checks). |
| AC-2 | Cities fixture with `min_app_version` above current is rejected the same way | pass | `cities_min_app_version_above_current_is_rejected` ok — signed 99.0.0 fixture rejected as Domain containing "cities" and "requires app version". |
| AC-3 | Quran and cities fixtures with equal and lower `min_app_version` verify successfully | pass | Both tests above assert the 1.6.1 (equal) and 1.0.0 (lower) signed fixtures verify ok. |
| AC-4 | Existing daily-hijri min-version test (`daily_hijri_min_app_version_above_current_is_rejected`) passes unchanged | pass | Test ok in the full run; its assertions were not edited. Hoisted message built from `PackId` Display ("daily-hijri") keeps the rejection wording byte-identical. |
| AC-5 | Existing baseline test (`embedded_key_verifies_real_baseline_packs`) passes for all three packs | pass | Test ok in the full run (quran, cities, daily-hijri baselines). |
| AC-6 | Diff is limited to `crates/rafiq-core/src/packs/verify.rs`; `cargo test -p rafiq-core` green | pass | Both phase commits touch only `crates/rafiq-core/src/packs/verify.rs` (`git log --stat` base..HEAD). Full cargo test exit 0. This evidence file is the brief-required artifact, not a code change. |

## Commits

- bdbafedd3a7f209999a27fd0861d703ca02770ac feat(packs): hoist min_app_version gate above pack-id match
- da5c00b7b345cfed8e19abf7dbe68173dc4b5106 test(packs): add signed quran/cities min_app_version fixtures

## Deviations

none

## Notes

- Gate placement: in `PackVerifier::verify_contents`, after manifest parse, minisign verification, SHA-256 checksum, and the payload byte-length check, and before the `manifest.pack_id` match / payload validation. It rejects only when `compare_versions(min, app_version) == Ordering::Greater`; equal/lower fall through unchanged. `compare_versions` untouched; no manifest-schema, command-surface, or frontend change.
- Fixture storage: the original `MINAPP_*` private key was minted in memory and deleted (only its public half survives), so quran/cities fixtures were signed with a NEW throwaway keypair generated via `scripts/pack-content.mjs --gen-key` into a temp dir outside the repo; the private key and generated packs were deleted after generation, and only the public half (`MINAPP2_KEY`) is committed — as a constant in `verify.rs`, per the brief's touches-only-verify.rs constraint (AC-6). To avoid embedding ~19 KB packs, each test rebuilds its zip at runtime (`minapp2_pack`) from the embedded signed manifest/signature pair plus the payload bytes of the existing dev-key `quran.rafiqpack`/`cities.rafiqpack` fixtures, whose SHA-256 the signed manifests cover (verified at generation time). Equal fixtures use `1.6.1`, the `CARGO_PKG_VERSION` at fixture time, matching the existing daily-hijri equal fixture.
