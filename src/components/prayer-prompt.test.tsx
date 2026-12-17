// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { initI18n } from '@/i18n';

const captured = vi.hoisted(() => ({
  cb: undefined as unknown as (e: { payload: { prayer: string; time: string } }) => void,
}));

vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn(
    async (_event: string, cb: (e: { payload: { prayer: string; time: string } }) => void) => {
      captured.cb = cb;
      return () => {};
    },
  ),
}));

vi.mock('@/lib/log', () => ({
  getPrayerLog: vi.fn(),
  isLoggablePrayer: vi.fn(),
  logPrayer: vi.fn(),
}));

vi.mock('@/lib/prayer', () => ({
  formatPrayerTime: vi.fn(
    (time: string, _locale: string | undefined, timeZone: string) => `${time} ${timeZone}`,
  ),
  getResolvedLocation: vi.fn(),
  todayDateString: vi.fn((_now?: Date, timeZone?: string) =>
    timeZone === 'Asia/Jakarta' ? '2026-08-26' : '2026-08-25',
  ),
}));

import { PrayerPrompt } from '@/components/prayer-prompt';
import { useAdhanPlayback } from '@/lib/adhan-playback';
import { getPrayerLog, isLoggablePrayer, type LogEntry, logPrayer } from '@/lib/log';
import { formatPrayerTime, getResolvedLocation } from '@/lib/prayer';

function triggerPrayerEvent() {
  act(() => {
    captured.cb({ payload: { prayer: 'dhuhr', time: '12:30' } });
  });
}

function renderPrompt() {
  return render(
    <MemoryRouter>
      <PrayerPrompt />
    </MemoryRouter>,
  );
}

describe('PrayerPrompt double-submit guard', () => {
  beforeAll(async () => {
    await initI18n();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    useAdhanPlayback.setState({ playing: false, promptVisible: false, stopHandler: null });
    vi.mocked(getPrayerLog).mockResolvedValue([]);
    vi.mocked(isLoggablePrayer).mockReturnValue(true);
    vi.mocked(getResolvedLocation).mockResolvedValue({
      city: null,
      latitude: -6.2088,
      longitude: 106.8456,
      timezone: 'Asia/Jakarta',
      location_timezone: 'Asia/Jakarta',
      timezone_source: 'manual_device',
      location_timezone_source: 'manual_device',
      timezone_fallback: false,
    });
  });

  afterEach(() => {
    // The component registers a global keydown listener per prompt; jsdom
    // cleanup from setup.ts unmounts it, but reset the module-level state too.
    document.body.innerHTML = '';
  });

  it('disables the button and shows "Logging…" while logPrayer is in flight', async () => {
    let resolveLog: (value: LogEntry) => void = () => {};
    const gate = new Promise<LogEntry>((res) => {
      resolveLog = res;
    });
    vi.mocked(logPrayer).mockReturnValue(gate);

    renderPrompt();
    triggerPrayerEvent();

    const prayed = await screen.findByRole('button', { name: 'Prayed' });
    fireEvent.click(prayed);

    await waitFor(() => expect(prayed).toBeDisabled());
    expect(prayed).toHaveTextContent('Logging…');
    expect(logPrayer).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveLog({
        log_date: '2026-08-25',
        prayer: 'dhuhr',
        logged_at: '2026-08-25T05:00:00Z',
        status: 'on_time',
      });
    });
    await waitFor(() => expect(screen.getByText(/may it be accepted/i)).toBeInTheDocument());
  });

  it('does not double-log on a double click while submitting', async () => {
    let resolveLog: (value: LogEntry) => void = () => {};
    const gate = new Promise<LogEntry>((res) => {
      resolveLog = res;
    });
    vi.mocked(logPrayer).mockReturnValue(gate);

    renderPrompt();
    triggerPrayerEvent();

    const prayed = await screen.findByRole('button', { name: 'Prayed' });
    fireEvent.click(prayed);
    fireEvent.click(prayed);

    await waitFor(() => expect(prayed).toBeDisabled());
    expect(logPrayer).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveLog({
        log_date: '2026-08-25',
        prayer: 'dhuhr',
        logged_at: '2026-08-25T05:00:00Z',
        status: 'on_time',
      });
    });
  });

  it('formats the prompt time with the resolved location timezone', async () => {
    renderPrompt();
    triggerPrayerEvent();

    expect(await screen.findByText('12:30 Asia/Jakarta')).toBeInTheDocument();
    expect(formatPrayerTime).toHaveBeenCalledWith('12:30', 'en', 'Asia/Jakarta');
  });

  it('uses the resolved location date for the log check and logPrayer', async () => {
    renderPrompt();
    triggerPrayerEvent();

    // The device date is one day behind the resolved Jakarta date.
    await waitFor(() => expect(getPrayerLog).toHaveBeenCalledWith('2026-08-26', '2026-08-26'));

    fireEvent.click(await screen.findByRole('button', { name: 'Prayed' }));
    await waitFor(() => expect(logPrayer).toHaveBeenCalledWith('dhuhr', '2026-08-26'));
  });

  it('keys dismissals by the location-local date', async () => {
    renderPrompt();
    triggerPrayerEvent();

    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss' }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument(),
    );

    // A second event for the same prayer on the same location date must be
    // silenced by the stored dismiss key, not merely re-checked.
    triggerPrayerEvent();
    await waitFor(() => expect(getResolvedLocation).toHaveBeenCalledTimes(2));
    expect(getPrayerLog).toHaveBeenCalledTimes(1);
  });

  it('falls back to an explicit UTC zone when no location resolves', async () => {
    vi.mocked(getResolvedLocation).mockResolvedValue(null);

    renderPrompt();
    triggerPrayerEvent();

    expect(await screen.findByText('12:30 UTC')).toBeInTheDocument();
    expect(getPrayerLog).toHaveBeenCalledWith('2026-08-25', '2026-08-25');
    expect(screen.queryByRole('button', { name: 'Prayed' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /settings/i })).toBeInTheDocument();
  });

  it('replaces the ask action with the error phase after a failed log attempt', async () => {
    vi.mocked(logPrayer).mockRejectedValue(new Error('storage unavailable'));

    renderPrompt();
    triggerPrayerEvent();

    const prayed = await screen.findByRole('button', { name: 'Prayed' });
    fireEvent.click(prayed);

    await waitFor(() => expect(screen.getByText(/couldn.t log/i)).toBeInTheDocument());
    // The ask-phase button is replaced by the inline error; the next prayer
    // event starts a fresh prompt with an enabled button.
    expect(screen.queryByRole('button', { name: 'Prayed' })).not.toBeInTheDocument();
  });

  /** Simulates AdhanPlayer's pause+reset handler and records invocations. */
  function registerFakeStopHandler() {
    const handler = vi.fn(() => useAdhanPlayback.getState().markStopped());
    useAdhanPlayback.getState().registerStopHandler(handler);
    useAdhanPlayback.getState().markPlaying();
    return handler;
  }

  it('shows a Stop adhan button while playing; stopping neither logs nor closes the prompt (FR-1/FR-5)', async () => {
    const stop = registerFakeStopHandler();

    renderPrompt();
    triggerPrayerEvent();

    const stopButton = await screen.findByRole('button', { name: 'Stop adhan' });
    fireEvent.click(stopButton);

    expect(stop).toHaveBeenCalledTimes(1);
    expect(logPrayer).not.toHaveBeenCalled();
    // Stopping only ends playback: the prompt stays open to log, and the
    // Stop control disappears once stopped.
    expect(screen.getByRole('button', { name: 'Prayed' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop adhan' })).not.toBeInTheDocument();
  });

  it('hides the Stop button when nothing is playing (FR-1)', async () => {
    renderPrompt();
    triggerPrayerEvent();

    await screen.findByRole('button', { name: 'Prayed' });
    expect(screen.queryByRole('button', { name: 'Stop adhan' })).not.toBeInTheDocument();
  });

  it('stops playback on Dismiss without logging (FR-2/FR-5)', async () => {
    const stop = registerFakeStopHandler();

    renderPrompt();
    triggerPrayerEvent();

    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss' }));

    expect(stop).toHaveBeenCalledTimes(1);
    expect(logPrayer).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument(),
    );
  });

  it('stops playback on Esc without logging (FR-2/FR-5)', async () => {
    const stop = registerFakeStopHandler();

    renderPrompt();
    triggerPrayerEvent();

    await screen.findByRole('button', { name: 'Prayed' });
    await waitFor(() => expect(useAdhanPlayback.getState().promptVisible).toBe(true));
    fireEvent.keyDown(window, { key: 'Escape' });

    await waitFor(() => expect(stop).toHaveBeenCalledTimes(1));
    expect(logPrayer).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Prayed' })).not.toBeInTheDocument(),
    );
  });

  it('marks the prompt visible in the playback store while open (FR-3 handoff)', async () => {
    renderPrompt();
    triggerPrayerEvent();

    await screen.findByRole('button', { name: 'Prayed' });
    await waitFor(() => expect(useAdhanPlayback.getState().promptVisible).toBe(true));

    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(useAdhanPlayback.getState().promptVisible).toBe(false));
  });
});
