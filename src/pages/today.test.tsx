// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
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
});
