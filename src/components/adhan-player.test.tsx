// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor as rtlWaitFor,
  screen,
} from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdhanPlayer } from '@/components/adhan-player';
import { initI18n } from '@/i18n';
import { useAdhanPlayback } from '@/lib/adhan-playback';
import { getAdhanEnabled, getNotificationEnabled } from '@/lib/prayer';
import {
  getPrayerPreferences,
  PRAYER_PREFERENCES_QUERY_KEY,
  type PrayerPreferences,
} from '@/lib/prayer-preferences';

// FR-5: Testing Library's default 50ms poll interval dominated wall time in
// this listener-driven suite. Poll every 5ms; timeouts and assertions are
// unchanged (track 20261216-test-suite-speed-determinism).
const waitFor = (
  callback: Parameters<typeof rtlWaitFor>[0],
  options?: Parameters<typeof rtlWaitFor>[1],
) => rtlWaitFor(callback, { interval: 5, ...options });

type PrayerTimePayload = { payload: { prayer: string; time: string } };

const captured = vi.hoisted(() => ({
  cb: undefined as ((event: PrayerTimePayload) => void) | undefined,
  stopCb: undefined as ((event: PrayerTimePayload) => void) | undefined,
}));

vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn(async (event: string, cb: (event: PrayerTimePayload) => void) => {
    if (event === 'adhan-stop-requested') {
      captured.stopCb = cb;
      return () => {
        captured.stopCb = undefined;
      };
    }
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
  useAdhanPlayback.setState({ playing: false, promptVisible: false, stopHandler: null });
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
  const play = vi.fn(async () => {
    try {
      await impl();
    } catch (error) {
      Object.defineProperty(audio, 'paused', { value: true, configurable: true });
      throw error;
    }
    Object.defineProperty(audio, 'paused', { value: false, configurable: true });
  });
  Object.defineProperty(audio, 'play', { value: play, configurable: true });
  return play;
}

function stubPause(audio: HTMLAudioElement) {
  const pause = vi.fn(() => {
    Object.defineProperty(audio, 'paused', { value: true, configurable: true });
  });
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

/** Fires the prayer-time listener without awaiting play() settlement. */
function startPrayerEvent(): void {
  act(() => {
    captured.cb?.({ payload: { prayer: 'fajr', time: '05:00' } });
  });
}

async function waitForStopListener(): Promise<void> {
  await waitFor(() => expect(captured.stopCb).toBeTypeOf('function'));
}

function triggerTrayStopEvent(): Promise<void> {
  return act(async () => {
    captured.stopCb?.({ payload: { prayer: '', time: '' } });
  });
}

function indicator(): HTMLElement | null {
  return screen.queryByTestId('adhan-playing-indicator');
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
    await waitForStopListener();

    unmount();

    expect(captured.cb).toBeUndefined();
    expect(captured.stopCb).toBeUndefined();
  });

  it('shows a minimal playing indicator with Stop when no prompt is visible (FR-3)', async () => {
    renderPlayer();
    await waitForListener();
    const play = stubPlay(audioElement(), async () => {});

    await triggerPrayerEvent();
    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));

    expect(indicator()).toBeInTheDocument();
    expect(indicator()).toHaveTextContent(/adhan playing/i);
    expect(screen.getByRole('button', { name: /stop adhan/i })).toBeInTheDocument();
  });

  it('stops playback from the indicator button: pause, rewind, hide (FR-3)', async () => {
    renderPlayer();
    await waitForListener();
    const audio = audioElement();
    stubPlay(audio, async () => {});
    const pause = stubPause(audio);

    await triggerPrayerEvent();
    await waitFor(() => expect(indicator()).toBeInTheDocument());

    Object.defineProperty(audio, 'currentTime', {
      value: 7.5,
      writable: true,
      configurable: true,
    });
    fireEvent.click(screen.getByRole('button', { name: /stop adhan/i }));

    expect(pause).toHaveBeenCalledTimes(1);
    expect(audio.currentTime).toBe(0);
    expect(indicator()).not.toBeInTheDocument();
    expect(useAdhanPlayback.getState().playing).toBe(false);
  });

  it('hides the indicator while the prayer prompt is visible (FR-1/FR-3)', async () => {
    renderPlayer();
    await waitForListener();
    stubPlay(audioElement(), async () => {});

    await triggerPrayerEvent();
    await waitFor(() => expect(indicator()).toBeInTheDocument());

    act(() => useAdhanPlayback.getState().setPromptVisible(true));
    expect(indicator()).not.toBeInTheDocument();
    expect(useAdhanPlayback.getState().playing).toBe(true);

    act(() => useAdhanPlayback.getState().setPromptVisible(false));
    expect(indicator()).toBeInTheDocument();
  });

  it('stops playback on the tray stop event (FR-4)', async () => {
    renderPlayer();
    await waitForListener();
    await waitForStopListener();
    const audio = audioElement();
    stubPlay(audio, async () => {});
    const pause = stubPause(audio);

    await triggerPrayerEvent();
    await waitFor(() => expect(indicator()).toBeInTheDocument());

    await triggerTrayStopEvent();

    expect(pause).toHaveBeenCalledTimes(1);
    expect(audio.currentTime).toBe(0);
    expect(indicator()).not.toBeInTheDocument();
  });

  it('hides the indicator when playback ends naturally', async () => {
    renderPlayer();
    await waitForListener();
    const audio = audioElement();
    stubPlay(audio, async () => {});

    await triggerPrayerEvent();
    await waitFor(() => expect(indicator()).toBeInTheDocument());

    fireEvent(audio, new Event('ended'));

    expect(useAdhanPlayback.getState().playing).toBe(false);
    expect(indicator()).not.toBeInTheDocument();
  });

  it('does not show the indicator when play() is rejected (blocked notice only)', async () => {
    renderPlayer();
    await waitForListener();
    stubPlay(audioElement(), () => Promise.reject(new Error('NotAllowedError')));

    await triggerPrayerEvent();

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(indicator()).not.toBeInTheDocument();
    expect(useAdhanPlayback.getState().playing).toBe(false);
  });

  it('stop while play() is pending, then resolve: does not mark playing or show blocked notice (F1)', async () => {
    renderPlayer();
    await waitForListener();
    const audio = audioElement();
    let resolvePlay: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      resolvePlay = resolve;
    });
    const play = stubPlay(audio, () => gate);
    const pause = stubPause(audio);

    startPrayerEvent();
    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));

    act(() => {
      useAdhanPlayback.getState().stopAdhan();
    });
    expect(pause).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolvePlay();
    });

    expect(useAdhanPlayback.getState().playing).toBe(false);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(indicator()).not.toBeInTheDocument();
  });

  it('stop while play() is pending, then reject: no blocked notice (F1)', async () => {
    renderPlayer();
    await waitForListener();
    const audio = audioElement();
    let rejectPlay: (error: Error) => void = () => {};
    const gate = new Promise<void>((_resolve, reject) => {
      rejectPlay = reject;
    });
    const play = stubPlay(audio, () => gate);
    const pause = stubPause(audio);

    startPrayerEvent();
    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));

    act(() => {
      useAdhanPlayback.getState().stopAdhan();
    });
    expect(pause).toHaveBeenCalledTimes(1);

    await act(async () => {
      rejectPlay(new Error('NotAllowedError'));
    });

    expect(useAdhanPlayback.getState().playing).toBe(false);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(indicator()).not.toBeInTheDocument();
  });
});
