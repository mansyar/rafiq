# Phase 4 Verification — Merge, Tag `v1.6.0`, Publish, and Installer Smoke

- **Track:** `20261206-release-160` — Release 1.6.0 - Resilience and Reach
- **Phase:** 4 — Merge, Tag `v1.6.0`, Publish, and Verify Installer
- **Status:** `verified`
- **Date:** `2026-12-06`
- **Merge commit:** `26c4d49ff1f97053545d04c3a8daf4ba0346c733`
- **Tag:** `v1.6.0`
- **PR:** https://github.com/mansyar/rafiq/pull/28
- **Release:** https://github.com/mansyar/rafiq/releases/tag/v1.6.0
- **Release run:** https://github.com/mansyar/rafiq/actions/runs/47575761018

## Result

PR #28 passed all 11 CI checks (`rust`, `frontend`, `accessibility`, `audit`, `diff-coverage`, 3-OS `e2e`, `native-smoke`, `native-smoke-macos`, `native-smoke-linux`) at `04acf33`, merged into `main` with a merge commit after explicit user approval, `main` fast-forwarded cleanly, and `chore/20261206-release-160` was deleted locally and on `origin`. Tag `v1.6.0` on `26c4d49` succeeded on the first attempt across all three OSes in 5m 32s, publishing all 12 expected assets (`NSIS`, `DMG`, `app.tar.gz`, `AppImage`, `deb`, `rpm`, `latest.json`, and all 5 `.sig` files). The published Windows NSIS installer installed cleanly, reported `Rafiq v1.6.0`, and opened and restarted against an isolated copy of existing schema-v4 data without triggering a migration or creating any snapshot.

## Merge and Branch Cleanup

| Check | Result |
| --- | --- |
| PR #28 CI checks (`04acf33`) | 11/11 passed (incl. `Accessibility (axe, Chromium)`, Windows/macOS/Linux native smoke, 3-OS E2E) |
| Merge method | `merge` (`expectedHeadSha: 04acf33408eadc20aa282ca24b49a2cb1c4159e5`) -> `MERGED` |
| Merge commit | `26c4d49ff1f97053545d04c3a8daf4ba0346c733` |
| `git merge --ff-only origin/main` | Fast-forward `af51954..26c4d49` |
| Local branch | `chore/20261206-release-160` deleted with `git branch -d` |
| Remote branch | `chore/20261206-release-160` deleted from `origin` |
| Worktree | Clean; `main` matched `origin/main` |

## Publication

Annotated tag `v1.6.0` was created on `26c4d49ff1f97053545d04c3a8daf4ba0346c733` and pushed to `origin`, triggering run `47575761018` (5m 32s total, first-try green on all three OSes):

| Job | Result |
| --- | --- |
| `release (ubuntu-latest)` | `success` |
| `release (macos-latest)` | `success` |
| `release (windows-latest)` | `success` |

The GitHub Release (`https://github.com/mansyar/rafiq/releases/tag/v1.6.0`) is published (`isDraft: false`, `isPrerelease: false`) with the exact 19-line `## [1.6.0] - 2026-12-06` changelog body.

## Published Assets

| Asset | Bytes |
| --- | ---: |
| `latest.json` | 7,067 |
| `Rafiq_1.6.0_x64-setup.exe` | 9,075,324 |
| `Rafiq_1.6.0_x64-setup.exe.sig` | 432 |
| `Rafiq_1.6.0_aarch64.dmg` | 11,833,713 |
| `Rafiq_1.6.0_aarch64.app.tar.gz` | 12,037,347 |
| `Rafiq_1.6.0_aarch64.app.tar.gz.sig` | 420 |
| `Rafiq_1.6.0_amd64.AppImage` | 97,368,568 |
| `Rafiq_1.6.0_amd64.AppImage.sig` | 436 |
| `Rafiq_1.6.0_amd64.deb` | 14,615,296 |
| `Rafiq_1.6.0_amd64.deb.sig` | 428 |
| `Rafiq-1.6.0-1.x86_64.rpm` | 14,620,677 |
| `Rafiq-1.6.0-1.x86_64.rpm.sig` | 432 |

`latest.json` reports `version: "1.6.0"` with all 8 platform entries (`darwin-aarch64`, `darwin-aarch64-app`, `linux-x86_64`, `linux-x86_64-appimage`, `linux-x86_64-deb`, `linux-x86_64-rpm`, `windows-x86_64`, `windows-x86_64-nsis`). Both Windows manifest signatures exactly match `Rafiq_1.6.0_x64-setup.exe.sig` (decoding to a 324-byte minisign signature).

## Published Windows Installer Smoke

| Field | Value |
| --- | --- |
| Installer SHA-256 | `4554D452364397A2E7791F4644DE7ABE87B2B30822CDD6FCF3451C6DDB89A7C3` |
| Install command | `Rafiq_1.6.0_x64-setup.exe /S` |
| Install exit code | `0` |
| Installed path | `%LOCALAPPDATA%\Rafiq\rafiq.exe` |
| File version | `1.6.0` |
| Product version | `1.6.0` |
| Authenticode | `NotSigned` (expected; updater artifacts are signed) |

The installed binary was launched and restarted against an isolated temporary copy of `%APPDATA%\com.rafiqcompanion.app` (`TAURI_E2E_APP_DATA_DIR`), inspected over WebView2 CDP (`Edg/158.0.4370.61`), leaving real user data untouched:

| Check | Before | First Launch | Restart |
| --- | --- | --- | --- |
| Sidebar version | — | `Rafiq v1.6.0` | `Rafiq v1.6.0` |
| Today prayers | — | Fajr, Dhuhr, Asr, Maghrib, Isha | Fajr, Dhuhr, Asr, Maghrib, Isha |
| Page URL | — | `http://tauri.localhost/` | `http://tauri.localhost/` |
| Console / Page errors | — | none | none |
| Schema version | `4` | `4` (no migration) | `4` (no migration) |
| Snapshots created | `0` | `0` | `0` |
| Row counts (`meta`/`settings`/`prayer_log`/`recitation`/`quran_bookmarks`/`quran_surah_notes`/`quran_progress`) | `1 / 11 / 6 / 83 / 0 / 0 / 2` | `1 / 11 / 6 / 83 / 0 / 0 / 2` | `1 / 11 / 6 / 83 / 0 / 0 / 2` |

Local evidence artifacts (gitignored under `.conductor/evidence/release-160/`):
- `.conductor/evidence/release-160/release-view.json`
- `.conductor/evidence/release-160/latest.json`
- `.conductor/evidence/release-160/db-before.json`
- `.conductor/evidence/release-160/db-after-first.json`
- `.conductor/evidence/release-160/db-after-restart.json`
- `.conductor/evidence/release-160/published-smoke.json`
- `.conductor/evidence/release-160/published-smoke-restart.json`
- `.conductor/evidence/release-160/published-1.6.0.png`

## Requirements Coverage

- `FR-9` / `AC-8`: PR #28 passed 11/11 checks, archived with `[x]` and `RM-13` retired, merged with merge commit `26c4d49`.
- `FR-10` / `AC-9`: Tag `v1.6.0` on `26c4d49` succeeded across Windows, macOS, and Linux (run `47575761018`).
- `FR-11` / `AC-10`: All 12 assets including `latest.json` (`1.6.0`, 8 platforms) and matching `.sig` files published; OS binaries unsigned, updater signed.
- `FR-12` / `AC-11`: Published Windows NSIS installer reported `Rafiq v1.6.0` and opened/restarted on schema-v4 data without migration.
- `FR-13` / `AC-12`: Release URL, merge SHA, tag, workflow status, asset table, and smoke results recorded in this archive report and `metadata.json`.

## Deviations

- None.
