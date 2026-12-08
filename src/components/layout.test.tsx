// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { getVersion } from '@tauri-apps/api/app';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import { todayHijri } from '@/lib/hijri';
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
vi.mock('@/lib/hijri', async (importOriginal) => ({
  ...(await importOriginal()),
  todayHijri: vi.fn(),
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
  vi.mocked(todayHijri).mockResolvedValue({ day: 25, month: 6, year: 1448 });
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

describe('Layout frozen shell', () => {
  it('fixes the root height, pins the sidebar, and makes main the sole scroll region', () => {
    vi.mocked(getVersion).mockReturnValue(new Promise(() => {}));
    const { container } = renderLayout();

    const aside = container.querySelector('aside');
    expect(aside).not.toBeNull();
    expect(aside).toHaveClass('h-full', 'w-52', 'shrink-0', 'flex-col');

    const root = aside?.parentElement;
    expect(root).toHaveClass('flex', 'h-screen', 'overflow-hidden');

    const main = screen.getByRole('main');
    expect(main).toHaveClass('min-w-0', 'flex-1', 'overflow-y-auto', 'overflow-x-hidden');
    expect(main.contains(aside)).toBe(false);

    const measure = main.firstElementChild;
    expect(measure).toHaveClass('mx-auto', 'w-full', 'max-w-content');
    expect(measure?.contains(screen.getByText('Home'))).toBe(true);
  });

  it('pins the Hijri chip, Ctrl/K hint, and version together at the sidebar bottom', async () => {
    vi.mocked(getVersion).mockReturnValue(new Promise(() => {}));
    renderLayout();

    const chip = await screen.findByTestId('hijri-chip');
    const footer = screen.getByTestId('app-version').parentElement;
    expect(footer).toHaveClass('mt-auto', 'border-t');
    expect(footer?.contains(chip)).toBe(true);
    expect(footer?.textContent).toContain('Ctrl');
    expect(footer?.textContent).toContain('jump anywhere');
    expect(chip.compareDocumentPosition(screen.getByTestId('app-version'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('shows a visible Ctrl/K palette hint', () => {
    vi.mocked(getVersion).mockReturnValue(new Promise(() => {}));
    renderLayout();

    const ctrl = screen.getByText('Ctrl');
    const k = screen.getByText('K');
    expect(ctrl.tagName).toBe('KBD');
    expect(k.tagName).toBe('KBD');
    expect(ctrl.closest('p')?.textContent).toContain('jump anywhere');
  });
});

describe('Layout sidebar Hijri chip', () => {
  it('renders the Arabic line with lang/dir and the Latin line in EN', async () => {
    vi.mocked(getVersion).mockReturnValue(new Promise(() => {}));
    renderLayout();

    const chip = await screen.findByTestId('hijri-chip');
    const arabic = chip.querySelector('[lang="ar"]');
    expect(arabic).not.toBeNull();
    expect(arabic).toHaveAttribute('dir', 'rtl');
    expect(arabic?.textContent).toBe('٢٥ جمادى الآخرة ١٤٤٨هـ');
    expect(chip).toHaveTextContent('Jumada al-Thani 1448');
    expect(chip).toHaveTextContent('Today in Hijri');
    expect(todayHijri).toHaveBeenCalled();
  });

  it('appends the resolved city to the Latin line when one is present', async () => {
    vi.mocked(getVersion).mockReturnValue(new Promise(() => {}));
    vi.mocked(getResolvedLocation).mockResolvedValue({
      city: {
        id: 'jakarta',
        name: 'Jakarta',
        country: 'Indonesia',
        country_code: 'ID',
        latitude: -6.2088,
        longitude: 106.8456,
        timezone: 'Asia/Jakarta',
      },
      latitude: -6.2088,
      longitude: 106.8456,
      timezone: 'Asia/Jakarta',
      location_timezone: 'Asia/Jakarta',
      timezone_source: 'manual_device',
      location_timezone_source: 'manual_device',
      timezone_fallback: false,
    });
    renderLayout();

    const chip = await screen.findByTestId('hijri-chip');
    await waitFor(() => {
      expect(chip).toHaveTextContent('Jumada al-Thani 1448 · Jakarta');
    });
  });

  it('renders the localized Latin line and hint in ID', async () => {
    vi.mocked(getVersion).mockReturnValue(new Promise(() => {}));
    await initI18n('id');
    try {
      renderLayout();

      const chip = await screen.findByTestId('hijri-chip');
      expect(chip.querySelector('[lang="ar"]')?.textContent).toBe('٢٥ جمادى الآخرة ١٤٤٨هـ');
      expect(chip).toHaveTextContent('Jumadil Akhir 1448');
      expect(chip).toHaveTextContent('Hari ini dalam Hijriah');
      expect(screen.getByText('Ctrl').closest('p')?.textContent).toContain('ke mana saja');
    } finally {
      await initI18n('en');
    }
  });

  it('omits the chip while the Hijri date is unavailable', async () => {
    vi.mocked(getVersion).mockReturnValue(new Promise(() => {}));
    vi.mocked(todayHijri).mockRejectedValue(new Error('hijri unavailable'));
    renderLayout();

    await waitFor(() => expect(todayHijri).toHaveBeenCalled());
    expect(screen.queryByTestId('hijri-chip')).toBeNull();
    expect(screen.getByTestId('app-version')).toBeTruthy();
  });
});
