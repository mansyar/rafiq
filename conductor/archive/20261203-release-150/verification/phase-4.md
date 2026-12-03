# Phase 4 Verification - Merge, Publish, and Release Evidence

- **Status:** verified
- **Date:** 2026-12-04
- **Merge commit:** `d459782ffb8de8c3c9470226d1a2088d05d9fb99`
- **Tag:** `v1.5.0`
- **Release:** https://github.com/mansyar/rafiq/releases/tag/v1.5.0
- **Release run:** https://github.com/mansyar/rafiq/actions/runs/47213201242

## Result

PR #21 merged with a merge commit, `main` was synced, the local and remote release branches were deleted, and `v1.5.0` published all Windows, macOS, and Linux assets plus `latest.json` and updater signatures. The published Windows NSIS installer installed successfully and reported `Rafiq v1.5.0`; a schema-v4 database reopened without a new migration.

## Merge and branch cleanup

| Check | Result |
| --- | --- |
| `gh pr merge 21 --merge` | `MERGED` at 2026-12-03T21:16:55Z |
| Merge commit | `d459782ffb8de8c3c9470226d1a2088d05d9fb99` |
| `git pull --ff-only origin main` | Fast-forward `e15b968..d459782` |
| Local branch | `chore/20261203-release-150` deleted with `git branch -d` |
| Remote branch | Deleted from `origin` |
| Worktree | Clean; `main` matched `origin/main` |

## Publication

The tag workflow `47205026287` published Ubuntu and macOS assets but the Windows job failed while writing the prerelease changelog body to `GITHUB_OUTPUT` (Windows CRLF delimiter handling). PR #22 repaired the output writer and added a tag-dispatch path; it merged as `8078f5d6f0ff43248896a7bed992a56e8f50c3d5`.

The repair run `47213201242` was dispatched against `main` with `tag=v1.5.0`. It checked out the tagged source, preserved the existing published release, and succeeded on all three operating systems:

| Job | Result |
| --- | --- |
| `release (windows-latest)` | success |
| `release (macos-latest)` | success |
| `release (ubuntu-latest)` | success |

The tag was not moved. The release body still contains the full 27-line `## [1.5.0] - 2026-12-03` changelog section.

## Published assets

| Asset | Bytes |
| --- | ---: |
| `latest.json` | 7,389 |
| `Rafiq_1.5.0_x64-setup.exe` | 8,897,101 |
| `Rafiq_1.5.0_x64-setup.exe.sig` | 432 |
| `Rafiq_1.5.0_aarch64.dmg` | 11,560,640 |
| `Rafiq_1.5.0_aarch64.app.tar.gz` | 11,762,512 |
| `Rafiq_1.5.0_aarch64.app.tar.gz.sig` | 420 |
| `Rafiq_1.5.0_amd64.AppImage` | 97,008,120 |
| `Rafiq_1.5.0_amd64.AppImage.sig` | 436 |
| `Rafiq_1.5.0_amd64.deb` | 14,220,436 |
| `Rafiq_1.5.0_amd64.deb.sig` | 428 |
| `Rafiq-1.5.0-1.x86_64.rpm` | 14,225,928 |
| `Rafiq-1.5.0-1.x86_64.rpm.sig` | 432 |

`latest.json` reports version `1.5.0` and eight platform entries: `linux-x86_64`, `linux-x86_64-appimage`, `linux-x86_64-deb`, `linux-x86_64-rpm`, `darwin-aarch64`, `darwin-aarch64-app`, `windows-x86_64`, and `windows-x86_64-nsis`. The Windows signature in both Windows entries equals `Rafiq_1.5.0_x64-setup.exe.sig`; the signature decodes to a 324-byte minisign signature from the Tauri secret key.

PR #18 (`react-i18next` 17 -> 18) was already merged at `e15b968d5a911c470b4ff602ad7fe8aac538d9ca` before the release branch was cut.

## Published Windows installer smoke

| Field | Value |
| --- | --- |
| Installer SHA-256 | `77AC1C29AC1EE0DE49762610CB3121AEB66A28C708F9422E6EB3E5A5ED5965B9` |
| Install command | `Rafiq_1.5.0_x64-setup.exe /S` |
| Install exit code | 0 |
| Installed path | `%LOCALAPPDATA%\Rafiq\rafiq.exe` |
| File version | 1.5.0 |
| Product version | 1.5.0 |
| Authenticode | `NotSigned` (expected; updater artifacts are signed) |

The installer was launched against an isolated copy of the existing application data (`TAURI_E2E_APP_DATA_DIR`), with WebView2 CDP enabled for inspection.

| Check | First launch | Restart |
| --- | --- | --- |
| Sidebar | `Rafiq v1.5.0` | `Rafiq v1.5.0` |
| Today prayers | Fajr, Dhuhr, Asr, Maghrib, Isha | Fajr, Dhuhr, Asr, Maghrib, Isha |
| Page URL | `http://tauri.localhost/` | `http://tauri.localhost/` |
| Console errors | none | none |
| Page errors | none | none |
| Schema | migrated from v3 to v4 | stayed v4 |
| Settings rows | 11 preserved | 11 preserved |
| Prayer-log rows | 4 preserved | 4 preserved |
| Quran tables | created empty | unchanged |

Smoke artifacts:

- `.conductor/evidence/release-150/published-smoke.json`
- `.conductor/evidence/release-150/published-smoke-restart.json`
- `.conductor/evidence/release-150/published-1.5.0.png`
- `.conductor/evidence/release-150/db-after-first.json`
- `.conductor/evidence/release-150/db-after-restart.json`

## Requirements

- FR-10: merge commit, tag `v1.5.0`, and three-OS publication.
- FR-11: NSIS, DMG, AppImage, deb, and rpm assets present.
- FR-12: `latest.json` and platform `.sig` assets present; Windows signature matches the manifest.
- FR-13: published Windows installer reports `Rafiq v1.5.0`; schema-v4 data opened without a new migration on restart.
- FR-16: release URL, merge SHA, tag, PR #18 status, and asset evidence recorded in the archive.
- AC-8, AC-9, AC-10, AC-12: passed.

## Deviations

- The initial tag run failed only in the Windows release-notes output step. The tagged source and app version were correct. PR #22 fixed the Windows output path and provided a dispatch route, and the replacement run succeeded on all three OSes without moving the tag.
