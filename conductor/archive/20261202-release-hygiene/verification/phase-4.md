# Phase 4 Verification — Documentation, Packaged CSP Smoke, and Final Gate

- **Track:** `20261202-release-hygiene`
- **Phase:** 4 of 4
- **Branch:** `chore/20261202-release-hygiene`
- **Date:** 2026-12-02
- **Phase base commit:** `ab5f2d4`
- **Covers:** FR-4, FR-10, FR-11, NFR-1, NFR-2, NFR-4, NFR-6, NFR-7, AC-4, AC-11, AC-12

## Result

`verified`. The documentation names the real development command and the canonical
attribution file, the changelog records the user-visible changes under `Unreleased`
with no version bump, an unsigned packaged build produced MSI and NSIS bundles, and
the packaged executable was driven over the WebView2 DevTools protocol with console
and page-error capture: the production CSP from the tracked base configuration is
enforced at runtime, and in-app navigation raised zero console messages and zero page
errors. The full configured gate passed.

## Documentation changes

Diff: `README.md +14/−2`, `conductor/workflow.md +8/−6` (commands/attribution) and
`+1/−1` (test-count correction), `e2e/README.md +1/−1`, `CHANGELOG.md +3`.

| File | Change |
| --- | --- |
| `README.md` | Getting Started runs `pnpm install` then `pnpm tauri:dev`; the Development list describes it as the full desktop shell under the isolated development CSP; new “Licensing and attribution” section names the root `ATTRIBUTION.md` as the canonical record for code, Quran Arabic and translation editions, recitation and adhan audio, fonts, city data, and daily/Hijri content, and requires an entry before bundling new content. |
| `conductor/workflow.md` | `commands.dev` is `"pnpm tauri:dev"`; the Daily Development block starts the app with `pnpm tauri:dev` and the isolated development CSP note; services note says `pnpm tauri:dev` is manual; deployment step 3 builds from the tracked base `src-tauri/tauri.conf.json` plus updater artifacts (the `tauri.release.json` overlay reference is gone); release checklist points at the root `ATTRIBUTION.md`; the gate paragraph now states 300 Rust tests (173 `rafiq-core`, 121 app unit, 6 integration) instead of the stale 251 (167/78/6). |
| `e2e/README.md` | Native opt-in line boots `pnpm tauri:dev -- --port 1420` (the isolated development CSP); the stale "8 specs" count now reads 9 spec files / 46 tests. |
| `CHANGELOG.md` | `Unreleased → Changed`: strict CSP from the base config with `pnpm tauri:dev` for development; canonical `ATTRIBUTION.md` plus the redistributable Rowwad / The Clear Quran / Kemenag translation reconciliation. `Unreleased → Fixed`: sidebar version now comes from Tauri `getVersion()`. No version heading added or changed. |

Truth check of the documented commands:

```text
tauri:dev = tauri dev --config src-tauri/tauri.dev.json
dev CSP   = base CSP + script-src 'unsafe-eval' + connect-src http://localhost:1420 ws://localhost:1420
```

Stale-reference search over the four live docs (exit 1 = no matches):

```text
$ rg -n "tauri\.release\.json|Rafiq v0\.1\.0|pnpm tauri dev" README.md conductor/workflow.md CHANGELOG.md e2e/README.md
RG_EXIT=1
```

The only historical mentions of “Saheeh International” are inside the released
`1.0.0` and `1.0.0-rc.1` changelog sections; released history is intentionally left
untouched (see Limitations).

## Gate

Configured command:

```bash
pnpm verify && pnpm build && pnpm e2e && pnpm tauri build --config .conductor/evidence/tauri-unsigned.json
```

| Stage | Result | Evidence |
| --- | --- | --- |
| `pnpm verify` (Biome, `tsc --noEmit`, Vitest, rustfmt, Clippy `-D warnings`, `cargo test --workspace`) | exit 0 | `.conductor/evidence/phase-4-verify.log` |
| `pnpm build` | exit 0 | `.conductor/evidence/phase-4-build.log` |
| `pnpm e2e` | exit 0, 46 passed (1.4 m) | `.conductor/evidence/phase-4-e2e.log` |
| `pnpm tauri build --config .conductor/evidence/tauri-unsigned.json` | exit 0, release profile 1 m 26 s | `.conductor/evidence/phase-4-package.log` |

Exact gate totals:

- **Biome:** `Checked 145 files in 318ms. No fixes applied.` and `Found 1 warning.`
  — `e2e\recitation.spec.ts:285:25 lint/correctness/noUnusedFunctionParameters
  FIXABLE`, pre-existing at the phase base and already reported in phase 3. It is a
  warning, not an error; Biome exits 0 and the file is outside this phase's edit
  scope.
- **TypeScript:** `tsc --noEmit` clean.
- **Vitest:** `Test Files 32 passed (32)`, `Tests 284 passed (284)`.
- **Rust static:** `cargo fmt --all --check` clean; workspace Clippy with
  `-D warnings` clean.
- **Rust tests:** 300 passed, 0 failed — 121 app unit, 6 integration,
  173 `rafiq-core`; doc-tests 0.
- **Frontend build:** `✓ built in 6.55s`; largest chunk `index-DkxNKJHy.js`
  473.21 kB (gzip 142.90 kB), CSS 65.64 kB.
- **E2E:** 46 tests across the Chromium project, all passed.

Coverage (`pnpm exec vitest run --coverage`, exit 0, `.conductor/evidence/phase-4-coverage.log`):

| Metric | Coverage | Covered / Total |
| --- | --- | --- |
| Statements | 82.50% | 811 / 983 |
| Branches | 77.97% | 531 / 681 |
| Functions | 76.12% | 236 / 310 |
| Lines | 83.91% | 767 / 914 |

## Packaged build (unsigned)

Built from the tracked base configuration with the evidence-only overlay
`{"bundle":{"createUpdaterArtifacts":false}}`, so no signing key was needed and no
updater signature was produced.

```text
Compiling rafiq v1.2.0 … Finished `release` profile [optimized] target(s) in 1m 26s
Built application at: src-tauri\target\release\rafiq.exe
Finished 2 bundles at:
  …\bundle\msi\Rafiq_1.2.0_x64_en-US.msi     10,006,528 bytes
  …\bundle\nsis\Rafiq_1.2.0_x64-setup.exe     7,532,027 bytes
```

Signature audit: `rafiq.exe`, the MSI, and the NSIS setup are all
`AuthenticodeStatus = NotSigned`; no `*.sig` files exist under `bundle/`. This is the
expected unsigned evidence build, not a release artifact.

## Packaged-WebView2 CSP smoke

Method: launched the packaged `src-tauri\target\release\rafiq.exe` with
`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222`, attached with
Playwright `chromium.connectOverCDP()` from the repo's installed `@playwright/test`
1.62.1 (scripts under `.conductor/evidence/`), waited 2,500 ms for the render, and
recorded every `console` message and `pageerror` event.

Session 1 — CSP enforcement probes (`phase-4-smoke.json`):

- Page: `http://tauri.localhost/`, title `Rafiq — Muslim Companion`; `#root`
  innerHTML 16,565 characters, shell text `Rafiq / Muslim Companion / Today / Quran /
  Log / Calendar / Settings / Rafiq v1.2.0` — the packaged app renders and reports
  the real version from `getVersion()`.
- Injected inline `<script>`: blocked (`inlineScriptBlocked=true`).
- Injected inline `onclick` handler: blocked (`inlineHandlerBlocked=true`).
- Cross-origin `fetch('https://example.com/…')`: blocked (`connectSrcBlocked=true`).
- `pageErrorCount = 0`.
- `consoleCount = 4`, all four caused by the deliberate probes and each quoting the
  live policy, which proves the runtime CSP came from the base configuration:

  ```text
  Executing inline script violates … 'script-src 'self' 'sha256-x9s1XJitNdWZatHvOpbYxWSf63izt9ViMKqMLcL8n9U=' 'sha256-yA8T4CyLkI1Swb24tAZ+7v5YSFjSMHh2crAHeUm5U/8=''
  Executing inline event handler violates … the same 'script-src' directive
  Connecting to 'https://example.com/phase4-csp-probe' violates … "connect-src 'self' ipc: http://ipc.localhost"
  Fetch API cannot load https://example.com/phase4-csp-probe. Refused to connect … CSP
  ```

  The two `sha256-…` sources are Tauri's own bootstrap-script hashes; `unsafe-eval`
  and the localhost HMR origins exist only in `tauri.dev.json` and are absent here.

Session 2 — plain in-app navigation (`phase-4-smoke-nav.json`):

- `Today` (`/`) → `Quran` (`/quran`, 114 surahs list) → `Settings` (`/settings`,
  preferences, language, method, location).
- `consoleCount = 0`, `pageErrorCount = 0` across all three routes.
- No error dialog, blank frame, or dev overlay; screenshots
  `.conductor/evidence/phase-4-packaged.png` (Today) and
  `phase-4-packaged-nav.png` (Settings) show fully rendered UI.

Smoke checklist:

- [x] Packaged executable launches and stays running on Windows/WebView2.
- [x] Application shell renders with navigation and the dynamic version string.
- [x] Strict CSP enforced: inline script, inline handler, and cross-origin connect
      all blocked; no app-originated CSP violations.
- [x] Navigation across Today, Quran, and Settings with zero console/page errors.
- [x] Prayer times render in the packaged shell (Melbourne, Muslim World League,
      `Australia/Melbourne`, six daily times plus the next-prayer badge).
- [x] Manual process cleanup: only the executable started for this smoke and its
      WebView2 children were terminated (PID recorded in `phase-4-smoke.pid`), port
      9222 confirmed free afterwards.
- [x] Recitation playback inside the packaged binary was driven in the primary
      smoke: `http://tauri.localhost/quran/1` loaded the cached Al-Fatiha audio,
      the footer transitioned from `Ready` to `1 : 1` with zero console messages
      and zero page errors, and the player reached audio ready state 4. Evidence:
      `.conductor/evidence/phase-4-recitation-smoke.{log,mjs}` and
      `phase-4-packaged-recitation.png`.

## Primary verification

The primary reran the exact phase gate independently at `f802773`:

```bash
pnpm verify && pnpm build && pnpm e2e && pnpm tauri build --config .conductor/evidence/tauri-unsigned.json
```

Exit `0`, elapsed `359.15 s`. Results: Biome 145 files with only the pre-existing
`e2e/recitation.spec.ts:285` warning, tsc clean, Vitest 32 files / 284 tests,
rustfmt and workspace Clippy `-D warnings` clean, Rust 300 passed (121 app + 6
integration + 173 core), production build succeeded, Playwright 46 passed, and
the unsigned Tauri build produced the MSI and NSIS bundles.

The primary also verified both packaged screenshots with vision analysis (Today
fully rendered with six Melbourne prayer times; Settings rendered with no error
overlay), reran the packaged recitation flow (`RECITATION_EXIT=0`, zero console
messages, zero page errors, process removed), checked the version proof
`1.2.0 1.2.0`, and confirmed the secret scan returned no tracked key files.
The only Phase 4 correction was the live E2E count (9 specs / 46 tests) in
`e2e/README.md`; it does not affect the gate.

## Hygiene checks

```text
git diff --check                → exit 0 (no whitespace errors)
git status --porcelain          → empty (evidence artifacts are gitignored)
git ls-files | rg -i "\.(pem|key|p12|pfx)$|tauri\.key$"  → no matches, exit 0
node -e "…package.json, tauri.conf.json versions…"       → 1.2.0 1.2.0
```

Version proof: `package.json` and `src-tauri/tauri.conf.json` both report `1.2.0`;
the diff against `ab5f2d4` touches no version field, `Cargo.toml` manifests, or
lockfiles, and the changelog adds only an `Unreleased` subsection.

## Limitations

- Signing and updater artifacts are out of scope for this phase: the unsigned
  evidence build uses `createUpdaterArtifacts: false`, and exact signed packaging
  remains an interactive-key exception for the release workflow.
- Signed packaging was not exercised interactively because the updater key needs
  a password; the unsigned evidence build covers the packaged CSP and UI smoke.
- The released `1.0.0` / `1.0.0-rc.1` changelog sections still name the superseded
  “Saheeh International” edition; they are immutable release history and were not
  rewritten. The `Unreleased` section records the reconciliation.
- The single Biome warning at `e2e/recitation.spec.ts:285` predates this track and is
  non-blocking; fixing it would require editing application test code, which this
  phase forbids.

## Task status

- [x] P4.T1 — development command and canonical attribution documented
  - [x] P4.T1.1
  - [x] P4.T1.2
- [x] P4.T2 — Unreleased changelog entries, no version bump
  - [x] P4.T2.1
- [x] P4.T3 — packaged application proven under the strict CSP
  - [x] P4.T3.1 (unsigned bundles)
  - [x] P4.T3.2
  - [x] P4.T3.3 (packaged recitation playback driven; zero console/page errors)
- [x] P4.T4 — full gate and integrated evidence
  - [x] P4.T4.1
  - [x] P4.T4.2
  - [x] P4.T4.3
