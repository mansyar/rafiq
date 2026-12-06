// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { getVersion } from '@tauri-apps/api/app';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import { getPrayerLog, logPrayer } from '@/lib/log';
import { getResolvedLocation, todayDateString } from '@/lib/prayer';
import { listSurahs } from '@/lib/quran';
import { Layout } from './layout';

vi.mock('@tauri-apps/api/app', () => ({ getVersion: vi.fn() }));
vi.mock('@/lib/tauri', () => ({ setWindowTitle: vi.fn() }));
vi.mock('@/lib/log', async (importOriginal) => ({
  ...(await importOriginal()),
  getPrayerLog: vi.fn(),
  logPrayer: vi.fn(),
}));
vi.mock('@/lib/prayer', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/prayer')>();
  const getResolvedLocation = vi.fn();
  return {
    ...original,
    getResolvedLocation,
    RESOLVED_LOCATION_QUERY_KEY: original.RESOLVED_LOCATION_QUERY_KEY,
    resolvedLocationQueryOptions: vi.fn(() => ({
      ...original.resolvedLocationQueryOptions(),
      queryFn: getResolvedLocation,
    })),
    todayDateString: vi.fn(() => '2026-08-25'),
  };
});
vi.mock('@/lib/quran', async (importOriginal) => ({
  ...(await importOriginal()),
  listSurahs: vi.fn(),
}));

function renderLayout() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route
              index
              element={
                <>
                  <p>Home</p>
                  <input aria-label="Free text" />
                </>
              }
            />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeAll(async () => {
  await initI18n('en');
  Element.prototype.scrollIntoView = vi.fn();
});

beforeEach(() => {
  vi.mocked(getVersion).mockReset();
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
  vi.mocked(getPrayerLog).mockResolvedValue([]);
  vi.mocked(listSurahs).mockResolvedValue([]);
  vi.mocked(logPrayer).mockResolvedValue({
    log_date: '2026-08-25',
    prayer: 'fajr',
    logged_at: '2026-08-25T00:00:00Z',
    status: 'on_time',
  });
  vi.mocked(todayDateString).mockReturnValue('2026-08-25');
});

describe('Layout version footer', () => {
  it('renders only Rafiq while getVersion is pending', () => {
    vi.mocked(getVersion).mockReturnValue(new Promise(() => {}));
    renderLayout();
    expect(screen.getByTestId('app-version')).toHaveTextContent(/^Rafiq$/);
  });

  it('renders the runtime version once resolved', async () => {
    vi.mocked(getVersion).mockResolvedValue('9.9.9');
    renderLayout();
    expect(screen.getByTestId('app-version')).toHaveTextContent(/^Rafiq$/);
    await waitFor(() => {
      expect(screen.getByTestId('app-version')).toHaveTextContent('Rafiq v9.9.9');
    });
  });

  it('renders only Rafiq when getVersion rejects', async () => {
    let rejectVersion: (reason: Error) => void = () => {};
    const pending = new Promise<string>((_resolve, reject) => {
      rejectVersion = reject;
    });
    vi.mocked(getVersion).mockReturnValue(pending);

    renderLayout();
    await act(async () => {
      rejectVersion(new Error('version unavailable'));
      await pending.catch(() => {});
    });

    const footer = screen.getByTestId('app-version');
    expect(footer).toHaveTextContent(/^Rafiq$/);
    expect(footer).not.toHaveTextContent('v0.1.0');
  });
});

describe('Layout global shortcuts', () => {
  it('opens the command palette with Ctrl+K', async () => {
    vi.mocked(getVersion).mockReturnValue(new Promise(() => {}));
    renderLayout();

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    expect(await screen.findByRole('dialog', { name: 'Command palette' })).toBeTruthy();
    await waitFor(() => expect(getResolvedLocation).toHaveBeenCalled());
  });

  it('opens the shortcut sheet with ? and ignores ? while typing', async () => {
    vi.mocked(getVersion).mockReturnValue(new Promise(() => {}));
    renderLayout();

    fireEvent.keyDown(screen.getByLabelText('Free text'), { key: '?' });
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull();

    fireEvent.keyDown(window, { key: '?' });
    expect(await screen.findByRole('dialog', { name: 'Keyboard shortcuts' })).toBeTruthy();
  });

  it('does not stack the palette on the prayer prompt (FR-10)', async () => {
    vi.mocked(getVersion).mockReturnValue(new Promise(() => {}));
    const prompt = document.createElement('div');
    prompt.dataset.prayerPrompt = 'open';
    prompt.setAttribute('role', 'status');
    document.body.append(prompt);

    try {
      renderLayout();
      fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
      expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
    } finally {
      prompt.remove();
    }
  });
});
