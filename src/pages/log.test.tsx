// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { i18n, initI18n } from '@/i18n';

vi.mock('@/lib/log', async (importOriginal) => ({
  ...(await importOriginal()),
  getPrayerLog: vi.fn(),
  getLogAnalytics: vi.fn(),
  getLogMonth: vi.fn(),
  deleteLogEntry: vi.fn(),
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
    isPast: vi.fn(() => true),
    todayDateString: vi.fn(() => '2026-08-25'),
  };
});

import {
  deleteLogEntry,
  getLogAnalytics,
  getLogMonth,
  getPrayerLog,
  type LogEntry,
  type PrayerLogMonth,
} from '@/lib/log';
import {
  type CalculationMethod,
  getCalculationMethod,
  getPrayerTimes,
  getResolvedLocation,
  RESOLVED_LOCATION_QUERY_KEY,
  resolvedLocationQueryOptions,
  todayDateString,
} from '@/lib/prayer';
import { LogPage } from '@/pages/log';

const ENTRY: LogEntry = {
  log_date: '2026-08-25',
  prayer: 'fajr',
  logged_at: '2026-08-25T00:00:00Z',
  status: 'on_time',
};

const MONTH_RESPONSE: PrayerLogMonth = {
  entries: [
    ENTRY,
    {
      log_date: '2026-08-24',
      prayer: 'dhuhr',
      logged_at: '2026-08-24T13:00:00Z',
      status: 'qada',
    },
  ],
  summary: {
    days_elapsed: 25,
    complete_days: 2,
    on_time: 90,
    qada: 10,
    missed: 25,
    completion_pct: 8,
    on_time_pct: 72,
    qada_pct: 8,
    missed_pct: 20,
  },
};

function renderPage(
  client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  }),
) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <LogPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('LogPage delete confirmation', () => {
  beforeAll(async () => {
    await initI18n();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(todayDateString).mockReturnValue('2026-08-25');
    vi.mocked(getPrayerLog).mockResolvedValue([ENTRY]);
    vi.mocked(getLogMonth).mockResolvedValue(MONTH_RESPONSE);
    vi.mocked(getLogAnalytics).mockResolvedValue({
      streaks: { current: 1, best: 1 },
      month: {
        days_elapsed: 1,
        complete_days: 1,
        on_time: 1,
        qada: 0,
        missed: 0,
        completion_pct: 100,
        on_time_pct: 100,
        qada_pct: 0,
        missed_pct: 0,
      },
    });
    vi.mocked(getResolvedLocation).mockResolvedValue({
      city: null,
      latitude: -6.2088,
      longitude: 106.8456,
      timezone: 'Asia/Jakarta',
      location_timezone: 'Asia/Jakarta',
      timezone_source: 'manual_device',
      location_timezone_source: 'manual_device',
      timezone_fallback: false,
    });
    vi.mocked(getCalculationMethod).mockResolvedValue('MWL' as CalculationMethod);
    vi.mocked(getPrayerTimes).mockResolvedValue({
      fajr: '04:30',
      sunrise: '05:45',
      dhuhr: '12:15',
      asr: '15:30',
      maghrib: '18:00',
      isha: '19:15',
    });
  });

  // Rendering the full log page under V8 coverage instrumentation exceeds the
  // 5s default on slower machines; the assertions are unchanged.
  it('cancels the armed confirm without deleting', { timeout: 15_000 }, async () => {
    renderPage();

    const deleteBtn = await screen.findByRole('button', { name: /remove fajr/i });
    fireEvent.click(deleteBtn);

    const confirmBtn = await screen.findByRole('button', { name: /confirm remove fajr/i });
    expect(confirmBtn).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /confirm remove fajr/i }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('button', { name: /remove fajr/i })).toBeInTheDocument();
    expect(deleteLogEntry).not.toHaveBeenCalled();
  });

  it('resets the armed confirm on Escape without deleting', async () => {
    renderPage();

    const deleteBtn = await screen.findByRole('button', { name: /remove fajr/i });
    fireEvent.click(deleteBtn);
    await screen.findByRole('button', { name: /confirm remove fajr/i });

    fireEvent.keyDown(window, { key: 'Escape' });

    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /confirm remove fajr/i }),
      ).not.toBeInTheDocument(),
    );
    expect(deleteLogEntry).not.toHaveBeenCalled();
  });

  it('resets the armed confirm when focus leaves the row', async () => {
    renderPage();

    const deleteBtn = await screen.findByRole('button', { name: /remove fajr/i });
    fireEvent.click(deleteBtn);
    const confirmBtn = await screen.findByRole('button', { name: /confirm remove fajr/i });

    fireEvent.blur(confirmBtn);

    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /confirm remove fajr/i }),
      ).not.toBeInTheDocument(),
    );
    expect(deleteLogEntry).not.toHaveBeenCalled();
  });

  it('deletes only after an explicit confirm click', async () => {
    renderPage();

    const deleteBtn = await screen.findByRole('button', { name: /remove fajr/i });
    fireEvent.click(deleteBtn);
    const confirmBtn = await screen.findByRole('button', { name: /confirm remove fajr/i });

    fireEvent.click(confirmBtn);

    await waitFor(() => expect(deleteLogEntry).toHaveBeenCalledTimes(1));
    expect(deleteLogEntry).toHaveBeenCalledWith('2026-08-25', 'fajr');
  });
});

describe('LogPage monthly history', () => {
  beforeAll(async () => {
    await initI18n();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(todayDateString).mockReturnValue('2026-08-25');
    vi.mocked(getPrayerLog).mockResolvedValue([ENTRY]);
    vi.mocked(getLogMonth).mockResolvedValue(MONTH_RESPONSE);
    vi.mocked(getLogAnalytics).mockResolvedValue({
      streaks: { current: 1, best: 3 },
      month: MONTH_RESPONSE.summary,
    });
    vi.mocked(getResolvedLocation).mockResolvedValue({
      city: null,
      latitude: -6.2088,
      longitude: 106.8456,
      timezone: 'Asia/Jakarta',
      location_timezone: 'Asia/Jakarta',
      timezone_source: 'manual_device',
      location_timezone_source: 'manual_device',
      timezone_fallback: false,
    });
    vi.mocked(getCalculationMethod).mockResolvedValue('MWL' as CalculationMethod);
    vi.mocked(getPrayerTimes).mockResolvedValue({
      fajr: '04:30',
      sunrise: '05:45',
      dhuhr: '12:15',
      asr: '15:30',
      maghrib: '18:00',
      isha: '19:15',
    });
  });

  it('defaults to the current month with metrics and future-unavailable cells', async () => {
    renderPage();

    const history = await screen.findByRole('region', { name: 'Prayer history' });
    expect(screen.getByRole('heading', { name: 'August 2026' })).toBeInTheDocument();
    await waitFor(() => expect(getLogMonth).toHaveBeenCalledWith(2026, 8));
    expect(await screen.findByText('Complete days')).toBeInTheDocument();
    expect(screen.getByText('2 / 25')).toBeInTheDocument();
    expect(screen.getAllByText('Future — unavailable').length).toBeGreaterThan(0);
    expect(history.querySelectorAll('button')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
  });

  it('uses the resolved location date for the range, analytics, and rolling window', async () => {
    vi.mocked(todayDateString).mockImplementation((_now?: Date, timeZone?: string) =>
      timeZone === 'Asia/Jakarta' ? '2026-08-26' : '2026-08-25',
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    renderPage(client);

    await waitFor(() => expect(getPrayerLog).toHaveBeenCalledWith('2026-08-20', '2026-08-26'));
    expect(
      client.getQueryCache().find({ queryKey: ['log-analytics', '2026-08-26'] }),
    ).toBeDefined();
    // The rolling window ends on the city date, not the device date.
    const rangeCalls = vi.mocked(getPrayerLog).mock.calls;
    expect(rangeCalls[rangeCalls.length - 1]?.[1]).toBe('2026-08-26');
  });

  it('shows the location month before the device month has rolled over', async () => {
    // Device is already 1 September; the city (Jakarta) is still 31 August.
    vi.mocked(todayDateString).mockImplementation((_now?: Date, timeZone?: string) =>
      timeZone === 'Asia/Jakarta' ? '2026-08-31' : '2026-09-01',
    );
    renderPage();

    await screen.findByRole('heading', { name: 'August 2026' });
    expect(getLogMonth).toHaveBeenCalledWith(2026, 8);
    expect(getLogMonth).not.toHaveBeenCalledWith(2026, 9);
    expect(screen.queryByRole('heading', { name: 'September 2026' })).not.toBeInTheDocument();
  });

  it('refetches the month summary when the location date moves within the month', async () => {
    // Both locations are in September, but their local dates differ by a day.
    vi.mocked(todayDateString).mockImplementation((_now?: Date, timeZone?: string) =>
      timeZone === 'Asia/Tokyo' ? '2026-09-02' : '2026-09-01',
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const view = renderPage(client);

    await waitFor(() => expect(getLogMonth).toHaveBeenCalledWith(2026, 9));
    expect(await screen.findByRole('heading', { name: 'September 2026' })).toBeInTheDocument();
    const callsBefore = vi.mocked(getLogMonth).mock.calls.length;

    client.setQueryData(RESOLVED_LOCATION_QUERY_KEY, {
      city: null,
      latitude: 35.6762,
      longitude: 139.6503,
      timezone: 'Asia/Tokyo',
      location_timezone: 'Asia/Tokyo',
      timezone_source: 'manual_device',
      location_timezone_source: 'manual_device',
      timezone_fallback: false,
    });
    view.rerender(
      <QueryClientProvider client={client}>
        <LogPage />
      </QueryClientProvider>,
    );

    await waitFor(() =>
      expect(vi.mocked(getLogMonth).mock.calls.length).toBeGreaterThan(callsBefore),
    );
    expect(getLogMonth).toHaveBeenLastCalledWith(2026, 9);
    expect(
      client.getQueryCache().find({ queryKey: ['prayer-log', 'month', 2026, 9, '2026-09-02'] }),
    ).toBeDefined();
  });

  it('labels the page, the weekly grid columns and the scrollable history table', async () => {
    renderPage();
    await screen.findByRole('region', { name: 'Prayer history' });

    // The page title is a real level-one heading in both log states.
    expect(screen.getByRole('heading', { level: 1, name: 'Log' })).toBeInTheDocument();

    // The weekly status toggles now sit under named column headers; their
    // accessible names and disabled behaviour are unchanged.
    // The weekly grid mounts only after the gated log query has data; wait
    // for a data-driven cell so the table node cannot go stale mid-query.
    await screen.findByRole('button', { name: /fajr — on time/i });
    const week = screen.getByRole('table', { name: 'Last 7 days' });
    expect(within(week).getByRole('columnheader', { name: 'Fajr' })).toBeInTheDocument();
    expect(within(week).getByRole('button', { name: /fajr — on time/i })).toBeDisabled();

    const history = await screen.findByRole('table', { name: /Prayer history for/ });
    expect(within(history).getAllByRole('columnheader')).toHaveLength(6);
    expect(within(history).getByRole('rowheader', { name: /25/ })).toBeInTheDocument();
  });

  it('keeps a level-one heading when no location is set', async () => {
    vi.mocked(getResolvedLocation).mockResolvedValueOnce(null);
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: 'Log' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Open settings' })).toBeInTheDocument();
  });

  it('navigates to a previous month and returns to Today', async () => {
    renderPage();

    await screen.findByRole('heading', { name: 'August 2026' });
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    await waitFor(() => expect(getLogMonth).toHaveBeenCalledWith(2026, 7));
    expect(await screen.findByRole('heading', { name: 'July 2026' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next month' })).not.toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    await waitFor(() => expect(getLogMonth).toHaveBeenCalledWith(2026, 8));
    expect(await screen.findByRole('heading', { name: 'August 2026' })).toBeInTheDocument();
  });

  const JAKARTA = {
    city: null,
    latitude: -6.2088,
    longitude: 106.8456,
    timezone: 'Asia/Jakarta',
    location_timezone: 'Asia/Jakarta',
    timezone_source: 'manual_device',
    location_timezone_source: 'manual_device',
    timezone_fallback: false,
  } as const;

  function mockLocationAwareDates() {
    vi.mocked(todayDateString).mockImplementation((_now?: Date, timeZone?: string) =>
      timeZone === 'Asia/Jakarta' ? '2026-08-26' : '2026-08-25',
    );
  }

  it('waits for the resolved location before any date-keyed log fetch', async () => {
    let resolveLocation: (value: typeof JAKARTA | null) => void = () => {};
    vi.mocked(getResolvedLocation).mockReturnValue(
      new Promise<typeof JAKARTA | null>((resolve) => {
        resolveLocation = resolve;
      }),
    );
    mockLocationAwareDates();
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: 'Log' })).toBeInTheDocument();
    // F1: a pending location must keep the log in its loading state instead of
    // flashing device-date prayers and the empty banner.
    expect(resolvedLocationQueryOptions).toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(/Loading your log/);
    expect(
      screen.queryByRole('button', { name: /^Log (Fajr|Dhuhr|Asr|Maghrib|Isha)$/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/No prayers logged yet/)).not.toBeInTheDocument();
    expect(getPrayerLog).not.toHaveBeenCalled();
    expect(getLogMonth).not.toHaveBeenCalled();
    expect(getLogAnalytics).not.toHaveBeenCalled();

    resolveLocation(JAKARTA);

    await waitFor(() => expect(getPrayerLog).toHaveBeenCalledWith('2026-08-20', '2026-08-26'));
    expect(getLogMonth).toHaveBeenCalledWith(2026, 8);
    expect(getLogAnalytics).toHaveBeenCalled();
    const rangeCalls = vi.mocked(getPrayerLog).mock.calls;
    expect(rangeCalls.every(([from, to]) => from === '2026-08-20' && to === '2026-08-26')).toBe(
      true,
    );
  });

  it('falls back to the device date when the location fails', async () => {
    vi.mocked(getResolvedLocation).mockRejectedValueOnce(new Error('offline'));
    mockLocationAwareDates();
    renderPage();

    await waitFor(() => expect(getPrayerLog).toHaveBeenCalledWith('2026-08-19', '2026-08-25'));
    expect(getLogMonth).toHaveBeenCalledWith(2026, 8);
    expect(getLogAnalytics).toHaveBeenCalled();
    const rangeCalls = vi.mocked(getPrayerLog).mock.calls;
    expect(rangeCalls.every(([, to]) => to === '2026-08-25')).toBe(true);
  });
});

describe('monthly log translations', () => {
  it('keeps the history labels and month placeholder localized in both catalogs', async () => {
    await initI18n('en');
    expect(i18n.t('log.history.title')).toBe('Prayer history');
    expect(i18n.t('log.history.tableCaption', { month: 'August 2026' })).toBe(
      'Prayer history for August 2026',
    );
    expect(i18n.t('log.history.status.unavailable')).toBe('Future — unavailable');

    await initI18n('id');
    expect(i18n.t('log.history.title')).toBe('Riwayat salat');
    expect(i18n.t('log.history.tableCaption', { month: 'Agustus 2026' })).toBe(
      'Riwayat salat untuk Agustus 2026',
    );
    expect(i18n.t('log.history.status.unavailable')).toBe('Masa depan — tidak tersedia');

    await initI18n('en');
  });
});
