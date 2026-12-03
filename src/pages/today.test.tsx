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

vi.mock('@/lib/prayer', async (importOriginal) => ({
  ...(await importOriginal()),
  getResolvedLocation: vi.fn(),
  getCalculationMethod: vi.fn(),
  getPrayerTimes: vi.fn(),
}));

import {
  type City,
  getCalculationMethod,
  getPrayerTimes,
  getResolvedLocation,
  type PrayerTimes,
  type ResolvedLocation,
} from '@/lib/prayer';
import { Today } from '@/pages/today';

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
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('formats a city location in its zone and requests the location-local date', async () => {
    vi.mocked(getResolvedLocation).mockResolvedValue(cityLocation());

    renderPage();

    const list = await prayerList();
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
});
