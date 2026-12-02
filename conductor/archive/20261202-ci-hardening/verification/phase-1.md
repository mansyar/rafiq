# Phase 1 — Dependency Security Refresh

- Track: 20261202-ci-hardening — Harden CI, Security Gates, and Native Smoke
- Phase: 1 — Dependency Security Refresh
- Date: 2026-12-02
- Branch: `chore/20261202-ci-hardening`
- Base: `264e9493cebb90b574c755c18a6d057913695f3f`
- Head: `dcaf6872880d9758839a8afec99ea1b25b33e2bc`
- Result: **verified** (0 high/critical advisories in both graphs; one medium
  Rust advisory accepted per the brief)

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| Rust baseline | `cargo audit --json` | 1 | 22 advisories on the base lockfile (`phase-1-cargo-audit-before.json`) |
| Rust update | `cargo update` (workspace root) | 0 | 277 packages re-resolved; tauri 2.13.0, updater 2.14.1, zip 9.9.0, quinn-proto 0.11.19, rustls 0.23.46 |
| Rust after | `cargo audit --json` | 1 | Exactly 1 advisory: `libsqlite3-sys` RUSTSEC-2026-0459 (medium); 0 high/critical (`phase-1-cargo-audit-after.json`) |
| Frontend baseline | `pnpm outdated`, `pnpm audit --json` | 0 | 122 advisories (45 high, 2 critical) on the base graph (`phase-1-pnpm-audit-before.json`) |
| Frontend update | `pnpm update` | 0 | +227 / −302 packages; no `pnpm.overrides` entry was needed |
| Frontend after | `pnpm audit --json` | 0 | 0 advisories of any severity across 602 installed deps (`phase-1-pnpm-audit-mid.json`) |
| Frontend policy | `pnpm audit --audit-level high` | 0 | `No known vulnerabilities found` (`phase-1-pnpm-audit-high-after.log`) |
| Verify | `pnpm verify` | 0 | Versions 1.3.0 ×6, Biome 158 files clean, `tsc` clean, vitest 36 files / 293 tests, clippy `-D warnings` clean, Rust 124 + 6 + 173 tests |
| Build | `pnpm build` | 0 | `tsc && vite build`, 2,445 modules, only the pre-existing >500 kB chunk notice |
| E2E | `pnpm e2e` | 0 | Playwright 46/46 on Chromium |
| Package | `pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | `rafiq.exe` plus `Rafiq_1.3.0_x64_en-US.msi` (10.04 MiB) and `Rafiq_1.3.0_x64-setup.exe` (7.50 MiB) |
| Full gate | `pnpm verify && pnpm build && pnpm e2e && pnpm tauri build --config scripts/tauri-unsigned.json` | 0 | Single uninterrupted chain, `phase-1-gate.log` |
| Packaged smoke | `pwsh -File .conductor/evidence/phase-1-smoke.ps1` | 0 | CDP probe of the packaged exe on the real app profile (`phase-1-smoke.json`) |

## Acceptance criteria

| ID | Criterion (phase scope) | Evidence | Status |
| --- | --- | --- | --- |
| AC-1 | Audit result on the refreshed lockfile has 0 high/critical | 22 → 1 advisory; the remainder is RUSTSEC-2026-0459 (CVSS 4.0, medium) | passed (result scope) |
| AC-2 | `pnpm audit --audit-level high` exits 0 on the refreshed graph | exit 0, "No known vulnerabilities found" | passed |
| AC-9 | Verify, build, e2e, unsigned packaging, packaged smoke pass after refresh | full gate exit 0; smoke `smoke_exit=0` | passed |
| AC-12 | App version stays 1.3.0 | `check:versions` reports package/tauri/app/core 1.3.0 and lock entries `["1.3.0","1.3.0"]`; bundles are `1.3.0` | passed |
| NFR-1 | 34 commands, order, schema 3, UTC prayers, UI unchanged | `registration_list_matches_the_command_contract` + `registration_list_has_no_duplicate_commands` pass; `SCHEMA_VERSION = 3` and schema tests pass; all 46 UI e2e pass | passed |
| NFR-3 | Refresh passes the full gate before acceptance | full gate exit 0 | passed |
| FR-1 / FR-2 | Remove high/critical advisories from both graphs | see audit before/after below | passed |

The raw `cargo audit` exit is 1 because one medium advisory is allowed by the
brief; the severity-aware wrapper that maps that exception to exit 0 belongs to
the later audit-gate phase (no such wrapper exists in the tree yet).

## Dependency before / after

Security-relevant Rust crates (from `Cargo.lock`):

| Crate | Before | After |
| --- | --- | --- |
| tauri | 2.11.5 | 2.13.0 |
| tauri-plugin-updater | 2.10.1 | 2.14.1 |
| zip | 4.6.1 | 9.9.0 |
| quinn-proto | 0.11.17 | 0.11.19 |
| quinn-udp | 0.5.15 | 0.5.16 |
| rustls | 0.23.43 | 0.23.46 |
| rustls-webpki | 0.103.14 | 0.103.17 |
| webpki-roots / webpki-root-certs | 1.0.9 | 1.0.12 |
| url | 2.5.8 | 2.5.9 |
| cookie | 0.18.2 | 0.18.3 |
| rusqlite / libsqlite3-sys | 0.40.2 / 0.38.2 | 0.40.2 / 0.38.2 (unchanged) |

Frontend packages (installed versions; ranges in `package.json` follow them):

| Package | Before | After |
| --- | --- | --- |
| @tauri-apps/api | 2.11.1 | 2.13.0 |
| @tauri-apps/plugin-updater | 2.10.1 | 2.14.1 |
| @tauri-apps/plugin-autostart / opener / process | 2.5.1 / 2.5.4 / 2.3.1 | 2.7.0 / 2.7.3 / 2.4.0 |
| react / react-dom | 19.2.8 | 19.3.1 |
| react-router-dom | 7.18.2 | 7.18.7 |
| @tanstack/react-query | 5.101.4 | 5.108.4 |
| i18next / react-i18next | 26.3.6 / 17.0.11 | 26.7.2 / 17.1.13 |
| radix-ui | 1.6.7 | 1.8.1 |
| lucide-react | 1.31.0 | 1.85.0 |
| vite | 8.2.1 | 8.4.0 |
| vitest / @vitest/coverage-v8 | 4.1.10 / 4.1.11 | 4.1.12 / 4.1.12 |
| @playwright/test | 1.62.1 | 1.65.1 |
| @biomejs/biome | 2.5.9 | 2.6.9 |
| shadcn | 4.18.0 | 4.23.1 |
| @tauri-apps/cli | 2.11.4 | 2.13.0 |
| typescript | 7.0.2 (`~`) | unchanged |

Audit counts:

| Graph | Before | After |
| --- | --- | --- |
| Cargo | 22 advisories | 1 advisory — `libsqlite3-sys` RUSTSEC-2026-0459, medium, patched `>=0.39.0` (needs a rusqlite bump, out of scope) |
| npm (all) | 122 — 11 low, 64 moderate, 45 high, 2 critical | 0 |
| npm (production) | 3 high `react-router` | 0 |

Before high/critical owners were dev-only (`@modelcontextprotocol/sdk`,
`axios`, `body-parser`, `brace-expansion`, `fast-uri`, `follow-redirects`,
`joi`, `js-yaml`, `source-map-js`, `systeminformation`, `undici`, `vite`,
`zod`, critical `cross-spawn` and `proxy-addr`, all via `shadcn`) plus three
production `react-router` advisories; all cleared by the in-range refresh.

## Packaged smoke

Method: launched the unsigned release `src-tauri/target/release/rafiq.exe` with
`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222` and no
`TAURI_E2E_APP_DATA_DIR`, i.e. against the real application profile. Attached
with Playwright `chromium.connectOverCDP()` and ran
`.conductor/evidence/integrated-smoke.mjs` (2,500 ms settle), then terminated
only that process tree.

```json
{
  "url": "http://tauri.localhost/quran/1",
  "title": "Rafiq — Muslim Companion",
  "versionOk": true,
  "prayerRows": ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"],
  "creditsOk": true,
  "surahLinks": 114,
  "logLoaded": true,
  "readerLoaded": true,
  "firstAyahHasMarker": true,
  "consoleMessages": [],
  "pageErrors": []
}
```

The sidebar reported `Rafiq v1.3.0`, all five prayer rows rendered on Today, and
Settings → Licensing showed all four required attributions. Zero console
messages and zero page errors across Today, Settings, Log, Quran list, and the
Al-Faatiha reader. Cleanup confirmed no `rafiq` process remained.

## Deviations

All four are upgrade fallout required to keep the gate green; no command,
schema, data, or UI behavior changed.

1. `src-tauri/src/tray/runtime.rs` — tauri 2.13 deprecated
   `TrayIconBuilder::icon_as_template`; replaced
   `.icon(...).icon_as_template(true)` with `.icon_templated(...)`. Without this
   `cargo clippy -D warnings` fails. One line, same rendered tray icon.
2. `biome.json` — `$schema` moved from 2.5.9 to 2.6.9 so the config matches the
   installed Biome and stops emitting a schema-mismatch diagnostic.
3. `e2e/recitation.spec.ts` — Biome 2.6.9's
   `lint/correctness/noUnusedFunctionParameters` flagged the unused `page`
   parameter in `isInViewport`; renamed to `_page`. Test logic untouched.
4. `src/assets/brand/README.md` — Biome formatter realigned one Markdown table
   under the new formatter version.

## Notes

- `pnpm update` rewrote caret ranges to the resolved versions in
  `package.json`; `typescript` (`~7.0.2`) and `wait-on` stayed as-is. No
  `pnpm.overrides` entry was needed.
- `pnpm update` output: +227 / −302 packages; `vite` re-optimized deps on the
  first e2e run (expected after a lockfile change).
- `crates/rafiq-core` and `src-tauri` were not edited apart from the tray
  adapter; `src-tauri/Cargo.toml` and `vite.config.ts` needed no change.
- The one remaining Rust advisory is a bundled-SQLite CVE in
  `libsqlite3-sys 0.38.2`; clearing it requires `rusqlite` ≥ 0.41, which the
  brief explicitly excludes, so it is recorded for a future dependency track.
- Pre-existing, unchanged: Vite's >500 kB chunk warning and the Tauri
  `com.rafiqcompanion.app` bundle-identifier warning.
- Artifacts (gitignored, `.conductor/evidence/`): `phase-1-cargo-audit-before.json`,
  `phase-1-cargo-audit-after.json`, `phase-1-pnpm-audit-before.json`,
  `phase-1-pnpm-audit-mid.json`, `phase-1-pnpm-audit-high-after.log`,
  `phase-1-audit-summary.json`, `phase-1-lock-versions.mjs`,
  `phase-1-gate.log`, `phase-1-smoke.ps1`, `phase-1-smoke.json`,
  `integrated-packaged.png`.
- Task commits: `6c56e64` (Rust lockfile), `dcaf687` (frontend + fallout).

## Primary verification

- Timestamp: `2026-12-02T18:09:30+11:00`
- Code head: `dcaf6872880d9758839a8afec99ea1b25b33e2bc`
- Command: `pnpm verify && pnpm build && pnpm e2e && pnpm tauri build --config scripts/tauri-unsigned.json`
- Exit: `0`; log: `.conductor/evidence/phase-1-primary-gate.log`
- Results: versions 1.3.0 x6; Biome 158 files with only the pre-existing `e2e/recitation.spec.ts:285` warning; `tsc` clean; Vitest 36 files / 293 tests; rustfmt and Clippy `-D warnings` clean; Rust 303 tests (124 app + 6 integration + 173 core); Playwright 46/46; MSI 10.04 MiB and NSIS 7.50 MiB produced.
- Independent audits: `pnpm audit` reports 0 critical/high/moderate/low; `cargo audit` reports only `RUSTSEC-2026-0459` (`libsqlite3-sys 0.38.2`, medium).
- Packaged smoke rerun on the newly built unsigned release: `smoke_exit=0`; `versionOk=true`, five prayer rows, `creditsOk=true`, 114 surah links, log and reader loaded, marker preserved, zero console/page errors; `cleanup: no rafiq process remains`. Log: `.conductor/evidence/phase-1-primary-smoke.log`.
- Diff scope: `Cargo.lock`, `package.json`, `pnpm-lock.yaml`, `biome.json`, `e2e/recitation.spec.ts`, `src-tauri/src/tray/runtime.rs`, `src/assets/brand/README.md`; no command, schema, version, frontend behavior, or product UI change.
