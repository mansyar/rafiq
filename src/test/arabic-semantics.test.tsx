// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { DailyReflectionCard } from '@/components/daily-reflection-card';
import { initI18n } from '@/i18n';
import { CalendarPage } from '@/pages/calendar';
import { QuranBookmarks } from '@/pages/quran-bookmarks';
import { QuranList } from '@/pages/quran-list';
import { QuranReader } from '@/pages/quran-reader';

const ARABIC = /[\u0600-\u06FF]/;
const LATIN = /[0-9A-Za-z]/;

const fixtures = vi.hoisted(() => ({
  surah: {
    id: 2,
    name_ar: 'البقرة',
    name_transliteration: 'Al-Baqarah',
    name_en: 'The Cow',
    name_id: 'Sapi',
    ayah_count: 2,
    revelation_type: 'Medinan',
    ayahs: [
      {
        number: 1,
        arabic: 'بِسْمِ ٱللَّٰهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
        sahih: 'In the name',
        clear: 'In the name',
        kemenag: 'Dengan nama',
      },
      {
        number: 2,
        arabic: 'الْحَمْدُ لِلَّٰهِ',
        sahih: 'Praise',
        clear: 'Praise',
        kemenag: 'Segala puji',
      },
    ],
  },
  daily: {
    date: '2026-07-01',
    ayah: {
      id: '76:24',
      surah_id: 76,
      ayah_number: 24,
      arabic: 'فَاصْبِرْ لِحُكْمِ رَبِّكَ',
      translation: 'So wait patiently',
      surah_name_en: 'Al-Insan',
      surah_name_ar: 'الإنسان',
    },
    hadith: {
      id: 'nawawi-1',
      arabic: 'إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ',
      en: 'Actions are judged by intentions',
      id_translation: 'Perbuatan dinilai berdasarkan niat',
      source: 'An-Nawawi',
    },
  },
  bookmark: {
    surah_id: 2,
    ayah_number: 1,
    note: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-02T00:00:00Z',
  },
  surahNote: { surah_id: 2, note: '', updated_at: '2026-01-02T00:00:00Z' },
}));

const playerState = vi.hoisted(() => ({
  current: null as { surahId: number; ayah: number } | null,
  status: 'idle',
  play: vi.fn(),
  pendingAutoNav: null as number | null,
  consumeAutoNav: vi.fn(),
}));

vi.mock('@/lib/player-store', () => ({
  useRecitationPlayer: (selector: (state: typeof playerState) => unknown) => selector(playerState),
}));

vi.mock('@/components/recitation-player', () => ({
  RecitationAudio: () => null,
  RecitationFooter: () => null,
  RecitationPlayButton: () => <button type="button">play</button>,
}));

vi.mock('@/lib/quran', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/quran')>();
  return {
    ...actual,
    getSurah: vi.fn(async () => fixtures.surah),
    listSurahs: vi.fn(async () => [fixtures.surah]),
    searchSurahs: vi.fn(async () => [fixtures.surah]),
    getQuranTranslation: vi.fn(async () => 'sahih' as const),
  };
});

vi.mock('@/lib/quran-notes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/quran-notes')>();
  return {
    ...actual,
    getQuranLibrarySnapshot: vi.fn(async () => ({
      bookmarks: [fixtures.bookmark],
      surah_notes: [fixtures.surahNote],
    })),
    getQuranBookmarksForSurah: vi.fn(async () => [fixtures.bookmark]),
    getQuranSurahNote: vi.fn(async () => fixtures.surahNote),
    getQuranProgress: vi.fn(async () => null),
    getQuranReadingSummary: vi.fn(async () => []),
    addQuranBookmark: vi.fn(),
    removeQuranBookmark: vi.fn(),
    setQuranBookmarkNote: vi.fn(),
    setQuranSurahNote: vi.fn(),
    reportQuranProgress: vi.fn(),
  };
});

vi.mock('@/lib/daily', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/daily')>();
  return {
    ...actual,
    useDailyContent: () => ({
      isLoading: false,
      isFetching: false,
      isError: false,
      data: fixtures.daily,
      error: null,
      refetch: vi.fn(),
    }),
  };
});

vi.mock('@/lib/hijri', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/hijri')>();
  return {
    ...actual,
    todayHijri: vi.fn(async () => ({ day: 1, month: 1, year: 1448 })),
    getMonthGrid: vi.fn(async () => ({
      hijri_year: 1448,
      hijri_month: 1,
      day_count: 30,
      days: [
        {
          hijri_day: 1,
          gregorian_year: 2026,
          gregorian_month: 7,
          gregorian_day: 17,
          weekday: 5,
          is_today: true,
        },
      ],
    })),
  };
});

function renderWithProviders(ui: ReactNode, entry = '/', path = '*') {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path={path} element={ui} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Every direct Arabic text node must be marked; embedded Latin must be isolated. */
function expectArabicSemantics(container: HTMLElement): void {
  const runs: Element[] = [];
  for (const element of Array.from(container.querySelectorAll('*'))) {
    for (const node of Array.from(element.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE && ARABIC.test(node.textContent ?? '')) {
        runs.push(element);
      }
    }
  }
  expect(runs.length, 'expected at least one Arabic text run').toBeGreaterThan(0);

  for (const element of runs) {
    expect(element.getAttribute('lang'), `Arabic run needs lang="ar": ${element.outerHTML}`).toBe(
      'ar',
    );
    expect(element.getAttribute('dir'), `Arabic run needs dir="rtl": ${element.outerHTML}`).toBe(
      'rtl',
    );
    const looseLatin = Array.from(element.childNodes).filter(
      (node) =>
        node.nodeType === Node.TEXT_NODE &&
        LATIN.test(node.textContent ?? '') &&
        !ARABIC.test(node.textContent ?? ''),
    );
    expect(
      looseLatin,
      `Latin text inside an Arabic run must be wrapped: ${element.outerHTML}`,
    ).toHaveLength(0);
    for (const child of Array.from(element.children)) {
      if (LATIN.test(child.textContent ?? '')) {
        expect(
          child.getAttribute('dir'),
          `Latin child of an Arabic run needs dir="ltr": ${child.outerHTML}`,
        ).toBe('ltr');
      }
    }
  }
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
  Element.prototype.scrollIntoView = vi.fn();
});

describe('Arabic text semantics', () => {
  it('labels the surah title, Bismillah and ayah text in the reader', async () => {
    const { container } = renderWithProviders(<QuranReader />, '/quran/2', '/quran/:id');
    await screen.findAllByText(fixtures.surah.ayahs[0].arabic);
    expectArabicSemantics(container);
  });

  it('labels Arabic in the surah list', async () => {
    const { container } = renderWithProviders(<QuranList />, '/quran');
    await screen.findByText(fixtures.surah.name_ar);
    expectArabicSemantics(container);
  });

  it('labels Arabic in the bookmarks list', async () => {
    const { container } = renderWithProviders(<QuranBookmarks />, '/quran/bookmarks');
    await screen.findByText(fixtures.surah.name_ar);
    expectArabicSemantics(container);
  });

  it('labels Arabic in the daily reflection card', async () => {
    const { container } = renderWithProviders(<DailyReflectionCard />);
    await screen.findByText(fixtures.daily.ayah.arabic);
    expectArabicSemantics(container);
  });

  it('labels the Arabic month name in the calendar', async () => {
    const { container } = renderWithProviders(<CalendarPage />, '/calendar');
    await screen.findByText('محرم');
    expectArabicSemantics(container);
  });
});
