// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import { type GridDay, getMonthGrid, todayHijri } from '@/lib/hijri';

vi.mock('@/lib/hijri', () => ({
  todayHijri: vi.fn(),
  getMonthGrid: vi.fn(),
  hijriFromGregorian: vi.fn(async () => ({ year: 1447, month: 1, day: 1 })),
  hijriToGregorian: vi.fn(async () => ({ year: 2026, month: 6, day: 17, weekday: 3 })),
}));

import { CalendarPage } from './calendar';

function day(hijriDay: number, overrides: Partial<GridDay> = {}): GridDay {
  return {
    hijri_day: hijriDay,
    gregorian_year: 2026,
    gregorian_month: 6,
    gregorian_day: 16 + hijriDay,
    weekday: 3,
    is_today: false,
    event_id: null,
    event_estimated: false,
    ...overrides,
  };
}

function gridFor(year: number, month: number) {
  return {
    hijri_year: year,
    hijri_month: month,
    day_count: 3,
    days: [day(1, { event_id: 'islamic_new_year' }), day(2, { is_today: true }), day(15)],
  };
}

function renderCalendar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <CalendarPage />
    </QueryClientProvider>,
  );
}

beforeAll(async () => {
  await initI18n('en');
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(todayHijri).mockResolvedValue({ year: 1447, month: 1, day: 2 });
  vi.mocked(getMonthGrid).mockImplementation(async (year, month) => gridFor(year, month));
});

describe('CalendarPage', () => {
  it('renders the current Hijri month grid with today highlighted', async () => {
    renderCalendar();
    expect(await screen.findByText('Today: 2 Muharram 1447')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Muharram 1447' })).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    // The Islamic New Year observance marker on day 1.
    const marker = screen.getByTestId('event-marker');
    expect(marker).toHaveAttribute('aria-label', expect.stringContaining('Islamic New Year'));
    expect(getMonthGrid).toHaveBeenCalledWith(1447, 1);
  });

  it('navigates months and rolls the year at the boundaries', async () => {
    renderCalendar();
    expect(await screen.findByRole('heading', { name: 'Muharram 1447' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(await screen.findByRole('heading', { name: 'Dhu al-Hijjah 1446' })).toBeInTheDocument();
    expect(getMonthGrid).toHaveBeenCalledWith(1446, 12);

    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(await screen.findByRole('heading', { name: 'Muharram 1447' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(await screen.findByRole('heading', { name: 'Safar 1447' })).toBeInTheDocument();
    expect(getMonthGrid).toHaveBeenCalledWith(1447, 2);
  });

  it('returns to the current month from the Today button', async () => {
    renderCalendar();
    expect(await screen.findByRole('heading', { name: 'Muharram 1447' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(await screen.findByRole('heading', { name: 'Safar 1447' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(await screen.findByRole('heading', { name: 'Muharram 1447' })).toBeInTheDocument();
  });

  it('shows the error state and retries', async () => {
    vi.mocked(todayHijri).mockRejectedValue(new Error('backend down'));
    renderCalendar();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load calendar: backend down',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(vi.mocked(todayHijri).mock.calls.length).toBeGreaterThan(1));
  });

  it('disables navigation while today is unresolved', () => {
    vi.mocked(todayHijri).mockReturnValue(new Promise(() => {}));
    renderCalendar();
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Today' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Loading calendar');
  });
});
