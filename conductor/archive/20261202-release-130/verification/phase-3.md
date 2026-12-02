# Phase 3 Verification: Publish v1.3.0

- **Date:** 2026-12-02
- **Status:** verified

## Merge and tag

- PR: `https://github.com/mansyar/rafiq/pull/5`
- Merge commit: `72c4940` (`Merge pull request #5`)
- PR checks: Frontend, Rust/coverage, Ubuntu E2E, macOS E2E, and Windows E2E all passed before merge.
- Tag: annotated `v1.3.0` on `main`, pushed to `origin`.
- Version check on `main`: package/tauri/app/core/lock all `1.3.0`, `ok: true`.

## Release workflow

`v1.3.0 Release` run `46800093094` completed successfully:

| OS | Result | Duration |
| --- | --- | --- |
| Ubuntu | pass | 6m17s |
| macOS | pass | 7m42s |
| Windows | pass | 9m18s |

## Release assets

GitHub Release: `https://github.com/mansyar/rafiq/releases/tag/v1.3.0`
(published, not draft, not prerelease).

Present: `latest.json`, Windows NSIS setup plus `.sig`, Linux AppImage/deb/rpm
plus `.sig`, macOS `aarch64` DMG and `.app.tar.gz` plus `.sig`.

## Published installer smoke

Downloaded the published NSIS asset:

- Size: 7,513,812 bytes
- SHA-256: `1741F61F3770FE735A5FF0A09925782475B74B92A8F857258B1720C9A57022BC`
- File/product version: 1.3.0
- Silent install exit: 0
- Installed `%LOCALAPPDATA%\Rafiq\rafiq.exe` version: 1.3.0

Launched the installed app with WebView2 remote debugging and attached
Playwright over CDP:

```json
{
  "versionOk": true,
  "prayerRows": ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"],
  "creditsOk": true,
  "firstAyahHasMarker": true,
  "consoleMessages": [],
  "pageErrors": []
}
```

Sidebar: `Rafiq v1.3.0`. The app upgraded the existing 1.2.0 installation in
place and retained its data. The process was killed after the check.

## Notes

`latest.json` and `.sig` assets prove the updater signing path used the
repository secrets. Binaries remain unsigned as planned.
