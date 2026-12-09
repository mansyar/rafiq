// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { invoke } from '@tauri-apps/api/core';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DAILY_CONTENT_QUERY_KEY,
  type DailyAyah,
  type DailyContent,
  type DailyHadith,
  formatAyahReference,
  getDailyContent,
  getHadithTranslation,
  useDailyContent,
} from './daily';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));

const invokeMock = vi.mocked(invoke);

const ayah: DailyAyah = {
  id: '76:24',
  surah_id: 76,
  ayah_number: 24,
  arabic: 'فَاصْبِرْ لِحُكْمِ رَبِّكَ',
  translation: 'So be patient for the decision of your Lord.',
  surah_name_en: 'Al-Insan',
  surah_name_ar: 'الإنسان',
};

const hadith: DailyHadith = {
  id: '1',
  arabic: 'إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ',
  en: 'Actions are judged by intentions.',
  id_translation: 'Sesungguhnya amalan itu tergantung niatnya.',
  source: 'Nawawi 40 · Hadith 1 (Bukhari & Muslim)',
};

describe('daily helpers', () => {
  it('formats ayah reference as SurahName surah:ayah', () => {
    expect(formatAyahReference(ayah)).toBe('Al-Insan 76:24');
  });

  it('picks English hadith translation for en locale', () => {
    expect(getHadithTranslation(hadith, 'en')).toBe(hadith.en);
    expect(getHadithTranslation(hadith, 'en-US')).toBe(hadith.en);
  });

  it('picks Indonesian translation for id locale variants', () => {
    expect(getHadithTranslation(hadith, 'id')).toBe(hadith.id_translation);
    expect(getHadithTranslation(hadith, 'id-ID')).toBe(hadith.id_translation);
    expect(getHadithTranslation(hadith, 'id-x')).toBe(hadith.id_translation);
  });

  it('exposes DAILY_CONTENT_QUERY_KEY', () => {
    expect(DAILY_CONTENT_QUERY_KEY).toEqual(['daily-content']);
  });
});

const dailyContent: DailyContent = { date: '2026-12-09', ayah, hadith };

function makeWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
}

describe('daily content query', () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it('getDailyContent invokes get_daily_content and passes the result through', async () => {
    invokeMock.mockResolvedValue(dailyContent);
    await expect(getDailyContent()).resolves.toBe(dailyContent);
    expect(invokeMock).toHaveBeenCalledWith('get_daily_content');
  });

  it('useDailyContent waits for the translation setting, then fetches daily content', async () => {
    invokeMock.mockImplementation(async (command: string) =>
      command === 'get_quran_translation' ? 'clear' : dailyContent,
    );

    const { result } = renderHook(() => useDailyContent(), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBe(dailyContent);
    expect(invokeMock).toHaveBeenCalledWith('get_quran_translation');
    expect(invokeMock).toHaveBeenCalledWith('get_daily_content');
  });

  it('useDailyContent still fetches daily content when the translation lookup fails', async () => {
    invokeMock.mockImplementation(async (command: string) => {
      if (command === 'get_quran_translation') throw new Error('no backend');
      return dailyContent;
    });

    const { result } = renderHook(() => useDailyContent(), { wrapper: makeWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBe(dailyContent);
  });
});
