# Phase 4 Verification - Merge, Publish, and Record Release Evidence

- Track: `20261203-release-141`
- Release: https://github.com/mansyar/rafiq/releases/tag/v1.4.1
- PR: https://github.com/mansyar/rafiq/pull/17
- Date: 2026-12-03

## Merge

| Field | Value |
| --- | --- |
| User decision | Merge now |
| Merge method | merge commit |
| Merged at | `2026-12-03T00:24:00Z` |
| Merge commit | `1b354c8dea0f199b43054a8e07d05f558a6f7b95` |
| `main` after merge | `1b354c8` |
| Track branch | deleted locally and remotely |

## Tag

| Field | Value |
| --- | --- |
| Tag | `v1.4.1` |
| Tag object | `8492dd5e17774f1e4eb15f7eab242e26ac40d714` |
| Tag dereferences to | `1b354c8dea0f199b43054a8e07d05f558a6f7b95` |
| Tag message | `Rafiq v1.4.1 - Security Baseline` |

All six shipped version values were `1.4.1` before tagging, and the release workflow's `Verify tag matches package version` step passed.

## Release workflow

Run `47003089264` completed successfully:

| Job | Result | Duration |
| --- | --- | --- |
| release (ubuntu-latest) | success | 5m29s |
| release (windows-latest) | success | 8m54s |
| release (macos-latest) | success | 3m9s |

## Published assets

| Asset | Bytes |
| --- | ---: |
| `latest.json` | 4,775 |
| `Rafiq_1.4.1_x64-setup.exe` | 7,837,506 |
| `Rafiq_1.4.1_x64-setup.exe.sig` | 432 |
| `Rafiq_1.4.1_aarch64.dmg` | 10,494,169 |
| `Rafiq_aarch64.app.tar.gz` | 10,688,366 |
| `Rafiq_aarch64.app.tar.gz.sig` | 420 |
| `Rafiq_1.4.1_amd64.AppImage` | 95,930,872 |
| `Rafiq_1.4.1_amd64.AppImage.sig` | 436 |
| `Rafiq_1.4.1_amd64.deb` | 13,146,278 |
| `Rafiq_1.4.1_amd64.deb.sig` | 428 |
| `Rafiq-1.4.1-1.x86_64.rpm` | 13,151,186 |
| `Rafiq-1.4.1-1.x86_64.rpm.sig` | 432 |

`latest.json` reported `version: "1.4.1"` and eight platform entries (`darwin-aarch64`, `darwin-aarch64-app`, `linux-x86_64`, `linux-x86_64-appimage`, `linux-x86_64-deb`, `linux-x86_64-rpm`, `windows-x86_64`, `windows-x86_64-nsis`), each with a download URL and updater signature. All five `.sig` files present in the release are non-empty valid base64. OS binaries remain unsigned (`Get-AuthenticodeSignature` on the installed Windows executable returned `NotSigned`); updater artifacts are signed.

## Published Windows installer smoke

The published NSIS asset was downloaded and silently installed:

| Field | Value |
| --- | --- |
| Installer SHA-256 | `6AE1B109E38A0822F1E86C905C7C95676CEB789C0D590D1167DA0B51C96B7AB5` |
| Install exit code | 0 |
| Installed path | `%LOCALAPPDATA%\Rafiq\rafiq.exe` |
| File version | 1.4.1 |
| Product version | 1.4.1 |
| CDP endpoint | ready on 9222 |
| Smoke exit code | 0 |

Smoke result (`release-141-smoke.log`):

```json
{
  "expected": "1.4.1",
  "url": "http://tauri.localhost/quran/1",
  "title": "Rafiq — Muslim Companion",
  "sidebar": "Rafiq Muslim Companion Today Quran Log Calendar Settings Rafiq v1.4.1",
  "versionOk": true,
  "prayerRows": ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"],
  "creditsOk": true,
  "surahLinks": 114,
  "readerLoaded": true,
  "consoleMessages": [],
  "pageErrors": []
}
```

## Compatibility and contract

- Schema remained version 3.
- Storage schema was unchanged from tag `v1.4.0`.
- The tracked `pnpm native:compat` proof opened a real 1.4.0 data directory under the 1.4.1 binary with 4 prayer rows and 11 settings rows unchanged.
- The 34-command contract test passed unchanged.
- No product, schema, command, UI, or feature source changed; the release carried only version/changelog plus the tracked compatibility tooling added during review fixes.

## Requirements

- FR-7: tag/version match verified by the workflow and tag dereference.
- FR-8: Windows NSIS, macOS DMG/app tarball, Linux AppImage/deb/rpm, `latest.json`, and platform `.sig` assets verified.
- FR-9: OS binaries unsigned; updater signatures present.
- FR-10: published installer reports `Rafiq v1.4.1`.
- FR-12: release evidence recorded in the archive.
- AC-3, AC-6, AC-7, AC-8, AC-10: passed.

## Deviations

- The macOS DMG has no separate `.sig`; Tauri signs the updater `.app.tar.gz` and `latest.json` entry instead. The published updater signatures are present and valid-base64.
- The installed OS binary is unsigned by design.
