## Summary

Moves the bundled Quran (`quran.json`, ~4.9 MB) and city (`cities.json`, ~644 KB) datasets out of compiled Rust `include_str!` binary embeds into versioned, minisign-signed `.rafiqpack` application resources with SHA-256 and domain-invariant verification, strict anti-downgrade protection, atomic staged installation, live in-memory reload, 1-step rollback, reset to bundled, and automatic startup corruption recovery. Adds five Tauri IPC commands (growing the contract from 51 to 56 commands; SQLite stays schema v4) and an accessible EN/ID **Content packs** section in Settings.

## Track

- **ID:** `20261207-content-packs`
- **Type:** `refactor`
- **Spec:** [`conductor/archive/20261207-content-packs/spec.md`](conductor/archive/20261207-content-packs/spec.md)
- **Plan:** [`conductor/archive/20261207-content-packs/plan.md`](conductor/archive/20261207-content-packs/plan.md)
- **Review:** [`conductor/archive/20261207-content-packs/review.md`](conductor/archive/20261207-content-packs/review.md)

## What happened

| Phase | Goal | Result | Checkpoint | Notes |
| --- | --- | --- | --- | --- |
| 1: Manifest, Signature Verification & Packing CLI | `.rafiqpack` format, minisign + SHA-256 + zip-slip + domain verification in `rafiq-core`, and zero-dep Node packing/signing CLI | verified | `47dc524` | Reuses existing `minisign-verify` 0.3.0 and `zip` 9.9.0 from `Cargo.lock` |
| 2: Local Pack Manager, Atomic Install, Rollback & Startup Recovery | Stateful `<app_data_dir>/content-packs/<pack_id>/` manager with anti-downgrade, Windows-safe atomic swap, rollback, reset, and startup recovery | verified | `1137a97` | 9 manager unit tests |
| 3: Live-Reload Stores & Bundled Signed Baseline Packs | Replace `include_str!`/`OnceLock` with `RwLock<Option<Arc<[T]>>>`, commit dedicated public key + signed v1.0.0 baseline packs, wire `bundle.resources` | verified | `a0aa2bb` | Zero `include_str!`/`include_bytes!` for `quran.json`/`cities.json`; private key strictly outside git |
| 4: Tauri IPC Commands, App Startup Wiring & MockRuntime Tests | Startup resource resolution + `PackState`, 5 IPC commands (51 → 56), MockRuntime IPC tests | verified | `8ba1cd6` | `src-tauri/src/commands/packs.rs` is 113 prod lines (<400 budget) |
| 5: Settings UI, i18n Parity, E2E & Accessibility Gate | Typed IPC wrappers, Settings **Content packs** section, EN/ID parity, Vitest + 6 E2E + zero-impact axe/keyboard gate | verified | `6d85703` | Scoped Settings axe check to new section; 0 violations of any impact in `en` and `id` |
| Review Fixes | Resolve Round 1 findings (`F1` dual-payload rejection, `F2` cumulative 32 MiB read cap, `F3` missing-active recovery notice, `F4` locked store sync) | verified | `28700c7` | +2 Rust unit tests |

## Requirements

- [x] `FR-1` / `FR-2` / `AC-1` — Versioned `.rafiqpack` manifest/archive format and zero-dep Node packing & signing CLI (`scripts/pack-content.test.mjs`, `packs::manifest::tests`)
- [x] `FR-3` / `AC-2` — Signed baseline packs bundled via `tauri.conf.json` `bundle.resources`; `include_str!` removed (`tauri-config.test.ts`, `pnpm native:smoke`)
- [x] `FR-4` / `NFR-3` / `AC-3` — Dedicated minisign verification, SHA-256 + byte length, zip-slip / dual-payload / cumulative 32 MiB hardening, Quran & City domain validators (`packs::verify::tests`, `packs::archive::tests`, `packs::validate::tests`)
- [x] `FR-5` / `AC-4` — Strict anti-downgrade rejection (`E_DOWNGRADE`) leaving active pack untouched (`packs::manager::tests::downgrade_is_rejected_and_active_is_unchanged`)
- [x] `FR-6` / `FR-7` / `AC-5` — Atomic staged install + live `RwLock<Option<Arc<[T]>>>` store reload without restart (`packs::manager::tests::pack_changes_reload_live_domain_stores`, `commands::packs::tests`)
- [x] `FR-8` / `AC-6` — 1-step Rollback and Reset to bundled (`packs::manager::tests`, `commands::packs::tests`)
- [x] `FR-9` / `AC-7` — Startup corruption/missing-file fallback (`active` → `previous` → `bundled`) with `RecoveryNotice` (`packs::manager::tests`, `commands::packs::tests`)
- [x] `FR-10` / `FR-11` / `NFR-4` / `AC-8` — 5 IPC commands + Settings Content packs UI, EN/ID parity, E2E, and WCAG 2.2 A/AA axe + keyboard gate (`src/components/content-packs-section.test.tsx`, `e2e/content-packs.spec.ts`, `e2e/a11y/settings.a11y.spec.ts`, `e2e/a11y/keyboard.spec.ts`)
- [x] `NFR-1` / `NFR-2` / `NFR-5` / `NFR-6` — Offline-first (zero network calls), Tauri-free `rafiq-core`, SQLite stays v4, zero advisories, all quality gates pass

## Verification

| Layer | Command | Result | Evidence |
| --- | --- | --- | --- |
| Static + Unit + Rust | `pnpm verify` + post-fix `pnpm check:rust && cargo test --workspace` | pass | `conductor/archive/20261207-content-packs/verification/integrated.md` |
| E2E | `pnpm e2e` (68/68) | pass | `conductor/archive/20261207-content-packs/verification/integrated.md` |
| Accessibility | `pnpm test:a11y` (15/15, `en` + `id`, zero violations) | pass | `conductor/archive/20261207-content-packs/verification/integrated.md` |
| Audit | `pnpm audit:ci` (0 Cargo, 0 pnpm advisories) | pass | `conductor/archive/20261207-content-packs/verification/integrated.md` |
| Build | `pnpm build` | pass | `conductor/archive/20261207-content-packs/verification/integrated.md` |
| Native Smoke | `pnpm tauri build --config scripts/tauri-unsigned.json --no-bundle && pnpm native:smoke` | pass | `conductor/archive/20261207-content-packs/verification/integrated.md` |

## Review

- **Verdict:** `PASS`
- **Rounds:** 2
- **Fixed:** 4 findings (`F1`, `F2`, `F3`, `F4`)
- **Accepted/deferred:** 0 (see `review.md`)

## Deviations and risks

- Minimal documented deviations: `crates/rafiq-core/src/storage/recitation.rs` (1-line `.iter()`), `crates/rafiq-core/src/lib.rs` (crate doc), real locale paths `src/i18n/locales/{en,id}.json`, and Settings axe scan scoped to the new Content packs section to avoid pre-existing unrelated Settings findings.
- Dedicated content-pack private key was generated locally into gitignored `.conductor/keys/content-pack.key` (never committed); back it up securely outside the repo before signing future content-pack releases.

## Follow-ups

- none

## Rollback

```bash
# Merge commit
git revert --no-edit -m 1 <merge-commit>
```

No SQLite schema migration is introduced (remains schema v4); reverting restores the previous `include_str!` embeds cleanly without touching user databases.
