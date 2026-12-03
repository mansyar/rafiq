import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.fn();

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

import {
  addQuranBookmark,
  BOOKMARK_NOTE_MAX_CHARS,
  createProgressReporter,
  findBookmark,
  getQuranBookmarksForSurah,
  getQuranLibrarySnapshot,
  getQuranProgress,
  getQuranReadingSummary,
  getQuranSurahNote,
  groupBookmarksBySurah,
  groupQuranLibrary,
  mostRecentlyRead,
  normalizeBookmarkNote,
  normalizeSurahNote,
  parseAyahParam,
  progressFraction,
  type QuranBookmark,
  QuranNoteTooLongError,
  type QuranReadingSummaryEntry,
  quranNotesKeys,
  removeQuranBookmark,
  reportQuranProgress,
  SURAH_NOTE_MAX_CHARS,
  setQuranBookmarkNote,
  setQuranSurahNote,
  topmostVisibleAyah,
} from './quran-notes';

const bookmark = (ayah: number, note: string | null = null): QuranBookmark => ({
  surah_id: 2,
  ayah_number: ayah,
  note,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-02T00:00:00Z',
});

const summaryEntry = (
  surah: number,
  ayah: number,
  updatedAt: string,
): QuranReadingSummaryEntry => ({
  surah_id: surah,
  last_ayah: ayah,
  updated_at: updatedAt,
});

beforeEach(() => {
  invokeMock.mockReset();
  invokeMock.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('invoke wrappers', () => {
  it('loads the bookmark and surah-note library without arguments', async () => {
    await getQuranLibrarySnapshot();
    expect(invokeMock).toHaveBeenCalledWith('list_quran_bookmarks');
  });

  it('maps camelCase arguments for every command', async () => {
    await getQuranBookmarksForSurah(2);
    expect(invokeMock).toHaveBeenLastCalledWith('get_quran_bookmarks_for_surah', { surahId: 2 });

    await addQuranBookmark(2, 255, 'note');
    expect(invokeMock).toHaveBeenLastCalledWith('add_quran_bookmark', {
      surahId: 2,
      ayahNumber: 255,
      note: 'note',
    });

    await removeQuranBookmark(2, 255);
    expect(invokeMock).toHaveBeenLastCalledWith('remove_quran_bookmark', {
      surahId: 2,
      ayahNumber: 255,
    });

    await setQuranBookmarkNote(2, 255, 'updated');
    expect(invokeMock).toHaveBeenLastCalledWith('set_quran_bookmark_note', {
      surahId: 2,
      ayahNumber: 255,
      note: 'updated',
    });

    await getQuranSurahNote(2);
    expect(invokeMock).toHaveBeenLastCalledWith('get_quran_surah_note', { surahId: 2 });

    await setQuranSurahNote(2, 'themes');
    expect(invokeMock).toHaveBeenLastCalledWith('set_quran_surah_note', {
      surahId: 2,
      note: 'themes',
    });

    await reportQuranProgress(2, 255);
    expect(invokeMock).toHaveBeenLastCalledWith('report_quran_progress', {
      surahId: 2,
      lastAyah: 255,
    });

    await getQuranProgress(2);
    expect(invokeMock).toHaveBeenLastCalledWith('get_quran_progress', { surahId: 2 });

    await getQuranReadingSummary();
    expect(invokeMock).toHaveBeenLastCalledWith('get_quran_reading_summary');
  });
});

describe('query keys', () => {
  it('builds hierarchical keys with bookmarks and all as prefixes', () => {
    expect(quranNotesKeys.all).toEqual(['quran-notes']);
    expect(quranNotesKeys.library()).toEqual(['quran-notes', 'library']);
    expect(quranNotesKeys.bookmarks()).toEqual(['quran-notes', 'bookmarks']);
    expect(quranNotesKeys.bookmarksForSurah(2)).toEqual(['quran-notes', 'bookmarks', 2]);
    expect(quranNotesKeys.surahNote(2)).toEqual(['quran-notes', 'surah-note', 2]);
    expect(quranNotesKeys.progress(2)).toEqual(['quran-notes', 'progress', 2]);
    expect(quranNotesKeys.readingSummary()).toEqual(['quran-notes', 'reading-summary']);
  });

  it('keeps the bookmarks key as a prefix of every per-surah key', () => {
    const prefix = quranNotesKeys.bookmarks();
    const key = quranNotesKeys.bookmarksForSurah(36);
    expect(key.slice(0, prefix.length)).toEqual([...prefix]);
  });
});

describe('note normalization', () => {
  it('trims bookmark notes and turns blanks into null', () => {
    expect(normalizeBookmarkNote('  a reflection  ')).toBe('a reflection');
    expect(normalizeBookmarkNote('   ')).toBeNull();
    expect(normalizeBookmarkNote('')).toBeNull();
    expect(normalizeBookmarkNote(null)).toBeNull();
    expect(normalizeBookmarkNote(undefined)).toBeNull();
  });

  it('accepts a bookmark note at exactly the limit', () => {
    expect(normalizeBookmarkNote('a'.repeat(BOOKMARK_NOTE_MAX_CHARS))).toHaveLength(
      BOOKMARK_NOTE_MAX_CHARS,
    );
    expect(normalizeBookmarkNote(`  ${'a'.repeat(BOOKMARK_NOTE_MAX_CHARS)}  `)).toHaveLength(
      BOOKMARK_NOTE_MAX_CHARS,
    );
  });

  it('rejects one character over the bookmark limit with a stable error', () => {
    let caught: unknown;
    try {
      normalizeBookmarkNote('a'.repeat(BOOKMARK_NOTE_MAX_CHARS + 1));
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(QuranNoteTooLongError);
    expect(caught).toMatchObject({ code: 'quran-note-too-long', limit: 500, actual: 501 });
    expect((caught as Error).message).toBe('note is 501 characters; the limit is 500');
  });

  it('measures Unicode code points like the Rust backend', () => {
    // 500 Arabic letters are 500 code points even though each is two UTF-16 units.
    const arabic = '\u0645'.repeat(500);
    expect(normalizeBookmarkNote(arabic)).toBe(arabic);
    expect(() => normalizeBookmarkNote(`${arabic}\u0645`)).toThrow(QuranNoteTooLongError);
  });

  it('counts astral characters as one code point and rejects 501', () => {
    const astral = '🌙'.repeat(BOOKMARK_NOTE_MAX_CHARS);
    expect(normalizeBookmarkNote(astral)).toBe(astral);
    expect(() => normalizeBookmarkNote('🌙'.repeat(BOOKMARK_NOTE_MAX_CHARS + 1))).toThrow(
      QuranNoteTooLongError,
    );
  });

  it('trims surah notes, keeps blanks as empty strings, and enforces 2,000', () => {
    expect(normalizeSurahNote('  Themes  ')).toBe('Themes');
    expect(normalizeSurahNote('  ')).toBe('');
    expect(normalizeSurahNote(null)).toBe('');
    expect(normalizeSurahNote('b'.repeat(SURAH_NOTE_MAX_CHARS))).toHaveLength(SURAH_NOTE_MAX_CHARS);
    expect(() => normalizeSurahNote('b'.repeat(SURAH_NOTE_MAX_CHARS + 1))).toThrow(
      QuranNoteTooLongError,
    );
  });
});

describe('bookmark helpers', () => {
  it('finds bookmarks by ayah and returns null when absent', () => {
    const bookmarks = [bookmark(1), bookmark(5, 'note')];
    expect(findBookmark(bookmarks, 5)?.note).toBe('note');
    expect(findBookmark(bookmarks, 2)).toBeNull();
    expect(findBookmark([], 1)).toBeNull();
  });

  it('trusts backend ordering for the most recently read entry', () => {
    const first = summaryEntry(3, 10, '2026-01-02T00:00:00Z');
    const second = summaryEntry(1, 7, '2026-01-02T00:00:00Z');
    expect(mostRecentlyRead([first, second])).toBe(first);
    expect(mostRecentlyRead([])).toBeNull();
  });

  it('clamps the progress fraction and handles an empty surah', () => {
    expect(progressFraction(0, 10)).toBe(0);
    expect(progressFraction(5, 10)).toBe(0.5);
    expect(progressFraction(15, 10)).toBe(1);
    expect(progressFraction(-3, 10)).toBe(0);
    expect(progressFraction(4, 0)).toBe(0);
    expect(progressFraction(4, Number.NaN)).toBe(0);
  });

  it('selects the topmost card substantially visible in document order', () => {
    const cards = [
      { ayah: 1, top: -120, bottom: -10 },
      { ayah: 2, top: -5, bottom: 80 },
      { ayah: 3, top: 90, bottom: 200 },
    ];
    expect(topmostVisibleAyah(cards, 600)).toBe(2);
    expect(topmostVisibleAyah(cards, 50)).toBe(2);
    expect(topmostVisibleAyah([{ ayah: 1, top: 90, bottom: 200 }], 0)).toBeNull();
    expect(topmostVisibleAyah([], 600)).toBeNull();
  });

  it('ignores a one-pixel sliver at the viewport edge', () => {
    const cards = [
      { ayah: 1, top: -99, bottom: 1 },
      { ayah: 2, top: 5, bottom: 100 },
    ];
    expect(topmostVisibleAyah(cards, 600)).toBe(2);
    expect(topmostVisibleAyah(cards, 60)).toBe(2);
  });

  it('requires at least half of the card height to be visible', () => {
    const cards = [
      { ayah: 1, top: -60, bottom: 40 },
      { ayah: 2, top: 42, bottom: 142 },
    ];
    expect(topmostVisibleAyah(cards, 600)).toBe(2);
    expect(topmostVisibleAyah([{ ayah: 1, top: -40, bottom: 60 }], 600)).toBe(1);
  });

  it('accepts a card taller than the viewport when it fills it', () => {
    expect(topmostVisibleAyah([{ ayah: 5, top: -2200, bottom: 800 }], 800)).toBe(5);
  });

  it('falls back to the card with the most visible pixels when none is half visible', () => {
    const cards = [
      { ayah: 7, top: -610, bottom: 390 },
      { ayah: 8, top: 400, bottom: 1400 },
    ];
    expect(topmostVisibleAyah(cards, 790)).toBe(7);
  });
});

describe('bookmark grouping', () => {
  it('groups by ascending surah and ascending ayah without mutating the input', () => {
    const input = [bookmark(9), bookmark(2), bookmark(1)];
    const groups = groupBookmarksBySurah(input);

    expect(groups.map((group) => group.surahId)).toEqual([2]);
    expect(groups[0].bookmarks.map((entry) => entry.ayah_number)).toEqual([1, 2, 9]);
    expect(input.map((entry) => entry.ayah_number)).toEqual([9, 2, 1]);
  });

  it('keeps one single-entry group per surah in Mushaf order', () => {
    const input = [
      { ...bookmark(3), surah_id: 5 },
      { ...bookmark(1), surah_id: 2 },
      { ...bookmark(2), surah_id: 5 },
    ];

    expect(
      groupBookmarksBySurah(input).map((group) => ({
        surahId: group.surahId,
        ayahs: group.bookmarks.map((entry) => entry.ayah_number),
      })),
    ).toEqual([
      { surahId: 2, ayahs: [1] },
      { surahId: 5, ayahs: [2, 3] },
    ]);
  });

  it('returns an empty array for no bookmarks', () => {
    expect(groupBookmarksBySurah([])).toEqual([]);
  });
});

describe('library grouping', () => {
  const surahNote = (surahId: number, note: string) => ({
    surah_id: surahId,
    note,
    updated_at: '2026-01-02T00:00:00Z',
  });

  it('includes note-only surahs in ascending order', () => {
    const groups = groupQuranLibrary({
      bookmarks: [{ ...bookmark(3), surah_id: 5 }],
      surah_notes: [surahNote(36, 'Ya Sin'), surahNote(2, 'The Cow')],
    });

    expect(groups.map((group) => group.surahId)).toEqual([2, 5, 36]);
    expect(groups[0]).toMatchObject({ surahId: 2, bookmarks: [], note: { note: 'The Cow' } });
    expect(groups[1].note).toBeNull();
    expect(groups[2].bookmarks).toEqual([]);
  });

  it('attaches a note to an existing bookmark group once', () => {
    const groups = groupQuranLibrary({
      bookmarks: [
        { ...bookmark(1), surah_id: 2 },
        { ...bookmark(2), surah_id: 2 },
      ],
      surah_notes: [surahNote(2, 'Themes')],
    });

    expect(groups).toHaveLength(1);
    expect(groups[0].bookmarks.map((entry) => entry.ayah_number)).toEqual([1, 2]);
    expect(groups[0].note?.note).toBe('Themes');
  });

  it('returns no groups for an empty library', () => {
    expect(groupQuranLibrary({ bookmarks: [], surah_notes: [] })).toEqual([]);
  });
});

describe('parseAyahParam', () => {
  it('accepts an integer inside the surah bounds', () => {
    expect(parseAyahParam('1', 7)).toBe(1);
    expect(parseAyahParam('7', 7)).toBe(7);
  });

  it('ignores missing, malformed, and out-of-range values', () => {
    expect(parseAyahParam(null, 7)).toBeNull();
    expect(parseAyahParam('', 7)).toBeNull();
    expect(parseAyahParam('abc', 7)).toBeNull();
    expect(parseAyahParam('1.5', 7)).toBeNull();
    expect(parseAyahParam('0', 7)).toBeNull();
    expect(parseAyahParam('-1', 7)).toBeNull();
    expect(parseAyahParam('8', 7)).toBeNull();
    expect(parseAyahParam('999', 7)).toBeNull();
    expect(parseAyahParam('3', 0)).toBeNull();
  });
});

describe('createProgressReporter', () => {
  const deferred = () => {
    let resolve!: () => void;
    const promise = new Promise<void>((done) => {
      resolve = done;
    });
    return { promise, resolve };
  };

  it('debounces and replaces the pending write', async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockResolvedValue(undefined);
    const reporter = createProgressReporter({ save, delayMs: 800 });

    reporter.schedule(2, 3);
    await vi.advanceTimersByTimeAsync(400);
    reporter.schedule(2, 7);
    await vi.advanceTimersByTimeAsync(799);
    expect(save).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(2, 7);
  });

  it('flushes the latest pending value immediately and clears the timer', async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockResolvedValue(undefined);
    const reporter = createProgressReporter({ save, delayMs: 800 });

    reporter.schedule(1, 4);
    await reporter.flush();
    expect(save).toHaveBeenCalledWith(1, 4);

    await vi.advanceTimersByTimeAsync(800);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('is a no-op when flushing with nothing pending', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const reporter = createProgressReporter({ save });
    await reporter.flush();
    expect(save).not.toHaveBeenCalled();
  });

  it('drops a pending write on cancel', async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockResolvedValue(undefined);
    const reporter = createProgressReporter({ save, delayMs: 800 });

    reporter.schedule(1, 4);
    reporter.cancel();
    await vi.advanceTimersByTimeAsync(1000);
    await reporter.flush();
    expect(save).not.toHaveBeenCalled();
  });

  it('keeps only one save in flight and saves the newer value afterwards', async () => {
    vi.useFakeTimers();
    const gate = deferred();
    const save = vi.fn((_surah: number, ayah: number) =>
      ayah === 1 ? gate.promise : Promise.resolve(),
    );
    const reporter = createProgressReporter({ save, delayMs: 800 });

    reporter.schedule(2, 1);
    await vi.advanceTimersByTimeAsync(800);
    expect(save).toHaveBeenCalledTimes(1);

    reporter.schedule(2, 2);
    const flushed = reporter.flush();
    expect(save).toHaveBeenCalledTimes(1);

    gate.resolve();
    await flushed;
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith(2, 2);
  });

  it('still saves a write scheduled after a flush', async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockResolvedValue(undefined);
    const reporter = createProgressReporter({ save, delayMs: 800 });

    reporter.schedule(2, 1);
    await reporter.flush();
    reporter.schedule(2, 2);
    await vi.advanceTimersByTimeAsync(800);

    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith(2, 2);
  });
});
