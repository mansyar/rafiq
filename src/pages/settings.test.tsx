// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor as rtlWaitFor, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import { Settings } from './settings';

// FR-5: Testing Library's default 50ms poll interval dominated wall time in
// this async-heavy suite. Poll every 5ms; every timeout and assertion is
// unchanged (track 20261216-test-suite-speed-determinism).
const waitFor = (
  callback: Parameters<typeof rtlWaitFor>[0],
  options?: Parameters<typeof rtlWaitFor>[1],
) => rtlWaitFor(callback, { interval: 5, ...options });

vi.mock('@/components/location-picker', () => ({
  LocationPicker: () => <div data-testid="location-picker" />,
}));

vi.mock('@/lib/autostart', () => ({
  getLaunchAtLogin: vi.fn(async () => false),
  setLaunchAtLogin: vi.fn(async () => {}),
}));

vi.mock('@/lib/prayer', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/prayer')>();
  const getResolvedLocation = vi.fn();
  return {
    CALCULATION_METHODS: ['MuslimWorldLeague'],
    clampReminderLeadMinutes: original.clampReminderLeadMinutes,
    getAdhanEnabled: async () => false,
    getCalculationMethod: async () => 'MuslimWorldLeague',
    getNotificationEnabled: async () => false,
    getReminderLeadMinutes: vi.fn(async () => 0),
    getResolvedLocation,
    RESOLVED_LOCATION_QUERY_KEY: original.RESOLVED_LOCATION_QUERY_KEY,
    resolvedLocationQueryOptions: vi.fn(() => ({
      ...original.resolvedLocationQueryOptions(),
      queryFn: getResolvedLocation,
    })),
    setAdhanEnabled: vi.fn(async () => {}),
    setCalculationMethod: vi.fn(async () => {}),
    setNotificationEnabled: vi.fn(async () => {}),
    setReminderLeadMinutes: vi.fn(async () => {}),
  };
});

vi.mock('@/lib/prayer-preferences', async (importOriginal) => ({
  ...(await importOriginal()),
  getPrayerPreferences: vi.fn(),
  setPrayerPreferences: vi.fn(),
}));

vi.mock('@/lib/recitation-cache', () => ({
  deleteRecitationCache: vi.fn(async () => 0),
  formatCacheSize: (n: number) => `${n} B`,
  getRecitationCacheSummary: vi.fn(async () => ({ total_bytes: 0, surahs: [] as never[] })),
}));

vi.mock('@/lib/tauri', () => ({
  isTauri: () => false,
  setSetting: vi.fn(async () => {}),
}));

vi.mock('@/lib/packs', () => ({
  CONTENT_PACKS_QUERY_KEY: ['content-packs'],
  listContentPacks: vi.fn(async () => []),
  inspectContentPack: vi.fn(),
  installContentPack: vi.fn(),
  rollbackContentPack: vi.fn(),
  resetContentPack: vi.fn(),
  invalidateAfterPackChange: vi.fn(async () => {}),
  packErrorMessage: vi.fn(() => 'Could not complete the operation.'),
}));

vi.mock('@/lib/ipc', () => ({
  exportBackup: vi.fn(),
  inspectBackup: vi.fn(),
  listSnapshots: vi.fn(async () => []),
  restoreBackup: vi.fn(),
  restoreSnapshot: vi.fn(),
}));

vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn(), save: vi.fn() }));

vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn(async () => () => {}),
}));

const playerMock = vi.hoisted(() => ({
  stop: vi.fn(),
  status: 'idle' as string,
  current: null as { surahId: number } | null,
}));

const updateMock = vi.hoisted(() => ({ manualCheck: vi.fn(async () => {}) }));

vi.mock('@/lib/player-store', () => {
  const store = { getState: () => playerMock };
  return { useRecitationPlayer: Object.assign(() => playerMock, store) };
});

vi.mock('@/lib/update-store', () => ({
  useUpdateStore: (
    selector: (s: { status: { kind: string }; manualCheck: () => Promise<void> }) => unknown,
  ) => selector({ status: { kind: 'idle' }, manualCheck: updateMock.manualCheck }),
}));

import { setLaunchAtLogin } from '@/lib/autostart';
import {
  getReminderLeadMinutes,
  getResolvedLocation,
  type ResolvedLocation,
  resolvedLocationQueryOptions,
  setAdhanEnabled,
  setCalculationMethod,
  setNotificationEnabled,
  setReminderLeadMinutes,
} from '@/lib/prayer';
import {
  getPrayerPreferences,
  type PrayerPreferences,
  setPrayerPreferences,
} from '@/lib/prayer-preferences';
import { deleteRecitationCache, getRecitationCacheSummary } from '@/lib/recitation-cache';
import { setSetting } from '@/lib/tauri';

const DEFAULT_PREFERENCES: PrayerPreferences = {
  version: 1,
  prayers: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true },
  volume: 100,
  timezone: { mode: 'location' },
  high_latitude_rule: 'middle_of_the_night',
};

const RESOLVED_LOCATION: ResolvedLocation = {
  city: null,
  latitude: -6.2088,
  longitude: 106.8456,
  timezone: 'Asia/Jakarta',
  location_timezone: 'Asia/Jakarta',
  timezone_source: 'manual_device',
  location_timezone_source: 'manual_device',
  timezone_fallback: false,
};

function renderSettings() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Settings />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function renderReady() {
  renderSettings();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Fajr' })).toBeEnabled());
}

beforeAll(async () => {
  await initI18n();
});

beforeEach(() => {
  vi.clearAllMocks();
  playerMock.status = 'idle';
  playerMock.current = null;
  vi.mocked(setLaunchAtLogin).mockResolvedValue(undefined);
  vi.mocked(setCalculationMethod).mockResolvedValue(undefined);
  vi.mocked(setNotificationEnabled).mockResolvedValue(undefined);
  vi.mocked(setAdhanEnabled).mockResolvedValue(undefined);
  vi.mocked(getReminderLeadMinutes).mockResolvedValue(0);
  vi.mocked(setReminderLeadMinutes).mockResolvedValue(undefined);
  vi.mocked(setSetting).mockResolvedValue(undefined);
  vi.mocked(deleteRecitationCache).mockResolvedValue(0);
  vi.mocked(getRecitationCacheSummary).mockResolvedValue({ total_bytes: 0, surahs: [] });
  vi.mocked(getResolvedLocation).mockResolvedValue(RESOLVED_LOCATION);
  vi.mocked(getPrayerPreferences).mockResolvedValue(DEFAULT_PREFERENCES);
  vi.mocked(setPrayerPreferences).mockImplementation(async (patch) => ({
    ...DEFAULT_PREFERENCES,
    ...patch,
  }));
});

describe('Settings', () => {
  it('renders the shipped licensing and attribution section', async () => {
    renderSettings();

    expect(await screen.findByTestId('attribution-text')).toBeInTheDocument();
    expect(resolvedLocationQueryOptions).toHaveBeenCalled();
    expect(screen.getByTestId('attribution-text').textContent).toContain('Tanzil Project');
  });

  it('mounts the signed content packs section', async () => {
    renderSettings();

    expect(await screen.findByRole('heading', { name: 'Content packs' })).toBeInTheDocument();
  });

  it('renders every prayer preference control with an accessible name', async () => {
    await renderReady();

    expect(screen.getByText('Prayer reminders')).toBeInTheDocument();
    for (const name of ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
    }

    expect(screen.getByRole('button', { name: 'Prayer notifications' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByRole('button', { name: 'Adhan sound' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByLabelText<HTMLInputElement>('Volume').value).toBe('100');
    expect(screen.getByRole('button', { name: 'Use location timezone' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByLabelText('Custom IANA timezone')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save timezone' })).toBeInTheDocument();
    expect(screen.getByLabelText('High-latitude rule')).toHaveValue('middle_of_the_night');
    expect(screen.getByRole('button', { name: 'Preview adhan' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByTestId('adhan-preview')).toBeInTheDocument();
  });

  it('writes a full prayer toggle payload', async () => {
    await renderReady();

    fireEvent.click(screen.getByRole('button', { name: 'Fajr' }));

    await waitFor(() =>
      expect(setPrayerPreferences).toHaveBeenCalledWith({
        prayers: { fajr: false, dhuhr: true, asr: true, maghrib: true, isha: true },
      }),
    );
  });

  it('commits the volume once on keyboard key up', async () => {
    await renderReady();
    const slider = screen.getByLabelText<HTMLInputElement>('Volume');

    fireEvent.change(slider, { target: { value: '55' } });
    fireEvent.keyUp(slider, { key: 'ArrowLeft' });

    await waitFor(() => expect(setPrayerPreferences).toHaveBeenCalledWith({ volume: 55 }));
    expect(setPrayerPreferences).toHaveBeenCalledTimes(1);
  });

  it('saves a validated custom timezone', async () => {
    await renderReady();
    const input = screen.getByLabelText('Custom IANA timezone');

    fireEvent.change(input, { target: { value: 'Asia/Kathmandu' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save timezone' }));

    await waitFor(() =>
      expect(setPrayerPreferences).toHaveBeenCalledWith({
        timezone: { mode: 'fixed', zone: 'Asia/Kathmandu' },
      }),
    );
  });

  it('rejects an invalid timezone without saving', async () => {
    await renderReady();
    const input = screen.getByLabelText('Custom IANA timezone');

    fireEvent.change(input, { target: { value: 'Mars/Olympus' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save timezone' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Enter a valid IANA timezone, such as Asia/Jakarta.',
    );
    expect(setPrayerPreferences).not.toHaveBeenCalled();
  });

  it('returns to the location timezone when selected', async () => {
    vi.mocked(getPrayerPreferences).mockResolvedValue({
      ...DEFAULT_PREFERENCES,
      timezone: { mode: 'fixed', zone: 'Asia/Kathmandu' },
    });
    await renderReady();

    fireEvent.click(screen.getByRole('button', { name: 'Use location timezone' }));

    await waitFor(() =>
      expect(setPrayerPreferences).toHaveBeenCalledWith({ timezone: { mode: 'location' } }),
    );
  });

  it('saves a high-latitude rule', async () => {
    await renderReady();

    fireEvent.change(screen.getByLabelText('High-latitude rule'), {
      target: { value: 'twilight_angle' },
    });

    await waitFor(() =>
      expect(setPrayerPreferences).toHaveBeenCalledWith({
        high_latitude_rule: 'twilight_angle',
      }),
    );
  });

  it('plays the bundled preview and stops it on request', async () => {
    await renderReady();
    const audio = screen.getByTestId('adhan-preview') as HTMLAudioElement;
    const play = vi.fn().mockResolvedValue(undefined);
    const pause = vi.fn();
    Object.defineProperty(audio, 'play', { value: play, configurable: true });
    Object.defineProperty(audio, 'pause', { value: pause, configurable: true });

    fireEvent.click(screen.getByRole('button', { name: 'Preview adhan' }));

    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Stop preview' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Stop preview' }));

    expect(pause).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Preview adhan' })).toBeInTheDocument();
  });

  it('follows the slider volume while previewing without restarting', async () => {
    await renderReady();
    const audio = screen.getByTestId('adhan-preview') as HTMLAudioElement;
    const play = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(audio, 'play', { value: play, configurable: true });

    fireEvent.click(screen.getByRole('button', { name: 'Preview adhan' }));
    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    expect(audio.volume).toBe(1);

    Object.defineProperty(audio, 'currentTime', {
      value: 8,
      writable: true,
      configurable: true,
    });

    fireEvent.change(screen.getByLabelText('Volume'), { target: { value: '35' } });

    await waitFor(() => expect(audio.volume).toBeCloseTo(0.35));
    expect(audio.currentTime).toBe(8);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('stops the preview when the settings card unmounts', async () => {
    const { unmount } = renderSettings();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Fajr' })).toBeEnabled());
    const audio = screen.getByTestId('adhan-preview') as HTMLAudioElement;
    const play = vi.fn().mockResolvedValue(undefined);
    const pause = vi.fn();
    Object.defineProperty(audio, 'play', { value: play, configurable: true });
    Object.defineProperty(audio, 'pause', { value: pause, configurable: true });

    fireEvent.click(screen.getByRole('button', { name: 'Preview adhan' }));
    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));

    unmount();

    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('shows a field-level error when saving fails', async () => {
    vi.mocked(setPrayerPreferences).mockRejectedValueOnce(new Error('offline'));
    await renderReady();

    fireEvent.click(screen.getByRole('button', { name: 'Fajr' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save this preference: Error: offline',
    );
  });

  it('disables preference controls until preferences load', async () => {
    vi.mocked(getPrayerPreferences).mockReturnValue(new Promise<PrayerPreferences>(() => {}));
    renderSettings();

    expect(await screen.findByRole('button', { name: 'Preview adhan' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Fajr' })).toBeDisabled();
    expect(screen.getByLabelText('Volume')).toBeDisabled();
    expect(screen.getByLabelText('High-latitude rule')).toBeDisabled();
  });

  it('surfaces a load failure and disables preference writes', async () => {
    vi.mocked(getPrayerPreferences).mockRejectedValue(new Error('offline'));
    renderSettings();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load prayer preferences: Error: offline',
    );
    expect(screen.getByRole('button', { name: 'Fajr' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Preview adhan' })).toBeDisabled();
    expect(screen.getByLabelText('Volume')).toBeDisabled();
    expect(screen.getByLabelText('High-latitude rule')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Use location timezone' })).toBeDisabled();
    expect(screen.getByLabelText('Custom IANA timezone')).toBeDisabled();
    // Master switches are independent of the preferences payload.
    expect(screen.getByRole('button', { name: 'Prayer notifications' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Adhan sound' })).toBeEnabled();
    expect(setPrayerPreferences).not.toHaveBeenCalled();
  });

  it('persists a language switch and tolerates a failed persist', async () => {
    const first = renderSettings();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Fajr' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Bahasa Indonesia' }));
    await waitFor(() => expect(setSetting).toHaveBeenCalledWith('locale', 'id'));
    // Restore English for the remaining tests in this file.
    await initI18n('en');
    first.unmount();

    vi.mocked(setSetting).mockRejectedValueOnce(new Error('readonly'));
    renderSettings();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Fajr' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Bahasa Indonesia' }));
    await waitFor(() => expect(setSetting).toHaveBeenCalledTimes(2));
    await initI18n('en');
  });

  it('saves the calculation method', async () => {
    await renderReady();
    fireEvent.click(screen.getByRole('button', { name: /MuslimWorldLeague/ }));
    await waitFor(() => expect(setCalculationMethod).toHaveBeenCalledWith('MuslimWorldLeague'));
  });

  it('toggles notifications, adhan, and launch at login', async () => {
    await renderReady();

    fireEvent.click(screen.getByRole('button', { name: 'Prayer notifications' }));
    await waitFor(() => expect(setNotificationEnabled).toHaveBeenCalledWith(true));

    fireEvent.click(screen.getByRole('button', { name: 'Adhan sound' }));
    await waitFor(() => expect(setAdhanEnabled).toHaveBeenCalledWith(true));

    const row = screen.getByText('Launch at login').parentElement?.parentElement;
    expect(row).toBeTruthy();
    fireEvent.click(within(row as HTMLElement).getByRole('button', { name: 'Off' }));
    await waitFor(() => expect(setLaunchAtLogin).toHaveBeenCalledWith(true));
  });

  it('runs a manual update check and the setup-again navigation', async () => {
    await renderReady();
    fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
    await waitFor(() => expect(updateMock.manualCheck).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'Run setup again' }));
  });

  it('deletes one surah cache row and stops playback of that surah', async () => {
    vi.mocked(getRecitationCacheSummary).mockResolvedValue({
      total_bytes: 2048,
      surahs: [{ surah_id: 1, ayah_count: 7, size_bytes: 2048 }],
    });
    playerMock.status = 'playing';
    playerMock.current = { surahId: 1 };
    await renderReady();

    expect(await screen.findByText('Surah 1 · 7 ayahs · 2048 B')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Surah 1 downloads' }));
    await waitFor(() => expect(deleteRecitationCache).toHaveBeenCalledWith(1));
    await waitFor(() => expect(playerMock.stop).toHaveBeenCalledTimes(1));
  });

  it('confirms and cancels clearing the whole recitation cache', async () => {
    vi.mocked(getRecitationCacheSummary).mockResolvedValue({
      total_bytes: 2048,
      surahs: [{ surah_id: 1, ayah_count: 7, size_bytes: 2048 }],
    });
    await renderReady();
    expect(await screen.findByText('Surah 1 · 7 ayahs · 2048 B')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(await screen.findByText('Delete all downloaded recitations?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByText('Delete all downloaded recitations?')).not.toBeInTheDocument(),
    );
    expect(deleteRecitationCache).not.toHaveBeenCalled();

    playerMock.status = 'playing';
    playerMock.current = { surahId: 2 };
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, delete' }));
    await waitFor(() => expect(deleteRecitationCache).toHaveBeenCalledWith(undefined));
    await waitFor(() => expect(playerMock.stop).toHaveBeenCalledTimes(1));
  });

  it('keeps the preview stopped when playback rejects', async () => {
    await renderReady();
    const audio = screen.getByTestId('adhan-preview') as HTMLAudioElement;
    const play = vi.fn().mockRejectedValue(new Error('autoplay blocked'));
    Object.defineProperty(audio, 'play', { value: play, configurable: true });

    fireEvent.click(screen.getByRole('button', { name: 'Preview adhan' }));
    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Preview adhan' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('ends the preview when the audio finishes', async () => {
    await renderReady();
    const audio = screen.getByTestId('adhan-preview') as HTMLAudioElement;
    const play = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(audio, 'play', { value: play, configurable: true });

    fireEvent.click(screen.getByRole('button', { name: 'Preview adhan' }));
    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    fireEvent(audio, new Event('ended'));
    expect(screen.getByRole('button', { name: 'Preview adhan' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('does not save when the committed volume is unchanged', async () => {
    await renderReady();
    const slider = screen.getByLabelText<HTMLInputElement>('Volume');
    fireEvent.change(slider, { target: { value: '100' } });
    fireEvent.keyUp(slider, { key: 'ArrowLeft' });
    expect(setPrayerPreferences).not.toHaveBeenCalled();
  });

  it('renders the reminder lead presets with the saved selection pressed', async () => {
    vi.mocked(getReminderLeadMinutes).mockResolvedValue(10);
    await renderReady();

    const group = await screen.findByRole('group', { name: 'Remind me before prayer' });
    await waitFor(() =>
      expect(within(group).getByRole('button', { name: '10 min' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
    expect(within(group).getByRole('button', { name: 'Off' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(within(group).getByRole('button', { name: '5 min' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(within(group).getByRole('button', { name: '30 min' })).toBeInTheDocument();
    expect(screen.getByLabelText('Custom lead minutes (1–60)')).toBeInTheDocument();
  });

  it('shows a stored custom reminder lead in the custom input', async () => {
    vi.mocked(getReminderLeadMinutes).mockResolvedValue(45);
    await renderReady();

    const input = screen.getByLabelText<HTMLInputElement>('Custom lead minutes (1–60)');
    await waitFor(() => expect(input.value).toBe('45'));
  });

  it('persists a reminder lead preset and Off through the lead setter', async () => {
    await renderReady();
    const group = await screen.findByRole('group', { name: 'Remind me before prayer' });

    fireEvent.click(within(group).getByRole('button', { name: '15 min' }));
    await waitFor(() => expect(setReminderLeadMinutes).toHaveBeenCalledWith(15));

    fireEvent.click(within(group).getByRole('button', { name: 'Off' }));
    await waitFor(() => expect(setReminderLeadMinutes).toHaveBeenCalledWith(0));
  });

  it('applies a custom reminder lead and clamps values above 60', async () => {
    await renderReady();
    const input = screen.getByLabelText('Custom lead minutes (1–60)');

    fireEvent.change(input, { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(setReminderLeadMinutes).toHaveBeenCalledWith(45));

    fireEvent.change(input, { target: { value: '90' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(setReminderLeadMinutes).toHaveBeenCalledWith(60));
  });

  it('shows a field-level error when the reminder lead cannot be saved', async () => {
    vi.mocked(setReminderLeadMinutes).mockRejectedValueOnce(new Error('offline'));
    await renderReady();
    const group = await screen.findByRole('group', { name: 'Remind me before prayer' });

    fireEvent.click(within(group).getByRole('button', { name: '5 min' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save the reminder lead. Please try again.',
    );
  });

  it('refreshes the saved reminder lead after a failed save', async () => {
    vi.mocked(getReminderLeadMinutes).mockResolvedValueOnce(10).mockResolvedValue(15);
    vi.mocked(setReminderLeadMinutes).mockRejectedValueOnce(new Error('permission denied'));
    await renderReady();
    const group = await screen.findByRole('group', { name: 'Remind me before prayer' });
    await waitFor(() =>
      expect(within(group).getByRole('button', { name: '10 min' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );

    fireEvent.click(within(group).getByRole('button', { name: '5 min' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await waitFor(() =>
      expect(within(group).getByRole('button', { name: '15 min' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
  });

  it('localizes the reminder lead control in Indonesian', async () => {
    vi.mocked(getReminderLeadMinutes).mockResolvedValue(30);
    await initI18n('id');
    try {
      renderSettings();
      expect(await screen.findByText('Ingatkan sebelum salat')).toBeInTheDocument();
      const group = screen.getByRole('group', { name: 'Ingatkan sebelum salat' });
      await waitFor(() =>
        expect(within(group).getByRole('button', { name: '30 mnt' })).toHaveAttribute(
          'aria-pressed',
          'true',
        ),
      );
      expect(within(group).getByRole('button', { name: 'Nonaktif' })).toBeInTheDocument();
    } finally {
      await initI18n('en');
    }
  });
});
