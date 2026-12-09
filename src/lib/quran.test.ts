import { invoke } from '@tauri-apps/api/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_QURAN_TRANSLATION,
  displayTranslation,
  formatAyahNumber,
  getQuranTranslation,
  getSurah,
  isQuranTranslation,
  listSurahs,
  QURAN_TRANSLATIONS,
  searchSurahs,
  setQuranTranslation,
  shouldShowBismillah,
  translationKey,
} from './quran';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));

const invokeMock = vi.mocked(invoke);

describe('quran helpers', () => {
  it('recognizes valid translations', () => {
    expect(isQuranTranslation('sahih')).toBe(true);
    expect(isQuranTranslation('clear')).toBe(true);
    expect(isQuranTranslation('kemenag')).toBe(true);
  });

  it('rejects invalid translations', () => {
    expect(isQuranTranslation('invalid')).toBe(false);
    expect(isQuranTranslation('')).toBe(false);
    expect(isQuranTranslation(null)).toBe(false);
    expect(isQuranTranslation('SAHIH')).toBe(false);
  });

  it('exposes 3 translations with sahih default', () => {
    expect(QURAN_TRANSLATIONS).toHaveLength(3);
    expect(DEFAULT_QURAN_TRANSLATION).toBe('sahih');
  });

  it('maps translation to i18n key', () => {
    expect(translationKey('sahih')).toBe('quran.translations.sahih');
    expect(translationKey('clear')).toBe('quran.translations.clear');
  });

  it('shows bismillah except for Al-Fatiha (1) and At-Tawbah (9)', () => {
    expect(shouldShowBismillah(1)).toBe(false);
    expect(shouldShowBismillah(2)).toBe(true);
    expect(shouldShowBismillah(9)).toBe(false);
    expect(shouldShowBismillah(114)).toBe(true);
  });

  it('displayTranslation preserves text verbatim (footnote markers included)', () => {
    expect(displayTranslation('In His name [1]')).toBe('In His name [1]');
    expect(displayTranslation('')).toBe('');
  });

  it('formatAyahNumber stringifies the number', () => {
    expect(formatAyahNumber(1)).toBe('1');
    expect(formatAyahNumber(286)).toBe('286');
  });
});

describe('quran Tauri invoke wrappers', () => {
  beforeEach(() => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue(undefined);
  });

  it('listSurahs / getSurah pass results through', async () => {
    invokeMock.mockResolvedValue([{ id: 1, name_transliteration: 'Al-Fatihah' }]);
    await expect(listSurahs()).resolves.toEqual([{ id: 1, name_transliteration: 'Al-Fatihah' }]);
    expect(invokeMock).toHaveBeenLastCalledWith('list_surahs');

    invokeMock.mockResolvedValue({ id: 2, ayah_count: 286 });
    await expect(getSurah(2)).resolves.toEqual({ id: 2, ayah_count: 286 });
    expect(invokeMock).toHaveBeenLastCalledWith('get_surah', { id: 2 });
  });

  it('searchSurahs sends limit null by default and the explicit limit when given', async () => {
    invokeMock.mockResolvedValue([]);
    await searchSurahs('fati');
    expect(invokeMock).toHaveBeenLastCalledWith('search_surahs', { query: 'fati', limit: null });
    await searchSurahs('fati', 4);
    expect(invokeMock).toHaveBeenLastCalledWith('search_surahs', { query: 'fati', limit: 4 });
  });

  it('getQuranTranslation / setQuranTranslation round-trip', async () => {
    invokeMock.mockResolvedValue('clear');
    await expect(getQuranTranslation()).resolves.toBe('clear');
    expect(invokeMock).toHaveBeenLastCalledWith('get_quran_translation');

    await setQuranTranslation('kemenag');
    expect(invokeMock).toHaveBeenLastCalledWith('set_quran_translation', {
      translation: 'kemenag',
    });
  });
});
