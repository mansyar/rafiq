## Summary

Enforce `min_app_version` uniformly for all content packs: the check in `PackVerifier::verify_contents` (`crates/rafiq-core/src/packs/verify.rs`) is hoisted above the `manifest.pack_id` match as one shared, fail-closed gate for quran, cities, and daily-hijri. A pack whose manifest declares a `min_app_version` greater than the running app version is rejected with `PackError::Domain` (`"<pack-id> pack requires app version >= <min> (running <app>)"`); equal/lower versions proceed to payload validation. Previously only daily-hijri enforced the floor — a future quran/cities pack built for a newer app would have been served to an older app instead of rejected.

## Track

- **ID:** `20261209-enforce-min-app-version`
- **Type:** `chore`
- **Spec:** [`conductor/archive/20261209-enforce-min-app-version/spec.md`](conductor/archive/20261209-enforce-min-app-version/spec.md)
- **Plan:** [`conductor/archive/20261209-enforce-min-app-version/plan.md`](conductor/archive/20261209-enforce-min-app-version/plan.md)
- **Review:** [`conductor/archive/20261209-enforce-min-app-version/review.md`](conductor/archive/20261209-enforce-min-app-version/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Shared min_app_version gate | Uniform `min_app_version` enforcement for quran/cities/daily-hijri in `verify_contents`, proven by signed fixtures | verified | `da5c00b` | Gate hoisted above the `pack_id` match; message built from `PackId` Display (daily-hijri wording byte-identical); new throwaway-key signed quran/cities fixtures (public half `MINAPP2_KEY` committed, private key deleted). Followed by formatting-only `fb08d2b` after `check:rust` flagged fixture formatting. |

## Requirements

- [x] `FR-1` — quran/cities manifests with `min_app_version` greater than the running app version are rejected with `PackError::Domain` naming the pack (test: `crates/rafiq-core/src/packs/verify.rs` — `quran_min_app_version_above_current_is_rejected`, `cities_min_app_version_above_current_is_rejected`)
- [x] `FR-2` — equal/lower `min_app_version` proceeds to payload validation (test: equal 1.6.1 / lower 1.0.0 quran+cities fixtures)
- [x] `FR-3` — gate sits after manifest parse/signature/checksum/byte-length and before the `pack_id` match and payload validation
- [x] `FR-4` — baseline quran/cities/daily-hijri packs still verify (`embedded_key_verifies_real_baseline_packs`)
- [x] `NFR-1` — no manifest-schema, IPC/command-surface, or frontend change; product diff limited to `verify.rs`
- [x] `NFR-2` — fail-closed: gate is above the `pack_id` match, so no pack type can bypass it
- [x] `NFR-3` — `compare_versions` semantics unchanged; reject only on `Ordering::Greater`
- [x] `AC-1` — quran above-current (99.0.0) rejected as `Domain` containing "quran" + "requires app version"
- [x] `AC-2` — cities above-current (99.0.0) rejected as `Domain` containing "cities" + "requires app version"
- [x] `AC-3` — equal/lower fixtures verify successfully
- [x] `AC-4` — existing `daily_hijri_min_app_version_above_current_is_rejected` passes unchanged (byte-identical wording)
- [x] `AC-5` — `embedded_key_verifies_real_baseline_packs` passes for all three packs
- [x] `AC-6` — product diff limited to `crates/rafiq-core/src/packs/verify.rs`; `cargo test -p rafiq-core` green (299 tests)

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static | `pnpm check:versions` | pass (1.6.1 everywhere) | `conductor/archive/20261209-enforce-min-app-version/verification/integrated.md` |
| static | `pnpm check:ui` | pass (Biome 226 files + tsc clean) | `conductor/archive/20261209-enforce-min-app-version/verification/integrated.md` |
| unit | `pnpm test` | pass (589) | `conductor/archive/20261209-enforce-min-app-version/verification/integrated.md` |
| unit | `pnpm test:packs` | pass (7) | `conductor/archive/20261209-enforce-min-app-version/verification/integrated.md` |
| audit | `pnpm test:audit` | pass (29) | `conductor/archive/20261209-enforce-min-app-version/verification/integrated.md` |
| coverage-adjacent | `pnpm test:diff-coverage` | pass (21) | `conductor/archive/20261209-enforce-min-app-version/verification/integrated.md` |
| native | `pnpm test:native-smoke` | pass (79) | `conductor/archive/20261209-enforce-min-app-version/verification/integrated.md` |
| schema | `pnpm test:schema-compat` | pass (13) | `conductor/archive/20261209-enforce-min-app-version/verification/integrated.md` |
| rust | `pnpm check:rust` | pass (fmt + clippy `-D warnings`) | `conductor/archive/20261209-enforce-min-app-version/verification/integrated.md` |
| rust tests | `cargo test --workspace` | pass (194 + 6 + 299) | `conductor/archive/20261209-enforce-min-app-version/verification/integrated.md` |
| coverage | `pnpm test:coverage` | pass (exit 0) | `review.md` |
| build | `pnpm build` | pass | `conductor/archive/20261209-enforce-min-app-version/verification/integrated.md` |
| e2e | `pnpm e2e` | pass (70) | `conductor/archive/20261209-enforce-min-app-version/verification/integrated.md` |

Phase evidence: `conductor/archive/20261209-enforce-min-app-version/verification/phase-1.md`.

## Review

- **Verdict:** `PASS`
- **Rounds:** 1
- **Fixed:** 0 findings
- **Accepted/deferred:** 0 (none recorded; see `review.md`)

## Deviations and risks

- Formatting-only commit `fb08d2b` (`cargo fmt --all`) after integrated verification initially flagged rustfmt diffs in the new fixture code; verified no token/behavior change (`git diff -w` shows only line wraps), and all Rust layers rerun green. No behavior risk.
- Fixtures use a new throwaway minisign keypair (`MINAPP2_*`): only the public half is committed as a test constant; the private key was used to sign the fixture manifests and discarded, matching the existing `MINAPP_*` pattern. No production signing key material is in the diff.
- Behavior change is rejection-only for packs declaring a minimum above the running app version; baseline packs (all three) continue to verify. Rollback is a plain revert (below).

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No migration, feature-flag, or data rollback concerns: the change is a pure verification-gate move inside `verify_contents` plus test fixtures; reverting restores daily-hijri-only enforcement.
