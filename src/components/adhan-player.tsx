import { useQuery } from '@tanstack/react-query';
import { listen } from '@tauri-apps/api/event';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import adhanSrc from '@/assets/audio/adhan.mp3';
import { Button } from '@/components/ui/button';
import { ADHAN_STOP_EVENT, useAdhanPlayback } from '@/lib/adhan-playback';
import { getAdhanEnabled } from '@/lib/prayer';
import { getPrayerPreferences, PRAYER_PREFERENCES_QUERY_KEY } from '@/lib/prayer-preferences';

type PrayerTimeEvent = {
  payload: {
    prayer: string;
    time: string;
    method?: string;
  };
};

/** Converts a persisted percentage to the element's `0..1` volume. */
function audioVolume(percent: number | undefined): number {
  if (percent === undefined || !Number.isFinite(percent)) return 1;
  return Math.min(Math.max(percent, 0), 100) / 100;
}

/**
 * Preloads the bundled adhan recording and plays it when the Rust scheduler
 * emits a `prayer-time` event (via `app.emit`). Playback is gated on the
 * global `adhan_enabled` master only: the scheduler already filters the
 * per-prayer switches. Volume comes from the persisted prayer preferences.
 * Playback state lives in the shared adhan-playback store so the prayer
 * prompt, the minimal playing indicator below, and the tray "Stop adhan"
 * item can all pause+reset this element. Stopping never logs the prayer.
 */
export function AdhanPlayer() {
  const { t } = useTranslation();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playbackGenerationRef = useRef(0);
  const [canPlay, setCanPlay] = useState(false);
  const [blocked, setBlocked] = useState(false);

  const preferencesQuery = useQuery({
    queryKey: PRAYER_PREFERENCES_QUERY_KEY,
    queryFn: getPrayerPreferences,
  });
  const volume = preferencesQuery.data?.volume;

  const playing = useAdhanPlayback((s) => s.playing);
  const promptVisible = useAdhanPlayback((s) => s.promptVisible);
  const markPlaying = useAdhanPlayback((s) => s.markPlaying);
  const markStopped = useAdhanPlayback((s) => s.markStopped);
  const registerStopHandler = useAdhanPlayback((s) => s.registerStopHandler);
  const stopAdhan = useAdhanPlayback((s) => s.stopAdhan);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onCanPlay = () => setCanPlay(true);
    const onEnded = () => markStopped();
    audio.addEventListener('canplaythrough', onCanPlay);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('canplaythrough', onCanPlay);
      audio.removeEventListener('ended', onEnded);
    };
  }, [markStopped]);

  // Pause+reset is the one stop shape every surface shares (FR-1..FR-5):
  // pause the element and rewind so the next prayer starts clean.
  useEffect(() => {
    const stop = () => {
      playbackGenerationRef.current += 1;
      const audio = audioRef.current;
      if (!audio) return;
      audio.pause();
      audio.currentTime = 0;
      markStopped();
    };
    registerStopHandler(stop);
    return () => registerStopHandler(null);
  }, [markStopped, registerStopHandler]);

  // Tray "Stop adhan" item (FR-4): the Rust runtime emits this event;
  // stopping while idle is a harmless pause+reset on a silent element.
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    async function setup() {
      unlisten = await listen(ADHAN_STOP_EVENT, () => stopAdhan());
    }
    void setup();
    return () => {
      if (unlisten) unlisten();
    };
  }, [stopAdhan]);

  // Follow preference changes without touching playback position or state, so
  // a volume edit during an adhan neither pauses nor restarts it.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = audioVolume(volume);
  }, [volume]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    async function readVolume(): Promise<number> {
      try {
        return (await getPrayerPreferences()).volume;
      } catch {
        // Settings unavailable (e.g. browser preview) — default to full volume.
        return 100;
      }
    }

    async function attemptPlay(percent: number) {
      playbackGenerationRef.current += 1;
      const generation = playbackGenerationRef.current;
      const audio = audioRef.current;
      if (!audio) return;
      // Reset and play — WebView autoplay is enabled via
      // additionalBrowserArgs in tauri.conf.json.
      audio.currentTime = 0;
      audio.volume = audioVolume(percent);
      try {
        await audio.play();
        if (playbackGenerationRef.current !== generation) {
          // A stop (or a newer attempt) raced this pending play; the stop
          // handler already marked stopped, so do not revive playback.
          return;
        }
        if (audio.paused) {
          markStopped();
          return;
        }
        markPlaying();
        setBlocked(false);
      } catch {
        if (playbackGenerationRef.current !== generation) {
          // A deliberate stop raced the pending play — no blocked notice.
          return;
        }
        // Autoplay may still be blocked until first user gesture on some
        // platforms; surface a dismissible notice — next prayer retries.
        markStopped();
        setBlocked(true);
      }
    }

    async function setup() {
      // Preload is handled by <audio preload="auto">, but also ensure the Tauri
      // event listener is registered for scheduler emissions.
      unlisten = await listen<PrayerTimeEvent['payload']>('prayer-time', async () => {
        let adhanEnabled = true;
        try {
          adhanEnabled = await getAdhanEnabled();
        } catch {
          // Settings unavailable — keep the previous best-effort behaviour.
        }
        // The Rust scheduler already filters per-prayer switches and only emits
        // when the global adhan master is on.
        if (!adhanEnabled) return;
        await attemptPlay(await readVolume());
      });
    }

    void setup();
    return () => {
      if (unlisten) unlisten();
    };
  }, [markPlaying, markStopped]);

  return (
    <>
      <audio
        ref={audioRef}
        src={adhanSrc}
        preload="auto"
        // Hidden, no controls — programmatic playback only.
        style={{ display: 'none' }}
        data-testid="adhan-audio"
        data-canplay={canPlay ? 'true' : 'false'}
      >
        <track kind="captions" />
      </audio>
      {playing && !promptVisible && (
        <div
          data-testid="adhan-playing-indicator"
          className="fixed bottom-4 left-4 z-50 flex items-center gap-3 rounded-lg border bg-background/95 px-3 py-2 text-sm shadow-lg"
        >
          <p className="text-muted-foreground">{t('adhan.playing')}</p>
          <Button size="xs" onClick={() => stopAdhan()}>
            {t('adhan.stop')}
          </Button>
        </div>
      )}
      {blocked && (
        <div role="status" className="fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
          <div className="flex items-center gap-3 rounded-lg border border-destructive/30 bg-background/95 px-4 py-2 text-sm shadow-lg">
            <p className="text-muted-foreground">{t('adhan.blockedNotice')}</p>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setBlocked(false)}
              className="shrink-0 text-xs underline underline-offset-2"
            >
              {t('adhan.dismiss')}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
