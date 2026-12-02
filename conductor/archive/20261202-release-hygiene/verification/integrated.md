# Integrated Verification — 20261202-release-hygiene

- **Date:** 2026-12-02
- **Branch:** `chore/20261202-release-hygiene`
- **Base:** `df6c4e105fcaa542ae8f1816792104058e4f37de`
- **Verified HEAD:** `15366849701f09b284d0755628444c776fac856f`
- **Package version:** `1.2.0` (unchanged from base)
- **Evidence log:** `.conductor/evidence/integrated.log`

## Command

```bash
pnpm verify
pnpm build
pnpm e2e
pnpm exec vitest run --coverage
pnpm tauri build --config .conductor/evidence/tauri-unsigned.json
git diff --check
```

The command chain was run at `1536684` after all four phases were accepted.
Every step exited `0`; total elapsed time was **372.17 s**.

## Results

| Layer | Command | Result |
| --- | --- | --- |
| Static UI | `pnpm check` (Biome) | 145 files checked, 1 pre-existing non-blocking warning at `e2e/recitation.spec.ts:285` |
| Types | `pnpm exec tsc --noEmit` | clean |
| Unit UI | `pnpm test` (Vitest) | 32 files / **284 tests passed** |
| Format | `cargo fmt --all --check` | clean |
| Lint | `cargo clippy --workspace --all-targets --all-features -- -D warnings` | clean |
| Rust | `cargo test --workspace` | **300 passed**, 0 failed (121 app + 6 integration + 173 core) |
| Build | `pnpm build` | Vite production build passed; `index` 473.21 kB / 142.90 kB gzip |
| E2E | `pnpm e2e` | **46 Playwright tests passed** |
| Coverage | `pnpm exec vitest run --coverage` | 82.50% statements, 77.97% branches, 76.12% functions, 83.91% lines |
| Desktop bundle | `pnpm tauri build --config .conductor/evidence/tauri-unsigned.json` | release profile built; MSI **10,006,528 B**, NSIS **7,532,776 B** |
| Whitespace | `git diff --check` | exit 0 |

The coverage run prints the pre-existing mixed `vitest@4.1.10` /
`@vitest/coverage-v8@4.1.11` warning; the command exits 0. Branches and
functions remain legacy-global below 80%; every new code path in this track
(development CSP config, layout version states, attribution generator mapping)
is covered by new tests. No coverage threshold was lowered.

## Requirements coverage

| ID | Evidence | Status |
| --- | --- | --- |
| FR-1 | `src-tauri/tauri.conf.json` has a non-null production CSP; `src/lib/tauri-config.test.ts` asserts it | covered |
| FR-2 | Production policy allows only self, `ipc:`, `http://ipc.localhost`, `asset:`, `http://asset.localhost`, `data:` images/fonts; test rejects eval/localhost/remote | covered |
| FR-3 | `src-tauri/tauri.dev.json` adds only `http://localhost:1420`, `ws://localhost:1420`, and `script-src 'unsafe-eval'`; production test proves absence | covered |
| FR-4 | `pnpm tauri:dev` documented in README/workflow/`e2e/README.md`; phase and integration gates use the tracked production config | covered |
| FR-5 | Layout uses `getVersion()` and renders `Rafiq v<version>`; no hardcoded version remains | covered |
| FR-6 | Root `ATTRIBUTION.md` records code, city, Quran Arabic, translations, recitation, audio, fonts, daily, and Hijri content with source/basis/date | covered |
| FR-7 | Three asset attribution files are root pointers; `scripts/generate-quran.mjs` writes a pointer | covered |
| FR-8 | `product.md`, `tech-stack.md`, and `migration-report.md` align with root terms; Arabic public-domain claim corrected | covered |
| FR-9 | Translation table records the bundled Rowwad 1.0.19 mirror snapshot and Kemenag 1.0.1 via QuranEnc (current API 1.0.21 is not bundled); Clear Quran CC BY-ND 4.0; schema and ayah references unchanged | covered |
| FR-10 | Release-only overlay removed; base config is the sole production CSP; release workflow no longer merges an overlay | covered |
| FR-11 | No command/schema/calculation/scheduler/content identifier changes; only licensed translation text changed | covered |
| NFR-1 | Packaged unsigned Windows build launched and passed navigation, prayer-time, and recitation smoke | covered |
| NFR-2 | CSP checks read JSON from disk; no webview or host environment required | covered |
| NFR-3 | Layout tests cover pending, resolved, and rejected `getVersion()` | covered |
| NFR-4 | No dependency, runtime network source, telemetry, or persisted data added | covered |
| NFR-5 | Every attribution entry cites a source, basis, and 2026-12-02 verification date | covered |
| NFR-6 | Full configured gate passed with test counts increased by new tests | covered |
| NFR-7 | Tracked secret scan found no key/certificate files; no credentials added | covered |
| AC-1 | `tauri-config.test.ts` asserts non-null CSP plus IPC/asset directives | covered |
| AC-2 | Test rejects `unsafe-eval`, localhost, and remote origins in production | covered |
| AC-3 | Test proves dev HMR origins exist only in `tauri.dev.json` | covered |
| AC-4 | Docs name `pnpm tauri:dev`; config test distinguishes dev/prod | covered |
| AC-5 | `layout.test.tsx` mocks `9.9.9`, pending, and rejected versions; never shows `v0.1.0` | covered |
| AC-6 | Search finds no live `Rafiq v0.1.0` or hardcoded layout version | covered |
| AC-7 | Root attribution category audit with source, license, and date | covered |
| AC-8 | Pointer files plus generator assertion | covered |
| AC-9 | Docs reconciled; migration report conflicts marked resolved with dated notes | covered |
| AC-10 | Licensing table plus the `114 6236 114` dataset proof and existing Quran tests | covered |
| AC-11 | Unsigned packaged smoke: Today, Quran, Settings navigation; prayer times rendered; recitation played; CSP probe blocked inline script/handler and cross-origin fetch; zero page errors | covered (signed packaging environment-gated) |
| AC-12 | All six configured commands plus packaging, coverage, and diff check passed | covered |

## Packaged smoke

- Executable: `src-tauri/target/release/rafiq.exe`.
- WebView origin: `http://tauri.localhost/`; title `Rafiq - Muslim Companion`.
- Sidebar displayed `Rafiq v1.2.0`.
- Today rendered six Melbourne prayer times (MWL, Australia/Melbourne).
- Navigation Today → Quran (114 surahs) → Settings produced no console or page
  errors.
- Recitation at `/quran/1` transitioned `Ready` → `1 : 1`; audio
  `readyState: 4`; zero page errors.
- CSP enforcement probes: inline `<script>` blocked, inline `onclick` blocked,
  cross-origin `fetch` blocked; reported policy quotes the production
  `script-src 'self' ...` hashes and `connect-src 'self' ipc:
  http://ipc.localhost`.
- Screenshots: `.conductor/evidence/phase-4-packaged.png`,
  `phase-4-packaged-nav.png`, `phase-4-packaged-recitation.png`.
- The smoke process was terminated; no `rafiq` process remained and port 9222
  was free.

## Deviations and limitations

1. Signed packaging still requires the interactive updater-key password, so the
   integrated desktop build and smoke use the tracked unsigned overlay that
   disables only `bundle.createUpdaterArtifacts`. This is unchanged from prior
   tracks and explicitly allowed by AC-11.
2. The bundled Rowwad translation is the `quran-json.risanb.com` 1.0.19 mirror
   snapshot; QuranEnc's API currently reports 1.0.21, which is explicitly not
   bundled. The root attribution records both and the snapshot date.
3. QuranEnc footnote markers are retained verbatim in the dataset and in the
   reader; the root document is rendered inside Settings and directs readers to
   QuranEnc for the full footnotes and transcript.
4. macOS/Linux packaged smoke was not run locally; their CI E2E/build jobs run
   in the PR workflow.
5. The pre-existing Biome warning at `e2e/recitation.spec.ts:285` is untouched
   and non-blocking.

## Post-review verification

- **Verified code HEAD:** `a1bd1c6` (`fix(release): close final licensing review findings`)
- **Review/docs HEAD:** `70de55c`
- **Command:** `pnpm verify`, `pnpm build`, `pnpm e2e`, unsigned `pnpm tauri build --config .conductor/evidence/tauri-unsigned.json`
- **Result:** every step exited `0`; gate log `.conductor/evidence/phase-R3-gate.log`

| Layer | Result |
| --- | --- |
| Biome | 150 files checked; only the pre-existing `e2e/recitation.spec.ts:285` warning |
| TypeScript | `tsc --noEmit` clean |
| Vitest | 36 files / **293 tests passed** |
| Rust | **300 passed** (121 app + 6 integration + 173 core); rustfmt/Clippy clean |
| Playwright | **46 passed** |
| Desktop bundle | unsigned MSI and NSIS produced |
| Packaged smoke | `creditsOk: true`, markers preserved, recitation `currentTime=5.952`, 0 console messages, 0 page errors |
| Live generator | 114 surahs / 6,236 ayahs written; no dataset diff |
| `git diff --check` | exit 0 |

The packaged smoke output is `.conductor/evidence/phase-R3-smoke.log` and the
screenshot is `.conductor/evidence/phase-R2-packaged.png`.
