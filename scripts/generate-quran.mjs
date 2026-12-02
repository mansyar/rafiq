#!/usr/bin/env node
// Generate the bundled Quran dataset for Rafiq from verified-licence editions.
// Arabic + Clear Quran: alquran.cloud. Rowwad + Kemenag: QuranEnc mirror
// (republished under QuranEnc's seven-condition permission).
// Canonical licensing record: ATTRIBUTION.md (repository root).
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const QURAN_DIR = path.resolve(import.meta.dirname, '../src-tauri/assets/quran');
const OUT_JSON = path.join(QURAN_DIR, 'quran.json');
const OUT_ATTRIB = path.join(QURAN_DIR, 'ATTRIBUTION.md');

const ENDPOINTS = {
  uthmani: 'https://api.alquran.cloud/v1/quran/quran-uthmani',
  clear: 'https://api.alquran.cloud/v1/quran/en.itani',
  rwwad: 'https://quran-json.risanb.com/translations/en-rwwad/quran.json',
  affairs: 'https://quran-json.risanb.com/translations/id-affairs/quran.json',
};

async function fetchJson(url) {
  console.log(`Fetching ${url} ...`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`fetch ${url} failed: ${res.status} ${res.statusText}`);
  return res.json();
}

// alquran.cloud wraps payloads in { code, data }.
async function fetchAlQuran(url) {
  const j = await fetchJson(url);
  if (j.code !== 200) throw new Error(`API ${url} code ${j.code}`);
  return j.data.surahs;
}

/**
 * Align a QuranEnc chapter's verses to the Arabic ayah numbers. The mirror's
 * verse id is chapter-local, so a positional join would silently mis-map a
 * shifted edition. Throw instead.
 */
export function alignTranslation(arabicAyahs, translationVerses, label, surah) {
  if (translationVerses.length !== arabicAyahs.length) {
    throw new Error(
      `${label} surah ${surah}: expected ${arabicAyahs.length} ayahs, got ${translationVerses.length}`,
    );
  }
  const byNumber = new Map();
  for (const verse of translationVerses) {
    const number = Number(verse.id);
    if (!Number.isInteger(number) || number < 1 || number > arabicAyahs.length) {
      throw new Error(`${label} surah ${surah}: invalid ayah id ${String(verse.id)}`);
    }
    if (byNumber.has(number)) {
      throw new Error(`${label} surah ${surah}: duplicate ayah id ${number}`);
    }
    byNumber.set(number, verse.translation);
  }
  return arabicAyahs.map((ayah) => {
    const text = byNumber.get(ayah.numberInSurah);
    if (typeof text !== 'string') {
      throw new Error(`${label} surah ${surah}: missing ayah ${ayah.numberInSurah}`);
    }
    if (!text.trim()) {
      throw new Error(`${label} surah ${surah}:${ayah.numberInSurah} is empty`);
    }
    return text;
  });
}

export async function generate() {
  const [sU, sC, r, a] = await Promise.all([
    fetchAlQuran(ENDPOINTS.uthmani),
    fetchAlQuran(ENDPOINTS.clear),
    fetchJson(ENDPOINTS.rwwad),
    fetchJson(ENDPOINTS.affairs),
  ]);

  for (const [label, set] of [
    ['Arabic', sU],
    ['Clear Quran', sC],
    ['Rowwad', r],
    ['Kemenag', a],
  ]) {
    if (set.length !== 114) {
      throw new Error(`Expected 114 ${label} surahs, got ${set.length}`);
    }
  }

  const surahs = [];
  let totalAyahs = 0;
  for (let i = 0; i < 114; i++) {
    const u = sU[i];
    const c = sC[i];
    if (c.number !== u.number || c.ayahs.length !== u.ayahs.length) {
      throw new Error(`Surah ${u.number} Clear Quran shape mismatch`);
    }
    if (u.number !== i + 1) {
      throw new Error(`surah number mismatch at index ${i}: ${u.number}`);
    }
    const rChapter = r[i];
    const aChapter = a[i];
    if (rChapter.id !== u.number || aChapter.id !== u.number) {
      throw new Error(`Surah ${u.number} QuranEnc chapter mismatch`);
    }
    const sahih = alignTranslation(u.ayahs, rChapter.verses, 'Rowwad', u.number);
    const kemenag = alignTranslation(u.ayahs, aChapter.verses, 'Kemenag', u.number);

    const ayahs = u.ayahs.map((ua, idx) => ({
      number: ua.numberInSurah,
      arabic: ua.text.replace(/^\uFEFF/, ''),
      sahih: sahih[idx],
      clear: c.ayahs[idx].text,
      kemenag: kemenag[idx],
    }));
    totalAyahs += ayahs.length;
    surahs.push({
      id: u.number,
      name_ar: u.name,
      name_transliteration: u.englishName,
      name_en: u.englishName,
      name_id: u.englishName, // Indonesian transliteration same; full id locale uses transliteration + translation
      ayah_count: ayahs.length,
      revelation_type: u.revelationType, // Meccan/Medinan
      ayahs,
    });
  }

  if (totalAyahs !== 6236) {
    throw new Error(`Expected 6236 ayahs, got ${totalAyahs}`);
  }

  const out = { surahs };
  await mkdir(QURAN_DIR, { recursive: true });
  await writeFile(OUT_JSON, JSON.stringify(out, null, 2), 'utf8');
  console.log(
    `Wrote ${OUT_JSON}: ${surahs.length} surahs, ${totalAyahs} ayahs, ${Buffer.byteLength(JSON.stringify(out))} bytes`,
  );

  // Pointer only: the root document is the single source of licence terms.
  const attrib = `# Quran Assets - Attribution

The canonical licensing record for this dataset is
[\`ATTRIBUTION.md\`](../../../ATTRIBUTION.md) at the repository root.

\`quran.json\` contains the Tanzil Uthmani Arabic text, the Rowwad Translation
Center English edition, The Clear Quran by Talal Itani, and the Indonesian
Ministry of Religious Affairs (Kemenag) edition, 114 surahs and 6,236 ayahs.
The Rowwad and Kemenag fields retain QuranEnc footnote references verbatim;
the app presents them as footnote markers. See the root document for editions,
sources, redistribution bases, required credits, and verification dates.
`;
  await writeFile(OUT_ATTRIB, attrib, 'utf8');
  console.log(`Wrote ${OUT_ATTRIB}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  generate().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
