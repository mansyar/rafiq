# Phase 2 Verification: Pre-release Verification

- **Date:** 2026-12-02
- **Branch:** `chore/20261202-release-130`
- **Phase base:** `be79409`
- **Status:** verified

## Full release gate

Command: `pnpm verify && pnpm build && pnpm e2e && pnpm tauri build --config scripts/tauri-unsigned.json`

Result: `VERIFY=0 BUILD=0 E2E=0 TAURI=0`

- Biome checked 151 files with only the pre-existing `e2e/recitation.spec.ts:285` warning; `tsc --noEmit` passed.
- Vitest: 36 files, 293 tests passed.
- Rust: 300 tests passed (121 app + 6 integration + 173 `rafiq-core`).
- Playwright: 46 tests passed.
- Bundles: `Rafiq_1.3.0_x64_en-US.msi` (10,010,624 bytes) and `Rafiq_1.3.0_x64-setup.exe` (7,533,884 bytes). Updater artifacts were disabled only for this unsigned verification build.
- Re-run during review fixes at `19c2b18` with the tracked `scripts/tauri-unsigned.json`; exit 0, same MSI size and the NSIS size above. The original run used the equivalent ignored overlay, which set only `bundle.createUpdaterArtifacts: false`.
- Log: `.conductor/evidence/release-130-phase2-gate.log`.

## Packaged smoke on existing 1.2.0 data

The release executable was launched with the existing Windows app-data directory and WebView2 remote debugging, then inspected over CDP.

```json
{
  "title": "Rafiq — Muslim Companion",
  "sidebar": "Rafiq Muslim Companion Today Quran Log Calendar Settings Rafiq v1.3.0",
  "versionOk": true,
  "prayerRows": ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"],
  "creditsOk": true,
  "firstAyahHasMarker": true,
  "consoleMessages": [],
  "pageErrors": []
}
```

- Today rendered all five prayer rows.
- Sidebar reported `Rafiq v1.3.0`.
- Settings exposed the canonical attribution with Tanzil, Rowwad, Clear Quran, and Kemenag credits.
- Quran reader opened surah 1 and preserved the source footnote marker.
- No console messages or page errors.
- Screenshot: `.conductor/evidence/phase-2-release-packaged.png`.
- Log: `.conductor/evidence/phase-2-release-smoke.log`.

## 1.2.0 schema compatibility

`git show v1.2.0:src-tauri/src/storage/db.rs` is byte-identical to `crates/rafiq-core/src/storage/db.rs` (`git diff --no-index` produced no output). Both declare `SCHEMA_VERSION = 3` and the same `meta`, `settings`, `prayer_log`, and `recitation` tables.

The existing app-data directory was opened read-only after the smoke:

```text
schema_version 3
tables ['meta', 'prayer_log', 'recitation', 'settings']
prayer_log_rows 4
recitation_rows 52
settings_rows 11
```

The 1.3.0 binary read the pre-existing data without migration and rendered it.

## Acceptance criteria

| ID | Result | Evidence |
| --- | --- | --- |
| FR-5 | met | Full gate exited 0 with 293 frontend, 300 Rust, and 46 E2E tests. |
| FR-10 | met | Storage source is byte-identical to v1.2.0 and the live database remains at schema 3. |
| AC-4 | met | Unsigned MSI and NSIS built and the packaged app passed navigation, prayer-time, and attribution checks. |
| AC-8 | met | Existing 1.2.0 data opened and rendered with 4 prayer logs, 52 recitation rows, and 11 settings rows. |
