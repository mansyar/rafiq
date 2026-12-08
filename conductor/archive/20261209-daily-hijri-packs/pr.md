## Summary

Daily ayahs/hadiths and hijri-events events/content now ship as one combined signed content pack (`daily-hijri.rafiqpack`, third pack alongside quran/cities), built from the four existing source JSONs by the content-pack builder. Runtime loaders serve pack-first with the embedded assets retained as a byte-identical fallback, so a missing or corrupt pack can no longer blank the Daily tab or Hijri events. Review hardening (Phase R1) added structural payload validation, `min_app_version` enforcement for the new pack, and single-load baseline caching.

## Track

- **ID:** `20261209-daily-hijri-packs`
- **Type:** `refactor`
- **Spec:** [`conductor/archive/20261209-daily-hijri-packs/spec.md`](conductor/archive/20261209-daily-hijri-packs/spec.md)
- **Plan:** [`conductor/archive/20261209-daily-hijri-packs/plan.md`](conductor/archive/20261209-daily-hijri-packs/plan.md)
- **Review:** [`conductor/archive/20261209-daily-hijri-packs/review.md`](conductor/archive/20261209-daily-hijri-packs/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Combined pack and pack-first loaders | Daily + hijri-events served pack-first from verified `DailyHijri` pack with embedded fallback; public APIs unchanged | verified | `db20281` | `packs/**` production wiring + manager-fixture key rotation accepted as smallest-necessary deviations (see below); AC-4 manual GUI smoke passed by user |
| R1: Review Fixes | Resolve review findings F1–F3 | verified | `d5abd8e` | Structural validator invariants, `min_app_version` on DailyHijri arm, `OnceLock` baseline cache; delta re-review PASS |

## Requirements

- [x] `FR-1` — Combined `DailyHijri` pack aggregating the four source JSONs, baseline-registered (test: `pnpm test:packs`, `embedded_key_verifies_real_baseline_packs`)
- [x] `FR-2` — Baseline pack signed and verified with the embedded key (test: `packs::verify` baseline test)
- [x] `FR-3` — Pack-first loaders; public APIs/signatures unchanged (test: `packs::manager` seed/reload tests)
- [x] `FR-4` — Embedded fallback identical on absent/corrupt/empty/invalid pack (test: `resolve_falls_back_to_embedded_when_pack_absent_corrupt_or_empty`; structural rejection in `validate_daily_hijri_payload`, Phase R1)
- [x] `NFR-1` — Offline; no network paths added
- [x] `NFR-2` — No frontend, IPC-command, or SQLite schema changes (still 56 commands / schema v4)
- [x] `NFR-3` — Four source JSONs byte-identical; packs stay outside DB backups
- [x] `NFR-4` — Verification before use: signature, allowlist, size caps, structural validation
- [x] `NFR-5` — Manual smoke: Daily tab, hijri events, observance override, locale switch (user, 2026-12-09)
- [x] `AC-1` — Sentinel pack payload served when pack present (test: `resolve_prefers_sentinel_pack_payload`)
- [x] `AC-2` — Fallback identical to embedded data (tests above)
- [x] `AC-3` — Full workflow gate green on the final tree (see Verification)
- [x] `AC-4` — Manual GUI smoke passed (see NFR-5)
- [x] `AC-5` — Source JSONs unchanged (git diff)

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static | `pnpm check:versions && pnpm check:ui` | pass | `conductor/archive/20261209-daily-hijri-packs/verification/integrated.md` |
| unit | `pnpm test:packs && cargo test -p rafiq-core` | pass (7/7, 297) | `verification/phase-1.md`, `verification/phase-R1.md` |
| unit | `pnpm test` | pass (588) | `verification/integrated.md`, `verification/phase-R1.md` |
| audit | `pnpm test:audit` | pass (29) | integrated.md |
| coverage | `pnpm test:diff-coverage` | pass (21) | integrated.md |
| native | `pnpm test:native-smoke && pnpm test:schema-compat` | pass (79 + 13) | integrated.md |
| rust | `pnpm check:rust && cargo test --workspace` | pass (194+6+297) | integrated.md |

One vitest focus assertion flaked once under heavy machine load during the R1 gate
(`content-packs-section.test.tsx`); targeted and full re-runs passed 588/588 — disclosed
in `verification/phase-R1.md`.

## Review

- **Verdict:** `PASS`
- **Rounds:** 2
- **Fixed:** 3 findings (F1 Medium validator invariants; F2 Low `min_app_version`; F3 Low baseline-load caching)
- **Accepted/deferred:** 0 in scope (`review.strict: true`); inherited items tracked as follow-ups below

## Deviations and risks

- `packs/**` production wiring (archive allowlist, payload validator, verify dispatch, manager third slot) went beyond the plan's tests/fixtures-only Touches — smallest-necessary for a third `PackId`; scrutinized in review round 1.
- Manager fixture keypair rotated (original private key absent); primary verified all five re-signed fixtures have byte-identical manifest/payload entries vs base — only signatures changed. Production signing key and `live-*` fixtures untouched.
- R1 F2 fixtures use a throwaway keypair minted in memory; only the public half is committed (secret-scanned).
- Loaders keep `&'static [T]` signatures via leak-per-reload seeding; direct-loader baseline now cached process-wide (`OnceLock`) — production startup still seeds via `PackManager`.

## Follow-ups

- RM-20 — Frontend `PackId` member + `names.daily_hijri` i18n label for the new pack status (roadmap)
- RM-21 — Enforce `min_app_version` for quran/cities packs (roadmap; inherited gap)

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>

# Squash commit
git revert --no-edit <squash-commit>
```

No schema or data migration to roll back: the four source JSONs are unchanged, packs live outside the SQLite backup payload, and reverting restores embedded-only serving.
