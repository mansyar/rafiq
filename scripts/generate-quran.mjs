#!/usr/bin/env node
// Generate the bundled Quran dataset for Rafiq from verified-licence editions.
// Arabic + Clear Quran: alquran.cloud. Rowwad + Kemenag: QuranEnc JSON mirror.
// Canonical licensing record: ../../../ATTRIBUTION.md (repository root).
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const QURAN_DIR = path.resolve(import.meta.dirname, '../src-tauri/assets/quran');
const OUT_JSON = path.join(QURAN_DIR, 'quran.json');
const OUT_ATTRIB = path.join(QURAN_DIR, 'ATTRIBUTION.md');

const ENDPOINTS = {
  uthmani: 'https://api.alquran.cloud/v1/quran/quran-uthmani',
  clear: 'https://api.alquran.cloud/v1/quran/en.itani',
  rowwad: 'https://quran-json.risanb.com/translations/en-rwwad/quran.json',
  kemenag: 'https://quran-json.risanb.com/translations/id-affairs/quran.json',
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

// QuranEnc mirror payloads are an array of 114 chapters: { id, verses: [{ id, translation }] }.
async function fetchTranslation(url) {
  const chapters = await fetchJson(url);
  if (!Array.isArray(chapters) || chapters.length !== 114) {
    throw new Error(`Expected 114 chapters from ${url}, got ${chapters?.length}`);
  }
  const byGlobalId = new Map();
  let globalId = 0;
  for (const chapter of chapters) {
    if (!Array.isArray(chapter.verses)) {
      throw new Error(`Chapter ${chapter.id} from ${url} has no verses`);
    }
    for (const [index, verse] of chapter.verses.entries()) {
      globalId += 1;
      if (verse.id !== index + 1) {
        throw new Error(`Chapter ${chapter.id} verse id ${verse.id} is not chapter-local 1..n`);
      }
      if (typeof verse.translation !== 'string' || verse.translation.length === 0) {
        throw new Error(`Empty translation for chapter ${chapter.id} verse ${verse.id}`);
      }
      byGlobalId.set(`${chapter.id}:${verse.id}`, verse.translation);
    }
  }
  if (globalId !== 6236) {
    throw new Error(`Expected 6236 translated ayahs from ${url}, got ${globalId}`);
  }
  return byGlobalId;
}

async function main() {
  const [sU, sC, rowwad, kemenag] = await Promise.all([
    fetchAlQuran(ENDPOINTS.uthmani),
    fetchAlQuran(ENDPOINTS.clear),
    fetchTranslation(ENDPOINTS.rowwad),
    fetchTranslation(ENDPOINTS.kemenag),
  ]);

  if (sU.length !== 114 || sC.length !== 114) {
    throw new Error(`Expected 114 surahs each, got ${sU.length}/${sC.length}`);
  }

  const surahs = [];
  let totalAyahs = 0;
  for (let i = 0; i < 114; i++) {
    const u = sU[i];
    const c = sC[i];
    if (u.number !== i + 1 || c.number !== i + 1) {
      throw new Error(`surah number mismatch at index ${i}: ${u.number}/${c.number}`);
    }
    if (u.ayahs.length !== c.ayahs.length) {
      throw new Error(`ayah count mismatch surah ${u.number}: ${u.ayahs.length}/${c.ayahs.length}`);
    }
    const ayahs = u.ayahs.map((ua, idx) => {
      const key = `${u.number}:${ua.numberInSurah}`;
      if (!rowwad.has(key) || !kemenag.has(key)) {
        throw new Error(`missing translation for global key ${key}`);
      }
      return {
        number: ua.numberInSurah,
        arabic: ua.text.replace(/^\uFEFF/, ''),
        sahih: rowwad.get(key),
        clear: c.ayahs[idx].text,
        kemenag: kemenag.get(key),
      };
    });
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
  console.log(`Wrote ${OUT_JSON}: ${surahs.length} surahs, ${totalAyahs} ayahs, ${Buffer.byteLength(JSON.stringify(out))} bytes`);

  // Pointer only: the root document is the single source of licence terms.
  const attrib = `# Quran Assets — Attribution

The canonical licensing record for this dataset is
[\`ATTRIBUTION.md\`](../../../ATTRIBUTION.md) at the repository root.

\`quran.json\` contains the Tanzil Uthmani Arabic text, the Rowwad Translation
Center English edition (\`en-rwwad\`), The Clear Quran by Talal Itani, and the
Indonesian Ministry of Religious Affairs edition (\`id-affairs\`), 114 surahs and
6,236 ayahs. See the root document for editions, versions, redistribution bases,
required credits, and verification dates.
`;
  await writeFile(OUT_ATTRIB, attrib, 'utf8');
  console.log(`Wrote ${OUT_ATTRIB}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
