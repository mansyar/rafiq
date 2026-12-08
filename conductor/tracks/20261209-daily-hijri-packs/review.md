# Review: Daily/Hijri Content Packs

- **Track:** `20261209-daily-hijri-packs`
- **Type:** `refactor`
- **Branch:** `refactor/20261209-daily-hijri-packs`
- **Range:** `79579efdbd1b716a651996c76add6687199cb719..4517624`
- **Date:** `2026-12-09`
- **Verdict:** `PASS` (round 2 delta re-review; round 1 was PASS WITH FINDINGS — see History)

## Summary

The third-pack wiring (archive allowlist, verify dispatch, manager third slot in stable
quran/cities/daily_hijri order, baseline registration, pack-first loaders with embedded
fallback) is correct and consistent with the quran/cities pattern, and signature/size/
allowlist verification is enforced before use. No Critical or High findings. Three
findings are fixed in review-fix Phase R1: a too-weak DailyHijri payload validator (F1,
Medium), `min_app_version` never enforced for the new pack (F2, Low), and repeated
baseline loads on the direct-loader path (F3, Low). The reviewer left one `needs`
verification — byte-identity of re-signed manager fixtures — which the primary ran:
`manifest.json` and payload entries are byte-identical between base and HEAD for all
five fixtures; only signatures changed. Phase R1 (`d5abd8e`) fixed F1–F3, and the
round-2 delta re-review confirmed all three resolved with no new findings.

## Verification

Integrated results reused (freshness: zero non-`conductor/` changes since `433287a`):
`conductor/tracks/20261209-daily-hijri-packs/verification/integrated.md`.

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| static | `pnpm check:versions && pnpm check:ui` | pass | integrated.md (433287a) |
| unit | `pnpm test:packs && cargo test -p rafiq-core` | pass (7/7, 295) | phase-1.md, integrated.md |
| unit | `pnpm test` | pass (588) | integrated.md |
| audit | `pnpm test:audit` | pass | integrated.md |
| coverage | `pnpm test:diff-coverage` | pass | integrated.md |
| native | `pnpm test:native-smoke && pnpm test:schema-compat` | pass | integrated.md |
| rust | `pnpm check:rust && cargo test --workspace` | pass (194+6+295) | integrated.md |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T1 | builder tests, baseline verify test | covered |
| FR-2 | P1.T1.2, P1.T3.3 | `embedded_key_verifies_real_baseline_packs`, `pnpm test:packs` | covered |
| FR-3 | P1.T2 | loader tests, manager seeding tests | covered |
| FR-4 | P1.T2.3, P1.T3.2 | sentinel/fallback resolve tests | partial — see F1 |
| NFR-1 | P1.T1, P1.T2 | code inspection (no network paths) | covered |
| NFR-2 | P1 (diff scope) | diff: no frontend/command/schema change | covered |
| NFR-3 | P1.T1.1 | four source JSONs untouched in diff (AC-5) | covered |
| NFR-4 | P1.T1, P1.T3 | allowlist/size-cap/verify-before-use tests | covered |
| NFR-5 | P1.T2 | fallback tests; AC-4 manual smoke by user 2026-12-09 | covered |
| AC-1 | P1.T3.2 | `resolve_prefers_sentinel_pack_payload` | covered |
| AC-2 | P1.T3.2 | `pnpm test:packs` 7/7 | covered |
| AC-3 | P1 entire | integrated gate exit 0 | covered |
| AC-4 | manual | user smoke passed 2026-12-09 (Daily tab, hijri events, observance override, locale switch) | covered |
| AC-5 | P1.T1.1 | git diff: source JSONs unchanged | covered |

## Findings

### Critical

- <none>

### High

- <none>

### Medium

- **F1 — DailyHijri validator checks only non-empty + serde shapes, unlike quran/cities domain invariants**
  - **File:** `crates/rafiq-core/src/packs/validate.rs:108`
  - **What:** `validate_daily_hijri_payload` only deserializes and rejects empty datasets. A signed payload with duplicate ids, `hijri_month=13`/`hijri_day=99`, orphan/missing content entries, empty text fields, or ayah refs unresolvable against the Quran passes verification (`verify.rs:110`) and is served; `resolve_ayah`/`build_override` then fail on the Daily tab/observance override instead of the embedded fallback FR-4 requires.
  - **Why:** Only the producer signing key can create such a pack (not an attacker path), but a faulty future pack revision would break visible surfaces rather than falling back, defeating the pack recovery this track exists to provide.
  - **Fix:** Extend the validator with count-independent structural invariants mirroring the embedded-asset tests: unique ids within hadiths/ayahs/events, `hijri_month` in 1..=12, `hijri_day` in 1..=30, non-empty trimmed hadith text fields, content `event_id`s covering event defs exactly once, ayah refs resolving via `crate::quran::global_ayah`. Do not hard-code 40/365/8 counts.
  - **Requirement:** FR-4
  - **Test gap:** Validator tests rejecting duplicate event id, out-of-range month/day, orphan content entry, unresolvable ayah ref.

### Low

- **F2 — `min_app_version` parsed but never enforced for the new pack**
  - **File:** `crates/rafiq-core/src/packs/verify.rs:107`
  - **What:** `verify_contents` dispatches to `validate_daily_hijri_payload` without comparing `manifest.min_app_version` to the running app version; `load_initial_daily_hijri` likewise serves the baseline regardless. Inherited gap: no pack type enforces it today.
  - **Why:** A future daily-hijri pack requiring a newer app would be served by an older build instead of the embedded fallback, contrary to this track's spec edge case.
  - **Fix:** In the DailyHijri arm of `verify_contents` (covers both manager and direct-loader paths, which both go through `verify_pack`), reject manifests whose `min_app_version` exceeds `env!("CARGO_PKG_VERSION")` using the existing `compare_versions` helper. Global enforcement for quran/cities is out of scope (roadmap follow-up).
  - **Requirement:** FR-3
  - **Test gap:** Dev-key-signed fixture with `min_app_version` above current must fail verification and fall back to embedded data.

- **F3 — Direct-loader first access re-reads/verifies/parses the baseline once per store while holding its write lock**
  - **File:** `crates/rafiq-core/src/hijri_events/mod.rs:145`
  - **What:** `all_hadiths`/`all_ayahs`/`all_event_defs`/`all_event_content` each call `load_initial_daily_hijri()` on first access, re-reading, re-verifying, and re-parsing the whole pack up to four times under a write lock. Production startup seeds via `PackManager`; this path is dev/test/direct-consumer only, and no deadlock exists.
  - **Why:** Minor first-access latency and possible mixed pack/embedded snapshots across stores if the file changes between calls.
  - **Fix:** Cache the aggregate once (e.g. a static `OnceLock` backing `load_initial_daily_hijri`) or initialize all four stores from a single load.
  - **Requirement:** none
  - **Test gap:** None required; sentinel/fallback resolve tests already cover behavior.

## Overrides

- <none>

## Plan compliance

Phase 1 has Result, Checkpoint (`db20281`), and Evidence; all P1 tasks are `[x]` and
implemented in the diff. The `packs/**` production wiring beyond the plan's
tests/fixtures-only Touches and the manager-fixture key rotation were reported
deviations, accepted by the primary as smallest-necessary and independently verified
(primary gate exit 0; fixture byte-identity confirmed by the primary-run `needs`
command above). The frontend PackId/i18n follow-up was captured as roadmap RM-20
rather than absorbed (NFR-2).

## Out of scope

- Global `min_app_version` enforcement for the quran/cities packs (inherited gap; F2 fixes the daily-hijri arm only) → roadmap follow-up.
- Frontend `PackId` type + `names.daily_hijri` label (RM-20).

## Debt

- None deferred in scope (`review.strict: true`). The inherited global `min_app_version` gap is captured as a roadmap follow-up alongside the Phase R1 state commit.

## Doc sync

`updated` — `conductor/tech-stack.md` content-packs note extended for the third pack (`4517624`, applied before review and still accurate after Phase R1).

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 1 | 2 | 0 (Phase R1 appended) |
| 2 | PASS | 0 | 0 | 0 | 0 | 3 (F1, F2, F3 confirmed fixed) |
