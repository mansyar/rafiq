// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n, initI18n } from '@/i18n';
import type { QuranReadingSummaryEntry } from '@/lib/quran-notes';

vi.mock('@/lib/quran', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/quran')>();
  return {
    ...actual,
    listSurahs: vi.fn(),
    searchSurahs: vi.fn(),
    searchAyahs: vi.fn(),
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

import {
  type AyahSearchMatch,
  type AyahSearchResponse,
  listSurahs,
  type Surah,
  searchAyahs,
  searchSurahs,
} from '@/lib/quran';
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

function ayahMatch(overrides: Partial<AyahSearchMatch> = {}): AyahSearchMatch {
  return {
    surah_id: 2,
    ayah_number: 255,
    surah_name_ar: 'البقرة',
    surah_name_en: 'The Cow',
    surah_name_id: 'Sapi',
    surah_name_transliteration: 'Al-Baqarah',
    matched_fields: [
      { field: 'arabic', text: 'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ' },
      { field: 'sahih', text: 'Allah — there is no deity except Him' },
    ],
    ...overrides,
  };
}

async function flushDebounce(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 350));
  });
}

function typeQuery(value: string, name = 'Search Quran'): void {
  fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
}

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

beforeEach(async () => {
  vi.clearAllMocks();
  await i18n.changeLanguage('en');
  vi.mocked(listSurahs).mockResolvedValue([alFatihah, alBaqarah]);
  vi.mocked(searchSurahs).mockResolvedValue([]);
  vi.mocked(searchAyahs).mockResolvedValue({ matches: [], total_matches: 0 });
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

describe('QuranList unified search', () => {
  it('keeps the surah list and issues no ayah search below the 2-character threshold', async () => {
    renderList();
    expect(await screen.findByText('1. Al-Fatihah — The Opening')).toBeInTheDocument();
    expect(searchAyahs).not.toHaveBeenCalled();
    expect(searchSurahs).not.toHaveBeenCalled();

    typeQuery('a');
    await flushDebounce();
    expect(searchAyahs).not.toHaveBeenCalled();
    expect(searchSurahs).not.toHaveBeenCalled();
    expect(screen.getByText('1. Al-Fatihah — The Opening')).toBeInTheDocument();

    typeQuery('   ');
    await flushDebounce();
    expect(searchAyahs).not.toHaveBeenCalled();
    expect(screen.getByText('1. Al-Fatihah — The Opening')).toBeInTheDocument();
  });

  it('keeps the normal surah list for a single astral character and searches two astral characters', async () => {
    vi.mocked(searchSurahs).mockResolvedValue([alBaqarah]);
    vi.mocked(searchAyahs).mockResolvedValue({ matches: [ayahMatch()], total_matches: 1 });
    renderList();
    expect(await screen.findByText('1. Al-Fatihah — The Opening')).toBeInTheDocument();

    typeQuery('😀');
    await flushDebounce();
    expect(searchSurahs).not.toHaveBeenCalled();
    expect(searchAyahs).not.toHaveBeenCalled();
    expect(screen.getByText('1. Al-Fatihah — The Opening')).toBeInTheDocument();

    typeQuery('😀😀');
    await flushDebounce();
    expect(searchSurahs).toHaveBeenCalledTimes(1);
    expect(searchSurahs).toHaveBeenCalledWith('😀😀', 20);
    expect(searchAyahs).toHaveBeenCalledTimes(1);
    expect(searchAyahs).toHaveBeenCalledWith('😀😀', 50);
  });

  it('debounces rapid typing to the final trimmed query only', async () => {
    vi.mocked(searchSurahs).mockResolvedValue([alBaqarah]);
    vi.mocked(searchAyahs).mockResolvedValue({ matches: [ayahMatch()], total_matches: 1 });
    renderList();
    await screen.findByText('1. Al-Fatihah — The Opening');

    typeQuery('a');
    typeQuery('al');
    typeQuery('  Allah  ');
    expect(searchAyahs).not.toHaveBeenCalled();
    await flushDebounce();

    expect(searchSurahs).toHaveBeenCalledTimes(1);
    expect(searchSurahs).toHaveBeenCalledWith('Allah', 20);
    expect(searchAyahs).toHaveBeenCalledTimes(1);
    expect(searchAyahs).toHaveBeenCalledWith('Allah', 50);
    expect(await screen.findByRole('heading', { name: 'Ayahs' })).toBeInTheDocument();
  });

  it('restores the surah list when the query is cleared', async () => {
    vi.mocked(searchSurahs).mockResolvedValue([alBaqarah]);
    vi.mocked(searchAyahs).mockResolvedValue({ matches: [ayahMatch()], total_matches: 1 });
    renderList();
    await screen.findByText('1. Al-Fatihah — The Opening');

    typeQuery('Allah');
    await flushDebounce();
    expect(await screen.findByRole('heading', { name: 'Surahs' })).toBeInTheDocument();
    expect(screen.queryByText('1. Al-Fatihah — The Opening')).not.toBeInTheDocument();

    typeQuery('');
    await flushDebounce();
    expect(await screen.findByText('1. Al-Fatihah — The Opening')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Surahs' })).not.toBeInTheDocument();
    expect(searchAyahs).toHaveBeenCalledTimes(1);
  });

  it('announces surah and ayah result counts in live regions once results resolve', async () => {
    vi.mocked(searchSurahs).mockResolvedValue([alBaqarah]);
    vi.mocked(searchAyahs).mockResolvedValue({ matches: [ayahMatch()], total_matches: 1 });
    renderList();
    await screen.findByText('1. Al-Fatihah — The Opening');

    typeQuery('Allah');
    await flushDebounce();

    const surahCount = await screen.findByText('1 surah');
    expect(surahCount).toHaveAttribute('role', 'status');
    expect(surahCount).toHaveAttribute('aria-live', 'polite');
    const ayahCount = await screen.findByText('1 ayah');
    expect(ayahCount).toHaveAttribute('role', 'status');
    expect(ayahCount).toHaveAttribute('aria-live', 'polite');
  });

  it('renders labeled sections with ayah details, highlights, RTL attributes and deep links', async () => {
    vi.mocked(searchSurahs).mockResolvedValue([alBaqarah]);
    vi.mocked(searchAyahs).mockResolvedValue({ matches: [ayahMatch()], total_matches: 1 });
    renderList();
    await screen.findByText('1. Al-Fatihah — The Opening');

    typeQuery('Allah');
    await flushDebounce();

    expect(await screen.findByRole('heading', { name: 'Surahs' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Ayahs' })).toBeInTheDocument();
    expect(screen.getByText('1 surah')).toBeInTheDocument();
    expect(screen.getByText('1 ayah')).toBeInTheDocument();

    const ayahList = screen.getByRole('list', { name: 'Ayahs' });
    const link = within(ayahList).getByRole('link', { name: /Al-Baqarah — The Cow/ });
    expect(link).toHaveAttribute('href', '/quran/2?ayah=255');
    expect(link).toHaveTextContent('2:255');

    expect(screen.getByText('Arabic')).toBeInTheDocument();
    expect(within(ayahList).getByText('Rowwad Translation Center')).toBeInTheDocument();

    const arabicText = within(ayahList).getByText('اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ');
    expect(arabicText).toHaveAttribute('lang', 'ar');
    expect(arabicText).toHaveAttribute('dir', 'rtl');
    expect(arabicText).toHaveClass('font-arabic');

    const marks = within(ayahList).getAllByText('Allah', { selector: 'mark' });
    expect(marks).toHaveLength(1);
    expect(marks[0].tagName).toBe('MARK');
  });

  it('renders HTML-like excerpt text as plain text without injection', async () => {
    const malicious = '<img src=x onerror=alert(1)> Allah';
    vi.mocked(searchAyahs).mockResolvedValue({
      matches: [ayahMatch({ matched_fields: [{ field: 'clear', text: malicious }] })],
      total_matches: 1,
    });
    const { container } = renderList();
    await screen.findByText('1. Al-Fatihah — The Opening');

    typeQuery('Allah');
    await flushDebounce();

    const mark = await screen.findByText('Allah', { selector: 'mark' });
    expect(mark.parentElement).toHaveTextContent(malicious);
    expect(container.querySelector('img')).toBeNull();
  });

  it('shows the refine note with the correct total when more than 50 ayahs match', async () => {
    const matches = Array.from({ length: 50 }, (_, index) => ayahMatch({ ayah_number: index + 1 }));
    vi.mocked(searchAyahs).mockResolvedValue({ matches, total_matches: 73 });
    renderList();
    await screen.findByText('1. Al-Fatihah — The Opening');

    typeQuery('mercy');
    await flushDebounce();

    expect(
      await screen.findByText('Showing first 50 of 73 — refine your search'),
    ).toBeInTheDocument();
    expect(screen.getByText('73 ayahs')).toBeInTheDocument();
  });

  it('omits the empty ayah section when only surahs match', async () => {
    vi.mocked(searchSurahs).mockResolvedValue([alBaqarah]);
    vi.mocked(searchAyahs).mockResolvedValue({ matches: [], total_matches: 0 });
    renderList();
    await screen.findByText('1. Al-Fatihah — The Opening');

    typeQuery('Baqarah');
    await flushDebounce();

    expect(await screen.findByRole('heading', { name: 'Surahs' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Ayahs' })).not.toBeInTheDocument();
    expect(screen.queryByText(/No results for/)).not.toBeInTheDocument();
  });

  it('omits the empty surah section when only ayahs match', async () => {
    vi.mocked(searchSurahs).mockResolvedValue([]);
    vi.mocked(searchAyahs).mockResolvedValue({ matches: [ayahMatch()], total_matches: 1 });
    renderList();
    await screen.findByText('1. Al-Fatihah — The Opening');

    typeQuery('Allah');
    await flushDebounce();

    expect(await screen.findByRole('heading', { name: 'Ayahs' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Surahs' })).not.toBeInTheDocument();
    expect(screen.queryByText(/No results for/)).not.toBeInTheDocument();
  });

  it('shows exactly one no-results message when neither section matches', async () => {
    renderList();
    await screen.findByText('1. Al-Fatihah — The Opening');

    typeQuery('zzzz');
    await flushDebounce();

    expect(await screen.findAllByText('No results for “zzzz”')).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: 'Surahs' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Ayahs' })).not.toBeInTheDocument();
  });

  it('keeps surah results visible when ayah search fails', async () => {
    vi.mocked(searchSurahs).mockResolvedValue([alBaqarah]);
    vi.mocked(searchAyahs).mockRejectedValue(new Error('core offline'));
    renderList();
    await screen.findByText('1. Al-Fatihah — The Opening');

    typeQuery('Allah');
    await flushDebounce();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Could not search ayahs: core offline');
    expect(screen.getByRole('heading', { name: 'Surahs' })).toBeInTheDocument();
    expect(screen.getByText('2. Al-Baqarah — The Cow')).toBeInTheDocument();
    expect(screen.queryByText(/No results for/)).not.toBeInTheDocument();
  });

  it('keeps ayah results visible when surah search fails', async () => {
    vi.mocked(searchSurahs).mockRejectedValue(new Error('surah search down'));
    vi.mocked(searchAyahs).mockResolvedValue({ matches: [ayahMatch()], total_matches: 1 });
    renderList();
    await screen.findByText('1. Al-Fatihah — The Opening');

    typeQuery('Allah');
    await flushDebounce();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Could not search surahs: surah search down');
    const ayahList = await screen.findByRole('list', { name: 'Ayahs' });
    expect(within(ayahList).getByRole('link', { name: /Al-Baqarah — The Cow/ })).toHaveAttribute(
      'href',
      '/quran/2?ayah=255',
    );
    expect(screen.queryByText(/No results for/)).not.toBeInTheDocument();
  });

  it('announces ayah loading in a live region without blocking surah results', async () => {
    let resolveAyahs: (value: AyahSearchResponse) => void = () => {};
    const pending = new Promise<AyahSearchResponse>((resolve) => {
      resolveAyahs = resolve;
    });
    vi.mocked(searchSurahs).mockResolvedValue([alBaqarah]);
    vi.mocked(searchAyahs).mockReturnValue(pending);
    renderList();
    await screen.findByText('1. Al-Fatihah — The Opening');

    typeQuery('Allah');
    await flushDebounce();

    const status = await screen.findByText('Searching ayahs…');
    expect(status).toHaveAttribute('role', 'status');
    expect(screen.getByText('2. Al-Baqarah — The Cow')).toBeInTheDocument();

    await act(async () => {
      resolveAyahs({ matches: [ayahMatch()], total_matches: 1 });
    });
    expect(await screen.findByRole('list', { name: 'Ayahs' })).toBeInTheDocument();
  });

  it('updates surah names, labels, and counts when switching to Indonesian', async () => {
    vi.mocked(searchSurahs).mockResolvedValue([alBaqarah]);
    vi.mocked(searchAyahs).mockResolvedValue({ matches: [ayahMatch()], total_matches: 1 });
    renderList();
    await screen.findByText('1. Al-Fatihah — The Opening');

    typeQuery('Allah');
    await flushDebounce();
    expect(await screen.findByRole('heading', { name: 'Surahs' })).toBeInTheDocument();
    expect(screen.getByText('Arabic')).toBeInTheDocument();
    expect(screen.getByText('1 ayah')).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage('id');
    });

    expect(await screen.findByRole('heading', { name: 'Surah' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ayat' })).toBeInTheDocument();
    expect(screen.getByText('Arab')).toBeInTheDocument();
    expect(screen.getByText('1 ayat')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: "Cari Al-Qur'an" })).toBeInTheDocument();
    const ayahList = screen.getByRole('list', { name: 'Ayat' });
    expect(within(ayahList).getByRole('link', { name: /Al-Baqarah — Sapi/ })).toHaveAttribute(
      'href',
      '/quran/2?ayah=255',
    );
    const surahList = screen.getByRole('list', { name: 'Surah' });
    expect(within(surahList).getByText('2. Al-Baqarah — Sapi')).toBeInTheDocument();
    const arabicText = within(ayahList).getByText('اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ');
    expect(arabicText).toHaveAttribute('lang', 'ar');
    expect(arabicText).toHaveAttribute('dir', 'rtl');
  });
});
