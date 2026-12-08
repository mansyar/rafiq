# Phase 1 Verification — Combined pack and pack-first loaders

- Track: 20261209-daily-hijri-packs — Move daily and hijri-events data into a combined signed content pack with embedded fallback
- Phase: 1 — Combined pack and pack-first loaders
- Date: 2026-12-09
- Branch: `refactor/20261209-daily-hijri-packs`
- Base commit: `3c0d4b65751d8deb1f25f694ac6978c624eafdfa`
- Head commits (code): `7b5872dac33f8dd2ebe7a884e5bc77ef23726d80` (`feat(packs): add combined DailyHijri content pack`), `d2ce072c3403ba8b6e459f16574f3ea9795430d6` (`feat(daily): serve daily and hijri content pack-first with embedded fallback`). This evidence file is committed separately after those commits.
- Result: partial — all automated verification passed; AC-4 is `pending-manual` (see Acceptance criteria). No claim of verified is made for AC-4.

## Commands

| Layer | Command | Exit | Summary |
|---|---|---:|---|
| Pack builder (brief verification) | `pnpm test:packs` | 0 | 7 tests passed, including new `buildPack writes a signed daily-hijri pack over the aggregate payload` (sentinel counts 40/365/8/8, manifest `pack_id: daily_hijri`, payload `daily-hijri.json`) |
| Core unit (brief verification) | `cargo test -p rafiq-core` | 0 | 295 passed, 0 failed (re-run after final formatting; includes new daily/hijri sentinel + fallback tests, validator test, manager live-reload extension, baseline verifier assertion) |
| Phase gate | `pnpm check:versions` | 0 | package/tauri/app/core/lock all `1.6.1`, `ok: true` |
| Phase gate | `pnpm check:ui` | 0 | biome checked 224 files, no fixes; `tsc --noEmit` clean |
| Phase gate | `pnpm test` | 0 | vitest: 54 files, 588 tests passed |
| Phase gate | `pnpm test:audit` | 0 | 29 tests passed |
| Phase gate | `pnpm test:diff-coverage` | 0 | 21 tests passed |
| Phase gate | `pnpm test:native-smoke` | 0 | 79 tests passed |
| Phase gate | `pnpm test:schema-compat` | 0 | 13 tests passed |
| Phase gate | `pnpm check:rust` | 0 | `cargo fmt --all --check` clean (two touched files formatted); clippy `--workspace --all-targets --all-features -D warnings` clean |
| Phase gate | `cargo test --workspace` | 0 | Tauri lib 194 passed, storage integration 6 passed, rafiq-core 295 passed, 0 failed |

Note: one intermediate `cargo test -p rafiq-core` run failed (12 tests) because the first daily-hijri build wrote manifest `pack_id: daily-hijri` while serde expects `daily_hijri`; the builder mapping was fixed, the three daily-hijri packs were rebuilt with the same keys/created-at timestamps, and all runs above are final. Retry budget (two per the brief) was not exhausted.

## Acceptance criteria

| ID | Criterion | Evidence | Status |
|---|---|---|---|
| AC-1 | `cargo test -p rafiq-core` passes incl. (a) valid pack payload serves pack content (sentinel), (b) pack absent/corrupt serves embedded-identical data | `hijri_events::tests::resolve_prefers_sentinel_pack_payload`; `resolve_falls_back_to_embedded_when_pack_absent_corrupt_or_empty` (None, empty, unparseable, empty-datasets, wrong-shape all equal embedded); `packs::manager::tests::pack_changes_reload_live_domain_stores` extended for DailyHijri reset reload; 295 core tests pass | verified |
| AC-2 | `pnpm test:packs` passes; built `daily-hijri.rafiqpack` verifies against embedded public key via `PackVerifier` | `pnpm test:packs` 7/7 incl. new signed daily-hijri builder test; `packs::verify::tests::embedded_key_verifies_real_baseline_packs` now asserts the committed baseline (version `1.0.0`, `payload_file: daily-hijri.json`, non-empty license) | verified |
| AC-3 | Workflow `verify_phase` command passes | Every gate command above exited 0 in sequence (versions, ui, test, audit, diff-coverage, native-smoke, schema-compat, check:rust, workspace tests) | verified |
| AC-4 | Manual smoke: Daily tab (ayah + hadith, locale switching), Hijri Events / special dates, observance override render identically to pre-change build | Not run: this execution environment cannot run the desktop GUI interactively. Primary agent to smoke Daily tab, hijri events, observance override, and locale switch, then update this row. | pending-manual |
| AC-5 | Four source JSONs byte-identical; pack license/attribution mirrors `src-tauri/assets/ATTRIBUTION.md` | `git status`/`git diff` show no changes under `src-tauri/assets/daily/` or `src-tauri/assets/hijri-events/`; baseline + live fixture license: "Daily and Hijri content: classical Arabic hadith originals public domain (Nawawi/Bukhari/Muslim/Tirmidhi/Ahmad); English didactic selections via sunnah.com; Indonesian translations in-house - see ATTRIBUTION.md" (mirrors the Daily content + Hijri event content sections) | verified |

## Evidence paths

- `conductor/tracks/20261209-daily-hijri-packs/verification/phase-1.md` (this file)
- `src-tauri/assets/packs/daily-hijri.rafiqpack` (baseline, version `1.0.0`, min-app `1.6.1`, production-signed)
- `crates/rafiq-core/src/packs/fixtures/live-daily-hijri-1.1.0.rafiqpack` (live-reload fixture, version `1.1.0`, production-signed)
- `crates/rafiq-core/src/packs/fixtures/manager-daily-hijri-1.0.0.rafiqpack`, `manager.pub` (rotated fixture key, see Deviations)
- Tests: `scripts/pack-content.test.mjs` (builder), `crates/rafiq-core/src/hijri_events/mod.rs` (`resolve_*` tests), `crates/rafiq-core/src/daily/mod.rs` (empty-reload guard test), `crates/rafiq-core/src/packs/validate.rs` (payload validator test), `crates/rafiq-core/src/packs/verify.rs` (baseline assertion), `crates/rafiq-core/src/packs/manager.rs` (live reload + 3-pack statuses), `src-tauri/src/lib.rs` + `src-tauri/src/commands/packs.rs` (baseline registration tests)

## Deviations

- `crates/rafiq-core/src/packs/archive.rs`, `validate.rs`, `verify.rs`, `manager.rs`, `mod.rs` (production code beyond the brief's "tests/fixtures only" for `packs/**`): required so the new `PackId` variant compiles and works — archive payload allowlist (`daily-hijri.json`), `verify_contents` dispatch arm, new `validate_daily_hijri_payload` (deserializes aggregate into domain shapes, rejects any empty dataset), `PackStore`/`load_pack`/`sync_store`/`loaded_packs()`/`list_statuses()` third-pack wiring (stable order quran, cities, daily_hijri), and `packs/mod.rs` re-export/doc update. Smallest necessary change; no behavior change for existing packs.
- Manager fixture keypair rotated (`crates/rafiq-core/src/packs/fixtures/manager.pub` replaced; `manager-quran-*.rafiqpack`, `manager-cities-*.rafiqpack` re-signed in place; `manager-daily-hijri-1.0.0.rafiqpack` added): the original manager-fixture private key exists nowhere on disk, so no new daily-hijri manager fixture could be signed with it. Existing fixture manifest and payload bytes are unchanged (only the signature entry differs); production `live-*` fixtures were not touched.
- `scripts/pack-content.mjs`: CLI/fixture id `daily-hijri` maps to manifest `pack_id: daily_hijri` (serde snake_case) while the payload file stays `daily-hijri.json`. Without this the signed baseline fails manifest parsing (observed in the intermediate test run noted above).
- No `src-tauri/tauri.conf.json` change: bundle resources already use the glob `assets/packs/*.rafiqpack`, so the new baseline is included automatically.
- Loader storage: `daily::`/`hijri_events::` keep `&'static [T]` public signatures (FR-3) via `RwLock<Option<&'static [T]>>` seeded by leaking each loaded slice (one leak per reload; reloads are rare and the dataset is small) instead of the quran/city `Arc` stores, whose return types would change the public API.

## Notes

- AC-4 remains `pending-manual` for the primary agent: Daily tab ayah/hadith, locale switching, Hijri Events / special dates, and the observance-day override.
- Frontend follow-up (outside Touches, and NFR-2 forbids frontend changes in this phase): `src/lib/packs.ts` `PackId` is still `'quran' | 'cities'` and there is no `names.daily_hijri` i18n label, so the new third status returned by `list_statuses()` will render with a missing-key label until a follow-up adds the type member and label.
- Signing: the production baseline/live packs were signed with the existing content-pack key via `--key` (path outside the repo; the key was never copied into the worktree or committed). The temporary manager-fixture key used for the fixture rotation was deleted after use.
- Startup path: `PackManager::new_and_sync_stores` now also seeds the daily/hijri stores from the verified active DailyHijri pack before any command runs; the bundled-file initial load in `hijri_events::load_initial_daily_hijri` mirrors `quran::load_bundled_surahs` for direct core consumers, with embedded fallback on any failure. `tauri.conf.json` untouched per above.
- `cargo fmt --all` was run once; it reformatted only the two touched files that needed it (`packs/manager.rs`, `src-tauri/src/commands/packs.rs`) - no unrelated files changed.

## Primary verification

- Date: 2026-12-09. Primary agent, tree `d5aea29` (subagent head; identical tree to the squash checkpoint).
- Command: `pnpm test:packs && cargo test -p rafiq-core && pnpm check:versions && pnpm check:ui && pnpm test && pnpm test:audit && pnpm test:diff-coverage && pnpm test:native-smoke && pnpm test:schema-compat && pnpm check:rust && cargo test --workspace`
- Exit code: 0. Results: pack scripts 7/7; `rafiq-core` 295 passed; vitest 588 passed; workspace tauri lib 194, storage 6, core 295 passed.
- Deterministic phase guard: `ok: true` — working tree clean, no state/secret violations, no files outside Touches except the reported deviations, `can_squash: true`, evidence present.
- AC-4 manual smoke: user ran the dev build (`pnpm tauri dev`) on 2026-12-09 against the checklist (Daily tab ayah + hadith and locale switching, Hijri Events / special dates, observance-day override) and reported "smoke passed" with no caveats. AC-4: verified (manual, by user).
- Deviations accepted: `packs/**` production wiring (`archive.rs` allowlist entry, `validate_daily_hijri_payload`, `verify.rs` dispatch + baseline-pack assertion, `manager.rs` third-pack wiring, `packs/mod.rs` re-export) and the manager-fixture key rotation with payload-byte-identical re-signed fixtures. These are the smallest changes a third `PackId` requires. The frontend `PackId`/`names.daily_hijri` follow-up is routed to the roadmap per implement §4.10 (NFR-2 forbids frontend changes here).
- Result: phase verified — AC-1 through AC-5 satisfied.
