# Phase 4 Verification — Merge, Tag `v1.6.1`, Publish, and Installer Smoke

- **Track:** `20261206-release-161` — Release 1.6.1 - Freshness and Restore Sync
- **Phase:** 4 — Merge, Tag `v1.6.1`, Publish, and Verify Installer
- **Status:** `verified`
- **Date:** `2026-12-07`
- **Merge commit:** `d56c9493615f99034bfc5ec6fae9c8090a68a565`
- **Tag:** `v1.6.1`
- **PR:** https://github.com/mansyar/rafiq/pull/31
- **Release:** https://github.com/mansyar/rafiq/releases/tag/v1.6.1
- **Release run:** https://github.com/mansyar/rafiq/actions/runs/47760149670

## Result

PR #31 passed all 11 CI checks (`rust`, `frontend`, `accessibility`, `audit`, `diff-coverage`, 3-OS `e2e`, `native-smoke`, `native-smoke-macos`, `native-smoke-linux`) at `8a0bb00`, merged into `main` with a merge commit after explicit user approval, `main` fast-forwarded cleanly, and `chore/20261206-release-161` was deleted locally and on `origin`. Annotated tag `v1.6.1` on `d56c949` succeeded on the first attempt across all three OSes in 5m 47s, publishing all 12 expected assets (`NSIS`, `DMG`, `.app.tar.gz`, `AppImage`, `deb`, `rpm`, `latest.json`, and all 5 `.sig` files). The published Windows NSIS installer installed cleanly, reported `Rafiq v1.6.1`, and opened and restarted against an isolated copy of existing schema-v4 data without triggering a migration or creating any snapshot.

## Merge and Branch Cleanup

| Check | Result |
| --- | --- |
| PR #31 CI checks (`8a0bb00`) | 11/11 passed (incl. `Accessibility (axe, Chromium)`, Windows/macOS/Linux native smoke, 3-OS E2E) |
| Merge method | `merge` (`expectedHeadSha: 8a0bb002a51cf3b68d0978b92e63b2e9a8aacf1c`) -> `merged` |
| Merge commit | `d56c9493615f99034bfc5ec6fae9c8090a68a565` |
| `git merge --ff-only origin/main` | Fast-forward `5ed82d8..d56c949` |
| Local branch | `chore/20261206-release-161` deleted with `git branch -d` |
| Remote branch | `chore/20261206-release-161` deleted from `origin` |
| Worktree | Clean; `main` matched `origin/main` |

## Publication

Annotated tag `v1.6.1` was created on `d56c9493615f99034bfc5ec6fae9c8090a68a565` and pushed to `origin`, triggering run `47760149670` (5m 47s total, `2026-12-07T05:58:05Z` → `2026-12-07T06:03:52Z`, first-try green on all three OSes):

| Job | Result |
| --- | --- |
| `release (ubuntu-latest)` | `success` |
| `release (macos-latest)` | `success` |
| `release (windows-latest)` | `success` |

The GitHub Release (`https://github.com/mansyar/rafiq/releases/tag/v1.6.1`) is published (`isDraft: false`, `isPrerelease: false`) with the exact 10-line `## [1.6.1] - 2026-12-07` changelog body.

## Published Assets

| Asset | Bytes |
| --- | ---: |
| `latest.json` | 6,040 |
| `Rafiq_1.6.1_x64-setup.exe` | 9,073,364 |
| `Rafiq_1.6.1_x64-setup.exe.sig` | 432 |
| `Rafiq_1.6.1_aarch64.dmg` | 11,844,071 |
| `Rafiq_1.6.1_aarch64.app.tar.gz` | 12,041,203 |
| `Rafiq_1.6.1_aarch64.app.tar.gz.sig` | 420 |
| `Rafiq_1.6.1_amd64.AppImage` | 97,364,472 |
| `Rafiq_1.6.1_amd64.AppImage.sig` | 436 |
| `Rafiq_1.6.1_amd64.deb` | 14,614,482 |
| `Rafiq_1.6.1_amd64.deb.sig` | 428 |
| `Rafiq-1.6.1-1.x86_64.rpm` | 14,619,415 |
| `Rafiq-1.6.1-1.x86_64.rpm.sig` | 432 |

`latest.json` reports `version: "1.6.1"` with all 8 platform entries (`darwin-aarch64`, `darwin-aarch64-app`, `linux-x86_64`, `linux-x86_64-appimage`, `linux-x86_64-deb`, `linux-x86_64-rpm`, `windows-x86_64`, `windows-x86_64-nsis`). Both Windows manifest signatures exactly match `Rafiq_1.6.1_x64-setup.exe.sig` (decoding to a 324-byte minisign signature).

## Published Windows Installer Smoke

| Field | Value |
| --- | --- |
| Installer SHA-256 | `30190484DAD333BEFA3BAB72F7C2B852AE4BA1313E13C896BC1984E72724A91C` |
| Install command | `Rafiq_1.6.1_x64-setup.exe /S` |
| Install exit code | `0` |
| Installed path | `%LOCALAPPDATA%\Rafiq\rafiq.exe` |
| File version | `1.6.1` |
| Product version | `1.6.1` |
| Authenticode | `NotSigned` (expected; updater artifacts are signed) |

The installed binary was launched and restarted against an isolated temporary copy of `%APPDATA%\com.rafiqcompanion.app` (`TAURI_E2E_APP_DATA_DIR`), inspected over WebView2 CDP (`Edg/158.0.4370.61`), leaving real user data untouched:

| Check | Before | First Launch | Restart |
| --- | --- | --- | --- |
| Sidebar version | — | `Rafiq v1.6.1` | `Rafiq v1.6.1` |
| Today prayers | — | Fajr, Dhuhr, Asr, Maghrib, Isha | Fajr, Dhuhr, Asr, Maghrib, Isha |
| Page URL | — | `http://tauri.localhost/` | `http://tauri.localhost/` |
| Console / Page errors | — | none | none |
| Schema version | `4` | `4` (no migration) | `4` (no migration) |
| Snapshots created | `0` | `0` | `0` |
| Row counts (`meta`/`settings`/`prayer_log`/`recitation`/`quran_bookmarks`/`quran_surah_notes`/`quran_progress`) | `1 / 11 / 6 / 83 / 0 / 0 / 2` | `1 / 11 / 6 / 83 / 0 / 0 / 2` | `1 / 11 / 6 / 83 / 0 / 0 / 2` |

Local evidence artifacts (gitignored under `.conductor/evidence/release-161/`):
- `.conductor/evidence/release-161/release-view.json`
- `.conductor/evidence/release-161/latest.json`
- `.conductor/evidence/release-161/db-before.json`
- `.conductor/evidence/release-161/db-after-first.json`
- `.conductor/evidence/release-161/db-after-restart.json`
- `.conductor/evidence/release-161/published-smoke.json`
- `.conductor/evidence/release-161/published-smoke-restart.json`
- `.conductor/evidence/release-161/published-1.6.1.png`

## Requirements Coverage

- `FR-9` / `AC-8`: PR #31 passed 11/11 checks, archived with `[x]`, merged with merge commit `d56c949`.
- `FR-10` / `AC-9`: Annotated tag `v1.6.1` on `d56c949` succeeded across Windows, macOS, and Linux (run `47760149670`).
- `FR-11` / `AC-10`: All 12 assets including `latest.json` (`1.6.1`, 8 platforms) and matching `.sig` files published; OS binaries unsigned, updater signed.
- `FR-12` / `AC-11`: Published Windows NSIS installer reported `Rafiq v1.6.1` and opened/restarted on schema-v4 data without migration or spurious snapshots.
- `FR-13` / `AC-12`: Release URL, merge SHA, tag, workflow status, asset list, and installer smoke results recorded in this archive report and `metadata.json`.

## Deviations

- None.
