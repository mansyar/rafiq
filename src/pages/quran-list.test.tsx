// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import type { QuranReadingSummaryEntry } from '@/lib/quran-notes';

vi.mock('@/lib/quran', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/quran')>();
  return {
    ...actual,
    listSurahs: vi.fn(),
    searchSurahs: vi.fn(),
  };
});

vi.mock('@/lib/quran-notes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/quran-notes')>();
  return {
    ...actual,
    getQuranReadingSummary: vi.fn(),
  };
});

import { listSurahs, type Surah, searchSurahs } from '@/lib/quran';
import { getQuranReadingSummary } from '@/lib/quran-notes';
import { QuranList } from './quran-list';

const alFatihah: Surah = {
  id: 1,
  name_ar: 'الفاتحة',
  name_transliteration: 'Al-Fatihah',
  name_en: 'The Opening',
  name_id: 'Pembukaan',
  ayah_count: 7,
  revelation_type: 'Meccan',
  ayahs: [],
};

const alBaqarah: Surah = {
  id: 2,
  name_ar: 'البقرة',
  name_transliteration: 'Al-Baqarah',
  name_en: 'The Cow',
  name_id: 'Sapi',
  ayah_count: 286,
  revelation_type: 'Medinan',
  ayahs: [],
};

const summaryEntry = (
  surah: number,
  ayah: number,
  updatedAt = '2026-01-02T00:00:00Z',
): QuranReadingSummaryEntry => ({
  surah_id: surah,
  last_ayah: ayah,
  updated_at: updatedAt,
});

function renderList() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <QuranList />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeAll(async () => {
  await initI18n('en');
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(listSurahs).mockResolvedValue([alFatihah, alBaqarah]);
  vi.mocked(searchSurahs).mockResolvedValue([]);
  vi.mocked(getQuranReadingSummary).mockResolvedValue([]);
});

describe('QuranList continue card', () => {
  it('shows the most recently read surah with progress and a deep link', async () => {
    vi.mocked(getQuranReadingSummary).mockResolvedValue([summaryEntry(2, 5)]);

    renderList();

    const card = await screen.findByTestId('quran-list-continue');
    expect(card).toHaveTextContent('Continue reading');
    expect(card).toHaveTextContent('2. Al-Baqarah — The Cow');
    expect(card).toHaveTextContent('Ayah 5 of 286');
    expect(card).toHaveAttribute('href', '/quran/2?ayah=5');
    expect(screen.getByRole('progressbar', { name: 'Al-Baqarah: ayah 5 of 286' })).toHaveAttribute(
      'aria-valuenow',
      '5',
    );
    expect(screen.getByRole('link', { name: 'Continue reading Al-Baqarah at ayah 5' })).toBe(card);
  });

  it('omits the card for an empty summary', async () => {
    renderList();

    await screen.findByText('1. Al-Fatihah — The Opening');
    expect(screen.queryByTestId('quran-list-continue')).not.toBeInTheDocument();
  });

  it('omits the card when the last read ayah is the first ayah', async () => {
    vi.mocked(getQuranReadingSummary).mockResolvedValue([summaryEntry(2, 1)]);

    renderList();

    await screen.findByText('1. Al-Fatihah — The Opening');
    expect(screen.queryByTestId('quran-list-continue')).not.toBeInTheDocument();
  });

  it('keeps the normal list working when the summary fails', async () => {
    vi.mocked(getQuranReadingSummary).mockRejectedValue(new Error('offline'));

    renderList();

    expect(await screen.findByText('1. Al-Fatihah — The Opening')).toBeInTheDocument();
    expect(await screen.findByText('2. Al-Baqarah — The Cow')).toBeInTheDocument();
    expect(screen.queryByTestId('quran-list-continue')).not.toBeInTheDocument();
  });

  it('omits the card when the most recent surah is not in the list data', async () => {
    vi.mocked(getQuranReadingSummary).mockResolvedValue([summaryEntry(36, 10)]);

    renderList();

    await screen.findByText('1. Al-Fatihah — The Opening');
    expect(screen.queryByTestId('quran-list-continue')).not.toBeInTheDocument();
  });
});

describe('QuranList header', () => {
  it('links to the bookmarks view', async () => {
    renderList();

    expect(await screen.findByRole('link', { name: 'Bookmarks' })).toHaveAttribute(
      'href',
      '/quran/bookmarks',
    );
  });
});
