// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { initI18n } from '@/i18n';

vi.mock('@/components/upcoming-events-strip', () => ({
  UpcomingEventsStrip: () => null,
}));

vi.mock('@/components/daily-reflection-card', () => ({
  DailyReflectionCard: () => null,
}));

vi.mock('@/lib/prayer', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/prayer')>();
  const getResolvedLocation = vi.fn();
  return {
    ...original,
    getResolvedLocation,
    RESOLVED_LOCATION_QUERY_KEY: original.RESOLVED_LOCATION_QUERY_KEY,
    resolvedLocationQueryOptions: vi.fn(() => ({
      ...original.resolvedLocationQueryOptions(),
      queryFn: getResolvedLocation,
    })),
    getCalculationMethod: vi.fn(),
    getPrayerTimes: vi.fn(),
  };
});

vi.mock('@/lib/prayer-preferences', () => ({
  getPrayerPreferences: vi.fn(),
  PRAYER_PREFERENCES_QUERY_KEY: ['prayer-preferences'],
}));

import {
  type City,
  getCalculationMethod,
  getPrayerTimes,
  getResolvedLocation,
  type PrayerTimes,
  type ResolvedLocation,
  resolvedLocationQueryOptions,
} from '@/lib/prayer';
import {
  formatCountdown,
  getCountdownBoundaryKey,
  getCountdownState,
  nextDateString,
  useNow,
} from '@/lib/prayer-countdown';
import { getPrayerPreferences, type PrayerPreferences } from '@/lib/prayer-preferences';
import { Today } from '@/pages/today';

const ALL_REMINDERS_ON: PrayerPreferences = {
  version: 1,
  prayers: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true },
  volume: 100,
  timezone: { mode: 'location' },
  high_latitude_rule: 'middle_of_the_night',
};

const JAKARTA_CITY: City = {
  id: 'jakarta',
  name: 'Jakarta',
  country: 'Indonesia',
  country_code: 'ID',
  latitude: -6.2088,
  longitude: 106.8456,
  timezone: 'Asia/Jakarta',
};

// 2025-08-21 prayer times in Jakarta (UTC+7), as UTC instants.
const JAKARTA_TIMES: PrayerTimes = {
  fajr: '2025-08-20T21:30:00Z',
  sunrise: '2025-08-20T22:45:00Z',
  dhuhr: '2025-08-21T05:00:00Z',
  asr: '2025-08-21T08:15:00Z',
  maghrib: '2025-08-21T11:00:00Z',
  isha: '2025-08-21T12:15:00Z',
};

// 2025-08-22 prayer times in Jakarta (UTC+7), as UTC instants.
const TOMORROW_TIMES: PrayerTimes = {
  fajr: '2025-08-21T21:30:00Z',
  sunrise: '2025-08-21T22:45:00Z',
  dhuhr: '2025-08-22T05:00:00Z',
  asr: '2025-08-22T08:15:00Z',
  maghrib: '2025-08-22T11:00:00Z',
  isha: '2025-08-22T12:15:00Z',
};

// 2025-08-23 prayer times in Jakarta (UTC+7), as UTC instants.
const DAY_AFTER_TIMES: PrayerTimes = {
  fajr: '2025-08-22T21:30:00Z',
  sunrise: '2025-08-22T22:45:00Z',
  dhuhr: '2025-08-23T05:00:00Z',
  asr: '2025-08-23T08:15:00Z',
  maghrib: '2025-08-23T11:00:00Z',
  isha: '2025-08-23T12:15:00Z',
};

function cityLocation(): ResolvedLocation {
  return {
    city: JAKARTA_CITY,
    latitude: JAKARTA_CITY.latitude,
    longitude: JAKARTA_CITY.longitude,
    timezone: 'Asia/Jakarta',
    location_timezone: 'Asia/Jakarta',
    timezone_source: 'city',
    location_timezone_source: 'city',
    timezone_fallback: false,
  };
}

function manualLocation(): ResolvedLocation {
  return {
    city: null,
    latitude: -6.2088,
    longitude: 106.8456,
    timezone: 'Asia/Jakarta',
    location_timezone: 'Asia/Jakarta',
    timezone_source: 'manual_device',
    location_timezone_source: 'manual_device',
    timezone_fallback: false,
  };
}

function utcFallbackLocation(): ResolvedLocation {
  return {
    city: null,
    latitude: -6.2088,
    longitude: 106.8456,
    timezone: 'UTC',
    location_timezone: 'UTC',
    timezone_source: 'utc_fallback',
    location_timezone_source: 'utc_fallback',
    timezone_fallback: false,
  };
}

function overrideLocation(): ResolvedLocation {
  return {
    city: JAKARTA_CITY,
    latitude: JAKARTA_CITY.latitude,
    longitude: JAKARTA_CITY.longitude,
    timezone: 'America/New_York',
    location_timezone: 'Asia/Jakarta',
    timezone_source: 'override',
    location_timezone_source: 'city',
    timezone_fallback: false,
  };
}

function fallbackLocation(): ResolvedLocation {
  return {
    ...cityLocation(),
    timezone_fallback: true,
  };
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Today />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function prayerList() {
  return screen.findByRole('list', { name: 'Prayer times' });
}

describe('Today timezone display', () => {
  beforeAll(async () => {
    await initI18n();
  });

  beforeEach(() => {
    // 23:30 UTC on 20 August is already 21 August in Jakarta.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2025-08-20T23:30:00Z'));
    vi.clearAllMocks();
    vi.mocked(getCalculationMethod).mockResolvedValue('muslim_world_league');
    vi.mocked(getPrayerTimes).mockResolvedValue(JAKARTA_TIMES);
    vi.mocked(getPrayerPreferences).mockResolvedValue(ALL_REMINDERS_ON);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('formats a city location in its zone and requests the location-local date', async () => {
    vi.mocked(getResolvedLocation).mockResolvedValue(cityLocation());

    renderPage();

    const list = await prayerList();
    expect(resolvedLocationQueryOptions).toHaveBeenCalled();
    expect(within(list).getByText('04:30')).toBeInTheDocument();
    expect(within(list).getByText('12:00')).toBeInTheDocument();
    expect(within(list).getByText('15:15')).toBeInTheDocument();
    expect(within(list).getByText('18:00')).toBeInTheDocument();
    expect(within(list).getByText('19:15')).toBeInTheDocument();

    expect(getPrayerTimes).toHaveBeenCalledWith({
      date: '2025-08-21',
      coordinates: { latitude: -6.2088, longitude: 106.8456 },
      method: 'muslim_world_league',
    });

    expect(screen.getByText('Asia/Jakarta • 2025-08-21')).toBeInTheDocument();
  });

  it('labels manual coordinates with the device timezone', async () => {
    vi.mocked(getResolvedLocation).mockResolvedValue(manualLocation());

    renderPage();

    expect(await screen.findByText('Device timezone (Asia/Jakarta)')).toBeInTheDocument();
    const list = await prayerList();
    expect(within(list).getByText('04:30')).toBeInTheDocument();
    expect(getPrayerTimes).toHaveBeenCalledWith({
      date: '2025-08-21',
      coordinates: { latitude: -6.2088, longitude: 106.8456 },
      method: 'muslim_world_league',
    });
  });

  it('labels the UTC fallback explicitly', async () => {
    vi.mocked(getResolvedLocation).mockResolvedValue(utcFallbackLocation());

    renderPage();

    expect(await screen.findByText('Timezone unavailable — using UTC')).toBeInTheDocument();
    const list = await prayerList();
    // 2025-08-20T21:30:00Z formatted in UTC.
    expect(within(list).getByText('21:30')).toBeInTheDocument();
    expect(screen.getByText('UTC • 2025-08-20')).toBeInTheDocument();
  });

  it('marks a prayer whose reminder is off without hiding its time', async () => {
    vi.mocked(getResolvedLocation).mockResolvedValue(cityLocation());
    vi.mocked(getPrayerPreferences).mockResolvedValue({
      ...ALL_REMINDERS_ON,
      prayers: { ...ALL_REMINDERS_ON.prayers, fajr: false },
    });

    renderPage();

    const list = await prayerList();
    expect(within(list).getByRole('img', { name: 'Fajr reminder is off' })).toBeInTheDocument();
    expect(within(list).getByText('Fajr')).toBeInTheDocument();
    expect(within(list).getByText('04:30')).toBeInTheDocument();
    expect(within(list).queryByRole('img', { name: 'Dhuhr reminder is off' })).toBeNull();
  });

  it('shows no reminder indicators when every prayer is enabled', async () => {
    vi.mocked(getResolvedLocation).mockResolvedValue(cityLocation());

    renderPage();

    const list = await prayerList();
    expect(within(list).queryAllByRole('img')).toHaveLength(0);
  });

  it('labels a timezone override', async () => {
    vi.mocked(getResolvedLocation).mockResolvedValue(overrideLocation());

    renderPage();

    expect(await screen.findByText('Custom timezone (America/New_York)')).toBeInTheDocument();
  });

  it('explains a fallback to the location timezone', async () => {
    vi.mocked(getResolvedLocation).mockResolvedValue(fallbackLocation());
    vi.mocked(getPrayerPreferences).mockResolvedValue({
      ...ALL_REMINDERS_ON,
      timezone: { mode: 'fixed', zone: 'Mars/Olympus' },
    });

    renderPage();

    expect(
      await screen.findByText('Saved timezone (Mars/Olympus) unavailable — using Asia/Jakarta'),
    ).toBeInTheDocument();
  });

  it('renders the hero with the next prayer and a live countdown', async () => {
    vi.mocked(getResolvedLocation).mockResolvedValue(cityLocation());

    renderPage();

    expect(await screen.findByText('Next prayer')).toBeInTheDocument();
    expect(await screen.findByText(/Next: Dhuhr at 12:00/)).toBeInTheDocument();
    expect(screen.getByText(/in 5:(29|30):\d\d/)).toBeInTheDocument();

    const list = await prayerList();
    expect(within(list).getByText('Dhuhr')).toBeInTheDocument();
  });

  it('decrements the countdown and flips the hero at the prayer boundary', async () => {
    // 11:59:50 in Jakarta (04:59:50Z), ten seconds before Dhuhr.
    vi.setSystemTime(new Date('2025-08-21T04:59:50Z'));
    vi.mocked(getResolvedLocation).mockResolvedValue(cityLocation());

    renderPage();

    expect(await screen.findByText(/Next: Dhuhr at 12:00/)).toBeInTheDocument();
    const readSeconds = () => {
      const match = screen.getByText(/in 0:00:\d\d/).textContent?.match(/in 0:00:(\d\d)/);
      return match ? Number(match[1]) : null;
    };
    const beforeAdvance = readSeconds();
    expect(beforeAdvance).not.toBeNull();

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    const afterAdvance = readSeconds();
    expect(afterAdvance).not.toBeNull();
    expect(afterAdvance as number).toBeLessThan(beforeAdvance as number);
    expect(afterAdvance as number).toBeGreaterThanOrEqual((beforeAdvance as number) - 4);

    act(() => {
      vi.advanceTimersByTime(12000);
    });
    expect(await screen.findByText(/Next: Asr at 15:15/)).toBeInTheDocument();
    expect(screen.getByText(/in 3:1[45]:\d\d/)).toBeInTheDocument();
  });

  it('flips the prayer list at the Dhuhr boundary so hero and list stay in sync', async () => {
    // 11:59:50 in Jakarta (04:59:50Z), ten seconds before Dhuhr.
    vi.setSystemTime(new Date('2025-08-21T04:59:50Z'));
    vi.mocked(getResolvedLocation).mockResolvedValue(cityLocation());

    renderPage();

    const list = await prayerList();
    const rowFor = (name: string) => within(list).getByText(name).closest('li') as HTMLElement;

    // Before the boundary Dhuhr is next/current and not done; Fajr is done.
    expect(rowFor('Dhuhr')).toHaveAttribute('aria-current', 'true');
    expect(rowFor('Asr')).not.toHaveAttribute('aria-current');
    expect(within(rowFor('Dhuhr')).queryByText('done')).toBeNull();
    const fajrDone = within(rowFor('Fajr')).getByText('done');
    expect(fajrDone).toHaveClass('sr-only');
    // The visual Check stays hidden from assistive tech.
    expect(rowFor('Fajr').querySelector('svg')).toHaveAttribute('aria-hidden', 'true');

    act(() => {
      vi.advanceTimersByTime(15000);
    });
    expect(await screen.findByText(/Next: Asr at 15:15/)).toBeInTheDocument();

    // After the boundary Dhuhr loses current, Asr gains it, and Dhuhr is done.
    expect(rowFor('Dhuhr')).not.toHaveAttribute('aria-current');
    expect(rowFor('Asr')).toHaveAttribute('aria-current', 'true');
    expect(within(rowFor('Dhuhr')).getByText('done')).toHaveClass('sr-only');
    expect(within(rowFor('Asr')).queryByText('done')).toBeNull();
  });

  it('rolls the parent date and list over at local midnight', async () => {
    // 23:59:50 in Jakarta on 21 August (16:59:50Z), ten seconds before midnight.
    vi.setSystemTime(new Date('2025-08-21T16:59:50Z'));
    vi.mocked(getPrayerTimes).mockImplementation(async ({ date }) => {
      if (date === '2025-08-21') return JAKARTA_TIMES;
      if (date === '2025-08-22') return TOMORROW_TIMES;
      if (date === '2025-08-23') return DAY_AFTER_TIMES;
      throw new Error(`unexpected date ${date}`);
    });
    vi.mocked(getResolvedLocation).mockResolvedValue(cityLocation());

    renderPage();

    const list = await prayerList();
    const fajrTime = () =>
      within(list).getByText('Fajr').closest('li')?.querySelector('time') as HTMLElement;
    expect(screen.getByText('Asia/Jakarta • 2025-08-21')).toBeInTheDocument();
    expect(fajrTime()).toHaveAttribute('datetime', JAKARTA_TIMES.fajr);

    act(() => {
      vi.advanceTimersByTime(15000);
    });

    // Past Jakarta midnight the parent re-derives 2025-08-22, fetches that
    // day's times, and the former-tomorrow Fajr becomes today's first row.
    expect(await screen.findByText('Asia/Jakarta • 2025-08-22')).toBeInTheDocument();
    expect(getPrayerTimes).toHaveBeenCalledWith(expect.objectContaining({ date: '2025-08-22' }));
    expect(fajrTime()).toHaveAttribute('datetime', TOMORROW_TIMES.fajr);
    expect(within(list).getByText('Fajr').closest('li') as HTMLElement).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  it('shows the completed hero counting to tomorrow Fajr after Isha', async () => {
    // 20:00 in Jakarta (13:00Z), after Isha (19:15 local).
    vi.setSystemTime(new Date('2025-08-21T13:00:00Z'));
    vi.mocked(getPrayerTimes).mockImplementation(async ({ date }) =>
      date === '2025-08-22' ? TOMORROW_TIMES : JAKARTA_TIMES,
    );
    vi.mocked(getResolvedLocation).mockResolvedValue(cityLocation());

    renderPage();

    expect(await screen.findByText(/tomorrow/)).toBeInTheDocument();
    expect(screen.getAllByText('All prayers completed for today').length).toBeGreaterThan(0);
    expect(screen.getByText(/in 8:(29|30):\d\d/)).toBeInTheDocument();
    expect(getPrayerTimes).toHaveBeenCalledWith(expect.objectContaining({ date: '2025-08-22' }));
  });

  it('shows the completed hero without an invented countdown when tomorrow times fail', async () => {
    vi.setSystemTime(new Date('2025-08-21T13:00:00Z'));
    vi.mocked(getPrayerTimes).mockImplementation(async ({ date }) => {
      if (date === '2025-08-22') throw new Error('tomorrow unavailable');
      return JAKARTA_TIMES;
    });
    vi.mocked(getResolvedLocation).mockResolvedValue(cityLocation());

    renderPage();

    await prayerList();
    expect(screen.getAllByText('All prayers completed for today')).toHaveLength(1);
    expect(screen.queryByText(/tomorrow/)).toBeNull();
    expect(screen.queryByText(/in \d+:\d\d:\d\d/)).toBeNull();
  });

  it('renders hero strings in Indonesian', async () => {
    await initI18n('id');
    try {
      vi.mocked(getResolvedLocation).mockResolvedValue(cityLocation());

      renderPage();

      expect(await screen.findByText('Salat berikutnya')).toBeInTheDocument();
      expect(screen.getByText(/dalam \d+:\d\d:\d\d/)).toBeInTheDocument();
    } finally {
      await initI18n('en');
    }
  });
});

describe('prayer countdown helper', () => {
  it('targets Fajr before dawn with zero progress', () => {
    const state = getCountdownState({
      times: JAKARTA_TIMES,
      now: new Date('2025-08-20T20:00:00Z'),
    });

    expect(state.target).toEqual({ name: 'fajr', time: JAKARTA_TIMES.fajr });
    expect(state.completed).toBe(false);
    expect(state.secondsRemaining).toBe(5400);
    expect(state.progress).toBe(0);
  });

  it('measures segment progress from sunrise to Dhuhr', () => {
    const state = getCountdownState({
      times: JAKARTA_TIMES,
      now: new Date('2025-08-20T23:45:00Z'),
    });

    expect(state.target?.name).toBe('dhuhr');
    expect(state.secondsRemaining).toBe(18900);
    expect(state.progress).toBeCloseTo(3600 / 22500);
  });

  it('flips targets at the prayer boundary', () => {
    const before = getCountdownState({
      times: JAKARTA_TIMES,
      now: new Date('2025-08-21T04:59:59Z'),
    });
    expect(before.target?.name).toBe('dhuhr');
    expect(before.secondsRemaining).toBe(1);

    const at = getCountdownState({
      times: JAKARTA_TIMES,
      now: new Date('2025-08-21T05:00:00Z'),
    });
    expect(at.target?.name).toBe('asr');
    expect(at.secondsRemaining).toBe(11700);
    expect(at.progress).toBe(0);
  });

  it('counts to tomorrow Fajr after Isha', () => {
    const state = getCountdownState({
      times: JAKARTA_TIMES,
      tomorrowTimes: TOMORROW_TIMES,
      now: new Date('2025-08-21T13:00:00Z'),
    });

    expect(state.completed).toBe(true);
    expect(state.target).toEqual({ name: 'fajr', time: TOMORROW_TIMES.fajr });
    expect(state.secondsRemaining).toBe(30600);
    expect(state.progress).toBe(1);
  });

  it('reports no target after Isha without tomorrow times', () => {
    const state = getCountdownState({
      times: JAKARTA_TIMES,
      now: new Date('2025-08-21T13:00:00Z'),
    });

    expect(state.target).toBeNull();
    expect(state.secondsRemaining).toBeNull();
    expect(state.completed).toBe(true);
    expect(state.progress).toBe(1);
  });

  it('formats countdowns as H:MM:SS and clamps negatives', () => {
    expect(formatCountdown(5025)).toBe('1:23:45');
    expect(formatCountdown(0)).toBe('0:00:00');
    expect(formatCountdown(-30)).toBe('0:00:00');
    expect(formatCountdown(61.9)).toBe('0:01:01');
  });

  it('builds a boundary key stable within a segment and changing at boundaries', () => {
    const timeZone = 'Asia/Jakarta';
    const beforeDhuhr = getCountdownState({
      times: JAKARTA_TIMES,
      now: new Date('2025-08-21T04:30:00Z'),
    });
    const justBeforeDhuhr = getCountdownState({
      times: JAKARTA_TIMES,
      now: new Date('2025-08-21T04:59:59Z'),
    });
    expect(
      getCountdownBoundaryKey({
        now: new Date('2025-08-21T04:30:00Z'),
        timeZone,
        target: beforeDhuhr.target,
      }),
    ).toBe(
      getCountdownBoundaryKey({
        now: new Date('2025-08-21T04:59:59Z'),
        timeZone,
        target: justBeforeDhuhr.target,
      }),
    );

    const atDhuhr = getCountdownState({
      times: JAKARTA_TIMES,
      now: new Date('2025-08-21T05:00:00Z'),
    });
    expect(
      getCountdownBoundaryKey({
        now: new Date('2025-08-21T05:00:00Z'),
        timeZone,
        target: atDhuhr.target,
      }),
    ).not.toBe(
      getCountdownBoundaryKey({
        now: new Date('2025-08-21T04:59:59Z'),
        timeZone,
        target: justBeforeDhuhr.target,
      }),
    );
  });

  it('changes the boundary key at local midnight even for the same target', () => {
    const target = { name: 'fajr' as const, time: TOMORROW_TIMES.fajr };
    const beforeMidnight = getCountdownBoundaryKey({
      now: new Date('2025-08-21T16:59:59Z'),
      timeZone: 'Asia/Jakarta',
      target,
    });
    const afterMidnight = getCountdownBoundaryKey({
      now: new Date('2025-08-21T17:00:00Z'),
      timeZone: 'Asia/Jakarta',
      target,
    });
    expect(beforeMidnight).toContain('2025-08-21|');
    expect(afterMidnight).toContain('2025-08-22|');
    expect(afterMidnight).not.toBe(beforeMidnight);
  });

  it('uses a completed segment for a null target', () => {
    expect(
      getCountdownBoundaryKey({
        now: new Date('2025-08-21T13:00:00Z'),
        timeZone: 'Asia/Jakarta',
        target: null,
      }),
    ).toBe('2025-08-21|completed|');
  });

  it('computes the next calendar date', () => {
    expect(nextDateString('2025-08-21')).toBe('2025-08-22');
    expect(nextDateString('2025-12-31')).toBe('2026-01-01');
    expect(nextDateString('not-a-date')).toBe('not-a-date');
  });
});

describe('useNow hook', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('ticks every second and clears its interval on unmount', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-08-21T05:00:00Z'));
    const clearSpy = vi.spyOn(globalThis, 'clearInterval');

    const { result, unmount } = renderHook(() => useNow(1000));
    const first = result.current.getTime();

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(result.current.getTime()).toBe(first + 2000);

    unmount();
    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();
  });
});
