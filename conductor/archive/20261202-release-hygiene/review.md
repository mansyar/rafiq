# Review - 20261202-release-hygiene

**Track:** Release hygiene
**Type:** chore
**Branch:** `chore/20261202-release-hygiene`
**Range:** `df6c4e105fcaa542ae8f1816792104058e4f37de..8cead75`
**Date:** 2026-12-02
**Verdict:** PASS

## Summary

The track moves the production CSP into the base Tauri config, isolates the
development relaxations, replaces the hardcoded sidebar version with
`getVersion()`, adds a canonical root attribution record rendered in Settings,
and restores redistributable Quran translations with their licensing terms
recorded. Three review rounds were run. The final round returned
`PASS WITH FINDINGS` with `completion_permitted: true`; all remaining findings
were closed in the post-round-3 licensing closure and re-verified with the full
gate, a live generator run, and a fresh packaged smoke.

No Critical or High findings remain. No overrides are required.

## Verification

| Check | Result |
| --- | --- |
| `pnpm verify` | exit 0 - Biome 150 files with only the pre-existing `e2e/recitation.spec.ts:285` warning; tsc clean; **293 Vitest tests**; rustfmt and Clippy `-D warnings` clean; **300 Rust tests** (121 app + 6 integration + 173 core) |
| `pnpm build` | exit 0 |
| `pnpm e2e` | exit 0 - **46 Playwright tests** |
| `pnpm tauri build --config .conductor/evidence/tauri-unsigned.json` | exit 0 - MSI and NSIS produced |
| packaged WebView2 smoke | exit 0 - `creditsOk: true`, tweet-sized Settings record, recitation `currentTime=5.952`, 0 console messages, 0 page errors |
| `node scripts/generate-quran.mjs` | exit 0 - live regeneration wrote 114 surahs / 6,236 ayahs with no dataset diff |
| `git diff --check` | exit 0 |

## Requirements

| ID | Status | Evidence |
| --- | --- | --- |
| FR-1 | covered | Non-null production CSP in `src-tauri/tauri.conf.json`; config test. |
| FR-2 | covered | Production `script-src 'self'`, no `unsafe-eval`, no localhost/WS/remote origins; `connect-src` includes `ipc:` and `http://ipc.localhost`; asset/media/img sources asserted. |
| FR-3 | covered | `src-tauri/tauri.dev.json` adds only `http://localhost:1420`, `ws://localhost:1420`, and dev-only `unsafe-eval`; production omits them. |
| FR-4 | covered | `pnpm tauri:dev` documented and mapped to `tauri dev --config src-tauri/tauri.dev.json`; real launch recorded. |
| FR-5 | covered | `layout.tsx` uses `getVersion()` with bare `Rafiq` while pending/rejected. |
| FR-6 | covered | Root `ATTRIBUTION.md` covers code, Quran Arabic, translations, recitation, adhan, fonts, city, daily, and Hijri content with sources, bases, and 2026-12-02 dates; rendered in Settings. |
| FR-7 | covered | Three asset attribution files are pointers; generator writes a pointer. |
| FR-8 | covered | Product, tech-stack, migration report, and changelog agree on Rowwad/Clear/Kemenag and the QuranEnc permission; no current translation public-domain claim. |
| FR-9 | covered | Rowwad 1.0.19 and Kemenag 1.0.1 are redistributable under the seven quoted conditions; markers are preserved verbatim in data and UI; source credit is inside the app; version provenance and snapshot date are recorded. |
| FR-10 | covered | No release-only CSP overlay remains; release uses the tracked base config. |
| FR-11 | covered | JSON keys/schema, Rust types, commands, DB, prayer, and scheduler code are unchanged. |
| NFR-1 | covered | Unsigned packaged build and smoke. |
| NFR-2 | covered | Deterministic config tests read tracked files without a webview. |
| NFR-3 | covered | Version fallback and unmount guard tested. |
| NFR-4 | covered | No new runtime dependency, network call, telemetry, or persisted data. |
| NFR-5 | covered | Sources, versions, permissions, and audit dates recorded; exact QuranEnc conditions quoted. |
| NFR-6 | covered | Full gate passed at HEAD. |
| NFR-7 | covered | No secret or key added. |
| AC-1 | covered | Non-null CSP plus IPC/asset/media/img assertions. |
| AC-2 | covered | No eval/localhost/WS/remote origins in production. |
| AC-3 | covered | Dev-only HMR and eval relaxations. |
| AC-4 | covered | Documented command, package mapping test, real launch. |
| AC-5 | covered | Pending, resolved `9.9.9`, and rejected version tests. |
| AC-6 | covered | No hardcoded version remains in application source. |
| AC-7 | covered | Canonical root attribution has every category. |
| AC-8 | covered | All asset attribution files are pointers. |
| AC-9 | covered | Live docs reconciled. |
| AC-10 | covered | 114/6,236 translations, live generator run, exact source strings, no visible-license deletion. |
| AC-11 | covered | Packaged smoke with credits, recitation, and zero errors; JSON output saved. |
| AC-12 | covered | `pnpm verify`, `pnpm build`, and `pnpm e2e` passed. |

## Findings

### Round 1 - PASS WITH FINDINGS (0 Critical / 0 High / 2 Medium / 4 Low)

| ID | Severity | Finding | Resolution |
| --- | --- | --- | --- |
| R1-F1 | Medium | QuranEnc footnote markers were visible but unresolved in the reader. | Superseded by the final verbatim-marker decision; the text is no longer altered. |
| R1-F2 | Medium | The shipped bundle did not carry a complete credit/transcript inside the app. | Root record rendered under Settings; QuranEnc credited. |
| R1-F3 | Low | Live docs still named the deleted release overlay. | Corrected in Phase R2. |
| R1-F4 | Low | `tauri:dev` was only string-checked. | Package assertion plus a recorded real launch. |
| R1-F5 | Low | CSP test omitted media/img. | Assertions added. |
| R1-F6 | Low | Changelog named the previous translation editions. | Corrected; historical released entries remain historical. |

### Round 2 - BLOCK (0 Critical / 1 High / 4 Medium / 2 Low)

| ID | Severity | Finding | Resolution |
| --- | --- | --- | --- |
| R2-F1 | High | The migration report still named the round-1 editions. | Corrected to Rowwad 1.0.19 / id-affairs 1.0.1. |
| R2-F2 | Medium | Kemenag relied on a government act that did not establish private redistribution. | Replaced with QuranEnc `id-affairs` under the explicit permission. |
| R2-F3 | Medium | Yusuf Ali public-domain conclusion was unsubstantiated. | Replaced with QuranEnc `en-rwwad` under the explicit permission. |
| R2-F4 | Medium | Build/E2E/packaged proof predated the changes. | Re-run at HEAD. |
| R2-F5 | Low | Translation alignment was positional. | Now keyed by normalized ayah id with duplicate/range guards. |
| R2-F6 | Low | No dataset/display invariant. | 6,236-ayah display test plus generator fixtures. |
| R2-F7 | Low | Attribution and Settings tests were weak. | Exact credit/version assertions and Settings render test. |

### Round 3 - PASS WITH FINDINGS (0 Critical / 0 High / 2 Medium / 3 Low)

The reviewer recorded `completion_permitted: true`. The remaining items were
closed before this verdict was recorded:

| ID | Severity | Finding | Resolution |
| --- | --- | --- | --- |
| R3-F1 | Medium | Conditions were paraphrased and the reader hid markers; transcript handling was unclear. | Exact seven conditions quoted; markers preserved in data and UI; in-app record credits QuranEnc and points to the full transcript/footnotes. |
| R3-F2 | Medium | Rowwad version changed 1.0.21 -> 1.0.19 for identical bytes. | Provenance recorded: bundled bytes are the 1.0.19 mirror snapshot; API 1.0.21 is explicitly not bundled; snapshot date recorded. |
| R3-F3 | Low | Smoke log was empty. | Fresh packaged smoke saved to `.conductor/evidence/phase-R3-smoke.log`. |
| R3-F4 | Low | R2 plan status line merged with a task and Touches omitted two tests. | Corrected; tests added to Touches; "regenerate" changed to "restore". |
| R3-F5 | Low | Generator assumed numeric verse ids and was fixture-only. | Normalizes/validates ids, rejects duplicates/out-of-range, and a live regeneration completed with no dataset diff. |

## Overrides

None.

## Plan compliance

- Phases: **6 / 6 verified**.
- Tasks: **31 / 31 done**.
- All phase evidence files exist, including `verification/phase-R1.md` and
  `verification/phase-R2.md`.
- No product calculation, schema, command signature, or release-signing change.

## Out of scope

- Version bump, release tag, publication, signing key, updater secret.
- New runtime dependency or network/telemetry behavior.
- Changing Quran ayah numbering, Arabic text, or Clear Quran wording.

## Residual risks

- QuranEnc footnote bodies are not bundled; the verbatim reference markers and
  the in-app QuranEnc credit direct readers to the canonical footnotes.
- The bundled Rowwad text is the 1.0.19 mirror snapshot; the current 1.0.21 API
  edition must be fetched in a future regeneration to satisfy condition 6.
- Rubric-level diff coverage is not isolated; global coverage remains above the
  configured line/statement thresholds, with legacy branch/function gaps.
- Historical phase evidence and released changelog entries intentionally retain
  the editions that shipped at those times.

## Doc sync

`updated`. `CHANGELOG.md`, `README.md`, `conductor/product.md`,
`conductor/tech-stack.md`, `conductor/workflow.md`, and
`conductor/migration-report.md` were reconciled. `metadata.doc_sync` is `updated`.

## History

| Round | Verdict | Counts | Note |
| --- | --- | --- | --- |
| 1 | PASS WITH FINDINGS | 0/0/2/4 | Initial CSP, version, attribution, and evidence review. |
| 2 | BLOCK | 0/1/4/2 | Required verified redistributable editions and stronger provenance. |
| 3 | PASS WITH FINDINGS | 0/0/2/3 | Completion permitted; remaining record/evidence items closed. |
| Final | PASS | 0/0/0/0 | Post-round-3 closure verified; no overrides. |
