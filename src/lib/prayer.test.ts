import { invoke } from '@tauri-apps/api/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clampReminderLeadMinutes,
  formatPrayerTime,
  getAdhanEnabled,
  getCalculationMethod,
  getCityById,
  getLocation,
  getNextPrayer,
  getNotificationEnabled,
  getPrayerTimes,
  getReminderLeadMinutes,
  getResolvedLocation,
  getScheduledNextPrayer,
  getSetting,
  isCalculationMethod,
  isPast,
  type PrayerTimes,
  RESOLVED_LOCATION_QUERY_KEY,
  requestNotificationPermission,
  reschedulePrayerNotifications,
  resolvedLocationQueryOptions,
  searchCities,
  setAdhanEnabled,
  setCalculationMethod,
  setLocation,
  setNotificationEnabled,
  setReminderLeadMinutes,
  setSetting,
  todayDateString,
  triggerTestPrayer,
} from './prayer';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));

const invokeMock = vi.mocked(invoke);

function times(): PrayerTimes {
  // Raleigh, 2015-07-12 — UTC instants (from Rust fixture, trimmed for tests)
  return {
    fajr: '2015-07-12T09:33:00Z',
    sunrise: '2015-07-12T10:07:00Z',
    dhuhr: '2015-07-12T17:30:00Z',
    asr: '2015-07-12T21:20:00Z',
    maghrib: '2015-07-13T00:47:00Z', // note next day UTC because local evening lands after midnight UTC
    isha: '2015-07-13T02:07:00Z',
  } as unknown as PrayerTimes;
}

// Use a single-day UTC set for clearer next-prayer tests
function simpleDay(): PrayerTimes {
  return {
    fajr: '2025-08-20T02:00:00Z',
    sunrise: '2025-08-20T03:00:00Z',
    dhuhr: '2025-08-20T04:00:00Z',
    asr: '2025-08-20T06:00:00Z',
    maghrib: '2025-08-20T08:00:00Z',
    isha: '2025-08-20T09:00:00Z',
  };
}

describe('todayDateString', () => {
  it('formats the local date as YYYY-MM-DD', () => {
    const d = new Date(2025, 7, 20); // 2025-08-20 local (month 0-based)
    expect(todayDateString(d)).toBe('2025-08-20');
  });

  it('pads single-digit months and days', () => {
    expect(todayDateString(new Date(2025, 0, 5))).toBe('2025-01-05');
  });

  it('derives the calendar date from an explicit IANA zone', () => {
    // 23:30 UTC is already the next day in Jakarta and still today in Los Angeles.
    const lateUtc = new Date('2025-08-20T23:30:00Z');
    expect(todayDateString(lateUtc, 'Asia/Jakarta')).toBe('2025-08-21');
    expect(todayDateString(lateUtc, 'America/Los_Angeles')).toBe('2025-08-20');
    expect(todayDateString(lateUtc, 'UTC')).toBe('2025-08-20');

    // 05:30 UTC is still 20 August in Jakarta/UTC but the previous day in Los Angeles.
    const earlyUtc = new Date('2025-08-20T05:30:00Z');
    expect(todayDateString(earlyUtc, 'Asia/Jakarta')).toBe('2025-08-20');
    expect(todayDateString(earlyUtc, 'America/Los_Angeles')).toBe('2025-08-19');
    expect(todayDateString(earlyUtc, 'UTC')).toBe('2025-08-20');
  });
});

describe('formatPrayerTime', () => {
  it('formats a UTC instant in the given IANA zone', () => {
    expect(formatPrayerTime('2015-07-12T09:33:00Z', 'en-GB', 'Asia/Jakarta')).toBe('16:33');
  });

  it('uses the requested zone rather than the host zone', () => {
    expect(formatPrayerTime('2015-07-12T09:33:00Z', 'en-GB', 'UTC')).toBe('09:33');
    expect(formatPrayerTime('2015-07-12T09:33:00Z', 'en-GB', 'America/New_York')).toBe('05:33');
  });

  it('renders midnight as 00:00 (h23 clock)', () => {
    expect(formatPrayerTime('2025-08-20T17:00:00Z', 'en-GB', 'Asia/Jakarta')).toBe('00:00');
  });

  it('handles America/New_York DST transitions in both directions', () => {
    // Spring forward: 02:00 EST → 03:00 EDT on 2025-03-09.
    expect(formatPrayerTime('2025-03-09T07:30:00Z', 'en-GB', 'America/New_York')).toBe('03:30');
    // Fall back: 02:00 EDT → 01:00 EST on 2025-11-02.
    expect(formatPrayerTime('2025-11-02T06:30:00Z', 'en-GB', 'America/New_York')).toBe('01:30');
  });

  it('falls back to raw string for invalid input', () => {
    expect(formatPrayerTime('not-a-date', 'en-GB', 'UTC')).toBe('not-a-date');
  });

  it('falls back to raw string for an unknown IANA zone', () => {
    expect(formatPrayerTime(simpleDay().fajr, 'en-GB', 'Not/AZone')).toBe(simpleDay().fajr);
  });
});

describe('DST clock and calendar date', () => {
  it('keeps the clock and date aligned across America/New_York transitions', () => {
    // Spring forward: 02:00 EST → 03:00 EDT on 2025-03-09.
    const springInstant = '2025-03-09T07:30:00Z';
    expect(formatPrayerTime(springInstant, 'en-GB', 'America/New_York')).toBe('03:30');
    expect(todayDateString(new Date(springInstant), 'America/New_York')).toBe('2025-03-09');

    // Fall back: 02:00 EDT → 01:00 EST on 2025-11-02.
    const fallInstant = '2025-11-02T06:30:00Z';
    expect(formatPrayerTime(fallInstant, 'en-GB', 'America/New_York')).toBe('01:30');
    expect(todayDateString(new Date(fallInstant), 'America/New_York')).toBe('2025-11-02');
  });
});

describe('getNextPrayer', () => {
  it('returns the first prayer when now is before fajr', () => {
    const next = getNextPrayer(simpleDay(), new Date('2025-08-20T01:00:00Z'));
    expect(next).toEqual({ name: 'fajr', time: simpleDay().fajr });
  });

  it('returns dhuhr when now is after fajr but before dhuhr (sunrise excluded)', () => {
    const next = getNextPrayer(simpleDay(), new Date('2025-08-20T02:30:00Z'));
    expect(next?.name).toBe('dhuhr');
  });

  it('includes sunrise when requested', () => {
    const next = getNextPrayer(simpleDay(), new Date('2025-08-20T02:30:00Z'), {
      includeSunrise: true,
    });
    expect(next?.name).toBe('sunrise');
  });

  it('returns null when all prayers have passed', () => {
    const next = getNextPrayer(simpleDay(), new Date('2025-08-20T10:00:00Z'));
    expect(next).toBeNull();
  });

  it('advances through the day', () => {
    const day = simpleDay();
    expect(getNextPrayer(day, new Date('2025-08-20T03:30:00Z'))?.name).toBe('dhuhr');
    expect(getNextPrayer(day, new Date('2025-08-20T05:00:00Z'))?.name).toBe('asr');
    expect(getNextPrayer(day, new Date('2025-08-20T07:00:00Z'))?.name).toBe('maghrib');
    expect(getNextPrayer(day, new Date('2025-08-20T08:30:00Z'))?.name).toBe('isha');
  });

  it('handles the Raleigh fixture consistently', () => {
    const t = times();
    // Before sunrise, next (without sunrise) is dhuhr
    const beforeSunrise = getNextPrayer(t, new Date('2015-07-12T09:40:00Z'));
    expect(beforeSunrise?.name).toBe('dhuhr');
  });
});

describe('isPast', () => {
  it('detects past instants', () => {
    expect(isPast('2025-08-20T01:00:00Z', new Date('2025-08-20T02:00:00Z'))).toBe(true);
    expect(isPast('2025-08-20T03:00:00Z', new Date('2025-08-20T02:00:00Z'))).toBe(false);
  });

  it('returns false for an unparseable instant', () => {
    expect(isPast('not-a-date', new Date('2025-08-20T02:00:00Z'))).toBe(false);
  });
});

describe('getNextPrayer invalid entries', () => {
  it('skips unparseable prayer times', () => {
    const day = { ...simpleDay(), fajr: 'not-a-date', dhuhr: 'also-not-a-date' };
    expect(getNextPrayer(day, new Date('2025-08-20T01:00:00Z'))?.name).toBe('asr');
  });
});

describe('resolvedLocationQueryOptions', () => {
  it('shares a single fresh, focus-refetching resolved-location query', () => {
    const options = resolvedLocationQueryOptions();

    expect(RESOLVED_LOCATION_QUERY_KEY).toEqual(['resolved-location']);
    expect(options.queryKey).toEqual(['resolved-location']);
    expect(options.queryFn).toBe(getResolvedLocation);
    expect(options.staleTime).toBe(0);
    expect(options.refetchOnWindowFocus).toBe(true);
  });
});

describe('isCalculationMethod', () => {
  it('accepts known methods', () => {
    expect(isCalculationMethod('muslim_world_league')).toBe(true);
    expect(isCalculationMethod('jafari')).toBe(true);
  });

  it('rejects unknown methods', () => {
    expect(isCalculationMethod('not-a-method')).toBe(false);
    expect(isCalculationMethod('MWL')).toBe(false);
    expect(isCalculationMethod(null)).toBe(false);
  });
});

describe('prayer Tauri invoke wrappers', () => {
  beforeEach(() => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue(undefined);
  });

  it('getPrayerTimes sends method null by default and the explicit method when given', async () => {
    const coords = { latitude: 35.9, longitude: -78.9 };
    invokeMock.mockResolvedValue(simpleDay());
    await expect(getPrayerTimes({ date: '2025-08-20', coordinates: coords })).resolves.toEqual(
      simpleDay(),
    );
    expect(invokeMock).toHaveBeenLastCalledWith('get_prayer_times', {
      date: '2025-08-20',
      coordinates: coords,
      method: null,
    });

    await getPrayerTimes({ date: '2025-08-20', coordinates: coords, method: 'isna' });
    expect(invokeMock).toHaveBeenLastCalledWith('get_prayer_times', {
      date: '2025-08-20',
      coordinates: coords,
      method: 'isna',
    });
  });

  it('getLocation / setLocation round-trip through invoke', async () => {
    invokeMock.mockResolvedValue({ latitude: 1, longitude: 2 });
    await expect(getLocation()).resolves.toEqual({ latitude: 1, longitude: 2 });
    expect(invokeMock).toHaveBeenLastCalledWith('get_location');

    await setLocation({ city_id: 'raleigh', latitude: 35.9, longitude: -78.9 });
    expect(invokeMock).toHaveBeenLastCalledWith('set_location', {
      location: { city_id: 'raleigh', latitude: 35.9, longitude: -78.9 },
    });
  });

  it('searchCities sends limit null by default and the explicit limit when given', async () => {
    invokeMock.mockResolvedValue([]);
    await searchCities('Ra');
    expect(invokeMock).toHaveBeenLastCalledWith('search_cities', { query: 'Ra', limit: null });
    await searchCities('Ra', 5);
    expect(invokeMock).toHaveBeenLastCalledWith('search_cities', { query: 'Ra', limit: 5 });
  });

  it('getCityById / getResolvedLocation / getScheduledNextPrayer pass results through', async () => {
    invokeMock.mockResolvedValue({ id: 'raleigh' });
    await expect(getCityById('raleigh')).resolves.toEqual({ id: 'raleigh' });
    expect(invokeMock).toHaveBeenLastCalledWith('get_city_by_id', { cityId: 'raleigh' });

    invokeMock.mockResolvedValue(null);
    await expect(getResolvedLocation()).resolves.toBeNull();
    expect(invokeMock).toHaveBeenLastCalledWith('get_resolved_location');

    invokeMock.mockResolvedValue({ prayer: 'fajr', time: '2025-08-20T02:00:00Z' });
    await expect(getScheduledNextPrayer()).resolves.toEqual({
      prayer: 'fajr',
      time: '2025-08-20T02:00:00Z',
    });
    expect(invokeMock).toHaveBeenLastCalledWith('get_next_prayer');
  });

  it('triggerTestPrayer sends prayer null by default and the named prayer when given', async () => {
    invokeMock.mockResolvedValue({ prayer: 'fajr', time: '2025-08-20T02:00:00Z' });
    await triggerTestPrayer();
    expect(invokeMock).toHaveBeenLastCalledWith('trigger_test_prayer', { prayer: null });
    await triggerTestPrayer('isha');
    expect(invokeMock).toHaveBeenLastCalledWith('trigger_test_prayer', { prayer: 'isha' });
  });

  it('reschedulePrayerNotifications / getSetting / setSetting invoke the backend', async () => {
    await reschedulePrayerNotifications();
    expect(invokeMock).toHaveBeenLastCalledWith('reschedule_prayer_notifications');

    invokeMock.mockResolvedValue('value-1');
    await expect(getSetting('some_key')).resolves.toBe('value-1');
    expect(invokeMock).toHaveBeenLastCalledWith('get_setting', { key: 'some_key' });

    await setSetting('some_key', 'value-2');
    expect(invokeMock).toHaveBeenLastCalledWith('set_setting', {
      key: 'some_key',
      value: 'value-2',
    });
  });

  it('getCalculationMethod returns the persisted method, falling back to the default', async () => {
    invokeMock.mockResolvedValue('umm_al_qura');
    await expect(getCalculationMethod()).resolves.toBe('umm_al_qura');

    invokeMock.mockResolvedValue('not-a-method');
    await expect(getCalculationMethod()).resolves.toBe('muslim_world_league');

    invokeMock.mockResolvedValue(null);
    await expect(getCalculationMethod()).resolves.toBe('muslim_world_league');
  });

  it('setCalculationMethod persists under prayer_calculation_method', async () => {
    await setCalculationMethod('karachi');
    expect(invokeMock).toHaveBeenLastCalledWith('set_setting', {
      key: 'prayer_calculation_method',
      value: 'karachi',
    });
  });

  it.each([
    [null, true],
    [undefined, true],
    ['1', true],
    ['true', true],
    ['enabled', true],
    ['0', false],
    ['false', false],
    ['', false],
  ])('getNotificationEnabled maps %j to %s', async (raw, expected) => {
    invokeMock.mockResolvedValue(raw);
    await expect(getNotificationEnabled()).resolves.toBe(expected);
  });

  it.each([
    [null, true],
    ['1', true],
    ['true', true],
    ['enabled', true],
    ['0', false],
    ['false', false],
  ])('getAdhanEnabled maps %j to %s', async (raw, expected) => {
    invokeMock.mockResolvedValue(raw);
    await expect(getAdhanEnabled()).resolves.toBe(expected);
  });

  it('setNotificationEnabled / setAdhanEnabled persist 1 and 0', async () => {
    await setNotificationEnabled(true);
    expect(invokeMock).toHaveBeenLastCalledWith('set_setting', {
      key: 'notification_enabled',
      value: '1',
    });
    await setNotificationEnabled(false);
    expect(invokeMock).toHaveBeenLastCalledWith('set_setting', {
      key: 'notification_enabled',
      value: '0',
    });

    await setAdhanEnabled(true);
    expect(invokeMock).toHaveBeenLastCalledWith('set_setting', {
      key: 'adhan_enabled',
      value: '1',
    });
    await setAdhanEnabled(false);
    expect(invokeMock).toHaveBeenLastCalledWith('set_setting', {
      key: 'adhan_enabled',
      value: '0',
    });
  });

  it.each([
    [0, 0],
    [-5, 0],
    [Number.NaN, 0],
    [Number.POSITIVE_INFINITY, 0],
    [1, 1],
    [10.9, 10],
    [60, 60],
    [90, 60],
  ])('clampReminderLeadMinutes(%s) normalizes to %s', (value, expected) => {
    expect(clampReminderLeadMinutes(value)).toBe(expected);
  });

  it.each([
    [null, 0],
    [undefined, 0],
    ['', 0],
    ['0', 0],
    ['-5', 0],
    ['10.5', 0],
    ['abc', 0],
    ['5', 5],
    [' 15 ', 15],
    ['60', 60],
    ['90', 60],
  ])('getReminderLeadMinutes maps %j to %s', async (raw, expected) => {
    invokeMock.mockResolvedValue(raw);
    await expect(getReminderLeadMinutes()).resolves.toBe(expected);
  });

  it('setReminderLeadMinutes persists, asks permission when enabling, then reschedules', async () => {
    invokeMock.mockResolvedValue(true);
    await setReminderLeadMinutes(10);
    expect(invokeMock.mock.calls.map(([cmd]) => cmd)).toEqual([
      'set_setting',
      'request_notification_permission',
      'reschedule_prayer_notifications',
    ]);
    expect(invokeMock).toHaveBeenCalledWith('set_setting', {
      key: 'reminder_lead_minutes',
      value: '10',
    });
  });

  it('setReminderLeadMinutes still reschedules when the permission request fails', async () => {
    invokeMock
      .mockResolvedValueOnce(true)
      .mockRejectedValueOnce(new Error('permission denied'))
      .mockResolvedValueOnce(true);
    await expect(setReminderLeadMinutes(10)).rejects.toThrow('permission denied');
    expect(invokeMock.mock.calls.map(([cmd]) => cmd)).toEqual([
      'set_setting',
      'request_notification_permission',
      'reschedule_prayer_notifications',
    ]);
  });

  it('setReminderLeadMinutes clamps above 60 and never asks permission when off', async () => {
    invokeMock.mockResolvedValue(true);
    await setReminderLeadMinutes(90);
    expect(invokeMock).toHaveBeenCalledWith('set_setting', {
      key: 'reminder_lead_minutes',
      value: '60',
    });

    invokeMock.mockClear();
    await setReminderLeadMinutes(0);
    expect(invokeMock.mock.calls.map(([cmd]) => cmd)).toEqual([
      'set_setting',
      'reschedule_prayer_notifications',
    ]);
    expect(invokeMock).toHaveBeenCalledWith('set_setting', {
      key: 'reminder_lead_minutes',
      value: '0',
    });

    invokeMock.mockClear();
    await setReminderLeadMinutes(-3);
    expect(invokeMock.mock.calls.map(([cmd]) => cmd)).toEqual([
      'set_setting',
      'reschedule_prayer_notifications',
    ]);
  });

  it('requestNotificationPermission invokes the permission command', async () => {
    invokeMock.mockResolvedValue(true);
    await expect(requestNotificationPermission()).resolves.toBe(true);
    expect(invokeMock).toHaveBeenLastCalledWith('request_notification_permission');
  });
});
