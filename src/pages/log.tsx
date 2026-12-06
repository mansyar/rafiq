import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { QueryError } from '@/components/query-error';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  canAdvanceLogMonth,
  deleteLogEntry,
  getLogAnalytics,
  getLogMonth,
  getLogMonthCalendarDates,
  getPrayerLog,
  type LogEntry,
  type LoggablePrayer,
  type LogMonth,
  logPrayer,
  logQueryKeys,
  logWindowDates,
  prayerStatus,
  shiftLogMonth,
} from '@/lib/log';
import {
  getCalculationMethod,
  getPrayerTimes,
  isPast,
  resolvedLocationQueryOptions,
  todayDateString,
} from '@/lib/prayer';

const PRAYERS: readonly LoggablePrayer[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

/** Local weekday letter for a YYYY-MM-DD date (0=Sun). */
function weekdayLetter(date: string, locale: string): string {
  const d = new Date(`${date}T00:00:00`);
  return d.toLocaleDateString(locale, { weekday: 'narrow' });
}

function dayLabel(date: string, locale: string): string {
  const d = new Date(`${date}T00:00:00`);
  return d.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}

function monthLabel(month: LogMonth, locale: string): string {
  return new Date(month.year, month.month - 1, 1).toLocaleDateString(locale, {
    month: 'long',
    year: 'numeric',
  });
}

function monthFromDateString(date: string): LogMonth {
  const [year, month] = date.split('-').map(Number);
  return { year, month };
}

type HistoryCellStatus = 'on_time' | 'qada' | 'missed' | 'unavailable';

const HISTORY_STATUS_GLYPHS: Record<HistoryCellStatus, string> = {
  on_time: '✓',
  qada: 'Q',
  missed: '—',
  unavailable: '·',
};

function historyCellStatus(
  entries: readonly LogEntry[],
  date: string,
  prayer: LoggablePrayer,
  today: string,
): HistoryCellStatus {
  if (date > today) return 'unavailable';
  return prayerStatus(entries, date, prayer);
}

export function LogPage() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const locationQuery = useQuery(resolvedLocationQueryOptions());
  // The log is keyed by the resolved location's calendar date, which may
  // differ from the device date (FR-5/AC-4). Date-keyed queries wait for the
  // location to settle, then use its date (or the device date on failure).
  const timezone = locationQuery.data?.timezone;
  const today = todayDateString(new Date(), timezone);
  const currentMonth = monthFromDateString(today);
  // `null` means "follow the location's month"; explicit navigation pins a
  // month until Today is pressed (FR-5/AC-4).
  const [selectedMonth, setSelectedMonth] = useState<LogMonth | null>(null);
  const shownMonth = selectedMonth ?? currentMonth;
  const windowDates = logWindowDates(7, new Date(), timezone);

  const logQuery = useQuery({
    queryKey: logQueryKeys.range(windowDates[0], today),
    // Wait for the location so the range is never requested under a device
    // date that the resolved location will immediately invalidate.
    enabled: !locationQuery.isPending,
    queryFn: () => getPrayerLog(windowDates[0], today),
  });
  const monthQuery = useQuery({
    // `today` is part of the key: the current-month summary ends at the
    // location-local date, so a same-month location change must refetch.
    queryKey: logQueryKeys.month(shownMonth.year, shownMonth.month, today),
    // Wait for the location (or its failure) so a device month is never
    // requested ahead of the location's own month.
    enabled: !locationQuery.isPending,
    queryFn: () => getLogMonth(shownMonth.year, shownMonth.month),
  });
  const analyticsQuery = useQuery({
    queryKey: logQueryKeys.analytics(today),
    enabled: !locationQuery.isPending,
    queryFn: getLogAnalytics,
  });
  const methodQuery = useQuery({
    queryKey: ['prayer-method'],
    queryFn: getCalculationMethod,
    staleTime: 1000 * 60 * 60,
  });
  const timesQuery = useQuery({
    queryKey: ['prayer-times', today, locationQuery.data, methodQuery.data],
    enabled: !!locationQuery.data && !!methodQuery.data,
    queryFn: async () => {
      if (!locationQuery.data) throw new Error('no location');
      return getPrayerTimes({
        date: today,
        coordinates: {
          latitude: locationQuery.data.latitude,
          longitude: locationQuery.data.longitude,
        },
        method: methodQuery.data ?? null,
      });
    },
    staleTime: 1000 * 60 * 60, // cache for an hour; recompute on date change
  });

  // A gated query is `isPending` while location resolves but reports
  // `isLoading === false`, so include location pending in the loading state
  // to avoid flashing device-date prayers (F1).
  const isLogLoading = locationQuery.isPending || logQuery.isLoading;
  const entries = logQuery.data ?? [];
  const analytics = analyticsQuery.data;
  const locale = i18n.language;
  const monthDates = getLogMonthCalendarDates(shownMonth);
  const monthEntries = monthQuery.data?.entries ?? [];
  const monthSummary = monthQuery.data?.summary;
  const todayDate = new Date(`${today}T00:00:00`);
  const currentMonthSelected =
    shownMonth.year === currentMonth.year && shownMonth.month === currentMonth.month;

  function fail(message: string) {
    setError(message);
    setBusy(null);
  }

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: logQueryKeys.all }),
      queryClient.invalidateQueries({ queryKey: logQueryKeys.analyticsAll }),
    ]);
  }

  async function handleLog(date: string, prayer: LoggablePrayer) {
    const key = `${date}:${prayer}`;
    setBusy(key);
    setError(null);
    setConfirmDelete(null);
    try {
      await logPrayer(prayer, date);
      await refresh();
    } catch (e) {
      fail(String(e));
    } finally {
      setBusy(null);
    }
  }

  async function handleDelete(date: string, prayer: LoggablePrayer) {
    const key = `${date}:${prayer}`;
    setBusy(key);
    setConfirmDelete(null);
    try {
      await deleteLogEntry(date, prayer);
      await refresh();
    } catch (e) {
      fail(String(e));
    } finally {
      setBusy(null);
    }
  }

  useEffect(() => {
    if (!confirmDelete) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmDelete(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmDelete]);

  if (locationQuery.data === null) {
    return (
      <section aria-labelledby="page-log-title" className="mx-auto max-w-2xl space-y-6">
        <Card>
          <CardHeader>
            <h1 id="page-log-title" className="font-heading text-2xl leading-snug font-medium">
              {t('page.log.title')}
            </h1>
            <CardDescription>{t('page.log.subtitle')}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border border-gold-200 bg-gold-50 p-4 text-sm text-gold-900 dark:border-gold-900 dark:bg-gold-950/30 dark:text-gold-100">
              {t('log.noLocation.hint')}{' '}
              <Link
                to="/settings"
                className="font-medium text-gold-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 dark:text-gold-300"
              >
                {t('log.noLocation.openSettings')}
              </Link>
            </div>
          </CardContent>
        </Card>
      </section>
    );
  }

  const todayComplete = PRAYERS.every((p) => prayerStatus(entries, today, p) !== 'missed');

  return (
    <section aria-labelledby="page-log-title" className="mx-auto max-w-2xl space-y-6">
      <Card>
        <CardHeader>
          <h1 id="page-log-title" className="font-heading text-2xl leading-snug font-medium">
            {t('page.log.title')}
          </h1>
          <CardDescription>{t('page.log.subtitle')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          {isLogLoading && (
            <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
              {t('log.loading')}
            </p>
          )}
          {logQuery.isError && !error && (
            <p role="alert" className="text-sm text-destructive">
              {t('log.error')}
            </p>
          )}

          {!isLogLoading && (
            <>
              <div>
                <h2 className="mb-2 text-sm font-medium text-muted-foreground">
                  {t('log.today.title')}
                </h2>
                <ul className="divide-y divide-border rounded-lg border">
                  {PRAYERS.map((prayer) => {
                    const status = prayerStatus(entries, today, prayer);
                    const key = `${today}:${prayer}`;
                    const deleting = confirmDelete === key;
                    const time = timesQuery.data?.[prayer];
                    const windowOpen = !time || isPast(time);
                    return (
                      <li key={prayer} className="flex items-center justify-between px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="w-20">{t(`prayer.${prayer}`)}</span>
                          {status !== 'missed' && (
                            <span
                              className={
                                status === 'on_time'
                                  ? 'rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-700 ring-1 ring-emerald-500/20 dark:text-emerald-300'
                                  : 'rounded-full bg-gold-500/10 px-2 py-0.5 text-xs text-gold-700 ring-1 ring-gold-500/20 dark:text-gold-300'
                              }
                            >
                              {t(`log.status.${status}`)}
                            </span>
                          )}
                        </div>
                        {status === 'missed' ? (
                          <Button
                            size="sm"
                            onClick={() => void handleLog(today, prayer)}
                            disabled={busy !== null || !windowOpen}
                            aria-label={`${t('log.today.log')} ${t(`prayer.${prayer}`)}`}
                          >
                            {t('log.today.log')}
                          </Button>
                        ) : (
                          <fieldset
                            className="m-0 flex items-center gap-2 border-0 p-0"
                            onBlur={(e) => {
                              // Leaving the row (clicking elsewhere) drops the
                              // armed confirm so an accidental double-click
                              // cannot delete.
                              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                                setConfirmDelete(null);
                              }
                            }}
                          >
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                deleting ? void handleDelete(today, prayer) : setConfirmDelete(key)
                              }
                              disabled={busy !== null}
                              aria-label={`${deleting ? t('log.today.confirmDelete') : t('log.today.delete')} ${t(`prayer.${prayer}`)}`}
                            >
                              {deleting ? t('log.today.confirmDelete') : t('log.today.delete')}
                            </Button>
                            {deleting && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setConfirmDelete(null)}
                                disabled={busy !== null}
                              >
                                {t('common.cancel')}
                              </Button>
                            )}
                          </fieldset>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {todayComplete && (
                  <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-400">
                    {t('log.today.allLogged')}
                  </p>
                )}
              </div>

              <div>
                <h2 className="mb-2 text-sm font-medium text-muted-foreground">
                  {t('log.week.title')}
                </h2>
                <div className="overflow-hidden rounded-lg border">
                  <table className="w-full border-collapse">
                    <caption className="sr-only">{t('log.week.title')}</caption>
                    {/* Named columns make the status toggles legible as a grid
                        to screen readers without changing the visual layout. */}
                    <thead>
                      <tr>
                        <th scope="col">
                          <span className="sr-only">
                            {t('log.history.date', { defaultValue: 'Date' })}
                          </span>
                        </th>
                        {PRAYERS.map((prayer) => (
                          <th key={prayer} scope="col">
                            <span className="sr-only">{t(`prayer.${prayer}`)}</span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {windowDates.map((date) => (
                        <tr key={date} className="border-b last:border-b-0">
                          <th
                            scope="row"
                            className="w-24 px-3 py-2 text-left text-xs font-normal text-muted-foreground"
                          >
                            {weekdayLetter(date, locale)} {dayLabel(date, locale)}
                            {date === today && (
                              <span className="sr-only"> ({t('log.week.today')})</span>
                            )}
                          </th>
                          {PRAYERS.map((prayer) => {
                            const status = prayerStatus(entries, date, prayer);
                            const time = date === today ? timesQuery.data?.[prayer] : undefined;
                            const windowOpen = !time || isPast(time);
                            return (
                              <td key={prayer} className="p-0">
                                <button
                                  type="button"
                                  aria-label={`${t(`prayer.${prayer}`)} — ${t(`log.status.${status}`)} (${dayLabel(date, locale)})`}
                                  onClick={
                                    status === 'missed'
                                      ? () => void handleLog(date, prayer)
                                      : undefined
                                  }
                                  disabled={
                                    status !== 'missed' ||
                                    busy !== null ||
                                    (date === today && !windowOpen)
                                  }
                                  className={`h-8 w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 ${
                                    status === 'on_time'
                                      ? 'bg-emerald-500/70'
                                      : status === 'qada'
                                        ? 'bg-gold-500/70'
                                        : 'bg-transparent hover:bg-muted'
                                  }`}
                                />
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">{t('log.week.legend')}</p>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setSelectedMonth((month) => shiftLogMonth(month ?? currentMonth, -1))
                      }
                      aria-label={t('log.history.previous', { defaultValue: 'Previous month' })}
                    >
                      <span aria-hidden="true">←</span>
                      <span className="sr-only">
                        {t('log.history.previous', { defaultValue: 'Previous month' })}
                      </span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedMonth(null)}
                      disabled={currentMonthSelected}
                    >
                      {t('log.history.today', { defaultValue: 'Today' })}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setSelectedMonth((month) => shiftLogMonth(month ?? currentMonth, 1))
                      }
                      disabled={!canAdvanceLogMonth(shownMonth, todayDate)}
                      aria-label={t('log.history.next', { defaultValue: 'Next month' })}
                    >
                      <span aria-hidden="true">→</span>
                      <span className="sr-only">
                        {t('log.history.next', { defaultValue: 'Next month' })}
                      </span>
                    </Button>
                  </div>
                </div>

                <section
                  aria-labelledby="log-history-title"
                  className="space-y-4 rounded-lg border p-4"
                >
                  <div>
                    <h2 id="log-history-title" className="font-heading text-lg">
                      {t('log.history.title', { defaultValue: 'Prayer history' })}
                    </h2>
                    <h3 className="text-sm font-medium text-muted-foreground">
                      {monthLabel(shownMonth, locale)}
                    </h3>
                  </div>

                  {monthQuery.isLoading && (
                    <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
                      {t('log.history.loading', { defaultValue: 'Loading prayer history…' })}
                    </p>
                  )}
                  {monthQuery.isError && (
                    <QueryError
                      message={t('log.history.error', {
                        defaultValue: 'Could not load prayer history.',
                      })}
                      onRetry={() => void monthQuery.refetch()}
                      retrying={monthQuery.isFetching}
                    />
                  )}
                  {monthSummary && !monthQuery.isLoading && !monthQuery.isError && (
                    <>
                      <div className="overflow-x-auto rounded-md border">
                        <table className="min-w-[38rem] w-full border-collapse">
                          <caption className="sr-only">
                            {t('log.history.tableCaption', {
                              defaultValue: 'Prayer history for {{month}}',
                              month: monthLabel(shownMonth, locale),
                            })}
                          </caption>
                          <thead>
                            <tr className="border-b bg-muted/30">
                              <th
                                scope="col"
                                className="sticky left-0 z-10 bg-muted/30 px-3 py-2 text-left text-xs font-medium text-foreground"
                              >
                                {t('log.history.date', { defaultValue: 'Date' })}
                              </th>
                              {PRAYERS.map((prayer) => (
                                <th
                                  key={prayer}
                                  scope="col"
                                  className="px-3 py-2 text-center text-xs font-medium text-foreground"
                                >
                                  {t(`prayer.${prayer}`)}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {monthDates.map((date) => (
                              <tr key={date} className="border-b last:border-b-0">
                                <th
                                  scope="row"
                                  className="sticky left-0 z-10 whitespace-nowrap bg-background px-3 py-2 text-left text-xs font-normal text-muted-foreground"
                                >
                                  {weekdayLetter(date, locale)} {dayLabel(date, locale)}
                                  {date === today && (
                                    <span className="sr-only"> ({t('log.week.today')})</span>
                                  )}
                                </th>
                                {PRAYERS.map((prayer) => {
                                  const status = historyCellStatus(
                                    monthEntries,
                                    date,
                                    prayer,
                                    today,
                                  );
                                  const statusLabel =
                                    status === 'unavailable'
                                      ? t('log.history.status.unavailable', {
                                          defaultValue: 'Future — unavailable',
                                        })
                                      : t(`log.status.${status}`);
                                  return (
                                    <td
                                      key={prayer}
                                      data-status={status}
                                      aria-label={`${t(`prayer.${prayer}`)} — ${statusLabel} (${dayLabel(date, locale)})`}
                                      className="px-3 py-2 text-center"
                                    >
                                      <span
                                        className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold ${
                                          status === 'on_time'
                                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                            : status === 'qada'
                                              ? 'bg-gold-500/15 text-gold-700 dark:text-gold-300'
                                              : status === 'unavailable'
                                                ? 'bg-muted text-foreground'
                                                : 'bg-destructive/10 text-destructive'
                                        }`}
                                      >
                                        <span aria-hidden="true">
                                          {HISTORY_STATUS_GLYPHS[status]}
                                        </span>
                                        <span className="sr-only">{statusLabel}</span>
                                      </span>
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <ul
                        aria-label={t('log.history.legend', { defaultValue: 'Status legend' })}
                        className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground"
                      >
                        {(['on_time', 'qada', 'missed', 'unavailable'] as const).map((status) => (
                          <li key={status} className="flex items-center gap-1.5">
                            <span aria-hidden="true" className="font-semibold">
                              {HISTORY_STATUS_GLYPHS[status]}
                            </span>
                            <span>
                              {status === 'unavailable'
                                ? t('log.history.status.unavailable', {
                                    defaultValue: 'Future — unavailable',
                                  })
                                : t(`log.status.${status}`)}
                            </span>
                          </li>
                        ))}
                      </ul>

                      <dl className="grid gap-3 text-sm sm:grid-cols-2">
                        <div className="rounded-md bg-muted/50 p-3">
                          <dt className="text-foreground">
                            {t('log.history.metrics.completeDays', {
                              defaultValue: 'Complete days',
                            })}
                          </dt>
                          <dd className="mt-1 text-lg font-semibold">
                            {monthSummary.complete_days} / {monthSummary.days_elapsed}
                          </dd>
                        </div>
                        <div className="rounded-md bg-muted/50 p-3">
                          <dt className="text-foreground">
                            {t('log.history.metrics.completion', { defaultValue: 'Completion' })}
                          </dt>
                          <dd className="mt-1 text-lg font-semibold">
                            {Math.round(monthSummary.completion_pct)}%
                          </dd>
                        </div>
                        <div className="rounded-md bg-muted/50 p-3">
                          <dt className="text-foreground">
                            {t('log.history.metrics.onTime', { defaultValue: 'On time' })}
                          </dt>
                          <dd className="mt-1 text-lg font-semibold">
                            {monthSummary.on_time} ({Math.round(monthSummary.on_time_pct)}%)
                          </dd>
                        </div>
                        <div className="rounded-md bg-muted/50 p-3">
                          <dt className="text-foreground">
                            {t('log.history.metrics.qada', { defaultValue: 'Qada' })}
                          </dt>
                          <dd className="mt-1 text-lg font-semibold">
                            {monthSummary.qada} ({Math.round(monthSummary.qada_pct)}%)
                          </dd>
                        </div>
                        <div className="rounded-md bg-muted/50 p-3 sm:col-span-2">
                          <dt className="text-foreground">
                            {t('log.history.metrics.missed', { defaultValue: 'Missed' })}
                          </dt>
                          <dd className="mt-1 text-lg font-semibold">
                            {monthSummary.missed} ({Math.round(monthSummary.missed_pct)}%)
                          </dd>
                        </div>
                      </dl>

                      {monthEntries.length === 0 && (
                        <p className="rounded-md bg-muted/50 p-3 text-sm text-foreground">
                          {t('log.history.empty', {
                            defaultValue: 'No prayers were logged in this month.',
                          })}
                        </p>
                      )}
                    </>
                  )}
                </section>
              </div>

              {analytics ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle className="font-heading text-base">
                        {t('log.streaks.title')}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm">
                      <div className="flex items-baseline justify-between">
                        <span className="text-muted-foreground">{t('log.streaks.current')}</span>
                        <span className="text-2xl font-semibold">{analytics.streaks.current}</span>
                      </div>
                      <div className="flex items-baseline justify-between">
                        <span className="text-muted-foreground">{t('log.streaks.best')}</span>
                        <span className="text-2xl font-semibold">{analytics.streaks.best}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">{t('log.streaks.hint')}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader>
                      <CardTitle className="font-heading text-base">
                        {t('log.month.title')}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-1.5 text-sm">
                      {(
                        [
                          ['completion', 'log.month.completion', analytics.month.completion_pct],
                          ['on_time', 'log.month.onTime', analytics.month.on_time_pct],
                          ['qada', 'log.month.qada', analytics.month.qada_pct],
                          ['missed', 'log.month.missed', analytics.month.missed_pct],
                        ] as const
                      ).map(([label, key, pct]) => (
                        <div key={label} className="flex items-baseline justify-between">
                          <span className="text-muted-foreground">{t(key)}</span>
                          <span>{Math.round(pct)}%</span>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                </div>
              ) : analyticsQuery.isError ? (
                <QueryError
                  message={t('log.analyticsError')}
                  onRetry={() => void analyticsQuery.refetch()}
                  retrying={analyticsQuery.isFetching}
                />
              ) : (
                !analyticsQuery.isLoading && (
                  <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
                    {t('log.loading')}
                  </p>
                )
              )}

              {entries.length === 0 && (
                <p className="rounded-md bg-muted/50 p-4 text-sm text-foreground">
                  {t('log.empty')}
                </p>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
