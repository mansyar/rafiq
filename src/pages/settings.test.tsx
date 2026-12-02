// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import { Settings } from './settings';

vi.mock('@/components/location-picker', () => ({
  LocationPicker: () => <div data-testid="location-picker" />,
}));

vi.mock('@/lib/autostart', () => ({
  getLaunchAtLogin: async () => false,
  setLaunchAtLogin: async () => {},
}));

vi.mock('@/lib/prayer', () => ({
  CALCULATION_METHODS: ['MuslimWorldLeague'],
  getAdhanEnabled: async () => false,
  getCalculationMethod: async () => 'MuslimWorldLeague',
  getNotificationEnabled: async () => false,
  setAdhanEnabled: async () => {},
  setCalculationMethod: async () => {},
  setNotificationEnabled: async () => {},
}));

vi.mock('@/lib/recitation-cache', () => ({
  deleteRecitationCache: async () => 0,
  formatCacheSize: (n: number) => `${n} B`,
  getRecitationCacheSummary: async () => ({ total_bytes: 0, surahs: [] }),
}));

vi.mock('@/lib/tauri', () => ({ setSetting: async () => {} }));

vi.mock('@/lib/player-store', () => {
  const store = { getState: () => ({ stop: vi.fn() }) };
  return { useRecitationPlayer: Object.assign(() => store, store) };
});

vi.mock('@/lib/update-store', () => ({
  useUpdateStore: (
    selector: (s: { status: { kind: string }; manualCheck: () => void }) => unknown,
  ) => selector({ status: { kind: 'idle' }, manualCheck: vi.fn() }),
}));

beforeAll(async () => {
  await initI18n();
});

describe('Settings', () => {
  it('renders the shipped licensing and attribution section', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Settings />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByTestId('attribution-text')).toBeInTheDocument();
    expect(screen.getByTestId('attribution-text').textContent).toContain('Tanzil Project');
  });
});
