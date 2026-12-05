import { Pause, Play, Square } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { useRecitationPlayer, useRecitationState } from '@/lib/player-store';
import { availabilityForStart, type RepeatMode } from '@/lib/recitation';
import { cn } from '@/lib/utils';

/** Keyboard focus indicator for the player's plain buttons (FR-5). */
const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500';

/**
 * Hidden `<audio>` element driving the recitation player store.
 * Mount once per reader view; pauses itself on unmount (FR-4.2).
 */
export function RecitationAudio({ surahId }: { surahId: number }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const status = useRecitationPlayer((s) => s.status);
  const audioUrl = useRecitationPlayer((s) => s.audioUrl);
  const current = useRecitationPlayer((s) => s.current);
  const speed = useRecitationPlayer((s) => s.speed);
  const replayToken = useRecitationPlayer((s) => s.replayToken);
  const pendingAutoNav = useRecitationPlayer((s) => s.pendingAutoNav);
  const autoAdvance = useRecitationPlayer((s) => s.autoAdvance);
  const repeatMode = useRecitationPlayer((s) => s.repeatMode);
  const audioStarted = useRecitationPlayer((s) => s.audioStarted);
  const playbackFailed = useRecitationPlayer((s) => s.playbackFailed);
  const handleEnded = useRecitationPlayer((s) => s.handleEnded);
  const pause = useRecitationPlayer((s) => s.pause);
  const stop = useRecitationPlayer((s) => s.stop);

  // Play when the store says playing and a file is ready; pause on demand.
  useEffect(() => {
    const el = audioRef.current;
    if (!el) {
      return;
    }
    if (status === 'playing' && audioUrl) {
      void el.play().catch(() => playbackFailed('media-playback-error'));
    } else if (status === 'paused' && !el.paused) {
      el.pause();
    }
  }, [status, audioUrl, playbackFailed]);

  // FR-2: apply the selected speed instantly, including mid-playback.
  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      el.playbackRate = speed;
    }
  }, [speed]);

  // FR-3: repeat-ayah replays the same file in place — restart from the top
  // without changing the src (the store bumps `replayToken`).
  useEffect(() => {
    const el = audioRef.current;
    if (el && replayToken > 0 && status === 'playing') {
      el.currentTime = 0;
      void el.play().catch(() => playbackFailed('media-playback-error'));
    }
  }, [replayToken, status, playbackFailed]);

  // Leaving the reader pauses playback and keeps the position (FR-4.2).
  useEffect(() => () => pause(), [pause]);

  // Switching surahs (prev/next) stops the previous surah's playback; its
  // position is already persisted, so it resumes from there when revisited.
  // Exception: an auto-advance boundary crossing (FR-4) — the reader follows
  // playback via `pendingAutoNav`. The direction fallback covers the frame
  // where the nav flag was already consumed but the route transition has not
  // committed yet: playback being AHEAD of the view means we are following,
  // not that the user switched away.
  useEffect(() => {
    if (!current || current.surahId === surahId) {
      return;
    }
    const following =
      pendingAutoNav === current.surahId ||
      (autoAdvance && repeatMode === 'off' && current.surahId > surahId);
    if (!following) {
      stop();
    }
  }, [surahId, current, pendingAutoNav, autoAdvance, repeatMode, stop]);

  return (
    <audio
      ref={audioRef}
      src={audioUrl ?? undefined}
      preload="auto"
      style={{ display: 'none' }}
      onPlay={audioStarted}
      onEnded={handleEnded}
      onError={() => playbackFailed('media-playback-error')}
      data-testid="recitation-audio"
    >
      <track kind="captions" />
    </audio>
  );
}

/**
 * Transport controls for one surah: play starts from the last-played ayah
 * (or ayah 1), toggles to pause/resume while active, and acts as retry when
 * a download has failed (FR-3.1, FR-5.2, FR-5.3).
 */
function useSurahTransport(surahId: number) {
  const status = useRecitationPlayer((s) => s.status);
  const current = useRecitationPlayer((s) => s.current);
  const play = useRecitationPlayer((s) => s.play);
  const pause = useRecitationPlayer((s) => s.pause);
  const resume = useRecitationPlayer((s) => s.resume);
  const stop = useRecitationPlayer((s) => s.stop);
  const { data: recitation } = useRecitationState(surahId);

  const active = status !== 'idle' && current?.surahId === surahId;
  const playing = active && status === 'playing';
  const startAyah = recitation?.last_played_ayah ?? 1;

  const toggle = () => {
    if (!active || status === 'fetching') {
      // Fresh start, or retry after a failed download.
      void play(surahId, startAyah);
    } else if (status === 'playing') {
      pause();
    } else {
      resume();
    }
  };

  return { active, playing, startAyah, ready: Boolean(recitation), toggle, stop };
}

/** Compact play/pause button for the surah header (FR-3.1). */
export function RecitationPlayButton({ surahId }: { surahId: number }) {
  const { t } = useTranslation();
  const { playing, startAyah, ready, toggle } = useSurahTransport(surahId);

  return (
    <button
      type="button"
      disabled={!ready}
      onClick={toggle}
      aria-label={playing ? t('quran.audio.pause') : t('quran.audio.playFrom', { ayah: startAyah })}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
        FOCUS_RING,
        'bg-emerald-700 text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50',
      )}
    >
      {playing ? (
        <Pause className="size-3.5" aria-hidden />
      ) : (
        <Play className="size-3.5" aria-hidden />
      )}
      {playing ? t('quran.audio.pause') : t('quran.audio.play')}
    </button>
  );
}

const REPEAT_MODES: readonly RepeatMode[] = ['off', 'ayah', 'surah'] as const;

/**
 * Playback preference controls (FR-2/FR-3/FR-4): speed preset cycler,
 * repeat-mode segmented control, continue-to-next-surah toggle.
 */
function RecitationPreferenceControls() {
  const { t } = useTranslation();
  const speed = useRecitationPlayer((s) => s.speed);
  const cycleSpeed = useRecitationPlayer((s) => s.cycleSpeed);
  const repeatMode = useRecitationPlayer((s) => s.repeatMode);
  const setRepeatMode = useRecitationPlayer((s) => s.setRepeatMode);
  const autoAdvance = useRecitationPlayer((s) => s.autoAdvance);
  const toggleAutoAdvance = useRecitationPlayer((s) => s.toggleAutoAdvance);

  const repeatLabels: Record<RepeatMode, string> = {
    off: t('quran.audio.repeatOff'),
    ayah: t('quran.audio.repeatAyah'),
    surah: t('quran.audio.repeatSurah'),
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <button
        type="button"
        onClick={cycleSpeed}
        aria-label={t('quran.audio.speed', { speed })}
        className={cn(
          'rounded-md border px-2 py-1 text-xs font-medium tabular-nums text-ink-900 transition-colors hover:bg-muted dark:text-ink-50',
          FOCUS_RING,
        )}
      >
        {speed}×
      </button>

      <fieldset
        aria-label={t('quran.audio.repeatGroup')}
        className="flex items-center overflow-hidden rounded-md border"
      >
        {REPEAT_MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setRepeatMode(mode)}
            aria-pressed={repeatMode === mode}
            className={cn(
              'px-2 py-1 text-xs font-medium transition-colors',
              FOCUS_RING,
              repeatMode === mode
                ? 'bg-emerald-700 text-white'
                : 'text-ink-900 hover:bg-muted dark:text-ink-50',
            )}
          >
            {repeatLabels[mode]}
          </button>
        ))}
      </fieldset>

      <button
        type="button"
        onClick={toggleAutoAdvance}
        aria-pressed={autoAdvance}
        className={cn(
          'rounded-md border px-2 py-1 text-xs font-medium transition-colors',
          FOCUS_RING,
          autoAdvance
            ? 'border-emerald-600 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300'
            : 'text-ink-900 hover:bg-muted dark:text-ink-50',
        )}
      >
        {t('quran.audio.autoAdvance')}
      </button>
    </div>
  );
}

/**
 * Compact player footer inside the reader (FR-3.4): transport, position,
 * download progress / calm retry, reciter name.
 */
export function RecitationFooter({ surahId }: { surahId: number }) {
  const { t } = useTranslation();
  const current = useRecitationPlayer((s) => s.current);
  const status = useRecitationPlayer((s) => s.status);
  const pendingCount = useRecitationPlayer((s) => s.pendingGlobals.length);
  const fetchingTarget = useRecitationPlayer((s) => s.fetchingTarget);
  const error = useRecitationPlayer((s) => s.error);
  const retry = useRecitationPlayer((s) => s.retry);
  const { data: recitation } = useRecitationState(surahId);
  const { active, playing, ready, startAyah, toggle, stop } = useSurahTransport(surahId);
  const availability = availabilityForStart(recitation, startAyah);

  const progress = error
    ? 'error'
    : status === 'fetching' && fetchingTarget
      ? 'downloading'
      : active && pendingCount > 0
        ? 'ahead'
        : 'none';

  return (
    <section
      aria-label={t('quran.audio.player')}
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-card px-4 py-3"
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={!ready}
          onClick={toggle}
          aria-label={playing ? t('quran.audio.pause') : t('quran.audio.play')}
          className={cn(
            'rounded-md p-2 text-ink-900 transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 dark:text-ink-50',
            FOCUS_RING,
          )}
        >
          {playing ? (
            <Pause className="size-4" aria-hidden />
          ) : (
            <Play className="size-4" aria-hidden />
          )}
        </button>
        <button
          type="button"
          disabled={!active}
          onClick={stop}
          aria-label={t('quran.audio.stop')}
          className={cn(
            'rounded-md p-2 text-ink-900 transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 dark:text-ink-50',
            FOCUS_RING,
          )}
        >
          <Square className="size-4" aria-hidden />
        </button>
      </div>

      <span aria-live="polite" className="min-w-20 text-sm tabular-nums text-foreground">
        {active && current
          ? t('quran.audio.position', { surah: current.surahId, ayah: current.ayah })
          : availability === 'needs-download'
            ? t('quran.audio.needsDownload')
            : t('quran.audio.idle')}
      </span>

      <span
        role={progress === 'error' ? 'alert' : 'status'}
        className="min-h-4 flex-1 text-xs text-muted-foreground"
      >
        {progress === 'error' && (
          <>
            {t('quran.audio.error')}{' '}
            <button
              type="button"
              onClick={retry}
              className={cn(
                'font-medium text-gold-700 underline-offset-4 hover:underline dark:text-gold-200',
                FOCUS_RING,
              )}
            >
              {t('quran.audio.retry')}
            </button>
          </>
        )}
        {progress === 'downloading' && t('quran.audio.downloading')}
        {progress === 'ahead' && t('quran.audio.downloadingAhead', { count: pendingCount })}
      </span>

      <RecitationPreferenceControls />

      {recitation && (
        <span className="text-xs text-muted-foreground">
          {t('quran.audio.reciter', { name: recitation.reciter.name })}
        </span>
      )}
    </section>
  );
}
