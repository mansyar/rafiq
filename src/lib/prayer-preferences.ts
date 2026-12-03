import { invoke } from '@tauri-apps/api/core';

// ── Types mirrored from Rust (`crates/rafiq-core/src/prayer/preferences.rs`) ─

export type PrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export type PrayerToggles = Record<PrayerKey, boolean>;

export type TimezonePreference = { mode: 'location' } | { mode: 'fixed'; zone: string };

export type HighLatitudeRule = 'middle_of_the_night' | 'seventh_of_the_night' | 'twilight_angle';

export interface PrayerPreferences {
  version: number;
  prayers: PrayerToggles;
  volume: number;
  timezone: TimezonePreference;
  high_latitude_rule: HighLatitudeRule;
}

/** Fields the UI may change. Absent fields keep their persisted value. */
export interface PrayerPreferencesPatch {
  prayers?: PrayerToggles;
  volume?: number;
  timezone?: TimezonePreference;
  high_latitude_rule?: HighLatitudeRule;
}

// ── Constants ────────────────────────────────────────────────────────────

/** The five daily prayers, in prayer order. */
export const PRAYER_KEYS: readonly PrayerKey[] = [
  'fajr',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
] as const;

export const HIGH_LATITUDE_RULES: readonly HighLatitudeRule[] = [
  'middle_of_the_night',
  'seventh_of_the_night',
  'twilight_angle',
] as const;

export const DEFAULT_PRAYER_PREFERENCES: PrayerPreferences = {
  version: 1,
  prayers: {
    fajr: true,
    dhuhr: true,
    asr: true,
    maghrib: true,
    isha: true,
  },
  volume: 100,
  timezone: { mode: 'location' },
  high_latitude_rule: 'middle_of_the_night',
};

/** Suggested IANA zones for the timezone datalist (validated on save). */
export const TIMEZONE_SUGGESTIONS: readonly string[] = [
  'UTC',
  'Asia/Jakarta',
  'Asia/Kolkata',
  'Asia/Kathmandu',
  'Europe/London',
  'America/New_York',
  'Australia/Sydney',
] as const;

export const PRAYER_PREFERENCES_QUERY_KEY = ['prayer-preferences'] as const;

// ── Tauri invoke wrappers ────────────────────────────────────────────────

export async function getPrayerPreferences(): Promise<PrayerPreferences> {
  return invoke<PrayerPreferences>('get_prayer_preferences');
}

export async function setPrayerPreferences(
  patch: PrayerPreferencesPatch,
): Promise<PrayerPreferences> {
  return invoke<PrayerPreferences>('set_prayer_preferences', { preferences: patch });
}

// ── Runtime guards ───────────────────────────────────────────────────────

export function isHighLatitudeRule(value: unknown): value is HighLatitudeRule {
  return typeof value === 'string' && (HIGH_LATITUDE_RULES as readonly string[]).includes(value);
}

export function isTimezonePreference(value: unknown): value is TimezonePreference {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  if (record.mode === 'location') return true;
  return record.mode === 'fixed' && typeof record.zone === 'string';
}

/** Returns `true` when `zone` is accepted by the platform's IANA database. */
export function isValidIanaZone(zone: string): boolean {
  const trimmed = zone.trim();
  if (trimmed.length === 0) return false;
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}
