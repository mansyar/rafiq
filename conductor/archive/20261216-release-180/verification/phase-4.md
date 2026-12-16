# Phase 4 Verification - Merge, Tag `v1.8.0`, Publish, and Installer Smoke

- **Track:** `20261216-release-180` - Ship v1.8.0 "Pre-Prayer Reminder and Adhan Controls" release
- **Phase:** 4 - Merge on approval, tag, publish, verify, installer smoke
- **Status:** `verified`
- **Date:** `2026-12-16`
- **Merge commit:** `a0f6d5225fda7d8657f915dd12ccc4e0a9fe627d`
- **Tag:** `v1.8.0` (annotated tag object `44441be53960bd217cc89e8bfe087b191f8d90b3`, peeled `a0f6d5225fda7d8657f915dd12ccc4e0a9fe627d`)
- **PR:** https://github.com/mansyar/rafiq/pull/66
- **Release:** https://github.com/mansyar/rafiq/releases/tag/v1.8.0
- **Release run:** https://github.com/mansyar/rafiq/actions/runs/49765973290

## Result

After tower decision `CONDUCTOR_DECISION track=20261216-release-180 action=merge expect=merged,cleaned`, PR #66 was merged at the verified head `610d217d542cf7c3541ddf1ce72d68e9b23023e8` with the configured `merge` method (no `--admin`, `--auto`, or `--delete-branch`). Live PR state reported `MERGED` with `mergeCommit.oid = a0f6d5225fda7d8657f915dd12ccc4e0a9fe627d`, equal to fetched `origin/main`. Local and remote `chore/20261216-release-180` branches were deleted; the worktree was moved to detached `origin/main`.

Annotated tag `v1.8.0` was pushed on the merge commit and triggered Release workflow run `49765973290`, which succeeded on all three OS jobs. The GitHub Release is published (`isDraft: false`, `isPrerelease: false`) with all 12 expected assets. `latest.json` reports `version: "1.8.0"` with all 8 platform entries and valid signatures; the Windows NSIS manifest signature matches `Rafiq_1.8.0_x64-setup.exe.sig`.

The published Windows NSIS installer silently installed to `%LOCALAPPDATA%\Rafiq\rafiq.exe` with `FileVersion 1.8.0` and `ProductVersion 1.8.0`. Launching the installed exe against an isolated copy of the schema-v4 profile (never the real profile) started WebView2/CDP, rendered the Today page showing `Rafiq v1.8.0` and prayer times, reported `db_status.version = 4`, stayed alive, and produced no page or console errors. The app was then stopped cleanly.

Merge-push CI on `main` at the merge commit passed per job after one forced rerun of a flaky native-smoke job: CI run `49765413768` attempt 2 succeeded with 9 passed jobs and expected `Changed-line coverage (80%)` skipped on main push; E2E run `49765413771` passed 4/4 jobs.

## Merge

| Check | Result |
| --- | --- |
| PR #66 pre-merge state | `OPEN`, not draft, `MERGEABLE`, head `610d217d542cf7c3541ddf1ce72d68e9b23023e8` |
| Merge command | `gh pr merge https://github.com/mansyar/rafiq/pull/66 --merge --match-head-commit 610d217d542cf7c3541ddf1ce72d68e9b23023e8` |
| Merge method | `merge` |
| Live PR state after merge | `MERGED` |
| Merge commit | `a0f6d5225fda7d8657f915dd12ccc4e0a9fe627d` |
| `origin/main` at merge | `a0f6d5225fda7d8657f915dd12ccc4e0a9fe627d` |
| Branch cleanup | remote `chore/20261216-release-180` deleted; local branch deleted; no release-180 branch remains |
| Tower reports | `awaiting-merge` sent pre-merge; `merged` run-file transition written before queued report; `cleaned` written after all verification |

## Publication

Release workflow run `49765973290` (`push` on `v1.8.0`, head `a0f6d5225fda7d8657f915dd12ccc4e0a9fe627d`, conclusion `success`):

| Job | Result | Duration |
| --- | --- | ---: |
| `release (ubuntu-latest)` | `success` | 469 s |
| `release (windows-latest)` | `success` | 532 s |
| `release (macos-latest)` | `success` | 393 s |

GitHub Release https://github.com/mansyar/rafiq/releases/tag/v1.8.0 is published (`isDraft: false`, `isPrerelease: false`, `publishedAt: 2026-12-16T09:38:58Z`).

## Published Assets

All 12 assets downloaded and hashed in `.conductor/evidence/release-180/`.

| Asset | Bytes | SHA-256 |
| --- | ---: | --- |
| `latest.json` | 6,815 | `9A44622B906D83EC0BE65944C50F4E29A720473AAE8F0EAEA310EFF781D39062` |
| `Rafiq_1.8.0_x64-setup.exe` | 9,764,369 | `B5186A039D646837A8697DC5B4291AC131E6E14CE65146643650CF65B73E42D9` |
| `Rafiq_1.8.0_x64-setup.exe.sig` | 432 | `5EC5E8B15577B216BFF7C0E26490524D0ACB938D6CA7250846B0FCE4A8B22F11` |
| `Rafiq_1.8.0_aarch64.dmg` | 12,046,189 | `53881C0E50F06A781E2E8D3F36FBC65A9058FEF7795FA008E393DC74AD900291` |
| `Rafiq_1.8.0_aarch64.app.tar.gz` | 12,228,085 | `E8BC9103B3F88EA6C6B71389853A17E1B3AA87687D5692B7907ED8369123DE02` |
| `Rafiq_1.8.0_aarch64.app.tar.gz.sig` | 420 | `FC7B6D0C0E028A7907E303D92C303B13D69389528BB45C11FC776EB81D6F15BC` |
| `Rafiq_1.8.0_amd64.AppImage` | 97,696,248 | `0254A9CA41211BFC686562108F3BF858C6C0AB3D2B4EB4A5745FEB3C14AA27B2` |
| `Rafiq_1.8.0_amd64.AppImage.sig` | 436 | `AA94A0423FE044F08585BD1B7F210AE15B32E5CFB5705E0BE2211D938AF0C030` |
| `Rafiq_1.8.0_amd64.deb` | 14,863,704 | `A9E6C13E385C9C3488828ED252DCC6AA66B0BAB932210D16190E34C83173C2B3` |
| `Rafiq_1.8.0_amd64.deb.sig` | 428 | `C7A97186E86B11BF465754F8B28BB4F3A8AB3B48076E6FBF8B8A4F46DF66603E` |
| `Rafiq-1.8.0-1.x86_64.rpm` | 14,869,232 | `9F31C73EF49CF0049B3DFDF1F1F0DE3662DAC6EBB6CD5F0584F18172B59242F1` |
| `Rafiq-1.8.0-1.x86_64.rpm.sig` | 432 | `B5A0332A080AC34CA9893981F96536C3D3771122E44D2CF3574700A359EF64CC` |

`latest.json` verification (`latest-verify.json`, exit `0`):
- `version: "1.8.0"`, `pub_date: "2026-12-16T09:55:37.668Z"`, release notes length 2,140 characters (the extracted `[1.8.0]` section).
- All 8 platforms present and mapped to published assets: `darwin-aarch64`, `darwin-aarch64-app`, `linux-x86_64`, `linux-x86_64-appimage`, `linux-x86_64-deb`, `linux-x86_64-rpm`, `windows-x86_64`, `windows-x86_64-nsis`.
- Every platform signature is present and byte-equal to its downloaded `.sig` asset. The `windows-x86_64-nsis` signature equals `Rafiq_1.8.0_x64-setup.exe.sig`.

## Published Windows Installer Smoke

| Field | Value |
| --- | --- |
| Installer SHA-256 | `B5186A039D646837A8697DC5B4291AC131E6E14CE65146643650CF65B73E42D9` |
| Install command | `Rafiq_1.8.0_x64-setup.exe /S /D=C:\Users\Ansyar\AppData\Local\Rafiq` |
| Install exit code | `0` |
| Installed path | `%LOCALAPPDATA%\Rafiq\rafiq.exe` (`23,159,296` bytes) |
| FileVersion | `1.8.0` |
| ProductVersion | `1.8.0` |
| Authenticode | `NotSigned` (expected; updater artifacts are signed) |
| Bundled packs in install | `assets\packs\cities.rafiqpack` 78,799; `daily-hijri.rafiqpack` 28,599; `quran.rafiqpack` 1,326,538 |
| Uninstall registry | DisplayVersion `1.8.0`, InstallLocation `C:\Users\Ansyar\AppData\Local\Rafiq` |
| Isolated data dir | `C:\Users\Ansyar\AppData\Local\Temp\rafiq-release-180-smoke-data-default` (copy of `%APPDATA%\com.rafiqcompanion.app`) |
| DB before launch | schema `4`; 7 tables (`meta`, `prayer_log`, `quran_bookmarks`, `quran_progress`, `quran_surah_notes`, `recitation`, `settings`); 6 prayer_log rows |
| DB after launch | schema `4`; same 7 tables; same 6 prayer_log rows |
| Launch env | `TAURI_E2E_APP_DATA_DIR=<isolated copy>`, `WEBVIEW2_USER_DATA_FOLDER=<isolated copy>\webview2`, `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=64923` |
| CDP | Connected, `Edg/159.0.4402.55` |
| App page | `http://tauri.localhost/`, title `Rafiq — Muslim Companion` |
| Rendered content | Today page with `Rafiq v1.8.0`, Hijri date, `Prayer times`, Fajr/Dhuhr/Asr/Maghrib/Isha, Daily Reflection |
| IPC `db_status` | `{"path":"C:\\Users\\Ansyar\\AppData\\Local\\Temp\\rafiq-release-180-smoke-data-default\\rafiq.db","version":4}` |
| Process alive after render | Yes (pid `44104` remained alive before clean stop) |
| Page / console errors | `[]` / `[]` |
| Startup log | `.conductor/evidence/release-180/smoke-default/installed-app.log` (0 bytes; no panic or stderr) |
| Screenshot | `.conductor/evidence/release-180/smoke-default/installed-app.png` |
| Real profile | Never launched against; used only as the source of the isolated copy |

Note: an initial plain `/S` invocation honored a stale NSIS registry `InstallLocation` left by an earlier temp-prefix smoke (`%TEMP%\rafiq-installed-smoke-2026-12-09T03-18-00-117Z\install`); that temp-prefix smoke also passed (`.conductor/evidence/release-180/smoke/`). Because the release check must validate the normal installed path, the installer was re-run with explicit `/S /D=%LOCALAPPDATA%\Rafiq`, which installed 1.8.0 to the default path and updated the uninstall registry to it. The real `%APPDATA%` data was not modified.

## Merge-Push CI on `main` (`a0f6d5225fda7d8657f915dd12ccc4e0a9fe627d`)

CI run `49765413768` attempt 1 failed only `Windows native smoke (migration + IPC)` with `restore_backup read-back actual settings 4 vs expected 3`; this was a flaky smoke read-back at the same commit (the installed-package smoke and PR CI passed). `gh run rerun 49765413768 --failed` was run with no source changes; attempt 2 concluded `success`.

| Job | Conclusion | Duration |
| --- | --- | ---: |
| `Frontend (biome, tsc, vitest)` | `success` | 40 s |
| `Rust lint (fmt, clippy)` | `success` | 105 s |
| `Rust test + coverage` | `success` | 140 s |
| `Accessibility (axe, Chromium)` | `success` | 79 s |
| `Dependency audit (Cargo, npm)` | `success` | 18 s |
| `Changed-line coverage (80%)` | `skipped` (expected on main push) | n/a |
| `Windows native smoke (migration + IPC)` | `success` | 282 s |
| `Windows native smoke (installed package)` | `success` | 340 s |
| `macOS native smoke (launch + migration)` | `success` | 567 s |
| `Linux native smoke (WebDriver, Xvfb)` | `success` | 163 s |

E2E run `49765413771` (attempt 1, conclusion `success`):

| Job | Conclusion | Duration |
| --- | --- | ---: |
| `E2E (windows-latest · Vite + mock)` | `success` | 153 s |
| `E2E (ubuntu-latest · Vite + mock)` | `success` | 99 s |
| `E2E (macos-15-intel · Vite + mock · shard 1/2)` | `success` | 171 s |
| `E2E (macos-15-intel · Vite + mock · shard 2/2)` | `success` | 284 s |

## Requirements Coverage

- `FR-7`: PR merged with merge commit; annotated tag `v1.8.0`; release workflow green on all 3 OSes; published release with 12 assets and verified `latest.json` - verified.
- `AC-5`: merge-push CI on `main` at the merge commit green per job (10 CI jobs incl. Accessibility (axe, Chromium) and macOS native smoke; 4 E2E jobs; Changed-line coverage skipped as expected) - verified (attempt 2 after flaky native-smoke rerun).
- `AC-6`: published Windows installer installed, FileVersion 1.8.0, launched against isolated schema-v4 data, startup/content/db_status/alive verified - verified.
- `AC-7`: archive/metadata/evidence recorded; branches cleaned; report transitions written before reports - verified.

## Evidence Paths

- This report: `conductor/archive/20261216-release-180/verification/phase-4.md`
- Release metadata and verification: `.conductor/evidence/release-180/release-view.json`, `latest-verify.json`, `latest.json`, `Rafiq_1.8.0_x64-setup.exe`, `Rafiq_1.8.0_x64-setup.exe.sig`, all downloaded release assets
- GitHub Actions evidence: `.conductor/evidence/release-180/release-run.json`, `main-ci-run.json`, `main-e2e-run.json`
- Installer smoke: `.conductor/evidence/release-180/smoke-default/result.json`, `db-before.json`, `db-after.json`, `installed-app.png`, `installed-app.log`; harness `.conductor/evidence/release-180/installer-smoke.mjs`; earlier temp-prefix smoke in `.conductor/evidence/release-180/smoke/`

## Deviations

- Merge-push `Windows native smoke (migration + IPC)` needed one failed-job rerun (attempt 2) for a flaky `restore_backup` settings read-back; no source changes and all jobs then passed.
- Plain `/S` initially honored the stale NSIS InstallLocation from a prior temp smoke; the default-path install was then completed with `/S /D=%LOCALAPPDATA%\Rafiq` and used for the recorded smoke. Real profile data was never modified.

## Primary Verification

- Merge proof: live PR `MERGED`, `mergeCommit.oid == origin/main == a0f6d5225fda7d8657f915dd12ccc4e0a9fe627d`.
- Release proof: run `49765973290` success (3/3 jobs); release published non-draft; `latest-verify.json` `ok: true`, 12 assets, 8 platform entries, all signatures match `.sig` files.
- Installer proof: FileVersion/ProductVersion `1.8.0`, install exit 0, isolated schema-v4 launch rendered `Rafiq v1.8.0`, `db_status.version = 4`, alive, zero errors.
- Main CI proof: CI run `49765413768` attempt 2 `success` (9 passed + 1 expected skipped); E2E run `49765413771` `success` (4/4).
