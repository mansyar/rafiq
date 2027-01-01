# Attribution — Rafiq

This is the canonical licensing record for the Rafiq application and every content
item bundled with its installers. Asset-specific attribution files and
`scripts/generate-quran.mjs` point here instead of repeating licence terms.

- **Audit date:** 2026-12-02
- **Applies to:** source tree and desktop bundles produced from it
- **Rule:** a content item ships only when its source states a redistribution basis
  compatible with a free, bundled desktop application. Verification dates below
  record when the source page was read.

## Application code

- **Item:** Rafiq source code and bundled application.
- **Licence:** dual-licensed under the MIT License and the Apache License 2.0 —
  see [`LICENSE`](LICENSE).
- **Attribution:** retain the `LICENSE` file and copyright notices when
  redistributing the code.

## Quran Arabic text

- **Item / field:** `surahs[].ayahs[].arabic` in `src-tauri/assets/quran/quran.json`.
- **Edition:** Tanzil Uthmani (`quran-uthmani`), Tanzil Quran text Version 1.1
  (February 2021), fetched through the alquran.cloud API.
- **Source:** <https://tanzil.net/download/> and
  <https://api.alquran.cloud/v1/quran/quran-uthmani>.
- **Licence / basis:** Tanzil Quran text is released under **CC BY 3.0** and the
  Tanzil Terms of Use. The Terms permit verbatim copying and distribution in any
  website or application, require that the source (Tanzil Project) is clearly
  indicated, and require a link to <https://tanzil.net> so users can track
  changes; changing the text is not allowed.
  > "Permission is granted to copy and distribute verbatim copies of the Quran
  > text provided here, but changing the text is not allowed. The text can be used
  > in any website or application, provided that its source (Tanzil Project) is
  > clearly indicated, and a link is made to tanzil.net to enable users to keep
  > track of changes." — Tanzil Terms of Use
- **The Arabic text is not public domain.** It is CC BY 3.0 with attribution and
  no-derivation constraints, and is stored verbatim.
- **Required credit:** "Quran text: Tanzil Project (tanzil.net), CC BY 3.0 —
  verbatim, unmodified."
- **Verified:** 2026-12-02.

## Quran translations

`quran.json` keeps three translation fields. The JSON keys are stable for schema
and IPC compatibility; the visible labels are Rowwad Translation Center, The
Clear Quran, and Kemenag. Rowwad and Kemenag are stored and displayed verbatim,
including their QuranEnc footnote reference markers. The canonical record below
is shown inside the app under Settings, and QuranEnc is credited there as the
source; readers are directed to QuranEnc.com for the full footnotes.

| JSON field | Edition | Translator / publisher | Source | Version | Redistribution basis | Verified |
| --- | --- | --- | --- | --- | --- | --- |
| `sahih` | English - Rowwad Translation Center (`en-rwwad`) | Rowwad Translation Center, via QuranEnc.com | <https://quranenc.com/en/browse/english_rwwad/> and <https://quran-json.risanb.com/translations/en-rwwad/quran.json> | 1.0.19 snapshot (QuranEnc API currently lists 1.0.21; 1.0.21 is not bundled) | QuranEnc.com permission: download and re-publication of translation contents granted on seven conditions (below) | 2026-12-02 |
| `clear` | English - The Clear Quran (`en.itani`) | Talal Itani, ClearQuran.com, via alquran.cloud | <https://clearquran.com/download/> and <https://api.alquran.cloud/v1/quran/en.itani> | Current ClearQuran release (no numbered edition) | CC BY-ND 4.0 plus additional permissions: free to use, store, convert, and distribute including commercial projects; wording must stay unchanged and the credit must be included | 2026-12-02 |
| `kemenag` | Indonesian - Ministry of Religious Affairs (`id-affairs`) | Indonesian Ministry of Religious Affairs (Kemenag), via QuranEnc.com | <https://quranenc.com/en/browse/indonesian_affairs/> and <https://quran-json.risanb.com/translations/id-affairs/quran.json> | 1.0.1 | QuranEnc.com permission: download and re-publication of translation contents granted on seven conditions (below) | 2026-12-02 |

The internal `sahih` key is retained for schema compatibility only. The bundled
English text in that field is the Rowwad Translation Center edition, not Saheeh
International and not Yusuf Ali.

**Version provenance.** The bundled Rowwad and Kemenag bytes are the
`quran-json.risanb.com` mirror snapshots fetched on 2026-12-02. The mirror index
reports Rowwad `1.0.19` and Kemenag `1.0.1`, which match the bundled data. The
QuranEnc API separately reports a newer Rowwad release (`1.0.21`, updated
2026-11-09) that is **not** bundled; condition 6 is met by keeping the bundled
snapshot version stated here and refreshing it from QuranEnc in a future
regeneration.

### QuranEnc permission conditions

QuranEnc.com permits download and re-publication of these translations only on
its seven conditions, quoted verbatim:

1. No modification, addition, or deletion of the content.
2. Clearly referring to the publisher and the source (QuranEnc.com).
3. Mentioning the version number when re-publishing the translation.
4. Keeping the transcript information inside the document.
5. Notifying the source (QuranEnc.com) of any note on the translation.
6. Updating the translation according to the latest version issued from the
   source (QuranEnc.com).
7. Inappropriate advertisements must not be included when displaying
   translations of the meanings of the Noble Quran.

Source: <https://quranenc.com/en/home/about> (Terms and Policies) and
<https://quranenc.com/en/home/api>.

### Rowwad edition credit

> English translation: Rowwad Translation Center, version 1.0.19, via
> QuranEnc.com.

The dataset and the reader preserve the translation text verbatim, including its
footnote reference markers, so nothing is deleted. The full footnotes and the
edition transcript remain available at QuranEnc.com, which is credited in the
in-app record under Settings.

### The Clear Quran credit

> Translation by Talal Itani, ClearQuran.com

The bundled text is the "God Edition" wording and must not be edited. The
additional permissions allow reformatting and conversion without changing any
word of the translation.

### Indonesian edition credit

> Indonesian translation: Ministry of Religious Affairs of the Republic of
> Indonesia (Kemenag), version 1.0.1, via QuranEnc.com.

The dataset and the reader preserve the translation text verbatim, including its
footnote reference markers, so nothing is deleted. The full footnotes and the
edition transcript remain available at QuranEnc.com, which is credited in the
in-app record under Settings.

## Recitation audio (on demand, not bundled)

- **Content:** Quran recitation by **Mishary Rashid Alafasy** (Murattal), Islamic
  Network edition `ar.alafasy`, 128 kbps MP3, one file per ayah (global ayah
  1–6236).
- **Source / access:** not bundled with the application. Downloaded at explicit
  user playback from
  `https://cdn.islamic.network/quran/audio/128/ar.alafasy/{global_ayah}.mp3` and
  cached in the user's local app-data directory (`recitation/`).
- **Provider:** Islamic Network — <https://alquran.cloud>,
  <https://cdn.islamic.network>.
- **Terms / basis:** alquran.cloud Terms and Conditions, last updated 13 November
  2026, "Translations and recitations":
  > "Translations and recitations remain the copyright of their translators and
  > reciters. If you republish a translation, credit the translator by name. You
  > may stream, embed and download the recitations for personal and educational
  > use. If you put them in a commercial product, the reciters may ask you to
  > remove them."
- **Compliance:** Rafiq does not bundle or redistribute recitation files. It
  fetches only on explicit user action (personal/educational streaming or
  download), attributes the reciter in the in-app player, and caches locally.
  Copyright remains with the reciter. The edition is a single configurable
  constant so it can be substituted if a reciter ever requests removal.
- **Required credit:** "Recitation: Mishary Rashid Alafasy — Islamic Network
  (edition ar.alafasy)."
- **Verified:** 2026-12-02.

## Adhan audio

- **Item:** `src/assets/audio/adhan.mp3` — full adhan, transcoded to MP3 at
  128 kbps from the source OGG recording (154.017959 s, 1,229,032 bytes).
- **Source:** "Beautiful adhan" by **Adam-synagda** on Wikimedia Commons —
  <https://commons.wikimedia.org/wiki/File:Beautiful_adhan.ogg>
  (retrieved 2026-12-03).
- **Licence:** **CC0 1.0 Universal** public-domain dedication —
  <https://creativecommons.org/publicdomain/zero/1.0/>. No attribution is
  required; it is provided here as project practice.
- **File integrity:** 2,465,167 bytes; SHA-256
  `8A81E8761C15836A52853869980374B9671A05FFC352914B5BB60F0FC52D08C5`.
- **Verified:** 2026-12-03.

## Bundled fonts

Fonts are installed through Fontsource packages and their files are redistributed
unmodified.

| Package | Family | Version | Licence |
| --- | --- | --- | --- |
| `@fontsource-variable/geist` | Geist (variable) | 5.3.0 | SIL Open Font License 1.1 |
| `@fontsource-variable/source-serif-4` | Source Serif 4 (variable) | 5.3.0 | SIL Open Font License 1.1 |
| `@fontsource/amiri` | Amiri | 5.3.0 | SIL Open Font License 1.1 |
| `@fontsource/noto-naskh-arabic` | Noto Naskh Arabic | 5.3.0 | SIL Open Font License 1.1 |

- **Source:** the npm packages above, built from the upstream font projects via
  Fontsource (<https://fontsource.org>).
- **Basis:** each package's metadata declares `OFL-1.1`; the OFL permits bundling
  and redistribution with the font's copyright and licence notice retained.
- **Verified:** 2026-12-02 against the installed package metadata.

## City data

- **Item:** `src-tauri/assets/cities.json` — 3,000 bundled city entries for
  location search and prayer-time resolution.
- **Upstream sources:** **GeoNames** (CC BY 4.0,
  <https://www.geonames.org>), **Natural Earth** (public domain,
  <https://www.naturalearthdata.com>), and **SimpleMaps World Cities Basic**
  (free with attribution, <https://simplemaps.com/data/world-cities>).
- **Curation:** Indonesian cities (province capitals and major cities) were
  manually verified against OpenStreetMap/Wikipedia coordinates and IANA
  timezones. 176 real major cities are anchors; the remaining entries are
  deterministic synthetic suburbs/districts generated by
  `scripts/generate-cities.mjs` (seeded PRNG, no runtime network).
- **Licence:** the curated `cities.json` is distributed under **CC BY 4.0**
  (<https://creativecommons.org/licenses/by/4.0/>). Retain this attribution when
  redistributing.
- **Required credits:** "City data derived from GeoNames (CC BY 4.0), Natural
  Earth (public domain), and SimpleMaps World Cities Basic."
- **Verified:** 2026-12-02.

## Daily content (Nawawi 40 Hadith + curated ayahs)

- **Items:** `src-tauri/assets/daily/hadiths.json` (40 entries) and
  `src-tauri/assets/daily/ayahs.json` (curated ayah references).
- **Arabic originals:** *Al-Arba'un an-Nawawiyyah* by Imam Yahya bin Sharaf
  an-Nawawi (d. 676 AH / 1277 CE) — a medieval text in the **public domain**.
  Transcribed and checked against sunnah.com's *Forty Hadith of an-Nawawi*
  collection (<https://sunnah.com/nawawi40>), whose Arabic derives from the
  public-domain al-eman.com edition.
- **English translations:** the English texts of sunnah.com's collection (mixed
  named translators, credited per hadith on the site). Basis, verified
  2026-08-21 against the sunnah.com *About* page, Section 8 "Reproduction,
  Copying, Scraping" (<https://sunnah.com/about>):
  > "Reproducing individual hadith or selections of hadith for a
  > teaching/didactic/presentation purpose is permitted."
- **English compliance:** a single didactic selection of 40 individual hadith in
  a free, personal app — not mass reproduction, not a website mirror, no
  scraping. sunnah.com is credited in-app.
- **Indonesian translations:** original in-house translation by the Rafiq team
  from the public-domain Arabic; copyright vests in the Rafiq project and is
  distributed under the application licence.
- **Curated ayahs:** `surah_id` / `ayah_number` references only, resolved against
  the bundled Quran text (Tanzil, CC BY 3.0). No Quran text is duplicated here.
- **Verified:** 2026-12-02 (English permission 2026-08-21).

## Hijri event content

- **Items:** `src-tauri/assets/hijri-events/events.json` (8 observance date
  definitions) and `content.json` (per-event ayah reference + hadith).
- **Arabic hadith originals:** classical texts from *Sahih al-Bukhari*, *Sahih
  Muslim*, *Jami' at-Tirmidhi*, and *Musnad Ahmad* — medieval texts in the
  **public domain**, checked against sunnah.com's collection pages.
- **English translations:** concise in-house renderings by the Rafiq team,
  adapted from standard translation conventions, under the same sunnah.com
  didactic permission quoted above (verified 2026-08-24).
- **Indonesian translations:** original in-house translation from the
  public-domain Arabic; copyright vests in the Rafiq project.
- **Compliance:** one individual hadith per observance (8 total), didactic use,
  sunnah.com credited, canonical collection named in-app.
- **Event ayahs:** references only, resolved against the bundled Quran text.
- **Date definitions:** factual Hijri calendar data keyed to Rafiq's Umm al-Qura
  engine (ICU4X). Laylat al-Qadr carries `estimated: true`, surfaced as
  "(estimated)" in the UI.
- **Verified:** 2026-12-02 (permission 2026-08-24).

## Experimental Blood rewrite assets

The experimental Blood rewrite under `blood/assets/` reuses the bundled
content and icons from `src-tauri/assets/` and `src-tauri/icons/` for the
track `20270101-blood-experimental-rewrite`. Those files are copies; the
original Tauri app tree remains canonical and untouched, and the same
sources, licences, credits, and verification dates recorded above apply
unchanged to the copies. `blood/assets/ATTRIBUTION.md` and
`blood/assets/quran/ATTRIBUTION.md` point back to this root record. The Blood
tree additionally bundles a copy of the CC0 adhan audio
(`blood/assets/audio/adhan.mp3`, credited above and in
`src/assets/audio/ATTRIBUTION.md`) and 91 public-domain IANA Time Zone Database
TZif files under `blood/assets/tzdata/` (copied via the Python `tzdata`
package; see `blood/assets/ATTRIBUTION.md`). No other new third-party content
was introduced by the Blood rewrite.

## Compact credit block

Use this where space is limited (About screen, store listing, README):

> Quran text: Tanzil Project (tanzil.net), CC BY 3.0, verbatim. English
> translation: Rowwad Translation Center, version 1.0.19, via QuranEnc.com.
> Clear Quran translation by Talal Itani, ClearQuran.com (CC BY-ND 4.0).
> Indonesian translation: Ministry of Religious Affairs of the Republic of
> Indonesia (Kemenag), version 1.0.1, via QuranEnc.com. Recitation:
> Mishary Rashid Alafasy via Islamic Network (streamed on demand). Adhan:
> Adam-synagda (Wikimedia Commons), CC0 1.0. City data: GeoNames (CC BY 4.0),
> Natural Earth, and SimpleMaps. Fonts: Geist, Source Serif 4, Amiri, Noto Naskh
> Arabic (SIL OFL 1.1).
