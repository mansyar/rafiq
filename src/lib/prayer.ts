import { queryOptions } from '@tanstack/react-query';
import { invoke } from '@tauri-apps/api/core';

// ── Types mirrored from Rust ──────────────────────────────────────────────

export type CalculationMethod =
  | 'muslim_world_league'
  | 'isna'
  | 'egyptian'
  | 'umm_al_qura'
  | 'karachi'
  | 'tehran'
  | 'jafari';

export const CALCULATION_METHODS: readonly CalculationMethod[] = [
  'muslim_world_league',
  'isna',
  'egyptian',
  'umm_al_qura',
  'karachi',
  'tehran',
  'jafari',
] as const;

export const DEFAULT_CALCULATION_METHOD: CalculationMethod = 'muslim_world_league';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface PrayerTimes {
  fajr: string;
  sunrise: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

export interface City {
  id: string;
  name: string;
  country: string;
  country_code: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface Location {
  city_id?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export type PrayerName = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

// ── Tauri invoke wrappers ─────────────────────────────────────────────────

export async function getPrayerTimes(params: {
  date: string; // YYYY-MM-DD
  coordinates: Coordinates;
  method?: CalculationMethod | null;
}): Promise<PrayerTimes> {
  return invoke<PrayerTimes>('get_prayer_times', {
    date: params.date,
    coordinates: params.coordinates,
    method: params.method ?? null,
  });
}

export async function getLocation(): Promise<Location | null> {
  return invoke<Location | null>('get_location');
}

export async function setLocation(location: Location): Promise<void> {
  await invoke('set_location', { location });
}

export async function searchCities(query: string, limit?: number): Promise<City[]> {
  return invoke<City[]>('search_cities', { query, limit: limit ?? null });
}

export async function getCityById(cityId: string): Promise<City | null> {
  return invoke<City | null>('get_city_by_id', { cityId });
}

export type TimezoneSource = 'city' | 'manual_device' | 'utc_fallback' | 'override';

export interface ResolvedLocation {
  city: City | null;
  latitude: number;
  longitude: number;
  timezone: string;
  location_timezone: string;
  timezone_source: TimezoneSource;
  location_timezone_source: TimezoneSource;
  timezone_fallback: boolean;
}

export async function getResolvedLocation(): Promise<ResolvedLocation | null> {
  return invoke<ResolvedLocation | null>('get_resolved_location');
}

export const RESOLVED_LOCATION_QUERY_KEY = ['resolved-location'] as const;

/**
 * Shared freshness policy. `get_resolved_location` is a local IPC read, so a
 * five-minute cache would delay device-timezone updates for manual coordinates.
 */
export function resolvedLocationQueryOptions() {
  return queryOptions({
    queryKey: RESOLVED_LOCATION_QUERY_KEY,
    queryFn: getResolvedLocation,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}

export async function getScheduledNextPrayer(): Promise<{ prayer: string; time: string } | null> {
  return invoke<{ prayer: string; time: string } | null>('get_next_prayer');
}

export async function triggerTestPrayer(
  prayer?: string,
): Promise<{ prayer: string; time: string }> {
  return invoke<{ prayer: string; time: string }>('trigger_test_prayer', {
    prayer: prayer ?? null,
  });
}

export async function reschedulePrayerNotifications(): Promise<void> {
  await invoke('reschedule_prayer_notifications');
}

export async function getSetting(key: string): Promise<string | null> {
  return invoke<string | null>('get_setting', { key });
}

export async function setSetting(key: string, value: string): Promise<void> {
  await invoke('set_setting', { key, value });
}

export async function getCalculationMethod(): Promise<CalculationMethod> {
  const raw = await getSetting('prayer_calculation_method');
  if (raw && (CALCULATION_METHODS as readonly string[]).includes(raw)) {
    return raw as CalculationMethod;
  }
  return DEFAULT_CALCULATION_METHOD;
}

export async function setCalculationMethod(method: CalculationMethod): Promise<void> {
  await setSetting('prayer_calculation_method', method);
}

// ── Toggles (persisted as "1"/"0" or "true"/"false" — tolerant read) ───────

export async function getNotificationEnabled(): Promise<boolean> {
  const raw = await getSetting('notification_enabled');
  if (raw === null || raw === undefined) return true; // default enabled
  return raw === '1' || raw === 'true' || raw === 'enabled';
}

export async function setNotificationEnabled(enabled: boolean): Promise<void> {
  await setSetting('notification_enabled', enabled ? '1' : '0');
}

export async function getAdhanEnabled(): Promise<boolean> {
  const raw = await getSetting('adhan_enabled');
  if (raw === null || raw === undefined) return true;
  return raw === '1' || raw === 'true' || raw === 'enabled';
}

export async function setAdhanEnabled(enabled: boolean): Promise<void> {
  await setSetting('adhan_enabled', enabled ? '1' : '0');
}

// ── Pre-prayer reminder lead (persisted as an integer string of minutes) ────

/** Largest reminder lead, in minutes; larger values clamp to this. */
export const MAX_REMINDER_LEAD_MINUTES = 60;

/**
 * Normalizes a reminder lead to `0` (off) or `1..=60`. Non-finite, negative,
 * or zero values are off; fractional values truncate; values above the cap
 * clamp (FR-1).
 */
export function clampReminderLeadMinutes(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(Math.trunc(value), MAX_REMINDER_LEAD_MINUTES);
}

/**
 * Reads the persisted reminder lead in minutes. Absent, unparseable, zero, or
 * negative values mean off; values above the cap clamp to 60, matching the
 * scheduler's tolerant read in Rust. Parsing is a strict integer parse
 * (matching Rust `i64` parsing): non-integer strings such as `"10.5"` are
 * off rather than truncated.
 */
export async function getReminderLeadMinutes(): Promise<number> {
  const raw = await getSetting('reminder_lead_minutes');
  if (raw === null || raw === undefined) return 0;
  const trimmed = raw.trim();
  if (!/^[+-]?\d+$/.test(trimmed)) return 0;
  return clampReminderLeadMinutes(Number(trimmed));
}

/**
 * Asks the Rust notification-permission command (FR-5). Returns whether
 * permission is granted; failures surface to the caller so the settings UI
 * can show its error alert and the save is not treated as successful.
 */
export async function requestNotificationPermission(): Promise<boolean> {
  return invoke<boolean>('request_notification_permission');
}

/**
 * Persists the reminder lead (clamped to `0..=60`), asks for notification
 * permission when enabling a positive lead, then reschedules so the new
 * lead takes effect immediately (FR-4, FR-5). Turning the reminder off
 * never asks for permission. Rescheduling runs even when the permission
 * request fails (the lead is already persisted, so the scheduler must
 * reflect it); the permission error still propagates to the caller.
 */
export async function setReminderLeadMinutes(minutes: number): Promise<void> {
  const lead = clampReminderLeadMinutes(minutes);
  await setSetting('reminder_lead_minutes', String(lead));
  try {
    if (lead > 0) {
      await requestNotificationPermission();
    }
  } finally {
    await reschedulePrayerNotifications();
  }
}

// ── Helpers (logic-bearing, unit-tested) ───────────────────────────────────

/**
 * Returns today's date as `YYYY-MM-DD` in the given IANA zone, or in local time
 * when no zone is supplied.
 */
export function todayDateString(now = new Date(), timeZone?: string): string {
  if (timeZone) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    return `${part('year')}-${part('month')}-${part('day')}`;
  }
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats an RFC3339 UTC instant (`2025-08-20T10:07:00Z`) to localized `HH:mm`
 * in the explicit IANA `timeZone` — never the host zone.
 */
export function formatPrayerTime(
  isoString: string,
  locale: string | undefined,
  timeZone: string,
): string {
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return new Intl.DateTimeFormat(locale, {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(date);
  } catch {
    return isoString;
  }
}

/** Ordered prayer keys for display and next-prayer calculation. */
export const PRAYER_ORDER: readonly PrayerName[] = [
  'fajr',
  'sunrise',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
] as const;

export const PRAYER_ORDER_WITHOUT_SUNRISE: readonly PrayerName[] = [
  'fajr',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
] as const;

/**
 * Returns the next upcoming prayer (from `PRAYER_ORDER_WITHOUT_SUNRISE`) after `now`.
 * If all today's prayers have passed, returns `null` (caller may show fajr tomorrow).
 */
export function getNextPrayer(
  times: PrayerTimes,
  now = new Date(),
  opts?: { includeSunrise?: boolean },
): { name: PrayerName; time: string } | null {
  const order = opts?.includeSunrise ? PRAYER_ORDER : PRAYER_ORDER_WITHOUT_SUNRISE;
  let next: { name: PrayerName; time: string; date: Date } | null = null;

  for (const name of order) {
    const iso = times[name];
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) continue;
    if (date.getTime() > now.getTime()) {
      if (next === null || date.getTime() < next.date.getTime()) {
        next = { name, time: iso, date };
      }
    }
  }
  if (!next) return null;
  return { name: next.name, time: next.time };
}

/** Returns `true` when `isoString` (UTC) is in the past relative to `now`. */
export function isPast(isoString: string, now = new Date()): boolean {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return false;
  return d.getTime() < now.getTime();
}

/**
 * Lightweight runtime check for calculation method.
 * Justification: persisted `prayer_calculation_method` is an untrusted string from storage; cast is required to narrow to `CalculationMethod`.
 */
export function isCalculationMethod(value: unknown): value is CalculationMethod {
  return typeof value === 'string' && (CALCULATION_METHODS as readonly string[]).includes(value);
}
