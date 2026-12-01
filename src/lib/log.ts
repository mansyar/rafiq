import { invoke } from '@tauri-apps/api/core';

import { todayDateString } from './prayer';

// ── Types mirrored from Rust ──────────────────────────────────────────────

/** The five obligatory prayers — the only loggable ones (sunrise excluded). */
export type LoggablePrayer = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export const LOGGABLE_PRAYERS: readonly LoggablePrayer[] = [
  'fajr',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
] as const;

export type LogStatus = 'on_time' | 'qada';

export interface LogEntry {
  /** Local calendar date the prayer belongs to (YYYY-MM-DD). */
  log_date: string;
  prayer: LoggablePrayer;
  /** Instant the prayer was logged (RFC3339 UTC). */
  logged_at: string;
  status: LogStatus;
}

export interface Streaks {
  current: number;
  best: number;
}

export interface MonthlySummary {
  days_elapsed: number;
  complete_days: number;
  completion_pct: number;
  on_time: number;
  qada: number;
  missed: number;
  on_time_pct: number;
  qada_pct: number;
  missed_pct: number;
}

export interface PrayerLogMonth {
  entries: LogEntry[];
  summary: MonthlySummary;
}

export interface LogAnalytics {
  streaks: Streaks;
  month: MonthlySummary;
}

/** A selected Gregorian calendar month using a 1-based month number. */
export interface LogMonth {
  year: number;
  month: number;
}

/** Type guard for prayer names arriving from scheduler events / user input. */
export function isLoggablePrayer(value: string): value is LoggablePrayer {
  return (LOGGABLE_PRAYERS as readonly string[]).includes(value);
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Local YYYY-MM-DD strings for the retroactive logging window:
 * `count` days ending today, oldest first (last element = today). When
 * `timeZone` is given, "today" and the preceding days are the resolved
 * location's calendar dates rather than the device's.
 */
export function logWindowDates(count = 7, now = new Date(), timeZone?: string): string[] {
  const today = todayDateString(now, timeZone);
  const [year, month, day] = today.split('-').map(Number);
  // Calendar-label arithmetic in UTC: subtracting durations from a zoned
  // instant breaks across DST changes.
  const todayUtc = Date.UTC(year, month - 1, day);
  const dates: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    dates.push(new Date(todayUtc - i * 86_400_000).toISOString().slice(0, 10));
  }
  return dates;
}

/** Returns the local calendar month containing `now`. */
export function todayLogMonth(now = new Date()): LogMonth {
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

/** Shifts a month by a signed number of calendar months. */
export function shiftLogMonth(month: LogMonth, offset: number): LogMonth {
  const monthIndex = month.year * 12 + month.month - 1 + offset;
  const year = Math.floor(monthIndex / 12);
  const monthNumber = (((monthIndex % 12) + 12) % 12) + 1;
  return { year, month: monthNumber };
}

/** Whether the selected month is the local month containing `today`. */
export function isCurrentLogMonth(month: LogMonth, today = new Date()): boolean {
  const current = todayLogMonth(today);
  return month.year === current.year && month.month === current.month;
}

/** Whether the next-month control should be enabled for the selected month. */
export function canAdvanceLogMonth(month: LogMonth, today = new Date()): boolean {
  const current = todayLogMonth(today);
  return month.year < current.year || (month.year === current.year && month.month < current.month);
}

/**
 * Inclusive local dates for a selected month. Past months include their full
 * calendar range; the current month ends at today and future months are empty.
 */
export function getLogMonthDates(month: LogMonth, today = new Date()): string[] {
  const current = todayLogMonth(today);
  const isFuture =
    month.year > current.year || (month.year === current.year && month.month > current.month);
  if (isFuture) return [];

  const lastDay = isCurrentLogMonth(month, today)
    ? today.getDate()
    : new Date(month.year, month.month, 0).getDate();
  return Array.from({ length: lastDay }, (_, index) => {
    const day = index + 1;
    return `${month.year}-${pad2(month.month)}-${pad2(day)}`;
  });
}

/** Every local calendar date in a selected month, including future dates. */
export function getLogMonthCalendarDates(month: LogMonth): string[] {
  const lastDay = new Date(month.year, month.month, 0).getDate();
  return Array.from({ length: lastDay }, (_, index) => {
    const day = index + 1;
    return `${month.year}-${pad2(month.month)}-${pad2(day)}`;
  });
}

const PRAYER_LOG_QUERY_ROOT = ['prayer-log'] as const;
const LOG_ANALYTICS_QUERY_ROOT = ['log-analytics'] as const;

/** Stable query keys shared by the weekly and selected-month log surfaces. */
export const logQueryKeys = {
  all: PRAYER_LOG_QUERY_ROOT,
  range: (from: string, to: string) => [...PRAYER_LOG_QUERY_ROOT, 'range', from, to] as const,
  month: (year: number, month: number, today: string) =>
    [...PRAYER_LOG_QUERY_ROOT, 'month', year, month, today] as const,
  analyticsAll: LOG_ANALYTICS_QUERY_ROOT,
  analytics: (today: string) => [...LOG_ANALYTICS_QUERY_ROOT, today] as const,
};

/** Cell state for the 7-day grid: the stored status, or 'missed' when unlogged. */
export function prayerStatus(
  entries: readonly LogEntry[],
  date: string,
  prayer: LoggablePrayer,
): 'on_time' | 'qada' | 'missed' {
  const entry = entries.find((e) => e.log_date === date && e.prayer === prayer);
  return entry ? entry.status : 'missed';
}

// ── Tauri invoke wrappers ─────────────────────────────────────────────────

/**
 * Logs a prayer. `loggedAt` (RFC3339 UTC) is the moment the user actually
 * acted (e.g. tapped "Prayed"); on-time vs qada is decided on the Rust side
 * at that instant. Defaults to now when omitted.
 */
export async function logPrayer(
  prayer: LoggablePrayer,
  logDate: string, // YYYY-MM-DD (local)
  loggedAt?: string,
): Promise<LogEntry> {
  return invoke<LogEntry>('log_prayer', {
    prayer,
    logDate,
    loggedAt: loggedAt ?? new Date().toISOString(),
  });
}

/** Deletes a log entry; resolves to the number of rows removed (0 or 1). */
export async function deleteLogEntry(logDate: string, prayer: LoggablePrayer): Promise<number> {
  return invoke<number>('delete_log_entry', { logDate, prayer });
}

/** Inclusive range query, ordered by date then prayer order. */
export async function getPrayerLog(from: string, to: string): Promise<LogEntry[]> {
  return invoke<LogEntry[]>('get_prayer_log', { from, to });
}

/** Returns stored entries and aggregate metrics for a selected calendar month. */
export async function getLogMonth(year: number, month: number): Promise<PrayerLogMonth> {
  return invoke<PrayerLogMonth>('get_log_month', { year, month });
}

/** Streaks + current-month analytics for the local today. */
export async function getLogAnalytics(): Promise<LogAnalytics> {
  return invoke<LogAnalytics>('get_log_analytics');
}
