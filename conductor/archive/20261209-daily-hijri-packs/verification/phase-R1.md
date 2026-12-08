# Phase R1 Verification — Review Fixes

Track: `20261209-daily-hijri-packs` · Checkpoint: `d5abd8e` (squash of `45b41ba`, `9b7e1f7`, `9e700c4`) · Date: 2026-12-09

## Findings resolved

| Finding | Fix | Tests |
| --- | --- | --- |
| F1 (Medium, FR-4) | `validate_daily_hijri_payload` now enforces count-independent structural invariants: unique trimmed ids in hadiths/ayahs/events, non-empty trimmed hadith/content text fields, `hijri_month` 1..=12, `hijri_day` 1..=30, content `event_id`s covering every event def exactly once, every ayah ref resolving via `crate::quran::global_ayah` | `daily_hijri_validation_rejects_structural_invariant_violations` (duplicate ids, month 13, day 99, orphan/missing content, unresolvable refs, blank fields); valid aggregate still accepted |
| F2 (Low, FR-3) | DailyHijri arm of `verify_contents` rejects `min_app_version` greater than the running version via `compare_versions` + `env!("CARGO_PKG_VERSION")` (rafiq-core 1.6.1, version-lockstepped with the app; quran/cities arms untouched — RM-21) | `daily_hijri_min_app_version_above_current_is_rejected` (99.0.0 rejected; 1.6.1 equal and 1.0.0 accepted) |
| F3 (Low) | `load_initial_daily_hijri` backed by a static `OnceLock<DailyHijriData>`; the four stores share one read/verify/parse and one snapshot | existing sentinel/fallback resolve tests (green in gate) |

Deviation accepted: F2 fixtures use a throwaway keypair minted in memory via
`scripts/pack-content.mjs` (the dev-key private half is unavailable, same constraint
as Phase 1); only the public half (`fixtures/minapp.pub`) and three signed packs are
committed. Primary secret-scan of the delta found no private-key material.

## Primary verification

Full workflow `verify_phase` gate run by the primary on the R1 tree: **exit 0**
(`pnpm test:packs` 7/7 · `cargo test -p rafiq-core` 297 · `check:versions` ·
`check:ui` · `pnpm test` 588/588 · `test:audit` 29 · `test:diff-coverage` 21 ·
`test:native-smoke` 79 · `test:schema-compat` 13 · `check:rust` fmt+clippy ·
`cargo test --workspace` 194+6+297).

Disclosure: the first gate invocation failed one vitest case
(`content-packs-section.test.tsx` rollback focus assertion) under heavy machine load;
no frontend code changed in R1. Targeted re-run passed 11/11 and the full-suite re-run
passed 588/588 in the same gate invocation recorded above — recorded as a load flake,
not a code failure.

Result: **verified**
