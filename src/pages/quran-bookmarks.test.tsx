// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import type { QuranBookmark, QuranLibrarySnapshot, QuranSurahNote } from '@/lib/quran-notes';

vi.mock('@/lib/quran', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/quran')>();
  return {
    ...actual,
    listSurahs: vi.fn(),
  };
});

vi.mock('@/lib/quran-notes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/quran-notes')>();
  return {
    ...actual,
    getQuranLibrarySnapshot: vi.fn(),
    removeQuranBookmark: vi.fn(),
    setQuranBookmarkNote: vi.fn(),
    setQuranSurahNote: vi.fn(),
  };
});

import { listSurahs, type Surah } from '@/lib/quran';
import {
  getQuranLibrarySnapshot,
  removeQuranBookmark,
  setQuranBookmarkNote,
  setQuranSurahNote,
} from '@/lib/quran-notes';
import { QuranBookmarks } from './quran-bookmarks';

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

function bookmark(
  surahId: number,
  ayah: number,
  note: string | null = null,
  updatedAt = '2026-01-02T10:00:00Z',
): QuranBookmark {
  return {
    surah_id: surahId,
    ayah_number: ayah,
    note,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: updatedAt,
  };
}

function surahNote(surahId: number, note: string): QuranSurahNote {
  return { surah_id: surahId, note, updated_at: '2026-01-02T00:00:00Z' };
}

function snapshot(
  bookmarks: QuranBookmark[],
  surah_notes: QuranSurahNote[] = [],
): QuranLibrarySnapshot {
  return { bookmarks, surah_notes };
}

function renderBookmarks() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/quran/bookmarks']}>
        <QuranBookmarks />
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
  vi.mocked(getQuranLibrarySnapshot).mockResolvedValue(
    snapshot([bookmark(2, 2, '  Reflect on kinship  '), bookmark(1, 7), bookmark(2, 1)]),
  );
  vi.mocked(removeQuranBookmark).mockResolvedValue(true);
  vi.mocked(setQuranBookmarkNote).mockImplementation(async (surahId, ayah, note) =>
    bookmark(surahId, ayah, note),
  );
  vi.mocked(setQuranSurahNote).mockImplementation(async (surahId, note) =>
    note ? surahNote(surahId, note) : null,
  );
});

describe('QuranBookmarks grouping', () => {
  it('groups in Mushaf order and ayah order with names, notes, and jump links', async () => {
    renderBookmarks();

    const headings = await screen.findAllByRole('heading', { level: 3 });
    expect(headings.map((heading) => heading.textContent)).toEqual([
      '1. Al-Fatihah — The Opening',
      '2. Al-Baqarah — The Cow',
    ]);

    const firstGroup = screen.getByRole('list', { name: '1. Al-Fatihah — The Opening' });
    const secondGroup = screen.getByRole('list', { name: '2. Al-Baqarah — The Cow' });
    expect(firstGroup).toHaveTextContent('Ayah 7');
    expect(secondGroup).toHaveTextContent('Ayah 1');
    expect(secondGroup).toHaveTextContent('Ayah 2');
    expect(secondGroup).toHaveTextContent('Reflect on kinship');
    expect(screen.getByRole('link', { name: 'Jump to Al-Baqarah ayah 2' })).toHaveAttribute(
      'href',
      '/quran/2?ayah=2',
    );
    expect(screen.getByRole('link', { name: 'Jump to Al-Fatihah ayah 7' })).toHaveAttribute(
      'href',
      '/quran/1?ayah=7',
    );
    expect(screen.getByTestId('bookmark-2:2').querySelector('time')).toHaveAttribute(
      'datetime',
      '2026-01-02T10:00:00Z',
    );
  });

  it('exposes keyboard-operable controls named with surah and ayah', async () => {
    renderBookmarks();

    expect(
      await screen.findByRole('button', { name: 'Edit note for Al-Baqarah ayah 2' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Delete bookmark for Al-Baqarah ayah 2' }),
    ).toBeInTheDocument();
  });

  it('loads the whole library in one snapshot request', async () => {
    renderBookmarks();

    await screen.findByTestId('bookmark-2:2');
    expect(getQuranLibrarySnapshot).toHaveBeenCalledTimes(1);
  });

  it('shows note-only surahs without an empty bookmark list', async () => {
    vi.mocked(getQuranLibrarySnapshot).mockResolvedValue(
      snapshot([bookmark(2, 1)], [surahNote(1, 'Only a study note')]),
    );

    renderBookmarks();

    expect(await screen.findByText('Only a study note')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: '1. Al-Fatihah — The Opening' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('No bookmarks yet')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('list', { name: '1. Al-Fatihah — The Opening' }),
    ).not.toBeInTheDocument();
  });
});

describe('QuranBookmarks deletion', () => {
  it('removes a bookmark and refetches the library', async () => {
    renderBookmarks();

    await screen.findByTestId('bookmark-2:2');
    vi.mocked(getQuranLibrarySnapshot).mockResolvedValue(
      snapshot([bookmark(1, 7), bookmark(2, 1)]),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete bookmark for Al-Baqarah ayah 2' }));

    await waitFor(() => expect(removeQuranBookmark).toHaveBeenCalledWith(2, 2));
    await waitFor(() => expect(screen.queryByTestId('bookmark-2:2')).not.toBeInTheDocument());
    expect(getQuranLibrarySnapshot).toHaveBeenCalledTimes(2);
  });

  it('keeps the surah note visible after deleting the last bookmark', async () => {
    vi.mocked(getQuranLibrarySnapshot).mockResolvedValue(
      snapshot([bookmark(1, 7)], [surahNote(1, 'Themes of mercy')]),
    );

    renderBookmarks();
    await screen.findByTestId('bookmark-1:7');
    vi.mocked(getQuranLibrarySnapshot).mockResolvedValue(
      snapshot([], [surahNote(1, 'Themes of mercy')]),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete bookmark for Al-Fatihah ayah 7' }));

    await waitFor(() => expect(screen.queryByTestId('bookmark-1:7')).not.toBeInTheDocument());
    expect(
      screen.getByRole('heading', { name: '1. Al-Fatihah — The Opening' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Themes of mercy')).toBeInTheDocument();
    expect(screen.queryByText('No bookmarks yet')).not.toBeInTheDocument();
  });

  it('surfaces a delete failure', async () => {
    vi.mocked(removeQuranBookmark).mockRejectedValue(new Error('offline'));

    renderBookmarks();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Delete bookmark for Al-Fatihah ayah 7' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Couldn’t delete the bookmark: Error: offline',
    );
    expect(screen.getByTestId('bookmark-1:7')).toBeInTheDocument();
  });
});

describe('QuranBookmarks bookmark notes', () => {
  it('saves an edited note for an existing bookmark', async () => {
    renderBookmarks();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit note for Al-Baqarah ayah 2' }));
    const textarea = screen.getByRole('textbox', { name: 'Note for ayah 2' });
    expect(textarea).toHaveValue('  Reflect on kinship  ');
    fireEvent.change(textarea, { target: { value: '  Updated insight  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));

    await waitFor(() => expect(setQuranBookmarkNote).toHaveBeenCalledWith(2, 2, 'Updated insight'));
  });

  it('clears a note without removing the bookmark', async () => {
    renderBookmarks();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit note for Al-Baqarah ayah 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear note' }));

    await waitFor(() => expect(setQuranBookmarkNote).toHaveBeenCalledWith(2, 2, ''));
    expect(removeQuranBookmark).not.toHaveBeenCalled();
  });
});

describe('QuranBookmarks surah notes', () => {
  beforeEach(() => {
    vi.mocked(getQuranLibrarySnapshot).mockResolvedValue(
      snapshot([bookmark(1, 7), bookmark(2, 1)], [surahNote(1, 'Themes of mercy')]),
    );
  });

  it('shows snapshot notes and edits them once at page level', async () => {
    renderBookmarks();

    expect(await screen.findByText('Themes of mercy')).toBeInTheDocument();
    expect(screen.getByText('No surah note yet.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit note for surah Al-Fatihah' }));
    const textarea = screen.getByRole('textbox', { name: 'Note for Al-Fatihah' });
    expect(textarea).toHaveValue('Themes of mercy');
    fireEvent.change(textarea, { target: { value: 'Mercy and guidance' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));

    await waitFor(() => expect(setQuranSurahNote).toHaveBeenCalledWith(1, 'Mercy and guidance'));
    await waitFor(() => expect(getQuranLibrarySnapshot).toHaveBeenCalledTimes(2));
  });

  it('adds a surah note to a group without one', async () => {
    renderBookmarks();

    fireEvent.click(await screen.findByRole('button', { name: 'Add note for surah Al-Baqarah' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Note for Al-Baqarah' }), {
      target: { value: '  The longest surah  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));

    await waitFor(() => expect(setQuranSurahNote).toHaveBeenCalledWith(2, 'The longest surah'));
  });

  it('clears an existing surah note', async () => {
    renderBookmarks();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit note for surah Al-Fatihah' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear note' }));

    await waitFor(() => expect(setQuranSurahNote).toHaveBeenCalledWith(1, ''));
  });
});

describe('QuranBookmarks page states', () => {
  it('shows a loading status', async () => {
    vi.mocked(getQuranLibrarySnapshot).mockImplementation(() => new Promise(() => undefined));

    renderBookmarks();

    expect(screen.getByRole('status')).toHaveTextContent('Loading bookmarks…');
  });

  it('shows a retryable error and refetches', async () => {
    vi.mocked(getQuranLibrarySnapshot).mockRejectedValueOnce(new Error('offline'));

    renderBookmarks();

    const alert = await screen.findByTestId('bookmarks-page-error');
    expect(alert).toHaveTextContent('Couldn’t load bookmarks: Error: offline');

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByTestId('bookmark-1:7')).toBeInTheDocument();
    expect(getQuranLibrarySnapshot).toHaveBeenCalledTimes(2);
  });

  it('shows an empty state with a link back to the Quran list', async () => {
    vi.mocked(getQuranLibrarySnapshot).mockResolvedValue(snapshot([]));

    renderBookmarks();

    expect(await screen.findByText('No bookmarks yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse the Quran' })).toHaveAttribute(
      'href',
      '/quran',
    );
  });
});
