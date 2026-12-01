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
- Rowwad/Kemenag footnote reference markers remain verbatim in `quran.json`; `displayTranslation()` removes the reference markers from the rendered sentence and the attribution directs readers to QuranEnc for full footnotes.

## Verification

| Command | Result |
| --- | --- |
| `pnpm verify` | exit 0 — Biome 150 files with only the pre-existing `e2e/recitation.spec.ts:285` warning; tsc clean; **291 Vitest tests in 36 files**; rustfmt/Clippy clean; **300 Rust tests** (121 app + 6 integration + 173 core) |
| targeted Vitest | 5 files / 11 tests passed (Quran helpers, dataset display, generator alignment, attribution, Settings) |
| `pnpm build` | exit 0 — 2,042 modules, production assets built |
| `pnpm e2e` | exit 0 — **46 Playwright tests** |
| `pnpm tauri build --config .conductor/evidence/tauri-unsigned.json` | exit 0 — MSI `10,010,624` B; NSIS `7,538,393` B; release profile 2m12s |
| packaged WebView2 smoke | exit 0 — title `Rafiq — Muslim Companion`; sidebar `Rafiq v1.2.0`; Settings credits contain Tanzil, Rowwad, ClearQuran; Quran reader shows no visible `[n]`/`n)` marker; recitation audio `currentTime=5.906`, `readyState=4`; 0 console messages, 0 page errors |
| `git diff --check` | exit 0 |

Dataset scan: 114 surahs, 6,236 ayahs, 0 visible footnote markers after display normalization, 0 empty values.

Evidence logs:

- `.conductor/evidence/phase-R2-smoke-launch.log`
- `.conductor/evidence/phase-R2-smoke.mjs`
- `.conductor/evidence/phase-R2-packaged.png`

## Deviations

- `quran.json` changes 12k+ lines because both translation editions were replaced; schema, numbering, Arabic text, and Clear Quran content are unchanged.
- `ATTRIBUTION.md` is rendered as raw Markdown inside a collapsed `<details>` in Settings; formatting is intentionally literal.
- No version bump, new runtime dependency, schema change, command signature change, or release signing change.
