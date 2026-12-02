# Harden Release Configuration and Attribution - Implementation Plan

> **Branch:** `chore/20261202-release-hygiene`
> **Base:** `main` @ `df6c4e105fcaa542ae8f1816792104058e4f37de`
>
> Phase states are `pending`, `in_progress`, `verified`, `failed`, or `blocked`.
> Only the primary agent writes this file. Phase subagents report results and the
> primary records them.

## Phase 1: Strict Production CSP and Isolated Development CSP

- **Goal:** The base Tauri configuration carries one strict production CSP with Tauri IPC and asset sources; a separate development configuration adds only the localhost/HMR allowances; the redundant release overlay and the native E2E command are updated.
- **Depends on:** none
- **Covers:** FR-1, FR-2, FR-3, FR-10, AC-1, AC-2, AC-3
- **Touches:** `src-tauri/tauri.conf.json`, `src-tauri/tauri.dev.json`, `src-tauri/tauri.release.json`, `.github/workflows/release.yml`, `package.json`, `playwright.config.ts`, `src/lib/tauri-config.test.ts`
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **P1.T1: Move the strict production CSP into the base Tauri configuration** - covers: FR-1, FR-2
  - [x] **P1.T1.1: Replace `"csp": null` with a policy that allows self, `ipc:`/`http://ipc.localhost`, and recitation `asset:`/`http://asset.localhost`**
  - [x] **P1.T1.2: Keep `script-src 'self'` with no `unsafe-eval`, and allow only `style-src 'unsafe-inline'` where the UI requires it**
- [x] **P1.T2: Add the development-only CSP configuration and command** - covers: FR-3
  - [x] **P1.T2.1: Create `src-tauri/tauri.dev.json` with the localhost HTTP/WS origins and required HMR/React-refresh allowances**
  - [x] **P1.T2.2: Add a package script that runs `tauri dev --config src-tauri/tauri.dev.json`**
- [x] **P1.T3: Remove the release-only CSP overlay and update its consumers** - covers: FR-10
  - [x] **P1.T3.1: Delete `src-tauri/tauri.release.json` once the base policy fully covers production, or keep it only as a non-weakening reinforcement**
  - [x] **P1.T3.2: Update `.github/workflows/release.yml` and the native Playwright `webServer` command to use the correct config**
- [x] **P1.T4: Add deterministic configuration tests** - covers: AC-1, AC-2, AC-3
  - [x] **P1.T4.1: Assert the production CSP is non-null and contains IPC and asset sources**
  - [x] **P1.T4.2: Assert production has no `unsafe-eval`, localhost, or remote HTTP/WS origin, and development does**
- [x] **P1.T5: Run the configured phase gate and record evidence** - covers: AC-1, AC-2, AC-3
  - [x] **P1.T5.1: Run `pnpm verify` and save the exact output**
  - [x] **P1.T5.2: Write `verification/phase-1.md` with the config values and command results**

## Phase 2: Runtime Application Version

- **Goal:** The sidebar renders `Rafiq v<runtime version>` from Tauri `getVersion()`, with a safe fallback, and no hardcoded semantic version remains.
- **Depends on:** Phase 1
- **Covers:** FR-5, NFR-3, AC-5, AC-6
- **Touches:** `src/components/layout.tsx`, `src/components/layout.test.tsx`, `src-tauri/capabilities/default.json`
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **P2.T1: Load the runtime version without a hardcoded fallback** - covers: FR-5, NFR-3
  - [x] **P2.T1.1: Call `getVersion()` from `@tauri-apps/api/app` in an effect and store the resolved version**
  - [x] **P2.T1.2: Render `Rafiq` while loading or on rejection, never a stale semantic version**
- [x] **P2.T2: Add layout tests for resolved and rejected versions** - covers: AC-5, AC-6
  - [x] **P2.T2.1: Mock `getVersion()` to a non-1.2.0 value and assert the rendered text**
  - [x] **P2.T2.2: Reject the call and assert `v0.1.0` does not appear**
- [x] **P2.T3: Verify the Tauri capability permits `app.version`** - covers: FR-5
  - [x] **P2.T3.1: Confirm `core:default` covers the version command; add `core:app:allow-version` only if it does not**
- [x] **P2.T4: Run the configured phase gate and record evidence** - covers: AC-5, AC-6
  - [x] **P2.T4.1: Run `pnpm verify` and a repository search for `Rafiq v0.1.0`**
  - [x] **P2.T4.2: Write `verification/phase-2.md` with the rendered values and search result**

## Phase 3: Canonical Attribution and Licensing Reconciliation

- **Goal:** A single root `ATTRIBUTION.md` records every bundled content license, asset-specific files and the Quran generator point to it, conflicting Quran/recitation statements agree, and every bundled translation has a permissible redistribution basis.
- **Depends on:** Phase 2
- **Covers:** FR-6, FR-7, FR-8, FR-9, NFR-5, AC-7, AC-8, AC-9, AC-10
- **Touches:** `ATTRIBUTION.md`, `src-tauri/assets/ATTRIBUTION.md`, `src-tauri/assets/quran/ATTRIBUTION.md`, `src/assets/audio/ATTRIBUTION.md`, `scripts/generate-quran.mjs`, `scripts/generate-cities.mjs`, `crates/rafiq-core/src/recitation/mod.rs`, `src-tauri/assets/quran/quran.json`, `src/i18n/locales/en.json`, `src/i18n/locales/id.json`, `conductor/product.md`, `conductor/tech-stack.md`, `conductor/migration-report.md`
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **P3.T1: Build the canonical root attribution record** - covers: FR-6, AC-7
  - [x] **P3.T1.1: Audit code, city data, Quran Arabic text, Quran translations, recitation, bundled audio, fonts, daily content, and Hijri content**
  - [x] **P3.T1.2: Record source, license or permission basis, and verification date for every category**
- [x] **P3.T2: Convert asset-specific attribution files and generators to pointers** - covers: FR-7, AC-8
  - [x] **P3.T2.1: Replace the three asset attribution files with short pointers to the root document**
  - [x] **P3.T2.2: Update `generate-quran.mjs`, `generate-cities.mjs`, and Rust doc comments to reference the root**
  - [x] **P3.T2.3: Run the Quran generator check without overwriting the root pointer with duplicate terms**
- [x] **P3.T3: Reconcile licensing statements across project documents** - covers: FR-8, AC-9
  - [x] **P3.T3.1: Correct or substantiate the Arabic Quran public-domain claim against Tanzil terms**
  - [x] **P3.T3.2: Align recitation wording in `product.md` and `tech-stack.md`, and resolve the migration-report open questions**
- [x] **P3.T4: Verify every bundled translation and replace or remove any unverified edition** - covers: FR-9, AC-10
  - [x] **P3.T4.1: Record the edition, source, license, and redistribution basis for each translation**
  - [x] **P3.T4.2: Replace or remove any edition without a free bundled-distribution basis while preserving the Quran schema and ayah numbering**
  - [x] **P3.T4.3: Run the Quran dataset tests and assert 114 surahs / 6,236 ayahs remain**
- [x] **P3.T5: Run the configured phase gate and record evidence** - covers: AC-7, AC-8, AC-9, AC-10
  - [x] **P3.T5.1: Run `pnpm verify` and a repository search for contradictory licensing statements**
  - [x] **P3.T5.2: Write `verification/phase-3.md` with the audit table, replacements, and command results**

## Phase 4: Documentation, Packaged CSP Smoke, and Final Gate

- **Goal:** Documentation names the development command and attribution source, the unsigned packaged build launches under the strict CSP, and the full workflow gate passes.
- **Depends on:** Phase 3
- **Covers:** FR-4, FR-10, FR-11, NFR-1, NFR-2, NFR-4, NFR-6, NFR-7, AC-4, AC-11, AC-12
- **Touches:** `README.md`, `conductor/workflow.md`, `CHANGELOG.md`, `e2e/README.md`
- **Verification:** `pnpm verify && pnpm build && pnpm e2e && pnpm tauri build --config .conductor/evidence/tauri-unsigned.json`
- **Status:** verified

- [x] **P4.T1: Document the development command and canonical attribution path** - covers: FR-4, AC-4
  - [x] **P4.T1.1: Add the `tauri:dev` command to README, workflow commands, and E2E native notes**
  - [x] **P4.T1.2: Update attribution references so no live document points at a deprecated path**
- [x] **P4.T2: Record the user-visible release-hygiene changes** - covers: FR-5, FR-8
  - [x] **P4.T2.1: Add an Unreleased `Fixed`/`Changed` entry for the version display, CSP, and attribution reconciliation without a version bump**
- [x] **P4.T3: Prove the packaged application under the strict CSP** - covers: NFR-1, AC-11
  - [x] **P4.T3.1: Build the unsigned Windows bundles with the tracked config; exact signed packaging remains an interactive-key exception**
  - [x] **P4.T3.2: Launch the packaged executable and verify it stays running, renders the shell, and reports no CSP-blocked resource errors**
  - [x] **P4.T3.3: Record the manual navigation, prayer-time, and recitation smoke checklist and any environment-limited step**
- [x] **P4.T4: Run the full gate and record integrated evidence** - covers: FR-11, NFR-2, NFR-4, NFR-6, NFR-7, AC-12
  - [x] **P4.T4.1: Run `pnpm verify && pnpm build && pnpm e2e`**
  - [x] **P4.T4.2: Run `git diff --check` and verify no secrets or version bump entered the change**
  - [x] **P4.T4.3: Write `verification/phase-4.md` with the final commands, bundle sizes, and smoke result**

## Phase R1: Review Fixes

- **Goal:** Close every round-1 review finding: remove unresolved translation footnote markers, ship and expose the required Quran credits, reconcile stale release-CSP documentation, test the development command and media CSP directives, and annotate historical translation entries.
- **Depends on:** Phase 4
- **Covers:** FR-2, FR-4, FR-8, FR-9, NFR-5, AC-1, AC-4, AC-10
- **Touches:** `ATTRIBUTION.md`, `scripts/generate-quran.mjs`, `src-tauri/assets/quran/quran.json`, `src-tauri/assets/quran/ATTRIBUTION.md`, `src/i18n/locales/en.json`, `src/i18n/locales/id.json`, `src/components/attribution-section.tsx`, `src/components/attribution-section.test.tsx`, `src/pages/settings.tsx`, `src/lib/tauri-config.test.ts`, `conductor/tech-stack.md`, `conductor/product.md`, `CHANGELOG.md`
- **Verification:** `pnpm verify`
- **Status:** verified

- [x] **R1.T1: Replace footnote-marked translations with clean public-domain editions** - covers: FR-9, AC-10
  - [x] **R1.T1.1: Regenerate `sahih` from Abdullah Yusuf Ali and `kemenag` from the Indonesian Kemenag text through alquran.cloud**
  - [x] **R1.T1.2: Reject any future translation containing dangling `[n]` or `n)` footnote markers in the generator**
  - [x] **R1.T1.3: Update visible labels and the canonical attribution table for the new editions and bases**
- [x] **R1.T2: Ship and expose required attribution in the application** - covers: FR-9, NFR-5, AC-10
  - [x] **R1.T2.1: Add an in-app Licensing and attribution section rendering the canonical root document**
  - [x] **R1.T2.2: Add a component test asserting the shipped credits include Tanzil, Yusuf Ali, ClearQuran, and Kemenag**
- [x] **R1.T3: Reconcile live documentation that still names the deleted release overlay** - covers: FR-8, FR-10
  - [x] **R1.T3.1: Update `conductor/tech-stack.md` and `conductor/product.md` to state that release builds use the tracked base config**
- [x] **R1.T4: Prove the development command resolves the development config** - covers: FR-4, AC-4
  - [x] **R1.T4.1: Add a test asserting `package.json` maps `tauri:dev` to `tauri.dev.json`**
  - [x] **R1.T4.2: Record one successful `pnpm tauri:dev` launch**
- [x] **R1.T5: Assert media and image CSP directives** - covers: FR-2, AC-1
  - [x] **R1.T5.1: Extend the production CSP test to require `media-src` and `img-src` self/asset sources**
- [x] **R1.T6: Annotate historical changelog edition names** - covers: FR-8, NFR-5
  - [x] **R1.T6.1: Add a note that the historical `sahih` slot now carries the Yusuf Ali edition**
- [x] **R1.T7: Run the configured phase gate and record evidence** - covers: AC-1, AC-4, AC-10
  - [x] **R1.T7.1: Run `pnpm verify` and verify 114 surahs / 6,236 ayahs with no dangling footnote markers**
  - [x] **R1.T7.2: Write `verification/phase-R1.md` with findings, fixes, commands, and results**

## Phase R2: Final Review Fixes

- **Goal:** Close the round-2 review findings: restore translations with an explicit republication grant, remove every visible dangling footnote reference without altering the stored source text, align translations by ayah number, reconcile the migration report, and prove build, E2E, and packaged behavior at the reviewed HEAD.
- **Depends on:** Phase R1
- **Covers:** FR-8, FR-9, NFR-1, NFR-5, NFR-6, AC-9, AC-10, AC-11, AC-12
- **Touches:** `ATTRIBUTION.md`, `CHANGELOG.md`, `conductor/migration-report.md`, `conductor/product.md`, `conductor/tech-stack.md`, `scripts/generate-quran.mjs`, `src-tauri/assets/quran/quran.json`, `src/i18n/locales/en.json`, `src/i18n/locales/id.json`, `src/lib/quran.ts`, `src/pages/quran-reader.tsx`, `src/components/daily-reflection-card.tsx`, `src/components/attribution-section.test.tsx`, `src/pages/settings.test.tsx`, `src/lib/quran-asset.test.ts`, `src/lib/quran-generator.test.ts`, `conductor/tracks/20261202-release-hygiene/verification/phase-R2.md`
- **Verification:** `pnpm verify && pnpm build && pnpm e2e && pnpm tauri build --config .conductor/evidence/tauri-unsigned.json`
- **Status:** verified
- [x] **R2.T1: Use translations with an explicit republication grant** - covers: FR-9, NFR-5, AC-10
- [x] **R2.T1.1: Restore `sahih` from QuranEnc `en-rwwad` and `kemenag` from QuranEnc `id-affairs` (the bundled bytes were already the 1.0.19/1.0.1 snapshots), recording the granted seven-condition permission and versions**
- [x] **R2.T1.2: Remove public-domain claims for translations and align `migration-report.md`, `product.md`, `tech-stack.md`, and `CHANGELOG.md` with the shipped editions**
- [x] **R2.T1.3: Render footnote references as non-dangling display text while preserving the stored source text verbatim**
- [x] **R2.T2: Align every translation by ayah number** - covers: FR-9, AC-10
- [x] **R2.T2.1: Map translations by `numberInSurah` and throw on any missing or mismatched ayah**
- [x] **R2.T3: Add automated invariants for translation display and numbering** - covers: AC-10, NFR-6
- [x] **R2.T3.1: Test all 6,236 displayed translations preserve the bundled source strings verbatim**
- [x] **R2.T3.2: Test the generator numbering-alignment guard with a deliberately shifted fixture**
- [x] **R2.T4: Strengthen attribution coverage** - covers: FR-9, AC-10
- [x] **R2.T4.1: Assert the exact ClearQuran credit, Tanzil link, Rowwad, and Kemenag strings**
- [x] **R2.T4.2: Add a Settings test proving the attribution section renders**
- [x] **R2.T5: Prove build, E2E, and packaged behavior at HEAD** - covers: NFR-1, AC-11, AC-12
- [x] **R2.T5.1: Run `pnpm build` and `pnpm e2e`**
- [x] **R2.T5.2: Build unsigned bundles and rerun the packaged CSP/navigation/recitation smoke**
- [x] **R2.T6: Run the full gate and record evidence** - covers: AC-9, AC-10, AC-11, AC-12
- [x] **R2.T6.1: Run the full configured verification chain and `git diff --check`**
- [x] **R2.T6.2: Write `verification/phase-R2.md` with finding-to-fix evidence and command results**
