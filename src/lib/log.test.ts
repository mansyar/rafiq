import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.fn();

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

import * as log from './log';
import {
  isLoggablePrayer,
  LOGGABLE_PRAYERS,
  type LogEntry,
  logWindowDates,
  type MonthlySummary,
  prayerStatus,
} from './log';

type LogMonth = { year: number; month: number };
type PrayerLogMonth = { entries: LogEntry[]; summary: MonthlySummary };
type MonthHelpers = {
  canAdvanceLogMonth(month: LogMonth, today?: Date): boolean;
  getLogMonth(year: number, month: number): Promise<PrayerLogMonth>;
  getLogMonthCalendarDates(month: LogMonth): string[];
  getLogMonthDates(month: LogMonth, today?: Date): string[];
  isCurrentLogMonth(month: LogMonth, today?: Date): boolean;
  logQueryKeys: {
    all: readonly ['prayer-log'];
    range(from: string, to: string): readonly unknown[];
    month(year: number, month: number, today: string): readonly unknown[];
    analyticsAll: readonly ['log-analytics'];
    analytics(today: string): readonly unknown[];
  };
  shiftLogMonth(month: LogMonth, offset: number): LogMonth;
  todayLogMonth(now?: Date): LogMonth;
};
const monthHelpers = log as typeof log & MonthHelpers;

function entry(logDate: string, prayer: string, status: 'on_time' | 'qada' = 'on_time'): LogEntry {
  return {
    log_date: logDate,
    prayer: prayer as LogEntry['prayer'],
    logged_at: `${logDate}T12:00:00Z`,
    status,
  };
}

describe('isLoggablePrayer', () => {
  it('accepts the five obligatory prayers', () => {
    for (const prayer of LOGGABLE_PRAYERS) {
      expect(isLoggablePrayer(prayer)).toBe(true);
    }
  });

  it('rejects sunrise (non-obligatory) and unknown names', () => {
    expect(isLoggablePrayer('sunrise')).toBe(false);
    expect(isLoggablePrayer('midnight')).toBe(false);
    expect(isLoggablePrayer('')).toBe(false);
  });
});

describe('logWindowDates', () => {
  it('returns 7 local dates ending today, oldest first', () => {
    // 2026-08-20 (local), 03:00 — before today's first prayer window matters here
    expect(logWindowDates(7, new Date(2026, 7, 20, 3, 0))).toEqual([
      '2026-08-14',
      '2026-08-15',
      '2026-08-16',
      '2026-08-17',
      '2026-08-18',
      '2026-08-19',
      '2026-08-20',
    ]);
  });

  it('rolls back across a month boundary', () => {
    expect(logWindowDates(7, new Date(2026, 7, 2, 12, 0))).toEqual([
      '2026-07-27',
      '2026-07-28',
      '2026-07-29',
      '2026-07-30',
      '2026-07-31',
      '2026-08-01',
      '2026-08-02',
    ]);
  });

  it('uses the resolved location zone for the window end', () => {
    const instant = new Date('2026-08-20T17:30:00Z');

    // 00:30 on 21 August in Jakarta, still 20 August in Los Angeles.
    expect(logWindowDates(7, instant, 'Asia/Jakarta')).toEqual([
      '2026-08-15',
      '2026-08-16',
      '2026-08-17',
      '2026-08-18',
      '2026-08-19',
      '2026-08-20',
      '2026-08-21',
    ]);
    expect(logWindowDates(7, instant, 'America/Los_Angeles')).toEqual([
      '2026-08-14',
      '2026-08-15',
      '2026-08-16',
      '2026-08-17',
      '2026-08-18',
      '2026-08-19',
      '2026-08-20',
    ]);
  });

  it('respects a custom window size', () => {
    expect(logWindowDates(1, new Date(2026, 11, 31, 23, 59))).toEqual(['2026-12-31']);
  });
});

describe('prayerStatus', () => {
  it('returns the stored status for a logged (date, prayer)', () => {
    const entries = [entry('2026-08-20', 'fajr', 'on_time'), entry('2026-08-20', 'dhuhr', 'qada')];
    expect(prayerStatus(entries, '2026-08-20', 'fajr')).toBe('on_time');
    expect(prayerStatus(entries, '2026-08-20', 'dhuhr')).toBe('qada');
  });

  it('returns missed for unlogged cells and ignores other dates/prayers', () => {
    const entries = [entry('2026-08-19', 'fajr', 'on_time')];
    expect(prayerStatus(entries, '2026-08-20', 'fajr')).toBe('missed');
    expect(prayerStatus(entries, '2026-08-19', 'dhuhr')).toBe('missed');
    expect(prayerStatus([], '2026-08-20', 'isha')).toBe('missed');
  });
});

describe('selected log month helpers', () => {
  const today = new Date(2026, 7, 20, 12, 0);

  it('generates every date for a past month', () => {
    const dates = monthHelpers.getLogMonthDates({ year: 2026, month: 7 }, today);

    expect(dates).toHaveLength(31);
    expect(dates[0]).toBe('2026-07-01');
    expect(dates[dates.length - 1]).toBe('2026-07-31');
  });

  it('stops the current month at today and excludes future dates', () => {
    const dates = monthHelpers.getLogMonthDates({ year: 2026, month: 8 }, today);

    expect(dates).toHaveLength(20);
    expect(dates[dates.length - 1]).toBe('2026-08-20');
    expect(dates).not.toContain('2026-08-21');
  });

  it('generates the complete display calendar for a current month', () => {
    const dates = monthHelpers.getLogMonthCalendarDates({ year: 2026, month: 8 });

    expect(dates).toHaveLength(31);
    expect(dates[dates.length - 1]).toBe('2026-08-31');
  });

  it('handles leap-year February and rejects future months', () => {
    expect(
      monthHelpers.getLogMonthDates({ year: 2024, month: 2 }, new Date(2024, 2, 1)),
    ).toHaveLength(29);
    expect(monthHelpers.getLogMonthDates({ year: 2026, month: 9 }, today)).toEqual([]);
  });

  it('shifts across year boundaries and limits next navigation at today', () => {
    const january: LogMonth = { year: 2026, month: 1 };
    const december: LogMonth = { year: 2025, month: 12 };
    const august: LogMonth = { year: 2026, month: 8 };

    expect(monthHelpers.shiftLogMonth(january, -1)).toEqual(december);
    expect(monthHelpers.shiftLogMonth(december, 1)).toEqual(january);
    expect(monthHelpers.todayLogMonth(today)).toEqual(august);
    expect(monthHelpers.isCurrentLogMonth(august, today)).toBe(true);
    expect(monthHelpers.isCurrentLogMonth(december, today)).toBe(false);
    expect(monthHelpers.canAdvanceLogMonth(december, today)).toBe(true);
    expect(monthHelpers.canAdvanceLogMonth(august, today)).toBe(false);
  });
});

describe('selected log month query seam', () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it('passes the selected year and month to the Tauri command', async () => {
    const response: PrayerLogMonth = { entries: [], summary: {} as MonthlySummary };
    invokeMock.mockResolvedValue(response);

    await expect(monthHelpers.getLogMonth(2026, 7)).resolves.toBe(response);
    expect(invokeMock).toHaveBeenCalledWith('get_log_month', { year: 2026, month: 7 });
  });

  it('keeps log query keys stable and invalidatable by the log prefix', () => {
    expect(monthHelpers.logQueryKeys.all).toEqual(['prayer-log']);
    expect(monthHelpers.logQueryKeys.range('2026-07-01', '2026-07-31')).toEqual([
      'prayer-log',
      'range',
      '2026-07-01',
      '2026-07-31',
    ]);
    expect(monthHelpers.logQueryKeys.month(2026, 7, '2026-07-15')).toEqual([
      'prayer-log',
      'month',
      2026,
      7,
      '2026-07-15',
    ]);
    expect(monthHelpers.logQueryKeys.analyticsAll).toEqual(['log-analytics']);
    expect(monthHelpers.logQueryKeys.analytics('2026-08-20')).toEqual([
      'log-analytics',
      '2026-08-20',
    ]);
  });

  it('re-keys the month summary when the location date moves within the month', () => {
    expect(monthHelpers.logQueryKeys.month(2026, 9, '2026-09-02')).not.toEqual(
      monthHelpers.logQueryKeys.month(2026, 9, '2026-09-01'),
    );
  });
});
