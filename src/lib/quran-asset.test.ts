import { describe, expect, it } from 'vitest';
import quran from '../../src-tauri/assets/quran/quran.json';
import { displayTranslation } from './quran';

describe('bundled Quran translation display', () => {
  it('preserves every bundled translation string verbatim', () => {
    let ayahs = 0;
    for (const surah of quran.surahs) {
      for (const ayah of surah.ayahs) {
        ayahs += 1;
        for (const field of ['sahih', 'clear', 'kemenag'] as const) {
          const text = displayTranslation(ayah[field]);
          expect(text, `${surah.id}:${ayah.number} ${field}`).toBe(ayah[field]);
          expect(text.length, `${surah.id}:${ayah.number} ${field}`).toBeGreaterThan(0);
        }
      }
    }
    expect(quran.surahs).toHaveLength(114);
    expect(ayahs).toBe(6236);
  });
});
