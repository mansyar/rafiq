// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdhanPlayer } from '@/components/adhan-player';
import { initI18n } from '@/i18n';
import { getAdhanEnabled, getNotificationEnabled } from '@/lib/prayer';
import {
  getPrayerPreferences,
  PRAYER_PREFERENCES_QUERY_KEY,
  type PrayerPreferences,
} from '@/lib/prayer-preferences';

type PrayerTimePayload = { payload: { prayer: string; time: string } };

const captured = vi.hoisted(() => ({
  cb: undefined as ((event: PrayerTimePayload) => void) | undefined,
}));

vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn(async (_event: string, cb: (event: PrayerTimePayload) => void) => {
    captured.cb = cb;
    return () => {
      captured.cb = undefined;
    };
  }),
}));

vi.mock('@/lib/prayer', () => ({
  getAdhanEnabled: vi.fn(),
  getNotificationEnabled: vi.fn(),
}));

vi.mock('@/lib/prayer-preferences', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/prayer-preferences')>()),
  getPrayerPreferences: vi.fn(),
}));

const DEFAULT_PREFERENCES: PrayerPreferences = {
  version: 1,
  prayers: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true },
  volume: 100,
  timezone: { mode: 'location' },
  high_latitude_rule: 'middle_of_the_night',
};

beforeAll(async () => {
  await initI18n();
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getAdhanEnabled).mockResolvedValue(true);
  vi.mocked(getNotificationEnabled).mockResolvedValue(true);
  vi.mocked(getPrayerPreferences).mockResolvedValue(DEFAULT_PREFERENCES);
});

afterEach(() => {
  cleanup();
});

function renderPlayer() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  const view = render(
    <QueryClientProvider client={client}>
      <AdhanPlayer />
    </QueryClientProvider>,
  );
  return { client, ...view };
}

function audioElement(): HTMLAudioElement {
  return screen.getByTestId('adhan-audio') as HTMLAudioElement;
}

/** Replaces play() on the element so no prototype spy leaks between tests. */
function stubPlay(audio: HTMLAudioElement, impl: () => Promise<void>) {
  const play = vi.fn(impl);
  Object.defineProperty(audio, 'play', { value: play, configurable: true });
  return play;
}

function stubPause(audio: HTMLAudioElement) {
  const pause = vi.fn();
  Object.defineProperty(audio, 'pause', { value: pause, configurable: true });
  return pause;
}

async function waitForListener(): Promise<void> {
  await waitFor(() => expect(captured.cb).toBeTypeOf('function'));
}

function triggerPrayerEvent(): Promise<void> {
  return act(async () => {
    captured.cb?.({ payload: { prayer: 'fajr', time: '05:00' } });
  });
}

describe('AdhanPlayer', () => {
  it('applies volume 0 and still calls play', async () => {
    vi.mocked(getPrayerPreferences).mockResolvedValue({ ...DEFAULT_PREFERENCES, volume: 0 });
    renderPlayer();
    await waitForListener();
    const play = stubPlay(audioElement(), async () => {});

    await triggerPrayerEvent();

    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    expect(audioElement().volume).toBe(0);
  });

  it('maps volume 55 to 0.55', async () => {
    vi.mocked(getPrayerPreferences).mockResolvedValue({ ...DEFAULT_PREFERENCES, volume: 55 });
    renderPlayer();
    await waitForListener();
    const play = stubPlay(audioElement(), async () => {});

    await triggerPrayerEvent();

    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    expect(audioElement().volume).toBeCloseTo(0.55);
  });

  it('maps volume 100 to 1', async () => {
    renderPlayer();
    await waitForListener();
    const play = stubPlay(audioElement(), async () => {});

    await triggerPrayerEvent();

    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    expect(audioElement().volume).toBe(1);
  });

  it('suppresses playback when the adhan master is off even if notifications are on', async () => {
    vi.mocked(getAdhanEnabled).mockResolvedValue(false);
    renderPlayer();
    await waitForListener();
    const play = stubPlay(audioElement(), async () => {});

    await triggerPrayerEvent();
    await waitFor(() => expect(getAdhanEnabled).toHaveBeenCalled());

    expect(play).not.toHaveBeenCalled();
  });

  it('plays when notifications are off but the adhan master is on', async () => {
    vi.mocked(getNotificationEnabled).mockResolvedValue(false);
    renderPlayer();
    await waitForListener();
    const play = stubPlay(audioElement(), async () => {});

    await triggerPrayerEvent();

    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    expect(getNotificationEnabled).not.toHaveBeenCalled();
  });

  it('changes volume from the preference cache without pausing or restarting playback', async () => {
    vi.mocked(getPrayerPreferences).mockResolvedValue({ ...DEFAULT_PREFERENCES, volume: 25 });
    const { client } = renderPlayer();
    await waitForListener();
    const audio = audioElement();
    const play = stubPlay(audio, async () => {});
    const pause = stubPause(audio);

    await triggerPrayerEvent();
    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    expect(audio.volume).toBeCloseTo(0.25);

    Object.defineProperty(audio, 'currentTime', {
      value: 12.5,
      writable: true,
      configurable: true,
    });

    act(() => {
      client.setQueryData(PRAYER_PREFERENCES_QUERY_KEY, { ...DEFAULT_PREFERENCES, volume: 40 });
    });

    await waitFor(() => expect(audio.volume).toBeCloseTo(0.4));
    expect(audio.currentTime).toBe(12.5);
    expect(play).toHaveBeenCalledTimes(1);
    expect(pause).not.toHaveBeenCalled();
  });

  it('surfaces a visible notice when play() is rejected (autoplay blocked)', async () => {
    renderPlayer();
    await waitForListener();
    stubPlay(audioElement(), () => Promise.reject(new Error('NotAllowedError: play() failed')));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    await triggerPrayerEvent();
    expect(screen.getByRole('status')).toHaveTextContent(/playback was blocked/i);
  });

  it('clears the notice when a later prayer event plays successfully', async () => {
    renderPlayer();
    await waitForListener();
    const audio = audioElement();
    let attempts = 0;
    const play = stubPlay(audio, () => {
      attempts += 1;
      return attempts === 1 ? Promise.reject(new Error('NotAllowedError')) : Promise.resolve();
    });

    await triggerPrayerEvent();
    expect(screen.getByRole('status')).toHaveTextContent(/playback was blocked/i);
    await triggerPrayerEvent();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('dismisses the notice without affecting the next-prayer listener', async () => {
    renderPlayer();
    await waitForListener();
    stubPlay(audioElement(), () => Promise.reject(new Error('NotAllowedError')));

    await triggerPrayerEvent();
    fireEvent.click(screen.getByRole('button', { name: /dismiss/i }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    // The listener stays registered — a later event retries playback.
    await triggerPrayerEvent();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('removes the scheduler listener on unmount', async () => {
    const { unmount } = renderPlayer();
    await waitForListener();

    unmount();

    expect(captured.cb).toBeUndefined();
  });
});
