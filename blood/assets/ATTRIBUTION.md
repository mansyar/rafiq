# Asset Attribution — Pointer

The canonical licensing record for Rafiq's bundled content is
[`ATTRIBUTION.md`](../../ATTRIBUTION.md) at the repository root.

This directory holds the city dataset, recitation references, daily content, and
Hijri event content. See the root document for sources, licences, redistribution
bases, required credits, and verification dates. Do not duplicate licence terms
here; update the root record instead.

## Blood experimental tree

Files under `blood/assets/` are copies of the existing Tauri app's
bundled content (`src-tauri/assets/`, `src-tauri/icons/`, and
`src/assets/audio/adhan.mp3` — byte-identical, SHA-256
`8A81E8761C15836A52853869980374B9671A05FFC352914B5BB60F0FC52D08C5`,
2,465,167 bytes, CC0 1.0 by Adam-synagda via Wikimedia Commons; see
`src/assets/audio/ATTRIBUTION.md` and the root record; byte-identical
except for a formatter-added trailing newline in `quran/quran.json`),
made for the
experimental Blood rewrite (track
`20270101-blood-experimental-rewrite`). The source tree is untouched and
remains the canonical copy until the Blood app reaches parity. The same
licences and credits in the root record apply unchanged to these copies.
`.rafiqpack` files are intentionally not copied: they belong to the Tauri
app's content-pack system and are out of scope for the Blood tree.

Files under `blood/assets/tzdata/` are TZif zone files copied from the
IANA Time Zone Database (via the Python `tzdata` package, version
matching the build machine's installed data) for the zones referenced
by `cities.json` plus the settings defaults. The IANA database is
public domain; these copies let the Blood app resolve fixed-zone UTC
offsets (including DST) on Windows, where no system zoneinfo directory
exists. TZif data ages: refresh by re-copying from a current tzdata
source when zone rules change.
