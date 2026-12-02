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

  it('throws on an out-of-range ayah id', () => {
    const shifted = [
      { id: 1, translation: 'first' },
      { id: 2, translation: 'second' },
      { id: 4, translation: 'fourth' },
    ];
    expect(() => alignTranslation(arabic, shifted, 'Test', 1)).toThrow(/invalid ayah id 4/);
  });

  it('accepts string ayah ids from the mirror', () => {
    const shifted = [
      { id: '3', translation: 'third' },
      { id: '1', translation: 'first' },
      { id: '2', translation: 'second' },
    ];
    expect(alignTranslation(arabic, shifted, 'Test', 1)).toEqual(['first', 'second', 'third']);
  });

  it('throws on an invalid or duplicate ayah id', () => {
    expect(() =>
      alignTranslation(
        arabic,
        [
          { id: 'x', translation: 'bad' },
          { id: 2, translation: 'second' },
          { id: 3, translation: 'third' },
        ],
        'Test',
        1,
      ),
    ).toThrow(/invalid ayah id x/);
    expect(() =>
      alignTranslation(
        arabic,
        [
          { id: 1, translation: 'first' },
          { id: 1, translation: 'duplicate' },
          { id: 3, translation: 'third' },
        ],
        'Test',
        1,
      ),
    ).toThrow(/duplicate ayah id 1/);
  });

  it('throws on a shape mismatch', () => {
    expect(() => alignTranslation(arabic, [{ id: 1, translation: 'first' }], 'Test', 1)).toThrow(
      /expected 3 ayahs/,
    );
  });
});
