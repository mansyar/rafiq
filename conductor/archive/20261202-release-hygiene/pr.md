## Summary

Hardens Rafiq's release configuration and licensing record for the 1.3.0
"Trust" release:

- Moves the strict CSP into the tracked production Tauri config and isolates
  development-only HMR/eval relaxations in `tauri.dev.json`.
- Adds `pnpm tauri:dev` so development uses the overlay without weakening
  production.
- Replaces the hardcoded `Rafiq v0.1.0` sidebar text with `getVersion()`.
- Adds a canonical root `ATTRIBUTION.md`, turns asset attribution files into
  pointers, and renders the record inside Settings.
- Restores redistributable Quran translations: Rowwad Translation Center
  (QuranEnc `en-rwwad`, 1.0.19 mirror snapshot) and Indonesian Kemenag
  (QuranEnc `id-affairs`, 1.0.1) under the explicit seven-condition permission;
  Clear Quran remains under CC BY-ND 4.0.
- Preserves translation text and QuranEnc reference markers verbatim in data and
  UI, records version provenance, and validates generator alignment.
- Removes the release-only CSP overlay dependency and reconciles product,
  tech-stack, migration, README, workflow, E2E, and changelog documentation.

No version bump, release publication, signing change, schema change, command
signature change, or prayer/scheduler behavior change.

## Track

- **Track ID:** `20261202-release-hygiene`
- **Type:** chore
- **Archived spec:** `conductor/archive/20261202-release-hygiene/spec.md`
- **Archived plan:** `conductor/archive/20261202-release-hygiene/plan.md`
- **Archived review:** `conductor/archive/20261202-release-hygiene/review.md`

## What happened

| Phase | Outcome |
| --- | --- |
| Strict Production CSP and Isolated Development CSP | Production policy is non-null and strict; dev overlay adds only `localhost:1420`, `ws://localhost:1420`, and `unsafe-eval`; release overlay deleted. |
| Runtime Application Version | Sidebar uses `getVersion()`, renders bare `Rafiq` while pending/rejected, and `Rafiq v<version>` once resolved. |
| Canonical Attribution and Licensing Reconciliation | Root attribution is canonical; asset files and generator point to it; QuranEnc conditions and editions reconciled. |
| Documentation and Packaged Verification | README/workflow/E2E/changelog updated; unsigned packaged CSP/navigation/recitation smoke passed. |
| Review Fixes (R1) | Closed review findings on credits, docs, command proof, CSP assertions, and changelog. |
| Final Review Fixes (R2) | Restored granted editions, aligned by ayah id, added dataset/generator/attribution tests, and re-ran build/E2E/package/smoke. |

## Requirements

- **FR-1..FR-3:** non-null production CSP with IPC/asset/media/img sources; no
  eval/localhost/WS/remote origins in production; dev-only HMR/eval.
- **FR-4:** `pnpm tauri:dev` documented and mapped to the dev overlay.
- **FR-5:** runtime version from `getVersion()` with safe fallback.
- **FR-6..FR-9:** canonical attribution, pointer files, reconciled licensing,
  and verified redistributable translations.
- **FR-10:** no release-only CSP overlay.
- **FR-11:** preserved behavior, schema, commands, and calculations.
- **NFR-1..NFR-7:** packaged usability, deterministic CSP tests, safe fallback,
  no new runtime dependency/network/telemetry, sourced licensing, passing gate,
  no secrets.
- **AC-1..AC-12:** covered by config/layout/attribution tests, the full gate,
  live generator run, packaged smoke, and preserved 114/6,236 Quran data.

## Verification

| Check | Result |
| --- | --- |
| `pnpm verify` | exit 0 - Biome 150 files (one pre-existing warning), tsc clean, **293 Vitest**, rustfmt/Clippy clean, **300 Rust** |
| `pnpm build` | exit 0 |
| `pnpm e2e` | exit 0 - **46 Playwright** |
| `pnpm tauri build --config .conductor/evidence/tauri-unsigned.json` | exit 0 - MSI and NSIS |
| `node scripts/generate-quran.mjs` | exit 0 - 114 surahs / 6,236 ayahs; no dataset diff |
| Packaged WebView2 smoke | `creditsOk: true`, markers preserved, recitation played, 0 console/page errors |
| `git diff --check` | exit 0 |

Evidence:
`conductor/archive/20261202-release-hygiene/verification/integrated.md`.

## Media

None. This is a configuration, licensing, documentation, and packaged-smoke
change; no visual redesign.

## Review

**PASS** after three rounds.

- Round 1: PASS WITH FINDINGS (0 Critical / 0 High / 2 Medium / 4 Low).
- Round 2: BLOCK (0 Critical / 1 High / 4 Medium / 2 Low); editions and
  provenance replaced.
- Round 3: PASS WITH FINDINGS (0 Critical / 0 High / 2 Medium / 3 Low),
  `completion_permitted: true`; the remaining licensing-record/evidence items
  were closed before recording PASS.
- No overrides.

## Deviations and risks

- Signed packaging still requires the interactive updater-key password; the
  unsigned overlay disables only `bundle.createUpdaterArtifacts` and is used for
  packaged verification.
- Bundled Rowwad bytes are the 1.0.19 mirror snapshot; QuranEnc currently lists
  1.0.21, which is not bundled and is documented for a later regeneration.
- QuranEnc footnote bodies are not bundled; verbatim reference markers and the
  in-app QuranEnc credit point readers to the canonical footnotes.
- macOS/Linux packaged smoke remains covered by CI rather than local execution.
- The pre-existing Biome warning at `e2e/recitation.spec.ts:285` is untouched.

## Follow-ups

- Refresh the QuranEnc translations to the latest published versions in a future
  content-maintenance track.
- Perform the 1.3.0 version bump and release publication in a separate release
  track.

## Rollback

Revert the merge commit or, for a squash merge, run:

```bash
git revert <merge-or-squash-sha>
```

No database migration, persisted schema, or external service change is
involved.
