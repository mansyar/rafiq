import { invoke } from '@tauri-apps/api/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type AyahSearchResponse, searchAyahs } from './quran';
import {
  AYAH_EXCERPT_MAX_CODE_POINTS,
  buildAyahExcerpt,
  normalizeAyahSearchText,
  tokenizeAyahQuery,
} from './quran-search';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));

function excerptText(segments: ReturnType<typeof buildAyahExcerpt>): string {
  return segments.map((segment) => segment.text).join('');
}

function highlighted(segments: ReturnType<typeof buildAyahExcerpt>): string[] {
  return segments.filter((segment) => segment.highlighted).map((segment) => segment.text);
}

function hasLoneSurrogate(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

describe('normalizeAyahSearchText', () => {
  it('lowercases Latin text', () => {
    expect(normalizeAyahSearchText('In the NAME of Allah')).toBe('in the name of allah');
  });

  it('strips Arabic harakat, Quranic marks, tatweel and bidi marks', () => {
    expect(normalizeAyahSearchText('بِسْمِ')).toBe('بسم');
    expect(normalizeAyahSearchText('مَـــرحبا')).toBe('مرحبا');
    expect(normalizeAyahSearchText('Aَbـc ٱلرَّحْمَٰن')).toBe('abc الرحمن');
    expect(normalizeAyahSearchText('\u200FGOD\u200E')).toBe('god');
  });

  it('folds common Arabic letter variants', () => {
    expect(normalizeAyahSearchText('أإآٱٲٳ')).toBe('اااااا');
    expect(normalizeAyahSearchText('مُوسَى')).toBe('موسي');
    expect(normalizeAyahSearchText('رَحْمَة')).toBe('رحمه');
    expect(normalizeAyahSearchText('مُؤْمِن')).toBe('مومن');
    expect(normalizeAyahSearchText('بِئْسَ')).toBe('بيس');
  });

  it('keeps punctuation literal', () => {
    expect(normalizeAyahSearchText('Allah[1]!')).toBe('allah[1]!');
  });
});

describe('tokenizeAyahQuery', () => {
  it('splits on whitespace and normalizes each token', () => {
    expect(tokenizeAyahQuery('  God\tMerciful\n')).toEqual(['god', 'merciful']);
    expect(tokenizeAyahQuery('إِيَّاكَ   نَعْبُدُ')).toEqual(['اياك', 'نعبد']);
  });

  it('drops whitespace, punctuation-only, diacritics-only and bidi-only tokens', () => {
    expect(tokenizeAyahQuery('   ')).toEqual([]);
    expect(tokenizeAyahQuery('...!?;,\u200F')).toEqual([]);
    expect(tokenizeAyahQuery('\u064E\u0650\u0670\u0640')).toEqual([]);
    expect(tokenizeAyahQuery('\u200F\u200E\u061C')).toEqual([]);
  });

  it('keeps punctuation attached to letters as literal token text', () => {
    expect(tokenizeAyahQuery('Allah[1] God.*')).toEqual(['allah[1]', 'god.*']);
  });
});

describe('buildAyahExcerpt', () => {
  it('returns the full short text with the matched token highlighted', () => {
    const segments = buildAyahExcerpt('In the name of Allah', tokenizeAyahQuery('name'));
    expect(excerptText(segments)).toBe('In the name of Allah');
    expect(highlighted(segments)).toEqual(['name']);
    expect(segments).toEqual([
      { text: 'In the ', highlighted: false },
      { text: 'name', highlighted: true },
      { text: ' of Allah', highlighted: false },
    ]);
  });

  it('highlights every token occurrence case-insensitively', () => {
    const segments = buildAyahExcerpt(
      'The Most Merciful, most kind',
      tokenizeAyahQuery('MOST merciful'),
    );
    expect(highlighted(segments)).toEqual(['Most', 'Merciful', 'most']);
    expect(excerptText(segments)).toBe('The Most Merciful, most kind');
  });

  it('truncates long text to ~160 code points around the first match', () => {
    const long = `${'a '.repeat(150)}needle ${'b '.repeat(150)}`;
    const segments = buildAyahExcerpt(long, tokenizeAyahQuery('needle'));
    const text = excerptText(segments);
    expect(AYAH_EXCERPT_MAX_CODE_POINTS).toBe(160);
    expect(highlighted(segments)).toEqual(['needle']);
    expect(text.startsWith('…')).toBe(true);
    expect(text.endsWith('…')).toBe(true);
    const body = text.replace(/^…/, '').replace(/…$/, '');
    expect(Array.from(body).length).toBeLessThanOrEqual(AYAH_EXCERPT_MAX_CODE_POINTS);
    const matchIndex = Array.from(body).indexOf('n');
    expect(matchIndex).toBeGreaterThan(0);
    expect(Array.from(body).length - matchIndex).toBeGreaterThan(6);
  });

  it('does not add ellipses when the text is within the limit', () => {
    const exact = 'x'.repeat(AYAH_EXCERPT_MAX_CODE_POINTS);
    const segments = buildAyahExcerpt(exact, []);
    expect(excerptText(segments)).toBe(exact);
    expect(excerptText(segments).includes('…')).toBe(false);
  });

  it('never splits surrogate pairs when slicing', () => {
    const text = `${'😀'.repeat(200)}needle${'😀'.repeat(200)}`;
    const segments = buildAyahExcerpt(text, tokenizeAyahQuery('needle'));
    const output = excerptText(segments);
    expect(hasLoneSurrogate(output)).toBe(false);
    expect(highlighted(segments)).toEqual(['needle']);
    expect(output.startsWith('…')).toBe(true);
    expect(output.endsWith('…')).toBe(true);
    const body = output.replace(/^…/, '').replace(/…$/, '');
    expect(Array.from(body).length).toBeLessThanOrEqual(AYAH_EXCERPT_MAX_CODE_POINTS);
  });

  it('maps Arabic normalization back to the original vocalized text', () => {
    const text = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ';
    const segments = buildAyahExcerpt(text, tokenizeAyahQuery('بسم'));
    expect(excerptText(segments)).toBe(text);
    expect(highlighted(segments)).toEqual(['بِسْمِ']);

    const diacritized = buildAyahExcerpt(text, tokenizeAyahQuery('بِسْمِ'));
    expect(highlighted(diacritized)).toEqual(['بِسْمِ']);
  });

  it('highlights alef variants and folded letter variants in Uthmani text', () => {
    const text = 'ٱلْحَمْدُ لِلَّهِ';
    const segments = buildAyahExcerpt(text, tokenizeAyahQuery('الحمد'));
    expect(excerptText(segments)).toBe(text);
    expect(highlighted(segments)).toEqual(['ٱلْحَمْدُ']);
  });

  it('treats punctuation in tokens literally', () => {
    const literal = buildAyahExcerpt('Praise Allah[1] be', tokenizeAyahQuery('Allah[1]'));
    expect(highlighted(literal)).toEqual(['Allah[1]']);

    const nonMatching = buildAyahExcerpt('God is great', tokenizeAyahQuery('God.*'));
    expect(highlighted(nonMatching)).toEqual([]);
    expect(excerptText(nonMatching)).toBe('God is great');

    const punctuationOnly = buildAyahExcerpt('God is great', tokenizeAyahQuery('.*+?[]()'));
    expect(highlighted(punctuationOnly)).toEqual([]);
  });

  it('keeps HTML-like text as literal text segments', () => {
    const text = '<img src=x onerror=alert(1)> Allah';
    const segments = buildAyahExcerpt(text, tokenizeAyahQuery('allah'));
    expect(excerptText(segments)).toBe(text);
    expect(highlighted(segments)).toEqual(['Allah']);
    expect(segments.some((segment) => segment.text.includes('<img src=x onerror=alert(1)>'))).toBe(
      true,
    );
  });

  it('handles empty text and empty tokens without throwing', () => {
    expect(buildAyahExcerpt('', ['allah'])).toEqual([]);
    expect(buildAyahExcerpt('abc', [])).toEqual([{ text: 'abc', highlighted: false }]);
    const truncated = buildAyahExcerpt('x'.repeat(300), []);
    const text = excerptText(truncated);
    expect(text.startsWith('…')).toBe(false);
    expect(text.endsWith('…')).toBe(true);
    expect(Array.from(text.replace(/…$/, '')).length).toBe(AYAH_EXCERPT_MAX_CODE_POINTS);
  });
});

describe('searchAyahs wrapper', () => {
  beforeEach(() => {
    vi.mocked(invoke).mockReset();
  });

  it('sends limit null by default and the explicit limit when given', async () => {
    const response: AyahSearchResponse = { matches: [], total_matches: 0 };
    vi.mocked(invoke).mockResolvedValue(response);
    await expect(searchAyahs('mercy')).resolves.toEqual(response);
    expect(invoke).toHaveBeenLastCalledWith('search_ayahs', { query: 'mercy', limit: null });
    await searchAyahs('mercy', 50);
    expect(invoke).toHaveBeenLastCalledWith('search_ayahs', { query: 'mercy', limit: 50 });
  });
});
