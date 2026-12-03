import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.fn();

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

import {
  DEFAULT_PRAYER_PREFERENCES,
  getPrayerPreferences,
  HIGH_LATITUDE_RULES,
  isHighLatitudeRule,
  isTimezonePreference,
  isValidIanaZone,
  PRAYER_KEYS,
  PRAYER_PREFERENCES_QUERY_KEY,
  type PrayerPreferences,
  setPrayerPreferences,
  TIMEZONE_SUGGESTIONS,
} from './prayer-preferences';

const PREFERENCES: PrayerPreferences = {
  version: 1,
  prayers: { fajr: true, dhuhr: false, asr: true, maghrib: true, isha: true },
  volume: 80,
  timezone: { mode: 'fixed', zone: 'Asia/Jakarta' },
  high_latitude_rule: 'seventh_of_the_night',
};

describe('prayer preferences', () => {
  beforeEach(() => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue(PREFERENCES);
  });

  it('exposes the five prayers and high-latitude rules in display order', () => {
    expect(PRAYER_KEYS).toEqual(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']);
    expect(HIGH_LATITUDE_RULES).toEqual([
      'middle_of_the_night',
      'seventh_of_the_night',
      'twilight_angle',
    ]);
  });

  it('mirrors the persisted default payload', () => {
    expect(DEFAULT_PRAYER_PREFERENCES).toEqual({
      version: 1,
      prayers: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true },
      volume: 100,
      timezone: { mode: 'location' },
      high_latitude_rule: 'middle_of_the_night',
    });
  });

  it('keeps a stable query key', () => {
    expect(PRAYER_PREFERENCES_QUERY_KEY).toEqual(['prayer-preferences']);
  });

  it('reads preferences through get_prayer_preferences', async () => {
    await expect(getPrayerPreferences()).resolves.toEqual(PREFERENCES);
    expect(invokeMock).toHaveBeenCalledWith('get_prayer_preferences');
  });

  it('sends a single-field patch as { preferences }', async () => {
    await expect(setPrayerPreferences({ volume: 55 })).resolves.toEqual(PREFERENCES);
    expect(invokeMock).toHaveBeenCalledWith('set_prayer_preferences', {
      preferences: { volume: 55 },
    });
  });

  it('sends a full prayer-toggle payload', async () => {
    const prayers = { fajr: false, dhuhr: true, asr: true, maghrib: true, isha: false };
    await setPrayerPreferences({ prayers });
    expect(invokeMock).toHaveBeenCalledWith('set_prayer_preferences', {
      preferences: { prayers },
    });
  });

  it('sends fixed and location timezone preferences unchanged', async () => {
    await setPrayerPreferences({ timezone: { mode: 'fixed', zone: 'Asia/Kathmandu' } });
    await setPrayerPreferences({ timezone: { mode: 'location' } });

    expect(invokeMock).toHaveBeenNthCalledWith(1, 'set_prayer_preferences', {
      preferences: { timezone: { mode: 'fixed', zone: 'Asia/Kathmandu' } },
    });
    expect(invokeMock).toHaveBeenNthCalledWith(2, 'set_prayer_preferences', {
      preferences: { timezone: { mode: 'location' } },
    });
  });

  it('suggests the zones the settings datalist advertises', () => {
    expect(TIMEZONE_SUGGESTIONS).toEqual(
      expect.arrayContaining([
        'UTC',
        'Asia/Jakarta',
        'Asia/Kolkata',
        'Asia/Kathmandu',
        'Europe/London',
        'America/New_York',
        'Australia/Sydney',
      ]),
    );
  });
});

describe('preference guards', () => {
  it('recognises every high-latitude rule and nothing else', () => {
    for (const rule of HIGH_LATITUDE_RULES) {
      expect(isHighLatitudeRule(rule)).toBe(true);
    }
    expect(isHighLatitudeRule('middle')).toBe(false);
    expect(isHighLatitudeRule(null)).toBe(false);
  });

  it('accepts location and fixed timezone shapes only', () => {
    expect(isTimezonePreference({ mode: 'location' })).toBe(true);
    expect(isTimezonePreference({ mode: 'fixed', zone: 'Asia/Jakarta' })).toBe(true);
    expect(isTimezonePreference({ mode: 'fixed' })).toBe(false);
    expect(isTimezonePreference({ mode: 'elsewhere' })).toBe(false);
    expect(isTimezonePreference(null)).toBe(false);
  });

  it('validates IANA zones with Intl and rejects junk', () => {
    expect(isValidIanaZone('UTC')).toBe(true);
    expect(isValidIanaZone('Asia/Jakarta')).toBe(true);
    expect(isValidIanaZone('America/New_York')).toBe(true);
    expect(isValidIanaZone('Asia/Jakarta ')).toBe(true);
    expect(isValidIanaZone('Mars/Olympus')).toBe(false);
    expect(isValidIanaZone('Not A Zone')).toBe(false);
    expect(isValidIanaZone('')).toBe(false);
    expect(isValidIanaZone('   ')).toBe(false);
  });
});
