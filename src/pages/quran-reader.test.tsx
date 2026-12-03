// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import type { QuranBookmark, QuranSurahNote } from '@/lib/quran-notes';

const { playerState } = vi.hoisted(() => ({
  playerState: {
    current: null as { surahId: number; ayah: number } | null,
    status: 'idle' as string,
    play: vi.fn(),
    pendingAutoNav: null as number | null,
    consumeAutoNav: vi.fn(),
  },
}));

vi.mock('@/lib/player-store', () => ({
  useRecitationPlayer: (selector: (state: typeof playerState) => unknown) => selector(playerState),
}));

vi.mock('@/components/recitation-player', () => ({
  RecitationAudio: () => null,
  RecitationFooter: () => null,
  RecitationPlayButton: () => <button type="button">Play recitation</button>,
}));

vi.mock('@/lib/quran', () => ({
  displayTranslation: (text: string) => text,
  getQuranTranslation: vi.fn(),
  getSurah: vi.fn(),
  setQuranTranslation: vi.fn(),
  shouldShowBismillah: () => false,
}));

vi.mock('@/lib/quran-notes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/quran-notes')>();
  return {
    ...actual,
    getQuranBookmarksForSurah: vi.fn(),
    getQuranSurahNote: vi.fn(),
    getQuranProgress: vi.fn(),
    addQuranBookmark: vi.fn(),
    removeQuranBookmark: vi.fn(),
    setQuranBookmarkNote: vi.fn(),
    setQuranSurahNote: vi.fn(),
    reportQuranProgress: vi.fn(),
  };
});

import { getQuranTranslation, getSurah } from '@/lib/quran';
import {
  addQuranBookmark,
  getQuranBookmarksForSurah,
  getQuranProgress,
  getQuranSurahNote,
  removeQuranBookmark,
  reportQuranProgress,
  setQuranBookmarkNote,
  setQuranSurahNote,
} from '@/lib/quran-notes';
import { QuranReader } from './quran-reader';

const surah = {
  id: 1,
  name_ar: 'الفاتحة',
  name_transliteration: 'Al-Fatihah',
  name_en: 'The Opening',
  name_id: 'Pembukaan',
  ayah_count: 3,
  revelation_type: 'Meccan',
  ayahs: [
    {
      number: 1,
      arabic: 'بِسْمِ',
      sahih: 'In the name',
      clear: 'In the name',
      kemenag: 'Dengan nama',
    },
    { number: 2, arabic: 'الْحَمْدُ', sahih: 'Praise', clear: 'Praise', kemenag: 'Segala puji' },
    { number: 3, arabic: 'الرَّحْمَٰنِ', sahih: 'The Merciful', clear: 'The Merciful', kemenag: 'Maha' },
  ],
};

const bookmark = (ayah: number, note: string | null = null): QuranBookmark => ({
  surah_id: 1,
  ayah_number: ayah,
  note,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-02T00:00:00Z',
});

const surahNote = (note: string): QuranSurahNote => ({
  surah_id: 1,
  note,
  updated_at: '2026-01-02T00:00:00Z',
});

const scrollIntoView = vi.fn();

function renderReader(entry = '/quran/1') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/quran/:id" element={<QuranReader />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeAll(async () => {
  await initI18n('en');
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    callback(0);
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    writable: true,
    value: scrollIntoView,
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    top: 10,
    bottom: 100,
    left: 0,
    right: 0,
    width: 100,
    height: 90,
    x: 0,
    y: 10,
    toJSON: () => ({}),
  } as DOMRect);
});

afterAll(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

beforeEach(() => {
  vi.clearAllMocks();
  playerState.current = null;
  playerState.status = 'idle';
  playerState.play.mockReset();
  playerState.pendingAutoNav = null;
  playerState.consumeAutoNav.mockReset();
  scrollIntoView.mockReset();

  vi.mocked(getSurah).mockResolvedValue(surah);
  vi.mocked(getQuranTranslation).mockResolvedValue('sahih');
  vi.mocked(getQuranBookmarksForSurah).mockResolvedValue([]);
  vi.mocked(getQuranSurahNote).mockResolvedValue(null);
  vi.mocked(getQuranProgress).mockResolvedValue(null);
  vi.mocked(addQuranBookmark).mockResolvedValue(bookmark(1));
  vi.mocked(removeQuranBookmark).mockResolvedValue(true);
  vi.mocked(setQuranBookmarkNote).mockResolvedValue(bookmark(1, 'saved'));
  vi.mocked(setQuranSurahNote).mockResolvedValue(surahNote('saved'));
  vi.mocked(reportQuranProgress).mockResolvedValue({
    surah_id: 1,
    last_ayah: 1,
    updated_at: '2026-01-02T00:00:00Z',
  });
});

describe('QuranReader bookmarks and notes', () => {
  it('keeps the recitation button free of nested controls', async () => {
    renderReader();

    const play = await screen.findByRole('button', { name: /Ayah 1 — play from here/ });
    expect(play.querySelector('button')).toBeNull();

    const controls = screen.getByTestId('ayah-bookmark-controls-1');
    expect(play.contains(controls)).toBe(false);

    fireEvent.click(play);
    expect(playerState.play).toHaveBeenCalledWith(1, 1);
  });

  it('adds a bookmark for an unbookmarked ayah', async () => {
    renderReader();

    fireEvent.click(await screen.findByRole('button', { name: 'Bookmark ayah 2' }));
    await waitFor(() => expect(addQuranBookmark).toHaveBeenCalledWith(1, 2, null));
  });

  it('removes a bookmark and never calls add', async () => {
    vi.mocked(getQuranBookmarksForSurah).mockResolvedValue([bookmark(1)]);

    renderReader();

    fireEvent.click(await screen.findByRole('button', { name: 'Remove bookmark for ayah 1' }));
    await waitFor(() => expect(removeQuranBookmark).toHaveBeenCalledWith(1, 1));
    expect(addQuranBookmark).not.toHaveBeenCalled();
  });

  it('adding a note to an unbookmarked ayah creates the bookmark with the trimmed note', async () => {
    renderReader();

    fireEvent.click(await screen.findByRole('button', { name: 'Add note for ayah 2' }));
    const textarea = screen.getByRole('textbox', { name: 'Note for ayah 2' });
    expect(textarea).toHaveFocus();

    fireEvent.change(textarea, { target: { value: '  My reflection  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));

    await waitFor(() => expect(addQuranBookmark).toHaveBeenCalledWith(1, 2, 'My reflection'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('clearing a note keeps the bookmark by sending an empty note', async () => {
    vi.mocked(getQuranBookmarksForSurah).mockResolvedValue([bookmark(1, 'existing')]);
    vi.mocked(setQuranBookmarkNote).mockResolvedValue(bookmark(1, null));

    renderReader();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit note for ayah 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear note' }));

    await waitFor(() => expect(setQuranBookmarkNote).toHaveBeenCalledWith(1, 1, ''));
    expect(removeQuranBookmark).not.toHaveBeenCalled();
  });

  it('shows a visible surah-note indicator and saves edits', async () => {
    renderReader();

    fireEvent.click(await screen.findByRole('button', { name: 'Add surah note' }));
    const textarea = screen.getByRole('textbox', { name: 'Note for Al-Fatihah' });
    fireEvent.change(textarea, { target: { value: '  Themes of mercy  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));

    await waitFor(() => expect(setQuranSurahNote).toHaveBeenCalledWith(1, 'Themes of mercy'));
  });

  it('clears an existing surah note with an empty string', async () => {
    vi.mocked(getQuranSurahNote).mockResolvedValue(surahNote('Existing themes'));

    renderReader();

    expect(await screen.findByText('Surah note saved')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit surah note' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear note' }));

    await waitFor(() => expect(setQuranSurahNote).toHaveBeenCalledWith(1, ''));
  });
});

describe('QuranReader reading progress', () => {
  it('offers Continue without auto-scrolling, then jumps once on activation', async () => {
    vi.mocked(getQuranProgress).mockResolvedValue({
      surah_id: 1,
      last_ayah: 3,
      updated_at: '2026-01-02T00:00:00Z',
    });

    renderReader();

    const continueButton = await screen.findByRole('button', { name: 'Continue at ayah 3' });
    expect(scrollIntoView).not.toHaveBeenCalled();

    fireEvent.click(continueButton);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
    expect(screen.queryByRole('button', { name: 'Continue at ayah 3' })).not.toBeInTheDocument();
  });

  it('offers Continue from the first ayah without auto-scrolling', async () => {
    vi.mocked(getQuranProgress).mockResolvedValue({
      surah_id: 1,
      last_ayah: 1,
      updated_at: '2026-01-02T00:00:00Z',
    });

    renderReader();

    const button = await screen.findByRole('button', { name: 'Continue at ayah 1' });
    expect(scrollIntoView).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
  });

  it('hides Continue when there is no meaningful stored position', async () => {
    renderReader();
    await screen.findByRole('button', { name: /Ayah 1 — play from here/ });
    expect(screen.queryByTestId('quran-continue')).not.toBeInTheDocument();
  });

  it('dismisses Continue after a manual scroll but not on initial render', async () => {
    vi.mocked(getQuranProgress).mockResolvedValue({
      surah_id: 1,
      last_ayah: 3,
      updated_at: '2026-01-02T00:00:00Z',
    });

    renderReader();

    expect(await screen.findByTestId('quran-continue')).toBeInTheDocument();
    fireEvent.scroll(window);

    await waitFor(() => expect(screen.queryByTestId('quran-continue')).not.toBeInTheDocument());
  });

  it('records the topmost visible ayah on manual scroll once the debounce flushes', async () => {
    const view = renderReader();
    await screen.findByRole('button', { name: /Ayah 1 — play from here/ });

    fireEvent.scroll(window);
    view.unmount();

    await waitFor(() => expect(reportQuranProgress).toHaveBeenCalledWith(1, 1));
  });

  it('stays quiet while recitation is actively following the viewport', async () => {
    playerState.status = 'playing';
    playerState.current = { surahId: 1, ayah: 2 };

    const view = renderReader();
    await screen.findByRole('button', { name: /Ayah 1 — play from here/ });

    fireEvent.scroll(window);
    view.unmount();
    await Promise.resolve();

    expect(reportQuranProgress).not.toHaveBeenCalled();
  });

  it('suppresses the write immediately after a Continue jump', async () => {
    vi.mocked(getQuranProgress).mockResolvedValue({
      surah_id: 1,
      last_ayah: 3,
      updated_at: '2026-01-02T00:00:00Z',
    });

    const view = renderReader();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue at ayah 3' }));
    fireEvent.scroll(window);
    view.unmount();
    await Promise.resolve();

    expect(reportQuranProgress).not.toHaveBeenCalled();
  });

  it('surfaces a progress save failure and retries the last write', async () => {
    vi.mocked(reportQuranProgress).mockRejectedValueOnce(new Error('disk full'));

    renderReader();
    await screen.findByRole('button', { name: /Ayah 1 — play from here/ });

    fireEvent.scroll(window);
    fireEvent(window, new Event('pagehide'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Couldn’t save reading progress: Error: disk full');

    fireEvent.click(screen.getByRole('button', { name: 'Retry saving reading progress' }));

    await waitFor(() => expect(reportQuranProgress).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByTestId('progress-error')).not.toBeInTheDocument());
  });
});

describe('QuranReader deep link', () => {
  it('scrolls to a valid ayah once, dismisses Continue, and suppresses progress', async () => {
    vi.mocked(getQuranProgress).mockResolvedValue({
      surah_id: 1,
      last_ayah: 3,
      updated_at: '2026-01-02T00:00:00Z',
    });

    const view = renderReader('/quran/1?ayah=2');

    await screen.findByRole('button', { name: /Ayah 1 — play from here/ });
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
    expect(screen.queryByTestId('quran-continue')).not.toBeInTheDocument();

    fireEvent.scroll(window);
    view.unmount();
    await Promise.resolve();

    expect(reportQuranProgress).not.toHaveBeenCalled();
  });

  it.each(['abc', '0', '-1', '99'])('ignores the invalid ayah value %s', async (value) => {
    renderReader(`/quran/1?ayah=${value}`);

    await screen.findByRole('button', { name: /Ayah 1 — play from here/ });
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Play recitation' })).toBeInTheDocument();
  });
});

describe('QuranReader bookmark load failures', () => {
  it('shows a retryable alert and disables bookmark actions until recovered', async () => {
    vi.mocked(getQuranBookmarksForSurah).mockRejectedValue(new Error('offline'));

    renderReader();

    expect(await screen.findByTestId('bookmarks-error')).toHaveTextContent(
      'Couldn’t load bookmarks: Error: offline',
    );
    expect(screen.getByRole('button', { name: 'Bookmark ayah 2' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add note for ayah 2' })).toBeDisabled();

    vi.mocked(getQuranBookmarksForSurah).mockResolvedValue([bookmark(1)]);
    fireEvent.click(screen.getByRole('button', { name: 'Retry loading bookmarks' }));

    expect(
      await screen.findByRole('button', { name: 'Remove bookmark for ayah 1' }),
    ).toBeInTheDocument();
    expect(getQuranBookmarksForSurah).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId('bookmarks-error')).not.toBeInTheDocument();
  });
});
