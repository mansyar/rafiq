import { describe, expect, it } from 'vitest';
// @ts-expect-error - plain ESM generator script, no TypeScript declaration
import { alignTranslation } from '../../scripts/generate-quran.mjs';

const arabic = [{ numberInSurah: 1 }, { numberInSurah: 2 }, { numberInSurah: 3 }];

describe('Quran generator translation alignment', () => {
  it('joins by ayah number rather than position', () => {
    const shifted = [
      { id: 3, translation: 'third' },
      { id: 1, translation: 'first' },
      { id: 2, translation: 'second' },
    ];
    expect(alignTranslation(arabic, shifted, 'Test', 1)).toEqual(['first', 'second', 'third']);
  });

  it('throws when a same-length edition is missing an ayah', () => {
    const shifted = [
      { id: 1, translation: 'first' },
      { id: 2, translation: 'second' },
      { id: 4, translation: 'fourth' },
    ];
    expect(() => alignTranslation(arabic, shifted, 'Test', 1)).toThrow(/missing ayah 3/);
  });

  it('throws on a shape mismatch', () => {
    expect(() => alignTranslation(arabic, [{ id: 1, translation: 'first' }], 'Test', 1)).toThrow(
      /expected 3 ayahs/,
    );
  });
});
