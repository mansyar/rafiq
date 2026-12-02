# Phase 4 Verification: Merge, Publish, and Release Evidence

- **Date:** 2026-12-03
- **Status:** verified
- **Release:** `https://github.com/mansyar/rafiq/releases/tag/v1.4.0`

## Merge and tag

- PR: `https://github.com/mansyar/rafiq/pull/15`
- Merge: `876f8d8ef6286e0949ff705f3ecdb8bdc9579907` (`Merge pull request #15`)
- Tag: annotated `v1.4.0`, tag object `3780e92e678ca1630a5a81845ea11f5e2cab876d`
- Tag target: `876f8d8` (`git rev-parse "v1.4.0^{commit}"`)
- Local `main` fast-forwarded to `876f8d8`; the release branch was deleted locally and remotely.

## Release workflow

Run `46893597240` (`v1.4.0 Release`) completed successfully.

| OS | Result | Duration | Notes |
| --- | --- | --- | --- |
| Windows | pass | 8m59s | NSIS and updater signature uploaded |
| Ubuntu | pass | 7m25s | AppImage, deb, rpm and signatures uploaded |
| macOS | pass | 8m19s | DMG, app archive and signature uploaded; one failed job was rerun after the hosted runner was never acquired |

The first macOS job was cancelled with no steps after 15 minutes because a hosted runner was not allocated. `gh run rerun 46893597240 --failed` rebuilt only macOS; the rerun passed.

## Release assets

Present and published (not draft, not prerelease):

- `latest.json`
- Windows: `Rafiq_1.4.0_x64-setup.exe` (7,829,198 bytes) and `.sig`
- Linux: `Rafiq_1.4.0_amd64.AppImage`, `.deb`, `.rpm`, each with `.sig`
- macOS: `Rafiq_1.4.0_aarch64.dmg`, `Rafiq_aarch64.app.tar.gz`, and `.app.tar.gz.sig`

`latest.json` contains updater entries for `darwin-aarch64`, `darwin-aarch64-app`, `linux-x86_64`, `linux-x86_64-appimage`, `linux-x86_64-deb`, `linux-x86_64-rpm`, `windows-x86_64`, and `windows-x86_64-nsis`. Every entry has a non-empty signature.

OS binaries remain unsigned. Updater artifacts are signed.

## Published Windows installer smoke

Downloaded the published NSIS asset and installed it silently:

- Size: 7,829,198 bytes
- SHA-256: `7A11B1B817E02719BA8F08EC8E02A79567F489C5EF897D932007A54444F1EC2F`
- Silent install exit: 0
- Installed path: `%LOCALAPPDATA%\Rafiq\rafiq.exe`
- File version: `1.4.0`; product version: `1.4.0`; installed size: 26,412,032 bytes

Launched the installed application with WebView2 remote debugging and attached Playwright over CDP:

```json
{
  "url": "http://tauri.localhost/quran/1",
  "title": "Rafiq - Muslim Companion",
  "sidebar": "Rafiq Muslim Companion Today Quran Log Calendar Settings Rafiq v1.4.0",
  "versionOk": true,
  "prayerRows": ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"],
  "creditsOk": true,
  "consoleMessages": [],
  "pageErrors": []
}
```

The app navigated Today, Settings, attribution, Quran, and the reader at `/quran/1`. The script's pre-navigation surah-link count raced the list render and reported `0`; the reader navigation immediately afterwards succeeded. The process tree and temporary WebView2 profile were removed after the check.

## Result

FR-7, FR-8, FR-9, FR-10, FR-12, NFR-7, AC-3, AC-5 through AC-8, and AC-10 are satisfied. Registry and archive are consistent, and release evidence is recorded in the archive.
