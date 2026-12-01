# Phase 3 Verification — Canonical Attribution and Licensing Reconciliation

| Field | Value |
| --- | --- |
| Track | `20261202-release-hygiene` — Harden release configuration and attribution |
| Phase | 3 — Canonical Attribution and Licensing Reconciliation |
| Date | 2026-12-02 |
| Branch | `chore/20261202-release-hygiene` |
| Phase base | `9a2aa7d19ea9f7d02d466932ffbd4ffcef77e642` |
| Phase head | `7e76315ad2ba6439989826d25f1b5f9f9181f628` |
| Result | **verified** |

## Commands

| Layer | Command | Exit | Summary |
| --- | --- | --- | --- |
| gate | `pnpm verify` | 0 | Exact phase command passed end to end |
| static (UI) | `pnpm check:ui` (via gate) | 0 | Biome checked 145 files, 1 pre-existing warning (`e2e/recitation.spec.ts:285`, unused `page`), non-blocking; `tsc --noEmit` clean |
| unit (frontend) | `pnpm test` (via gate) | 0 | 32 files, 284 tests passed |
| static (Rust) | `pnpm check:rust` (via gate) | 0 | `cargo fmt --all --check` clean; workspace Clippy `-D warnings` clean |
| unit (Rust) | `cargo test --workspace` (via gate) | 0 | 300 tests passed, 0 failed: 121 app unit + 6 integration + 173 `rafiq-core`; 0 doc-tests |
| count | `node -e "…114/6236 assertion…"` | 0 | `114 6236 114` |
| search | `rg -n -i "<contradiction terms>" …` | 0 | 6 matches, all valid domain statements or explicit negations (below) |

Full gate output: `.conductor/evidence/phase-3-verify.log` (gitignored).
Count output: `.conductor/evidence/phase-3-count.log`. Search output:
`.conductor/evidence/phase-3-search.log`.

## Audit table

| Category | Bundled item | Source | Licence / permission basis | Verified |
| --- | --- | --- | --- | --- |
| Application code | Repository source + binaries | This repository | MIT OR Apache-2.0 (`LICENSE`) | 2026-12-02 |
| Quran Arabic | `quran.json` `ayahs[].arabic` | Tanzil Uthmani v1.1 via alquran.cloud | CC BY 3.0 / Tanzil Terms: verbatim only, source credited, link to tanzil.net | 2026-12-02 |
| Quran EN (`sahih`) | Rowwad Translation Center `en-rwwad` | QuranEnc.com (mirror: quran-json.risanb.com) | QuranEnc republish permission, 7 conditions | 2026-12-02 |
| Quran EN (`clear`) | The Clear Quran, Talal Itani `en.itani` | clearquran.com via alquran.cloud | CC BY-ND 4.0 + additional reformatting permission; wording unchanged; credit | 2026-12-02 |
| Quran ID (`kemenag`) | Ministry of Religious Affairs `id-affairs` | QuranEnc.com (mirror: quran-json.risanb.com) | QuranEnc republish permission, 7 conditions | 2026-12-02 |
| Recitation | On-demand per-ayah MP3, `ar.alafasy` | Islamic Network CDN | alquran.cloud terms (2026-11-13): reciter copyright, personal/educational use, commercial removal risk; not bundled | 2026-12-02 |
| Bundled audio | `adhan.mp3` | Freesound user HashOil, sound 534968 | CC0 1.0 | 2026-12-02 (retrieved 2026-08-20) |
| Fonts | Geist, Source Serif 4, Amiri, Noto Naskh Arabic | Four `@fontsource` packages, v5.3.0 | SIL OFL 1.1 (package metadata) | 2026-12-02 |
| City data | `cities.json` (3,000) | GeoNames, Natural Earth, SimpleMaps + curation | Curated CC BY 4.0; upstream CC BY 4.0 / public domain / attribution | 2026-12-02 |
| Daily content | 40 Nawawi hadith + curated ayahs | Classical Arabic; sunnah.com EN; in-house ID | Arabic public domain; didactic reproduction permission; ID in-house | 2026-12-02 (EN 2026-08-21) |
| Hijri content | 8 observances + content | Classical collections; sunnah.com; in-house EN/ID | Arabic public domain; didactic permission; in-house translations | 2026-12-02 (2026-08-24) |

## Translation editions and versions

| Field | Edition | Version | Version source | Redistribution basis |
| --- | --- | --- | --- | --- |
| `sahih` | English — Rowwad Translation Center (`english_rwwad`) | **1.0.21** (updated 2026-11-09) | QuranEnc translations API | QuranEnc 7-condition republish permission |
| `clear` | English — The Clear Quran (`en.itani`) | Current ClearQuran release (no numbered edition) | clearquran.com download page | CC BY-ND 4.0 + additional permissions |
| `kemenag` | Indonesian — Ministry of Religious Affairs (`indonesian_affairs`) | **1.0.1** (updated 2025-06-23) | QuranEnc translations API | QuranEnc 7-condition republish permission |

The internal `sahih` key is retained for schema/IPC compatibility; the visible
labels in `en.json` and `id.json` are now "Rowwad Translation Center".

### Replacement diff summary

Compared with the previous committed `quran.json` (6236 ayahs per edition):

| Aspect | Changed ayahs |
| --- | --- |
| Arabic text | 0 |
| Clear Quran text | 0 |
| Rowwad (`sahih` field) | 6220 of 6236 (16 coincidentally identical strings) |
| Kemenag (`kemenag` field) | 6085 of 6236 (151 coincidentally identical strings) |
| Surah metadata (`id`, names, `ayah_count`, `revelation_type`) | 0 |
| Ayah `number` values / schema keys | 0 |

- `quran.json` changed from 4,985,051 to 4,919,081 bytes as pretty-printed on
  disk (~4.69 MiB); the generator's compact serialization is 4,423,431 bytes.
  The file remains a static asset.
- 2,215 Rowwad verses retain inline footnote markers such as `[1]`/`[2]`,
  preserved verbatim from the source (QuranEnc condition 1).
- JSON shape is unchanged: `{ surahs: Surah[] }` with
  `id`, `name_ar`, `name_transliteration`, `name_en`, `name_id`, `ayah_count`,
  `revelation_type`, and `ayahs[{number, arabic, sahih, clear, kemenag}]`.

## Generator

`scripts/generate-quran.mjs` now fetches:

```text
https://api.alquran.cloud/v1/quran/quran-uthmani      (Arabic)
https://api.alquran.cloud/v1/quran/en.itani           (Clear Quran)
https://quran-json.risanb.com/translations/en-rwwad/quran.json   (Rowwad)
https://quran-json.risanb.com/translations/id-affairs/quran.json (Kemenag)
```

Run once with `node scripts/generate-quran.mjs`; it wrote 114 surahs / 6236
ayahs / 4,423,431 bytes and a short pointer `quran/ATTRIBUTION.md`.

Mapping is identifier-based, not positional: the QuranEnc mirror returns 114
chapter objects whose `verses[].id` is chapter-local (`1..n`), so the generator
keys every translation by `chapter.id + verse.id` and validates the derived
global sequence reaches 6236 before writing. It also asserts 114 chapters,
chapter-local verse ordering, non-empty translations, and 6236 total ayahs. It
writes no downloaded cache.

## 114 / 6236 proof

Exact brief command and output:

```text
$ node -e "const q=require('./src-tauri/assets/quran/quran.json'); const n=q.surahs.reduce((a,s)=>a+s.ayahs.length,0); console.log(q.surahs.length,n,q.surahs.reduce((a,s)=>a+(s.ayahs.every(x=>x.sahih&&x.clear&&x.kemenag&&x.arabic)?1:0),0))"
114 6236 114
```

`114` surahs, `6236` ayahs, `114` surahs with every Arabic/translation field
populated.

## Contradiction search

Exact command and output:

```text
$ rg -n -i "public domain|saheeh international|free for non-commercial|unknown translator|requires explicit permission" ATTRIBUTION.md src-tauri/assets src/assets scripts conductor/product.md conductor/tech-stack.md conductor/migration-report.md src/i18n
conductor/product.md:88:  not public domain.
ATTRIBUTION.md:38:- **The Arabic text is not public domain.** It is CC BY 3.0 with attribution and
ATTRIBUTION.md:158:  <https://www.geonames.org>), **Natural Earth** (public domain,
ATTRIBUTION.md:170:  Earth (public domain), and SimpleMaps World Cities Basic."
ATTRIBUTION.md:178:  an-Nawawi (d. 676 AH / 1277 CE) — a medieval text in the **public domain**.
ATTRIBUTION.md:204:  **public domain**, checked against sunnah.com's collection pages.
```

Every remaining match is explained:

| Match | Explanation |
| --- | --- |
| `product.md:88` | Explicit negation: "It is not public domain." Corrects the old claim. |
| `ATTRIBUTION.md:38` | Explicit negation: "The Arabic text is not public domain." |
| `ATTRIBUTION.md:158`, `:170` | Natural Earth map data is genuinely public domain. |
| `ATTRIBUTION.md:178` | Nawawi's 13th-century Arabic text is genuinely public domain. |
| `ATTRIBUTION.md:204` | Classical hadith Arabic is genuinely public domain. |

No match for "saheeh international", "free for non-commercial", "unknown
translator", or "requires explicit permission" remains in the searched paths.
Historical `CHANGELOG.md` entries still mention Saheeh International; they are
released-history text outside this phase's `Touches` and are not a current
licensing claim (Phase 4 owns `CHANGELOG.md`).

## Acceptance Criteria

| ID | Criterion | Evidence | Status |
| --- | --- | --- | --- |
| AC-7 | Root `ATTRIBUTION.md` exists and contains every FR-6 category with source, licence, date. | Audit table above; all 9 categories present with source URLs, licence/basis, and 2026-12-02 verification dates | pass |
| AC-8 | Three asset attribution files point to the root; generator emits a pointer, not a duplicate document. | `src-tauri/assets/ATTRIBUTION.md`, `src-tauri/assets/quran/ATTRIBUTION.md`, `src/assets/audio/ATTRIBUTION.md` are short pointers; generator output verified after regeneration | pass |
| AC-9 | `product.md`, `tech-stack.md`, `migration-report.md` have no contradictory Quran/recitation terms; open questions resolved. | Public-domain claim removed/negated; recitation wording aligned to the 2026-11-13 terms; migration report questions marked resolved 2026-12-02 | pass |
| AC-10 | Root document lists every bundled translation with edition and redistribution basis; replacement preserves tests and ayah counts. | Translation table (3 rows) + editions/versions; `114 6236 114`; Quran tests `dataset_has_114_surahs`, `dataset_has_6236_ayahs_total`, `every_ayah_has_arabic_and_translations`, `global_ayah_is_continuous_across_all_surahs` all pass | pass |

## Functional Requirements Covered

| ID | Requirement | Evidence | Status |
| --- | --- | --- | --- |
| FR-6 | Root document is canonical for code, city data, Quran text/translations, recitation, audio, fonts, daily, Hijri; each has source, basis, date. | Audit table; root document sections | pass |
| FR-7 | Asset files become pointers; generator no longer writes a duplicate; old path references updated. | Three pointer files; generator writes 7-line pointer; `generate-cities.mjs` and recitation Rust doc point at root | pass |
| FR-8 | Product/tech-stack/migration-report match the root on Quran text and recitation. | Diffs; contradiction search; migration report resolutions | pass |
| FR-9 | Every bundled translation has a recorded edition, source, licence, redistribution basis; replacements preserve schema/ayahs. | Translation table; Rowwad/Kemenag replacements; counts and Rust Quran tests | pass |
| NFR-5 | Every licensing statement cites a verifiable source and verification date. | URLs and dates in every root entry | pass |

## Tasks

| Task | Status | Evidence |
| --- | --- | --- |
| P3.T1 — Build the canonical root attribution record | done | `3bea5be` — `ATTRIBUTION.md`, 9 categories, sources/dates |
| P3.T2 — Convert asset files and generators to pointers | done | `0421fd9` — three pointers, city comment, Rust doc; `8ff5d3f` — generator pointer |
| P3.T3 — Reconcile licensing statements across documents | done | `7e76315` — product/tech-stack/migration-report aligned |
| P3.T4 — Verify every bundled translation and replace unverified editions | done | `8ff5d3f` — Rowwad 1.0.21 + Kemenag 1.0.1, Clear retained; 114/6236; gate green |
| P3.T5 — Run the phase gate and record evidence | done | `pnpm verify` exit 0; exact count `114 6236 114`; this report |

## Files Changed

- `ATTRIBUTION.md` (new) — canonical licensing record
- `src-tauri/assets/ATTRIBUTION.md` — pointer
- `src-tauri/assets/quran/ATTRIBUTION.md` — pointer (generated)
- `src/assets/audio/ATTRIBUTION.md` — pointer
- `scripts/generate-quran.mjs` — verified endpoints, id-based mapping, pointer output
- `scripts/generate-cities.mjs` — root attribution reference
- `crates/rafiq-core/src/recitation/mod.rs` — root attribution reference
- `src-tauri/assets/quran/quran.json` — Rowwad + Kemenag replacement
- `src/i18n/locales/en.json`, `src/i18n/locales/id.json` — visible label
- `conductor/product.md`, `conductor/tech-stack.md`, `conductor/migration-report.md` — reconciled terms
- `conductor/tracks/20261202-release-hygiene/verification/phase-3.md` (this report)

## Commits

| Commit | Message |
| --- | --- |
| `3bea5be` | `docs(attribution): add canonical root licensing record` |
| `0421fd9` | `docs(attribution): point asset records at the root document` |
| `8ff5d3f` | `feat(quran): bundle Rowwad and Kemenag editions via QuranEnc` |
| `7e76315` | `docs(conductor): reconcile Quran and recitation licensing` |

## Deviations

1. **Edition version.** The brief expected Rowwad `1.0.19`; QuranEnc's live
   translations API reports `1.0.21` (updated 2026-11-09). The bundled text was
   fetched from the mirror on 2026-12-02 and the root document records `1.0.21`.
   Kemenag is `1.0.1` as expected.
2. **Global ayah id.** The brief and research note said the QuranEnc mirror's
   `verses[].id` is the global ayah id `1..6236`; in the single-file mirror it is
   chapter-local (`1..n`). The generator maps by chapter id + verse id and
   validates the derived global sequence is exactly 6236, satisfying the intent
   (identifier-based mapping, not raw array position).
3. **Recitation terms wording.** The previously recorded alquran.cloud quote
   (last updated 2026-06-14) no longer matches the live page (last updated
   2026-11-13). The root document quotes the current terms: reciter copyright,
   personal/educational streaming/download, commercial removal risk.
4. No dependency, schema, ayah numbering, command signature, prayer, or app
   behavior change. No merge, rebase, reset, push, or PR.

## Notes

- Arabic and Clear Quran text are byte-identical to the previous dataset; only
  the two QuranEnc-sourced fields and the visible English label changed.
- The three pointers use relative links (`../../`, `../../../`) and avoid
  duplicating terms that could drift.
- The generator is idempotent in shape: re-running rewrites the same schema and a
  short pointer, and fails before writing if any count or field check fails.
- City, daily, and Hijri licences were audited and consolidated from the existing
  verified notes; their underlying permission dates (2026-08-20/21/24) are
  preserved alongside the 2026-12-02 audit date.
- Test totals after this phase: 284 Vitest tests in 32 files and 300 Rust tests.
- The pre-existing Biome warning at `e2e/recitation.spec.ts:285` is outside this
  phase's `Touches` and does not fail `pnpm check:ui`.

## Primary verification

Verified independently by the primary agent on 2026-12-02 after phase commit
`82b571b`.

- `git status --porcelain` was clean before this appended section.
- `git diff --name-only 9a2aa7d..HEAD` returned exactly the 14 Phase 3 files in
  `Touches` plus this evidence file; `git diff --check` passed.
- `node -e "...quran.json..."` printed **`114 6236 114`**.
- The exact gate `pnpm verify` was rerun and exited **0**
  (`.conductor/evidence/phase-3-primary.log`): Biome 145 files with only the
  pre-existing `e2e/recitation.spec.ts:285` warning, tsc clean, Vitest
  **32 files / 284 tests**, rustfmt and Clippy `-D warnings` clean, Rust
  **300 passed** (121 app + 6 integration + 173 core).
- The contradiction search returned only legitimate matches: six explicit
  negations or genuinely public-domain items (Natural Earth, Nawawi Arabic,
  classical hadith Arabic). There were no remaining "Saheeh International",
  "free for non-commercial", "unknown translator", or "requires explicit
  permission" matches in the searched live files.
- Root `ATTRIBUTION.md` records Tanzil CC BY 3.0, Rowwad 1.0.21, Clear Quran,
  Kemenag 1.0.1, the seven QuranEnc conditions, and the 2026-12-02 audit.
  Locale entries now display `Rowwad Translation Center`.
- Primary found one stale path in the new generator header: it said
  `../../../ATTRIBUTION.md` although the script lives under `scripts/`. The
  comment was corrected to `ATTRIBUTION.md` (repository root) in commit
  `1d9a7d4` (`fix(scripts): correct attribution path comment`). This is
  documentation-only; the generator logic was unchanged.

**Result: accepted.**
