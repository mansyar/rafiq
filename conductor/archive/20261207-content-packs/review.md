# Review: Move Quran and city data into content packs with signed manifests and rollback

- **Track:** `20261207-content-packs`
- **Type:** `refactor`
- **Branch:** `refactor/20261207-content-packs`
- **Range:** `f2607f1166577146579c349f5a6cbb67f42eb875..28700c7`
- **Date:** `2026-12-07T19:59:00+11:00`
- **Verdict:** `PASS`

## Summary

All five phases cleanly move `quran.json` and `cities.json` out of compiled binary `include_str!` embeds into minisign-signed `.rafiqpack` application resources with SHA-256 and domain-invariant verification, atomic staged installation, anti-downgrade protection, 1-step rollback, reset to bundled, startup corruption fallback, live `RwLock<Option<Arc<[T]>>>` reloading, 5 new Tauri IPC commands (56 total), and an accessible EN/ID Settings UI. Round 1 surfaced 0 Critical, 0 High, 2 Medium (`F1`, `F3`), and 2 Low (`F2`, `F4`) findings; all four were fixed in `28700c7` with two new unit tests and verified cleanly across the Rust workspace.

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| Static + Unit + Rust | `pnpm verify` + post-fix `pnpm check:rust && cargo test --workspace` | pass | `verification/integrated.md` (291 `rafiq-core`, 194 `rafiq`, 6 integration, 588 Vitest, 6 `test:packs`) |
| E2E | `pnpm e2e` | pass | `verification/integrated.md` (68/68 passed) |
| Accessibility | `pnpm test:a11y` | pass | `verification/integrated.md` (15/15 passed, zero violations in `en` and `id`) |
| Audit | `pnpm audit:ci` | pass | `verification/integrated.md` (0 Cargo, 0 pnpm advisories) |
| Build | `pnpm build` | pass | `verification/integrated.md` |
| Native Smoke | `pnpm tauri build --config scripts/tauri-unsigned.json --no-bundle && pnpm native:smoke` | pass | `verification/integrated.md` |

## Requirements

| ID | Implemented by | Verified by | Status |
| --- | --- | --- | --- |
| FR-1 | P1.T2 | `packs::manifest::tests`, `packs::archive::tests` | covered |
| FR-2 | P1.T4, P3.T1 | `scripts/pack-content.test.mjs` (6/6) | covered |
| FR-3 | P3.T1, P3.T2, P3.T3, P4.T1 | `tauri-config.test.ts`, grep zero `include_str!`, `pnpm native:smoke` | covered |
| FR-4 | P1.T1, P1.T2, P1.T3 | `packs::verify::tests`, `packs::archive::tests`, `packs::validate::tests` | covered |
| FR-5 | P2.T2 | `packs::manager::tests::downgrade_is_rejected_and_active_is_unchanged` | covered |
| FR-6 | P2.T1, P2.T2 | `packs::manager::tests::install_advances_version_and_rotates_previous`, `invalid_import_never_mutates_the_active_pack` | covered |
| FR-7 | P3.T2 | `packs::manager::tests::pack_changes_reload_live_domain_stores` | covered |
| FR-8 | P2.T3 | `packs::manager::tests::{rollback_*, reset_*}` | covered |
| FR-9 | P2.T4, F3 fix | `packs::manager::tests::{startup_falls_back_*, startup_reports_recovery_when_installed_active_file_is_missing}` | covered |
| FR-10 | P4.T2, P5.T1, P5.T2 | `commands::packs::tests`, `src/lib/packs.test.ts`, `content-packs-section.test.tsx`, `e2e/content-packs.spec.ts` | covered |
| FR-11 | P5.T2 | `src/lib/locale.test.ts`, `e2e/a11y/settings.a11y.spec.ts` (`en` + `id`) | covered |
| NFR-1 – NFR-6 | P1–P5 | `pnpm audit:ci`, `rafiq-core` Tauri-free check, `pnpm test:a11y`, `pnpm verify`, `pnpm native:smoke` | covered |
| AC-1 – AC-8 | P1–P5 | All phase evidence files + `verification/integrated.md` | covered |

## Findings

### Critical

- none

### High

- none

### Medium

- **F1 — Dual-payload archive allowlist gap (Fixed in `28700c7`)**
  - **File:** `crates/rafiq-core/src/packs/archive.rs:114-117`
  - **What:** An archive containing both `quran.json` and `cities.json` overwrote `payload` instead of rejecting the extra entry.
  - **Fix:** Guarded payload match arm with `if payload.is_some() { return Err(PackError::UnexpectedEntry(name)); }` and added `rejects_dual_payload_archive`.
- **F3 — Missing `active.rafiqpack` with `state.json` present skipped `RecoveryNotice` (Fixed in `28700c7`)**
  - **File:** `crates/rafiq-core/src/packs/manager.rs:498-510`
  - **What:** Falling back to bundled only created a `RecoveryNotice` if `active_raw.is_some() || previous_raw.is_some()`, missing the case where `active.rafiqpack` was deleted on disk while `state.json` recorded an installed active version.
  - **Fix:** Included `failed_version.is_some()` in the bundled-fallback notice condition and added `startup_reports_recovery_when_installed_active_file_is_missing`.

### Low

- **F2 — Cumulative uncompressed read cap across archive entries (Fixed in `28700c7`)**
  - **File:** `crates/rafiq-core/src/packs/archive.rs:87-109`
  - **Fix:** Tracked `actual_total` across entries and bounded each read with `remaining.saturating_add(1)`.
- **F4 — Live store sync outside `PACK_LOCK` (Fixed in `28700c7`)**
  - **File:** `crates/rafiq-core/src/packs/manager.rs:228-249`
  - **Fix:** Unified live and non-live mutation helpers so `Self::sync_store` runs before releasing `PACK_LOCK` and `self.state`.

## Overrides

- none

## Plan compliance

All 5 phases (45/45 tasks) are verified with checkpoints (`47dc524`, `1137a97`, `a0aa2bb`, `8ba1cd6`, `6d85703`) and evidence files. All deviations were minimal, documented, and accepted.

## Out of scope

- Pre-existing unrelated Settings accessibility findings outside `section[aria-labelledby="content-packs-title"]` (not introduced by this track).

## Debt

- none

## Doc sync

`none` — pre-review documentation sync (`7c90d4a`) already updated `conductor/tech-stack.md` and `CHANGELOG.md`; the four review fixes tightened internal archive/manager invariants without changing public contracts or user-facing documentation.

## History

| Round | Verdict | Critical | High | Medium | Low | Fixed |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0 | 0 | 2 | 2 | 4 |
| 2 | PASS | 0 | 0 | 0 | 0 | 0 |
