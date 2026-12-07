// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import { Settings } from './settings';

vi.mock('@/components/location-picker', () => ({
  LocationPicker: () => <div data-testid="location-picker" />,
}));

vi.mock('@/lib/autostart', () => ({
  getLaunchAtLogin: async () => false,
  setLaunchAtLogin: async () => {},
}));

vi.mock('@/lib/prayer', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/prayer')>();
  const getResolvedLocation = vi.fn();
  return {
    CALCULATION_METHODS: ['MuslimWorldLeague'],
    getAdhanEnabled: async () => false,
    getCalculationMethod: async () => 'MuslimWorldLeague',
    getNotificationEnabled: async () => false,
    getResolvedLocation,
    RESOLVED_LOCATION_QUERY_KEY: original.RESOLVED_LOCATION_QUERY_KEY,
    resolvedLocationQueryOptions: vi.fn(() => ({
      ...original.resolvedLocationQueryOptions(),
      queryFn: getResolvedLocation,
    })),
    setAdhanEnabled: async () => {},
    setCalculationMethod: async () => {},
    setNotificationEnabled: async () => {},
  };
});

vi.mock('@/lib/prayer-preferences', async (importOriginal) => ({
  ...(await importOriginal()),
  getPrayerPreferences: vi.fn(),
  setPrayerPreferences: vi.fn(),
}));

vi.mock('@/lib/recitation-cache', () => ({
  deleteRecitationCache: async () => 0,
  formatCacheSize: (n: number) => `${n} B`,
  getRecitationCacheSummary: async () => ({ total_bytes: 0, surahs: [] }),
}));

vi.mock('@/lib/tauri', () => ({ isTauri: () => false, setSetting: async () => {} }));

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

vi.mock('@/lib/player-store', () => {
  const store = { getState: () => ({ stop: vi.fn() }) };
  return { useRecitationPlayer: Object.assign(() => store, store) };
});

vi.mock('@/lib/update-store', () => ({
  useUpdateStore: (
    selector: (s: { status: { kind: string }; manualCheck: () => void }) => unknown,
  ) => selector({ status: { kind: 'idle' }, manualCheck: vi.fn() }),
}));

import {
  getResolvedLocation,
  type ResolvedLocation,
  resolvedLocationQueryOptions,
} from '@/lib/prayer';
import {
  getPrayerPreferences,
  type PrayerPreferences,
  setPrayerPreferences,
} from '@/lib/prayer-preferences';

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
});
