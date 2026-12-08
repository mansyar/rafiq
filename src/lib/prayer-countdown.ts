import { useEffect, useState } from 'react';

import {
  getNextPrayer,
  PRAYER_ORDER,
  type PrayerName,
  type PrayerTimes,
  todayDateString,
} from '@/lib/prayer';

export interface CountdownTarget {
  name: PrayerName;
  time: string;
}

export interface CountdownState {
  /** Next prayer today, or tomorrow's Fajr after Isha; null when no target is known. */
  target: CountdownTarget | null;
  /** True once today's prayers have all passed (target is tomorrow's Fajr, if known). */
  completed: boolean;
  /** Raw seconds until the target; never negative. Null when no target is known. */
  secondsRemaining: number | null;
  /** Segment progress in [0, 1]; 0 before Fajr, 1 in the completed state. */
  progress: number;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * Pure countdown state for the Today hero, computed from the existing
 * prayer-times data. Ordering/de-duplication of the next prayer is delegated
 * to `getNextPrayer`; `tomorrowTimes` supplies tomorrow's Fajr once today is
 * complete. Progress is the segment between the latest display-order prayer
 * at/before `now` and the target.
 */
export function getCountdownState(args: {
  times: PrayerTimes;
  tomorrowTimes?: PrayerTimes | null;
  now: Date;
}): CountdownState {
  const { times, tomorrowTimes, now } = args;
  const nowMs = now.getTime();
  const next = getNextPrayer(times, now);

  if (next) {
    const targetMs = new Date(next.time).getTime();
    let segmentStartMs: number | null = null;
    for (const name of PRAYER_ORDER) {
      const ms = new Date(times[name]).getTime();
      if (Number.isNaN(ms)) continue;
      if (ms <= nowMs && (segmentStartMs === null || ms > segmentStartMs)) {
        segmentStartMs = ms;
      }
    }
    const progress =
      segmentStartMs === null || targetMs <= segmentStartMs
        ? 0
        : clamp01((nowMs - segmentStartMs) / (targetMs - segmentStartMs));
    return {
      target: next,
      completed: false,
      secondsRemaining: Math.max(0, Math.floor((targetMs - nowMs) / 1000)),
      progress,
    };
  }

  const fajrTime = tomorrowTimes?.fajr;
  const fajrMs = fajrTime ? new Date(fajrTime).getTime() : Number.NaN;
  if (!fajrTime || Number.isNaN(fajrMs)) {
    return { target: null, completed: true, secondsRemaining: null, progress: 1 };
  }
  return {
    target: { name: 'fajr', time: fajrTime },
    completed: true,
    secondsRemaining: Math.max(0, Math.floor((fajrMs - nowMs) / 1000)),
    progress: 1,
  };
}

/**
 * Identity of a countdown boundary: the location-local date of `now`, the
 * target prayer, and its instant. Stable while the hero ticks within one
 * segment; changes at a prayer boundary or at local midnight, which is when
 * the parent page must recompute its prayer list and date.
 */
export function getCountdownBoundaryKey(args: {
  now: Date;
  timeZone: string;
  target: CountdownTarget | null;
}): string {
  const { now, timeZone, target } = args;
  return `${todayDateString(now, timeZone)}|${target?.name ?? 'completed'}|${target?.time ?? ''}`;
}

/** Formats raw seconds as `H:MM:SS` (e.g. `1:23:45`); never negative. */
export function formatCountdown(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  return `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

/** The calendar date after a `YYYY-MM-DD` date string, as `YYYY-MM-DD`. */
export function nextDateString(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  parsed.setUTCDate(parsed.getUTCDate() + 1);
  return parsed.toISOString().slice(0, 10);
}

/**
 * Current time, re-evaluated every `intervalMs`. The interval is cleared on
 * unmount. Keep this state local to the ticking component (the Today hero) so
 * the rest of the page does not re-render every second.
 */
export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => {
      setNow(new Date());
    }, intervalMs);
    return () => {
      clearInterval(id);
    };
  }, [intervalMs]);
  return now;
}
