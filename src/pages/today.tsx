import { useQuery } from '@tanstack/react-query';
import { BellOff, Check } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { DailyReflectionCard } from '@/components/daily-reflection-card';
import { QueryError } from '@/components/query-error';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { UpcomingEventsStrip } from '@/components/upcoming-events-strip';
import {
  formatPrayerTime,
  getCalculationMethod,
  getNextPrayer,
  getPrayerTimes,
  type PrayerName,
  type PrayerTimes,
  resolvedLocationQueryOptions,
  todayDateString,
} from '@/lib/prayer';
import {
  formatCountdown,
  getCountdownBoundaryKey,
  getCountdownState,
  nextDateString,
  useNow,
} from '@/lib/prayer-countdown';
import { getPrayerPreferences, PRAYER_PREFERENCES_QUERY_KEY } from '@/lib/prayer-preferences';
import { cn } from '@/lib/utils';

const DISPLAY_ORDER: readonly PrayerName[] = [
  'fajr',
  'sunrise',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
] as const;

function useTodayQuery() {
  const { i18n } = useTranslation();

  const resolved = useQuery(resolvedLocationQueryOptions());

  const method = useQuery({
    queryKey: ['prayer-method'],
    queryFn: getCalculationMethod,
    staleTime: 1000 * 60 * 60,
  });

  const preferences = useQuery({
    queryKey: PRAYER_PREFERENCES_QUERY_KEY,
    queryFn: getPrayerPreferences,
    staleTime: 1000 * 60 * 5,
  });

  const date = todayDateString(new Date(), resolved.data?.timezone);

  const times = useQuery({
    queryKey: ['prayer-times', date, resolved.data, method.data],
    enabled: !!resolved.data && !!method.data,
    queryFn: async () => {
      if (!resolved.data) throw new Error('no location');
      return getPrayerTimes({
        date,
        coordinates: { latitude: resolved.data.latitude, longitude: resolved.data.longitude },
        method: method.data ?? null,
      });
    },
    staleTime: 1000 * 60 * 60, // cache for an hour; recompute on date change
  });

  const tomorrowDate = nextDateString(date);

  const tomorrowTimes = useQuery({
    queryKey: ['prayer-times', tomorrowDate, resolved.data, method.data],
    enabled: !!resolved.data && !!method.data,
    queryFn: async () => {
      if (!resolved.data) throw new Error('no location');
      return getPrayerTimes({
        date: tomorrowDate,
        coordinates: { latitude: resolved.data.latitude, longitude: resolved.data.longitude },
        method: method.data ?? null,
      });
    },
    staleTime: 1000 * 60 * 60,
  });

  return { resolved, method, preferences, times, tomorrowTimes, date, locale: i18n.language };
}

const RING_RADIUS = 46;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function NextPrayerHero(props: {
  times: PrayerTimes;
  tomorrowTimes?: PrayerTimes | null;
  locale: string;
  timeZone: string;
  onBoundaryChange?: (boundaryKey: string, now: Date) => void;
}) {
  const { t } = useTranslation();
  const now = useNow(1000);
  const state = getCountdownState({
    times: props.times,
    tomorrowTimes: props.tomorrowTimes ?? null,
    now,
  });

  // Notify the parent only when the countdown crosses a boundary (prayer
  // change or local midnight), so the list/date recompute then — not every tick.
  const boundaryKey = getCountdownBoundaryKey({
    now,
    timeZone: props.timeZone,
    target: state.target,
  });
  const onBoundaryChange = props.onBoundaryChange;
  // biome-ignore lint/correctness/useExhaustiveDependencies: notify only on boundary change, not every tick
  useEffect(() => {
    onBoundaryChange?.(boundaryKey, now);
  }, [boundaryKey]);

  const eyebrow = state.completed ? t('today.allCompleted') : t('today.nextPrayerLabel');
  const prayerLabel = state.target ? t(`prayer.${state.target.name}` as const) : null;
  const countdown =
    state.secondsRemaining !== null ? formatCountdown(state.secondsRemaining) : null;
  const percent = Math.round(state.progress * 100);

  const subLineParts: string[] = [];
  if (state.target && !state.completed) {
    subLineParts.push(
      t('today.nextPrayer', {
        name: prayerLabel ?? '',
        time: formatPrayerTime(state.target.time, props.locale, props.timeZone),
      }),
    );
  }
  if (countdown) {
    subLineParts.push(
      state.completed
        ? `${t('today.countdownIn', { countdown })} • ${t('today.tomorrow')}`
        : t('today.countdownIn', { countdown }),
    );
  }

  return (
    <div className="flex items-center justify-between gap-4 rounded-xl bg-gradient-to-br from-emerald-100 via-emerald-50 to-gold-50 p-6 ring-1 ring-emerald-200 dark:from-emerald-950 dark:via-emerald-900/70 dark:to-gold-950/60 dark:ring-emerald-800">
      <div className="min-w-0 space-y-1">
        <p className="text-xs font-semibold tracking-widest text-emerald-700 uppercase dark:text-emerald-300">
          {eyebrow}
        </p>
        {state.target && prayerLabel ? (
          <>
            <p className="font-heading text-3xl leading-tight text-ink-900 dark:text-ink-50">
              {prayerLabel}
            </p>
            <time
              dateTime={state.target.time}
              className="block text-5xl font-semibold tabular-nums text-ink-900 dark:text-ink-50"
            >
              {formatPrayerTime(state.target.time, props.locale, props.timeZone)}
            </time>
          </>
        ) : null}
        {subLineParts.length > 0 && (
          <p className="text-sm text-emerald-900/80 dark:text-emerald-100/80">
            {subLineParts.join(' • ')}
          </p>
        )}
      </div>
      <div className="relative size-[108px] shrink-0" aria-hidden="true">
        <svg
          viewBox="0 0 108 108"
          className="size-[108px] -rotate-90"
          focusable="false"
          aria-hidden="true"
        >
          <circle
            cx="54"
            cy="54"
            r={RING_RADIUS}
            fill="none"
            strokeWidth="8"
            className="stroke-emerald-200 dark:stroke-emerald-800"
          />
          <circle
            cx="54"
            cy="54"
            r={RING_RADIUS}
            fill="none"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={RING_CIRCUMFERENCE * (1 - state.progress)}
            className="stroke-emerald-600 transition-[stroke-dashoffset] duration-500 motion-reduce:transition-none dark:stroke-emerald-400"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-lg font-semibold tabular-nums text-emerald-800 dark:text-emerald-200">
          {percent}%
        </span>
      </div>
    </div>
  );
}

export function Today() {
  const { t } = useTranslation();
  const { resolved, method, preferences, times, tomorrowTimes, date, locale } = useTodayQuery();

  // Boundary state reported by the hero's per-second tick, but only updated
  // when the countdown crosses a prayer boundary or local midnight. The
  // `now` snapshot recomputes `next`/`isDone` below and, by triggering this
  // rerender, lets `useTodayQuery` re-derive the location-local date.
  const [boundary, setBoundary] = useState<{ key: string; now: number }>(() => ({
    key: '',
    now: Date.now(),
  }));
  const handleBoundaryChange = useCallback((key: string, now: Date) => {
    setBoundary((prev) => (prev.key === key ? prev : { key, now: now.getTime() }));
  }, []);

  const isLoading = resolved.isLoading || method.isLoading || times.isLoading;
  const isError = resolved.isError || method.isError || times.isError;
  const errorMessage =
    (times.error as Error | undefined)?.message ??
    (resolved.error as Error | undefined)?.message ??
    (method.error as Error | undefined)?.message ??
    null;

  // Next prayer computed only when times are available, as of the last
  // countdown boundary reported by the hero.
  const next = times.data ? getNextPrayer(times.data as PrayerTimes, new Date(boundary.now)) : null;

  // Location label
  let locationLabel: string | null = null;
  if (resolved.data) {
    if (resolved.data.city) {
      locationLabel = `${resolved.data.city.name}, ${resolved.data.city.country}`;
    } else {
      locationLabel = t('today.manualFallback', {
        lat: resolved.data.latitude.toFixed(4),
        lon: resolved.data.longitude.toFixed(4),
      });
    }
  }

  const methodLabel = method.data ? t(`settings.methods.${method.data}` as const) : null;

  const timeZone = resolved.data?.timezone ?? 'UTC';

  let timezoneLabel: string | null = null;
  if (resolved.data) {
    if (resolved.data.timezone_source === 'override') {
      timezoneLabel = t('today.overrideTimezone', { zone: resolved.data.timezone });
    } else if (resolved.data.timezone_fallback) {
      const savedZone =
        preferences.data?.timezone.mode === 'fixed'
          ? preferences.data.timezone.zone
          : resolved.data.location_timezone;
      timezoneLabel = t('today.timezoneFallback', {
        zone: savedZone,
        location: resolved.data.location_timezone,
      });
    } else if (resolved.data.timezone_source === 'city') {
      timezoneLabel = resolved.data.timezone;
    } else if (resolved.data.timezone_source === 'manual_device') {
      timezoneLabel = t('today.deviceTimezone', { zone: resolved.data.timezone });
    } else {
      timezoneLabel = t('today.utcFallback');
    }
  }

  return (
    <section aria-labelledby="page-today" className="space-y-6">
      <div>
        <h1 id="page-today" className="font-heading text-2xl">
          {t('page.today.title')}
        </h1>
        <p className="text-sm text-muted-foreground">{t('page.today.subtitle')}</p>
      </div>

      {times.data && (
        <NextPrayerHero
          times={times.data as PrayerTimes}
          tomorrowTimes={tomorrowTimes.data as PrayerTimes | undefined}
          locale={locale}
          timeZone={timeZone}
          onBoundaryChange={handleBoundaryChange}
        />
      )}
      {/* Meta: location + method */}
      <div className="flex flex-col gap-1 text-xs text-muted-foreground">
        <p className="flex items-center gap-2">
          <span className="font-medium text-ink-700 dark:text-ink-100">{t('today.location')}:</span>
          {resolved.isLoading ? (
            <span className="text-muted-foreground">{t('today.loading')}</span>
          ) : locationLabel ? (
            <span>{locationLabel}</span>
          ) : (
            <span className="text-muted-foreground">{t('today.notSet')}</span>
          )}
        </p>
        <p className="flex items-center gap-2">
          <span className="font-medium text-ink-700 dark:text-ink-100">{t('today.method')}:</span>
          {method.isLoading ? (
            <span className="text-muted-foreground">…</span>
          ) : methodLabel ? (
            <span>{methodLabel}</span>
          ) : null}
        </p>
        {timezoneLabel && (
          <p className="flex items-center gap-2">
            <span className="font-medium text-ink-700 dark:text-ink-100">
              {t('today.timezone')}:
            </span>
            <span>{timezoneLabel}</span>
          </p>
        )}
      </div>

      {/* States */}
      {!resolved.data && !isLoading && !isError && (
        <div className="rounded-md border border-gold-200 bg-gold-50 p-4 text-sm dark:border-gold-900 dark:bg-gold-950/30">
          <p className="text-ink-800 dark:text-ink-100">{t('today.notSet')}</p>
          <Link
            to="/settings"
            className="mt-2 inline-flex text-sm font-medium text-gold-700 underline-offset-4 hover:underline dark:text-gold-300"
          >
            {t('settings.location')} →
          </Link>
        </div>
      )}

      {isLoading && (
        <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
          {t('today.loading')}
        </p>
      )}

      {isError && (
        <QueryError
          message={t('today.error', { message: errorMessage ?? '' })}
          onRetry={() => {
            void resolved.refetch();
            void method.refetch();
            void times.refetch();
            void tomorrowTimes.refetch();
          }}
          retrying={
            resolved.isFetching || method.isFetching || times.isFetching || tomorrowTimes.isFetching
          }
        />
      )}

      {/* Two-column body: prayer list left, reflection + events right */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.55fr_1fr]">
        {times.data && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-semibold tracking-wide text-ink-600 dark:text-ink-200">
                {t('today.prayerTimes')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul
                aria-label={t('today.prayerTimes')}
                className="divide-y divide-border overflow-hidden rounded-lg border"
              >
                {DISPLAY_ORDER.map((name) => {
                  const iso = (times.data as PrayerTimes)[name];
                  const isNext = next?.name === name;
                  const isDone = !isNext && new Date(iso).getTime() <= boundary.now;
                  const timeLabel = formatPrayerTime(iso, locale, timeZone);
                  const prayerLabel = t(`prayer.${name}` as const);
                  const reminderOff =
                    name !== 'sunrise' && preferences.data?.prayers[name] === false;
                  return (
                    <li
                      key={name}
                      aria-current={isNext ? 'true' : undefined}
                      className={cn(
                        'flex items-center justify-between px-4 py-3 text-base transition-colors',
                        isNext
                          ? 'bg-gold-50 font-medium text-ink-900 ring-inset dark:bg-gold-900/20 dark:text-ink-50'
                          : 'bg-card hover:bg-muted/50',
                      )}
                    >
                      <span
                        className={cn(
                          'flex items-center gap-2',
                          isNext && 'text-gold-700 dark:text-gold-200',
                        )}
                      >
                        {isNext && (
                          <span
                            aria-hidden="true"
                            className="size-1.5 shrink-0 rounded-full bg-gold-500 animate-pulse"
                          />
                        )}
                        {isDone && (
                          <Check
                            aria-hidden="true"
                            className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                          />
                        )}
                        {prayerLabel}
                        {isDone && <span className="sr-only">{t('today.done')}</span>}
                        {reminderOff && (
                          <span
                            role="img"
                            aria-label={t('today.reminderOff', { name: prayerLabel })}
                            className="text-muted-foreground"
                          >
                            <BellOff aria-hidden="true" className="h-4 w-4" />
                          </span>
                        )}
                      </span>
                      <time
                        dateTime={iso}
                        className={cn(
                          'text-base tabular-nums',
                          isNext && 'text-lg font-semibold text-gold-700 dark:text-gold-200',
                        )}
                      >
                        {timeLabel}
                      </time>
                    </li>
                  );
                })}
              </ul>

              {/* Footnote: active timezone and location-local date */}
              {resolved.data && (
                <p className="mt-3 text-xs text-muted-foreground">
                  {resolved.data.timezone} • {date}
                </p>
              )}
            </CardContent>
          </Card>
        )}

        <div className="space-y-6">
          <DailyReflectionCard />
          <UpcomingEventsStrip />
        </div>
      </div>
    </section>
  );
}
