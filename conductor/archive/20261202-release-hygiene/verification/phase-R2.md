# Phase R2 — Final Review Fixes

**Date:** 2026-12-02
**Base:** `c0414b7` (Phase R1 checkpoint)
**Status:** verified

## Findings addressed

| Finding | Severity | Fix |
| --- | --- | --- |
| F1 — `migration-report.md` still asserted the round-1 Yusuf Ali/Kemenag editions | High | The current record now names the shipped Rowwad `en-rwwad` v1.0.19 and `id-affairs` v1.0.1 editions and the QuranEnc permission basis. |
| F2 — Kemenag relied on a government act that did not grant private redistribution | Medium | `kemenag` is now QuranEnc `id-affairs`, republished under QuranEnc's explicit seven-condition permission. The public-domain claim was removed. |
| F3 — Yusuf Ali US public-domain conclusion was unsubstantiated | Medium | `sahih` is now QuranEnc `en-rwwad`, also under the explicit QuranEnc permission. No translation public-domain claim remains. |
| F4 — build/E2E/packaged proof predated the R1 changes | Medium | `pnpm build`, `pnpm e2e`, unsigned packaging, and a fresh packaged WebView2 smoke were run at this HEAD. |
| F5 — generator joined translations positionally | Low | `alignTranslation` now maps by `numberInSurah` and throws on missing/shape-mismatched ayahs. |
| F6 — no automated no-marker or generator invariant | Low | Added a 6,236-ayah display test and generator alignment tests. |
| F7 — attribution test was too weak and Settings had no integration test | Low | Exact credit/version assertions plus a Settings render test were added. |

## Edition and display change

- `sahih`: QuranEnc `en-rwwad`, Rowwad Translation Center v1.0.19.
- `kemenag`: QuranEnc `id-affairs`, Ministry of Religious Affairs v1.0.1.
- `clear`: Talal Itani, ClearQuran.com, CC BY-ND 4.0 plus reformatting permission.
- QuranEnc grants republication on seven conditions; `ATTRIBUTION.md` records them.
- Rowwad/Kemenag footnote reference markers remain verbatim in `quran.json` and are preserved verbatim in the UI; no text is deleted. The attribution directs readers to QuranEnc for full footnotes and is rendered inside the app under Settings.

## Verification

| Command | Result |
| --- | --- |
| `pnpm verify` | exit 0 - Biome 150 files with only the pre-existing `e2e/recitation.spec.ts:285` warning; tsc clean; **293 Vitest tests in 36 files**; rustfmt/Clippy clean; **300 Rust tests** (121 app + 6 integration + 173 core) |
| targeted Vitest | 5 files / 13 tests passed (Quran helpers, dataset display, generator alignment, attribution, Settings) |
| `pnpm build` | exit 0 - 2,042 modules, production assets built |
| `pnpm e2e` | exit 0 - **46 Playwright tests** |
| `pnpm tauri build --config .conductor/evidence/tauri-unsigned.json` | exit 0 - MSI `10,010,624` B; NSIS `7,538,393` B; release profile 2m12s |
| packaged WebView2 smoke | exit 0 - title `Rafiq — Muslim Companion`; sidebar `Rafiq v1.2.0`; Settings credits contain Tanzil, Rowwad, ClearQuran (`creditsOk: true`); Quran reader preserves source markers (`visibleMarker: true`); recitation audio `currentTime=5.952`, `readyState=4`; 0 console messages, 0 page errors |
| `git diff --check` | exit 0 |

Dataset scan: 114 surahs, 6,236 ayahs, 0 empty values. Every displayed translation is byte-for-byte
equal to the bundled source string, including QuranEnc reference markers.

Evidence logs:

- `.conductor/evidence/phase-R3-gate.log`
- `.conductor/evidence/phase-R3-smoke.log`
- `.conductor/evidence/phase-R2-packaged.png`

## Deviations

- `quran.json` changes 12k+ lines because both translation editions were replaced; schema, numbering, Arabic text, and Clear Quran content are unchanged.
- `ATTRIBUTION.md` is rendered as raw Markdown inside a collapsed `<details>` in Settings; formatting is intentionally literal.
- No version bump, new runtime dependency, schema change, command signature change, or release signing change.

## Round-3 review closure

The final review permitted completion but requested the licensing record, version
provenance, smoke evidence, plan hygiene, and generator input guard be tightened.

- `ATTRIBUTION.md` now quotes all seven QuranEnc conditions verbatim, including
  "Keeping the transcript information inside the document". The record is
  rendered inside the app under Settings.
- The bundled Rowwad/Kemenag bytes are the `quran-json.risanb.com` snapshots;
  the mirror index reports Rowwad `1.0.19` and Kemenag `1.0.1`, which match the
  data. The current QuranEnc API edition `1.0.21` is explicitly marked as not
  bundled, and the snapshot date is recorded.
- `displayTranslation()` now returns the bundled string unchanged. Footnote
  reference markers are preserved in the data and shown in the reader, so
  condition 1 (no modification/addition/deletion) is satisfied.
- `scripts/generate-quran.mjs` normalizes string/numeric verse ids, rejects
  out-of-range or duplicate ids, and completed a live regeneration that wrote
  the identical 114-surah / 6,236-ayah dataset.
- The plan's R2 status line and Touches list were corrected; the two new test
  files are recorded and R2.T1.1 now says "restore" rather than "regenerate".
- The packaged smoke output is saved at `.conductor/evidence/phase-R3-smoke.log`,
  including `creditsOk: true`, zero console messages, and zero page errors.
