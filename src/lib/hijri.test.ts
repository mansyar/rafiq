import { invoke } from '@tauri-apps/api/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getMonthGrid,
  getUpcomingHijriEvents,
  hijriFromGregorian,
  hijriToGregorian,
  todayHijri,
} from './hijri';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));

const invokeMock = vi.mocked(invoke);

describe('hijri Tauri invoke wrappers', () => {
  beforeEach(() => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue(undefined);
  });

  it('hijriFromGregorian converts a Gregorian date', async () => {
    invokeMock.mockResolvedValue({ year: 1447, month: 7, day: 29 });
    await expect(hijriFromGregorian(2026, 1, 18)).resolves.toEqual({
      year: 1447,
      month: 7,
      day: 29,
    });
    expect(invokeMock).toHaveBeenLastCalledWith('hijri_from_gregorian', {
      year: 2026,
      month: 1,
      day: 18,
    });
  });

  it('hijriToGregorian converts a Hijri date', async () => {
    invokeMock.mockResolvedValue({ year: 2026, month: 6, day: 17, weekday: 3 });
    await expect(hijriToGregorian(1447, 1, 1)).resolves.toEqual({
      year: 2026,
      month: 6,
      day: 17,
      weekday: 3,
    });
    expect(invokeMock).toHaveBeenLastCalledWith('hijri_to_gregorian', {
      year: 1447,
      month: 1,
      day: 1,
    });
  });

  it('getMonthGrid / todayHijri pass results through', async () => {
    invokeMock.mockResolvedValue({ hijri_year: 1447, hijri_month: 9, day_count: 30, days: [] });
    await expect(getMonthGrid(1447, 9)).resolves.toMatchObject({ hijri_month: 9, day_count: 30 });
    expect(invokeMock).toHaveBeenLastCalledWith('hijri_month_grid', { year: 1447, month: 9 });

    invokeMock.mockResolvedValue({ year: 1447, month: 9, day: 1 });
    await expect(todayHijri()).resolves.toEqual({ year: 1447, month: 9, day: 1 });
    expect(invokeMock).toHaveBeenLastCalledWith('today_hijri');
  });

  it('getUpcomingHijriEvents defaults to limit 3 and honours an explicit limit', async () => {
    invokeMock.mockResolvedValue([]);
    await getUpcomingHijriEvents();
    expect(invokeMock).toHaveBeenLastCalledWith('get_upcoming_hijri_events', { limit: 3 });
    await getUpcomingHijriEvents(5);
    expect(invokeMock).toHaveBeenLastCalledWith('get_upcoming_hijri_events', { limit: 5 });
  });
});
