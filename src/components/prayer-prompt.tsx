import { listen } from '@tauri-apps/api/event';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useAdhanPlayback } from '@/lib/adhan-playback';
import { getPrayerLog, isLoggablePrayer, type LoggablePrayer, logPrayer } from '@/lib/log';
import { formatPrayerTime, getResolvedLocation, todayDateString } from '@/lib/prayer';

type PromptPhase = 'ask' | 'logged' | 'error';

interface PromptState {
  prayer: LoggablePrayer;
  /** RFC3339 UTC instant the prayer time fired. */
  time: string;
  /** IANA zone of the resolved location the prompt was opened for. */
  timeZone: string;
  /** Calendar date (YYYY-MM-DD) in `timeZone` the prayer belongs to. */
  logDate: string;
  phase: PromptPhase;
  needLocation: boolean;
}

/** How long an unanswered prompt stays visible before fading away. */
const ASK_TIMEOUT_MS = 10 * 60 * 1000;
/** How long the logged/error feedback lingers. */
const FEEDBACK_TIMEOUT_MS = 4000;

/**
 * Global prayer-time prompt. Listens for the scheduler's always-on
 * `prayer-fired` event and offers the one-tap "Prayed" action on any
 * screen — OS notifications cannot carry action buttons on desktop (see
 * spec amendment 2026-08-20). Skips the prompt when the prayer is already
 * logged today and suggests Settings when no location is set.
 * Deliberately unobtrusive: auto-dismisses, and a dismissed prayer is not
 * re-prompted for the rest of the session.
 */
export function PrayerPrompt() {
  const { t, i18n } = useTranslation();
  const [prompt, setPrompt] = useState<PromptState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissedRef = useRef<Set<string>>(new Set());

  const playing = useAdhanPlayback((s) => s.playing);
  const setPromptVisible = useAdhanPlayback((s) => s.setPromptVisible);
  const stopAdhan = useAdhanPlayback((s) => s.stopAdhan);

  const scheduleDismiss = useCallback((ms: number) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setPrompt(null), ms);
  }, []);

  const dismiss = useCallback(
    (prayer: LoggablePrayer, logDate: string) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
      // Keyed by the prompt's location-local date so dismissing today's prayer
      // doesn't silence tomorrow's in a session that runs across midnight.
      dismissedRef.current.add(`${logDate}:${prayer}`);
      // Dismissing (button or Esc) also stops the adhan (FR-2); the
      // dismissed-set semantics above are unchanged and nothing is logged.
      stopAdhan();
      setPrompt(null);
    },
    [stopAdhan],
  );

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    async function showPrompt(prayer: LoggablePrayer, time: string) {
      try {
        // Resolve the location first: its zone decides which calendar date
        // the prayer belongs to, even when the device date differs.
        const resolved = await getResolvedLocation();
        const today = todayDateString(new Date(), resolved?.timezone);
        if (dismissedRef.current.has(`${today}:${prayer}`)) return;
        const entries = await getPrayerLog(today, today);
        if (entries.some((e) => e.prayer === prayer)) return; // already logged
        setPrompt({
          prayer,
          time,
          timeZone: resolved?.timezone ?? 'UTC',
          logDate: today,
          phase: 'ask',
          needLocation: !resolved,
        });
        scheduleDismiss(ASK_TIMEOUT_MS);
      } catch {
        // Storage unavailable (e.g. browser preview) — stay quiet.
      }
    }

    async function setup() {
      unlisten = await listen<{ prayer: string; time: string }>('prayer-fired', (event) => {
        const { prayer, time } = event.payload;
        if (!isLoggablePrayer(prayer)) return;
        void showPrompt(prayer, time);
      });
    }

    void setup();
    return () => {
      if (unlisten) unlisten();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [scheduleDismiss]);

  useEffect(() => {
    if (!prompt) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss(prompt.prayer, prompt.logDate);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prompt, dismiss]);

  // While the prompt is up it carries the Stop control itself, so the
  // in-window indicator in AdhanPlayer stays hidden (FR-1/FR-3).
  useEffect(() => {
    setPromptVisible(prompt !== null);
  }, [prompt, setPromptVisible]);

  useEffect(
    () => () => {
      setPromptVisible(false);
    },
    [setPromptVisible],
  );

  async function handlePrayed() {
    if (prompt?.phase !== 'ask' || submitting) return;
    setSubmitting(true);
    try {
      // Tap moment is the logged_at — classification happens on the Rust side.
      await logPrayer(prompt.prayer, prompt.logDate);
      setPrompt({ ...prompt, phase: 'logged' });
      scheduleDismiss(FEEDBACK_TIMEOUT_MS);
    } catch {
      setPrompt({ ...prompt, phase: 'error' });
      scheduleDismiss(FEEDBACK_TIMEOUT_MS * 2);
    } finally {
      setSubmitting(false);
    }
  }

  if (!prompt) return null;

  return (
    <div
      className="fixed right-4 bottom-4 z-50 w-80"
      role="status"
      aria-live="polite"
      data-prayer-prompt="open"
    >
      <Card size="sm" className="shadow-lg">
        <CardHeader>
          <CardTitle>{t('log.prompt.title', { name: t(`prayer.${prompt.prayer}`) })}</CardTitle>
          <CardDescription>
            {formatPrayerTime(prompt.time, i18n.language, prompt.timeZone)}
          </CardDescription>
        </CardHeader>
        {prompt.phase === 'ask' && !prompt.needLocation && (
          <CardContent>
            <Button className="w-full" disabled={submitting} onClick={() => void handlePrayed()}>
              {submitting ? t('common.logging') : t('log.prompt.prayed')}
            </Button>
          </CardContent>
        )}
        {prompt.phase === 'ask' && prompt.needLocation && (
          <CardContent className="flex flex-col items-start gap-2">
            <p className="text-sm text-muted-foreground">{t('log.prompt.locationHint')}</p>
            <Button asChild variant="link" className="px-0">
              <Link to="/settings">{t('log.prompt.openSettings')}</Link>
            </Button>
          </CardContent>
        )}
        {prompt.phase === 'logged' && (
          <CardContent>
            <p className="text-sm text-emerald-600 dark:text-emerald-400">
              {t('log.prompt.logged')}
            </p>
          </CardContent>
        )}
        {prompt.phase === 'error' && (
          <CardContent>
            <p className="text-sm text-destructive">{t('log.prompt.error')}</p>
          </CardContent>
        )}
        <CardFooter>
          <Button variant="ghost" size="xs" onClick={() => dismiss(prompt.prayer, prompt.logDate)}>
            {t('log.prompt.dismiss')}
          </Button>
          {playing && (
            <Button variant="ghost" size="xs" onClick={() => stopAdhan()}>
              {t('adhan.stop')}
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
