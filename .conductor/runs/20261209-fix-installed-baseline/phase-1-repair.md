# Phase 1 Repair Evidence (attempt 1)

- Track: 20261209-fix-installed-baseline
- Repairs: Phase 1 (P1.T1 startup-ordering contract) — defect exposed by Phase 2 packaged smoke
- Branch: bugfix/20261209-fix-installed-baseline
- Base: 5b47f85 (Phase 1 fix 66453e1, state 1b0d862, version bump 5b47f85)

## Root cause

Packaged production app panicked in Tauri setup:

```
bundled content pack is unavailable: .../daily-hijri.rafiqpack: invalid pack payload: ayah daily-001 (1:1) does not resolve against the Quran
```

Chain: `PackManager::new` loaded quran → cities → daily_hijri. Loading
daily-hijri validated ayah references against the LIVE Quran store
(`validate.rs` → `quran::global_ayah` → `all_surahs()`), but live-store seeding
(`apply_loaded_to_stores` → `sync_store` → `reload_surahs`) ran only after
`new()` returned via `new_and_sync_stores`. In production the store is empty
until seeding, so validation failed. Test/debug runs masked this via the lazy
workspace fallback (Phase 1 cfg-gated it to `any(test, debug_assertions)`,
correctly). P1.T1 ordering defect: a reader call (validation) ran before
PackManager initialization completed.

## Fix

In `PackManager::new` (`crates/rafiq-core/src/packs/manager.rs`), immediately
after the active Quran pack loads successfully and before cities/daily-hijri
loading, seed the live Quran store from that active payload:

```rust
let quran = load_pack(PackId::Quran, &bundled_dir, &data_dir, &verifier)?;
// Seed the live Quran store from the active payload before loading
// daily-hijri: its ayahs are validated against the store
// (`global_ayah`), which is empty until seeded in production.
Self::sync_store(&quran.active)?;
let cities = load_pack(PackId::Cities, &bundled_dir, &data_dir, &verifier)?;
```

- Daily-hijri validation now observes the ACTIVE Quran payload (bundled, or
  installed override/previous fallback when one is active) — not the empty
  live store and not the workspace fallback.
- `new_and_sync_stores` re-seeding all stores afterward is unchanged and
  idempotent.
- Validation strictness unchanged: `validate_daily_hijri_payload` still
  rejects ayahs that do not resolve against the active Quran. Neither
  `validate.rs` nor `verify.rs` was modified.
- `install_pack_live` paths unchanged: installing a Quran pack still reloads
  the store via `sync_store`; installing daily-hijri still validates against
  the then-live store (covered by existing manager tests, all passing).
- Cities/daily-hijri lazy-fallback behavior, pack format, IPC contract, and
  schema untouched. No new dependencies.

## Regression test

`crates/rafiq-core/tests/pack_startup_seeding.rs` —
`new_seeds_quran_before_validating_daily_hijri`:

1. Writes the manager fixture packs (quran/cities/daily-hijri 1.0.0) as the
   bundled set in a temp dir.
2. Resets the live Quran store to an explicit empty snapshot
   (`reload_surahs` with an empty slice), reproducing the production cold
   start and blocking the test-only workspace fallback in `all_surahs`.
3. Constructs `PackManager::new` with the manager verifier.
4. Asserts construction succeeds, the Quran store is seeded (114 surahs),
   and daily-hijri loaded at 1.0.0 from Bundled.

### Pre-fix failure (empirically verified)

With the seeding line temporarily removed from `PackManager::new`, the test
fails (exit 101) with the exact production error:

```
construction must succeed with an initially empty Quran store: BundledUnavailable("...\\bundled\\daily-hijri.rafiqpack: invalid pack payload: ayah daily-001 (1:1) does not resolve against the Quran")
```

Post-fix the same test passes. The seeding line was restored after the
pre-fix check; the final tree contains the fix.

## Fixture regeneration (required by the fix)

The signed manager test fixtures could not be kept as-is: the original
manager Quran payload was synthetic with distorted per-surah ayah counts
(surah 1 = 6123 ayahs, surahs 2–114 = 1 each). Once daily-hijri validation
observes the active payload (the fix's contract), canonical daily-hijri
references such as (2,11) no longer resolve against that payload — the old
fixtures only passed via the workspace fallback. The original fixture
signing key exists nowhere on disk (same situation as the earlier rotation
recorded in `conductor/archive/20261209-daily-hijri-packs/verification/phase-1.md`).

Regenerated with the repo tooling (`scripts/pack-content.mjs`, new throwaway
keypair generated in a temp dir and deleted after use; secret never
committed), preserving every manifest field (pack id, version,
`min_app_version`, license, `created_at`):

- `manager-quran-1.0.0/1.1.0/1.2.0.rafiqpack` — payload replaced with the
  real shipped baseline Quran payload (byte-identical to
  `src-tauri/assets/packs/quran.rafiqpack`'s payload; canonical counts,
  real names/texts), re-signed.
- `manager-cities-1.0.0/1.1.0.rafiqpack`,
  `manager-daily-hijri-1.0.0.rafiqpack` — payloads byte-identical to the
  originals, re-signed under the new key for consistency.
- `manager.pub` — rotated to the new throwaway keypair's public key.

Manager fixtures are referenced only by `manager.rs` tests (plus archive
evidence); production (`live-*`, baseline, embedded key) fixtures untouched.

## Verification (all synchronous, foreground)

| Command | Exit code | Summary |
|---|---|---|
| `cargo test -p rafiq-core` | 0 | 301 unit tests passed + 1 integration test passed (302 total), 0 failed |
| `pnpm verify` | 0 | Full gate passed (fmt, clippy `-D warnings`, workspace tests incl. `rafiq` app tests, JS script tests). First run failed only `cargo fmt --check` on a line wrap in the new test file; formatting fixed and re-run exit 0 |
| `cargo check -p rafiq-core --release` | 0 | Production cfg branches compile |
| `cargo check -p rafiq --release` | 0 | Production cfg branches compile |

Packaged build / `native:smoke` not run (per brief; primary agent re-runs).

## Files changed

- `crates/rafiq-core/src/packs/manager.rs` — seed Quran store in `PackManager::new` (+4 lines)
- `crates/rafiq-core/tests/pack_startup_seeding.rs` — new regression test (own binary)
- `crates/rafiq-core/src/packs/fixtures/manager.pub` — rotated fixture key
- `crates/rafiq-core/src/packs/fixtures/manager-quran-1.0.0.rafiqpack` — real baseline payload, re-signed
- `crates/rafiq-core/src/packs/fixtures/manager-quran-1.1.0.rafiqpack` — real baseline payload, re-signed
- `crates/rafiq-core/src/packs/fixtures/manager-quran-1.2.0.rafiqpack` — real baseline payload, re-signed
- `crates/rafiq-core/src/packs/fixtures/manager-cities-1.0.0.rafiqpack` — re-signed (payload unchanged)
- `crates/rafiq-core/src/packs/fixtures/manager-cities-1.1.0.rafiqpack` — re-signed (payload unchanged)
- `crates/rafiq-core/src/packs/fixtures/manager-daily-hijri-1.0.0.rafiqpack` — re-signed (payload unchanged)

`conductor/tracks/20261209-fix-installed-baseline/verification/phase-2.md` (untracked Phase 2 evidence) was not touched or committed. No Conductor state files or version/changelog files edited.

## Deviations

1. **Regression test placement.** The brief suggested a unit test in the
   manager test module following existing patterns. Empirically that races:
   resetting the global Quran store to empty exposes an empty-store window
   for the duration of construction, and parallel unit tests reading the
   same global store fail (observed 35 failures in one full run with the
   real-payload fixtures; 8 with synthetic payloads — synthetic texts also
   poisoned Quran search tests persistently). The test therefore lives in
   its own integration-test binary (`crates/rafiq-core/tests/pack_startup_seeding.rs`),
   i.e. its own process, where the empty-store reset cannot affect other
   tests. Same fixtures and assertions as the brief describes.
2. **Manager fixture regeneration** (see above) — required for the seeding
   fix to keep the existing manager test suite green without weakening
   validation; the inconsistent synthetic Quran fixture was the masking
   mechanism for this defect in tests.

## Notes

- The throwaway fixture signing secret was generated under a temp directory
  outside the repo, used only to sign the regenerated fixtures, verified by
  the passing test suite, and deleted. Only the public key (`manager.pub`)
  is committed, matching the prior rotation precedent.
- `cargo test -p rafiq-core` reports 301 unit + 1 integration test; the
  brief's "all 301 prior tests" remain green.
