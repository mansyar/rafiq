// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
    getQuranLibrarySnapshot: vi.fn(),
    setQuranSurahNote: vi.fn(),
  };
});

import { listSurahs, type Surah, searchSurahs } from '@/lib/quran';
import {
  getQuranLibrarySnapshot,
  getQuranReadingSummary,
  setQuranSurahNote,
} from '@/lib/quran-notes';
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
  vi.mocked(getQuranLibrarySnapshot).mockResolvedValue({
    bookmarks: [],
    surah_notes: [],
  });
  vi.mocked(setQuranSurahNote).mockResolvedValue(null);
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

  it('offers Continue from the first ayah', async () => {
    vi.mocked(getQuranReadingSummary).mockResolvedValue([summaryEntry(2, 1)]);

    renderList();

    const card = await screen.findByTestId('quran-list-continue');
    expect(card).toHaveTextContent('Ayah 1 of 286');
    expect(card).toHaveAttribute('href', '/quran/2?ayah=1');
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

describe('QuranList surah notes', () => {
  it('shows no indicator when the library has no notes', async () => {
    renderList();

    await screen.findByRole('link', { name: /1\. Al-Fatihah/ });
    expect(screen.queryByTestId('surah-note-indicator-1')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Add note for surah Al-Fatihah' }),
    ).toBeInTheDocument();
  });

  it('shows a note indicator and loads the whole library once', async () => {
    vi.mocked(getQuranLibrarySnapshot).mockResolvedValue({
      bookmarks: [],
      surah_notes: [{ surah_id: 1, note: 'Seven verses', updated_at: '2026-01-02T00:00:00Z' }],
    });

    renderList();

    const indicator = await screen.findByTestId('surah-note-indicator-1');
    expect(indicator).toHaveTextContent('Note');
    expect(screen.queryByTestId('surah-note-indicator-2')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Edit note for surah Al-Fatihah' }),
    ).toBeInTheDocument();
    expect(getQuranLibrarySnapshot).toHaveBeenCalledTimes(1);
  });

  it('edits an existing note from the list row', async () => {
    vi.mocked(getQuranLibrarySnapshot).mockResolvedValue({
      bookmarks: [],
      surah_notes: [{ surah_id: 1, note: 'Seven verses', updated_at: '2026-01-02T00:00:00Z' }],
    });

    renderList();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit note for surah Al-Fatihah' }));

    const textarea = screen.getByRole('textbox', { name: 'Note for Al-Fatihah' });
    expect(textarea).toHaveValue('Seven verses');
    fireEvent.change(textarea, { target: { value: '  The opening prayer  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));

    await waitFor(() => expect(setQuranSurahNote).toHaveBeenCalledWith(1, 'The opening prayer'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('adds a note from the list row', async () => {
    renderList();

    fireEvent.click(await screen.findByRole('button', { name: 'Add note for surah Al-Baqarah' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Note for Al-Baqarah' }), {
      target: { value: 'The longest surah' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));

    await waitFor(() => expect(setQuranSurahNote).toHaveBeenCalledWith(2, 'The longest surah'));
  });

  it('clears an existing note from the list row', async () => {
    vi.mocked(getQuranLibrarySnapshot).mockResolvedValue({
      bookmarks: [],
      surah_notes: [{ surah_id: 2, note: 'The longest surah', updated_at: '2026-01-02T00:00:00Z' }],
    });

    renderList();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit note for surah Al-Baqarah' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear note' }));

    await waitFor(() => expect(setQuranSurahNote).toHaveBeenCalledWith(2, ''));
  });

  it('cannot open the note editor when the library snapshot fails', async () => {
    vi.mocked(getQuranLibrarySnapshot).mockRejectedValue(new Error('offline'));

    renderList();

    const button = await screen.findByRole('button', { name: 'Add note for surah Al-Fatihah' });
    await waitFor(() => expect(button).toBeDisabled());
    fireEvent.click(button);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Note for Al-Fatihah' })).not.toBeInTheDocument();
  });

  it('keeps note actions disabled until the library snapshot succeeds', async () => {
    vi.mocked(getQuranLibrarySnapshot).mockReturnValue(new Promise<never>(() => undefined));

    renderList();

    const button = await screen.findByRole('button', { name: 'Add note for surah Al-Fatihah' });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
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
