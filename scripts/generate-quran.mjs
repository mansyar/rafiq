#!/usr/bin/env node
// Generate the bundled Quran dataset for Rafiq from verified-licence editions.
// Arabic, Yusuf Ali, Clear Quran, and Kemenag: alquran.cloud.
// Canonical licensing record: ATTRIBUTION.md (repository root).
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const QURAN_DIR = path.resolve(import.meta.dirname, '../src-tauri/assets/quran');
const OUT_JSON = path.join(QURAN_DIR, 'quran.json');
const OUT_ATTRIB = path.join(QURAN_DIR, 'ATTRIBUTION.md');

const ENDPOINTS = {
  uthmani: 'https://api.alquran.cloud/v1/quran/quran-uthmani',
  yusufali: 'https://api.alquran.cloud/v1/quran/en.yusufali',
  clear: 'https://api.alquran.cloud/v1/quran/en.itani',
  kemenag: 'https://api.alquran.cloud/v1/quran/id.indonesian',
};

/** Matches the dangling footnote reference styles used by QuranEnc editions. */
const DANGLING_FOOTNOTE = /\[\d+\]|(?<!\d)\d+\)/;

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

function assertCleanTranslation(text, label, surah, ayah) {
  if (DANGLING_FOOTNOTE.test(text)) {
    throw new Error(`${label} ${surah}:${ayah} contains a dangling footnote marker`);
  }
  if (!text.trim()) {
    throw new Error(`${label} ${surah}:${ayah} is empty`);
  }
}

async function main() {
  const [sU, sY, sC, sK] = await Promise.all([
    fetchAlQuran(ENDPOINTS.uthmani),
    fetchAlQuran(ENDPOINTS.yusufali),
    fetchAlQuran(ENDPOINTS.clear),
    fetchAlQuran(ENDPOINTS.kemenag),
  ]);

  for (const [label, set] of [
    ['Arabic', sU],
    ['Yusuf Ali', sY],
    ['Clear Quran', sC],
    ['Kemenag', sK],
  ]) {
    if (set.length !== 114) {
      throw new Error(`Expected 114 ${label} surahs, got ${set.length}`);
    }
  }

  const surahs = [];
  let totalAyahs = 0;
  for (let i = 0; i < 114; i++) {
    const u = sU[i];
    const y = sY[i];
    const c = sC[i];
    const k = sK[i];
    for (const [label, set] of [
      ['Yusuf Ali', y],
      ['Clear Quran', c],
      ['Kemenag', k],
    ]) {
      if (set.number !== u.number || set.ayahs.length !== u.ayahs.length) {
        throw new Error(`Surah ${u.number} ${label} shape mismatch`);
      }
    }
    if (u.number !== i + 1) {
      throw new Error(`surah number mismatch at index ${i}: ${u.number}`);
    }

    const ayahs = u.ayahs.map((ua, idx) => {
      const sahih = y.ayahs[idx].text;
      const clear = c.ayahs[idx].text;
      const kemenag = k.ayahs[idx].text;
      assertCleanTranslation(sahih, 'Yusuf Ali', u.number, ua.numberInSurah);
      assertCleanTranslation(clear, 'Clear Quran', u.number, ua.numberInSurah);
      assertCleanTranslation(kemenag, 'Kemenag', u.number, ua.numberInSurah);
      return {
        number: ua.numberInSurah,
        arabic: ua.text.replace(/^\uFEFF/, ''),
        sahih,
        clear,
        kemenag,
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
  console.log(
    `Wrote ${OUT_JSON}: ${surahs.length} surahs, ${totalAyahs} ayahs, ${Buffer.byteLength(JSON.stringify(out))} bytes`,
  );

  // Pointer only: the root document is the single source of licence terms.
  const attrib = `# Quran Assets - Attribution

The canonical licensing record for this dataset is
[\`ATTRIBUTION.md\`](../../../ATTRIBUTION.md) at the repository root.

\`quran.json\` contains the Tanzil Uthmani Arabic text, the Abdullah Yusuf Ali
English edition, The Clear Quran by Talal Itani, and the Indonesian Ministry of
Religious Affairs (Kemenag) edition, 114 surahs and 6,236 ayahs. See the root
document for editions, sources, redistribution bases, required credits, and
verification dates.
`;
  await writeFile(OUT_ATTRIB, attrib, 'utf8');
  console.log(`Wrote ${OUT_ATTRIB}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
