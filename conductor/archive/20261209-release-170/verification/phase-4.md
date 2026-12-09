# Phase 4 Verification — Merge, Tag `v1.7.0`, Publish, and Installer Smoke

- **Track:** `20261209-release-170` — Ship v1.7.0 "Signed Content Packs and Mihrab" release
- **Phase:** 4 — Merge on approval, tag, publish, verify
- **Status:** `failed` (installer smoke: published app panics on startup)
- **Date:** `2026-12-09`
- **Merge commit:** `af77ff6b1ce816318c034935cfb15ec6267e48ca`
- **Tag:** `v1.7.0`
- **PR:** https://github.com/mansyar/rafiq/pull/40
- **Release:** https://github.com/mansyar/rafiq/releases/tag/v1.7.0
- **Release run:** https://github.com/mansyar/rafiq/actions/runs/48200922169

## Result

PR #40 passed all 11 CI checks at `e8f9489` and was merged into `main` with merge commit `af77ff6` after tower `CONDUCTOR_DECISION action=merge` (approved_by=user). Annotated tag `v1.7.0` on `af77ff6` triggered release run `48200922169`, which succeeded on all three OSes (windows-latest 5m41s, ubuntu-latest 4m37s, macos-latest 5m32s), publishing all 12 expected assets including `latest.json` (version `1.7.0`, 8 platforms) with a Windows manifest signature matching `Rafiq_1.7.0_x64-setup.exe.sig`.

The published Windows NSIS installer installs cleanly and reports `1.7.0`, but **the installed app panics on startup and exits (code 101)** — reproduced both with `TAURI_E2E_APP_DATA_DIR` overrides and with a plain user launch (no overrides):

```
thread 'main' panicked at crates\rafiq-core\src\quran\mod.rs:41:10:
committed quran.rafiqpack baseline must be readable: Os { code: 3, kind: NotFound, message: "The system cannot find the path specified." }
```

**Root cause:** `load_bundled_surahs()` in `crates/rafiq-core/src/quran/mod.rs:38-44` resolves the committed baseline pack via the compile-time `CARGO_MANIFEST_DIR` (`../../src-tauri/assets/packs/quran.rafiqpack`), a path that exists only in the dev workspace. The packs are correctly bundled as Tauri resources in the install (`%LOCALAPPDATA%\Rafiq\assets\packs\quran.rafiqpack` present), and production is documented to initialize through `PackManager`, but `all_surahs()` reaches the workspace/test fallback during startup in the installed app and panics. Dev/CI builds mask this because the workspace path exists there (all 11 PR checks and the local `native:smoke` passed against workspace builds).

Per NFR-4 the published tag/release stand until the tower/user arbitrates disposition (delete/replace before announcement, or a `1.7.1` patch). Branch deletion and the `cleaned` report are held pending that decision.

## Merge

| Check | Result |
| --- | --- |
| PR #40 CI checks (`e8f9489`) | 11/11 passed |
| Merge method | `merge` (`expectedHeadSha: e8f9489b980aa5633d86102c97bb88d6a9fac5c9`) -> `merged` |
| Merge commit | `af77ff6b1ce816318c034935cfb15ec6267e48ca` |
| Tower reports | `awaiting-merge` sent pre-merge; `merged … merge=af77ff6…` sent after MERGED proof |

## Publication

Annotated tag `v1.7.0` on `af77ff6b1ce816318c034935cfb15ec6267e48ca` pushed to `origin`, triggering run `48200922169` (`2026-12-09T00:59:36Z`):

| Job | Result |
| --- | --- |
| `release (windows-latest)` | `success` (5m41s) |
| `release (ubuntu-latest)` | `success` (4m37s) |
| `release (macos-latest)` | `success` (5m32s) |

The GitHub Release (https://github.com/mansyar/rafiq/releases/tag/v1.7.0) is published (`isDraft: false`, `isPrerelease: false`).

## Published Assets

| Asset | Bytes |
| --- | ---: |
| `latest.json` | 6,667 |
| `Rafiq_1.7.0_x64-setup.exe` | 9,762,084 |
| `Rafiq_1.7.0_x64-setup.exe.sig` | 432 |
| `Rafiq_1.7.0_aarch64.dmg` | 12,040,539 |
| `Rafiq_1.7.0_aarch64.app.tar.gz` | 12,222,297 |
| `Rafiq_1.7.0_aarch64.app.tar.gz.sig` | 420 |
| `Rafiq_1.7.0_amd64.AppImage` | 97,692,152 |
| `Rafiq_1.7.0_amd64.AppImage.sig` | 436 |
| `Rafiq_1.7.0_amd64.deb` | 14,868,980 |
| `Rafiq_1.7.0_amd64.deb.sig` | 428 |
| `Rafiq-1.7.0-1.x86_64.rpm` | 14,874,324 |
| `Rafiq-1.7.0-1.x86_64.rpm.sig` | 432 |

`latest.json` reports `version: "1.7.0"` with all 8 platform entries (`darwin-aarch64`, `darwin-aarch64-app`, `linux-x86_64`, `linux-x86_64-appimage`, `linux-x86_64-deb`, `linux-x86_64-rpm`, `windows-x86_64`, `windows-x86_64-nsis`). The Windows NSIS manifest signature exactly matches `Rafiq_1.7.0_x64-setup.exe.sig`.

## Published Windows Installer Smoke — FAILED

| Field | Value |
| --- | --- |
| Installer SHA-256 | `00C786B104161523FC92509A47412BE713D838FC3683AFC0230C0D1F78139FC7` |
| Install command | `Rafiq_1.7.0_x64-setup.exe /S` |
| Install exit code | `0` |
| Installed path | `%LOCALAPPDATA%\Rafiq\rafiq.exe` |
| File version | `1.7.0` |
| Product version | `1.7.0` |
| Authenticode | `NotSigned` (expected; updater artifacts are signed) |
| Bundled packs in install | `assets\packs\{quran,cities,daily-hijri}.rafiqpack` all present |
| Launch (isolated schema-v4 copy, CDP) | **process exits 101 before CDP page appears** |
| Launch (plain user launch, no overrides) | **panics, exit 101**, same `quran/mod.rs:41` NotFound |

Isolated-copy DB state before launch (unchanged — app never got far enough to touch it): schema `4`; counts `meta/settings/prayer_log/recitation/quran_bookmarks/quran_surah_notes/quran_progress = 1/11/6/83/0/0/2`; snapshots `0`. Real `%APPDATA%` data untouched (all launches used the isolated copy except one plain launch that panicked during startup before any write).

Local evidence artifacts (gitignored under `.conductor/evidence/release-170/`):
- `.conductor/evidence/release-170/release-view.json`
- `.conductor/evidence/release-170/latest.json`, `Rafiq_1.7.0_x64-setup.exe(.sig)`
- `.conductor/evidence/release-170/db-before.json`
- `.conductor/evidence/release-170/manual-out.log`, `manual-err.log` (isolated launch panic)
- `.conductor/evidence/release-170/manual-real-out.log`, `manual-real-err.log` (plain launch panic)
- `.conductor/evidence/release-170/installer-smoke.mjs` (smoke harness used)

## Requirements Coverage

- `FR-6`: merge ✓, tag ✓, publish ✓ (12/12 assets, `latest.json`/`.sig` verified); **installer smoke ✗ — published binary panics on startup** (`quran/mod.rs:41` CARGO_MANIFEST_DIR fallback reachable in production). Phase 4 NOT verified.

## Deviations

- Smoke harness initially misread schema version via `PRAGMA user_version` (Rafiq stores it in `meta.schema_version`) and raced CDP page appearance; both corrected during the attempt — neither affects the failure above, which reproduces with a plain launch.
