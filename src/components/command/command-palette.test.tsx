// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor as rtlWaitFor, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { CommandPalette, type CommandPaletteProps } from '@/components/command/command-palette';
import { initI18n } from '@/i18n';
import { getPrayerLog, type LogEntry, logPrayer, logQueryKeys } from '@/lib/log';
import { getResolvedLocation, resolvedLocationQueryOptions, todayDateString } from '@/lib/prayer';
import { listSurahs, type Surah } from '@/lib/quran';

// FR-5: Testing Library's default 50ms poll interval dominated wall time in
// this async-heavy suite. Poll every 5ms; every explicit timeout (including
// the 8s group-settle budget) and assertion is unchanged (track
// 20261216-test-suite-speed-determinism).
const waitFor = (
  callback: Parameters<typeof rtlWaitFor>[0],
  options?: Parameters<typeof rtlWaitFor>[1],
) => rtlWaitFor(callback, { interval: 5, ...options });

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

const TODAY = '2026-08-25';

const SURAHS: Surah[] = [
  {
    id: 1,
    name_ar: 'الفاتحة',
    name_transliteration: 'Al-Faatiha',
    name_en: 'Al-Faatiha',
    name_id: 'Al-Faatiha',
    ayah_count: 7,
    revelation_type: 'meccan',
    ayahs: [],
  },
  {
    id: 2,
    name_ar: 'البقرة',
    name_transliteration: 'Al-Baqara',
    name_en: 'Al-Baqara',
    name_id: 'Al-Baqara',
    ayah_count: 286,
    revelation_type: 'medinan',
    ayahs: [],
  },
  {
    id: 36,
    name_ar: 'يس',
    name_transliteration: 'Yaseen',
    name_en: 'Yaseen',
    name_id: 'Yaseen',
    ayah_count: 83,
    revelation_type: 'meccan',
    ayahs: [],
  },
];

const FAJR_ENTRY: LogEntry = {
  log_date: TODAY,
  prayer: 'fajr',
  logged_at: `${TODAY}T00:00:00Z`,
  status: 'on_time',
};

function newClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="route">{`${location.pathname}${location.search}`}</output>;
}

function renderPalette(props: Partial<CommandPaletteProps> = {}, client = newClient()) {
  const onClose = vi.fn();
  const tree = (next: Partial<CommandPaletteProps>) => (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/']}>
        <LocationProbe />
        <CommandPalette open onClose={onClose} {...props} {...next} />
      </MemoryRouter>
    </QueryClientProvider>
  );
  const view = render(tree({}));
  return {
    ...view,
    client,
    onClose,
    rerenderPalette: (next: Partial<CommandPaletteProps>) => view.rerender(tree(next)),
  };
}

function OpenerHarness({ client }: { client: QueryClient }) {
  const [open, setOpen] = useState(false);
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <button type="button" onClick={() => setOpen(true)}>
          Opener
        </button>
        <CommandPalette open={open} onClose={() => setOpen(false)} />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

// Budgets sized so the helper's own waits fail with a findBy/waitFor
// diagnostic before the 15s testTimeout in vite.config.ts fires (5s + 8s < 15s).
const READY_TIMEOUT_MS = 5000;
const GROUP_SETTLE_TIMEOUT_MS = 8000;

async function openAndReady() {
  const rendered = renderPalette();
  const input = await screen.findByRole('combobox', undefined, { timeout: READY_TIMEOUT_MS });
  const listbox = screen.getByRole('listbox');
  // Settle atomically, don't just wait for any option: the static Navigate
  // group renders before the async log/surah queries resolve, so
  // `options > 0` passes while Prayers/Quran options are still about to join
  // and shift the aria-activedescendant ids captured by callers. One waitFor
  // asserts both groups are populated and the active descendant resolves to
  // an existing option, with a budget above RTL's 1s default so lane
  // contention cannot trip the wait.
  // Precondition: caller mocks resolve non-empty Prayers and Quran groups;
  // the component renders each group only when it has items.
  await waitFor(
    () => {
      expect(within(listbox).getByRole('group', { name: 'Prayers' })).not.toBeEmptyDOMElement();
      expect(within(listbox).getByRole('group', { name: 'Quran' })).not.toBeEmptyDOMElement();
      const activeId = input.getAttribute('aria-activedescendant');
      if (!activeId) {
        throw new Error('aria-activedescendant not set');
      }
      expect(document.getElementById(activeId)).not.toBeNull();
    },
    { timeout: GROUP_SETTLE_TIMEOUT_MS },
  );
  return { ...rendered, input, listbox };
}

describe('CommandPalette', () => {
  beforeAll(async () => {
    await initI18n('en');
    Element.prototype.scrollIntoView = vi.fn();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(todayDateString).mockReturnValue(TODAY);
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
    vi.mocked(listSurahs).mockResolvedValue(SURAHS);
    vi.mocked(logPrayer).mockResolvedValue(FAJR_ENTRY);
  });

  it('opens with grouped results, focus in the combobox and complete ARIA wiring', async () => {
    const { input, listbox } = await openAndReady();

    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(input).toHaveAttribute('aria-controls', listbox.id);
    expect(input).toHaveAttribute('aria-autocomplete', 'list');
    expect(input.getAttribute('aria-activedescendant')).toBeTruthy();
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    expect(within(listbox).getByRole('group', { name: 'Navigate' })).toBeInTheDocument();
    expect(within(listbox).getByRole('group', { name: 'Quran' })).toBeInTheDocument();
    // Prayers appear once the log query reports success, never on the first paint.
    expect(resolvedLocationQueryOptions).toHaveBeenCalled();
    expect(await within(listbox).findByRole('group', { name: 'Prayers' })).toBeInTheDocument();
  });

  it('filters by fuzzy subsequence: log and tp', async () => {
    const { input, listbox } = await openAndReady();

    fireEvent.change(input, { target: { value: 'log' } });
    expect(within(listbox).getByRole('option', { name: 'Log' })).toBeInTheDocument();
    expect(within(listbox).queryByRole('option', { name: 'Today' })).not.toBeInTheDocument();
    expect(within(listbox).queryByRole('option', { name: 'Calendar' })).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'tp' } });
    expect(within(listbox).getByRole('option', { name: 'Today' })).toBeInTheDocument();
    expect(within(listbox).queryByRole('option', { name: 'Calendar' })).not.toBeInTheDocument();
  });

  it('shows the empty state and does not execute on Enter with no results', async () => {
    const { input, listbox, onClose } = await openAndReady();

    fireEvent.change(input, { target: { value: 'zzzzqqqq' } });
    expect(within(listbox).queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByText('No matching commands')).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onClose).not.toHaveBeenCalled();
    expect(logPrayer).not.toHaveBeenCalled();
  });

  it('wraps with arrows, jumps with Home/End and tracks aria-activedescendant', async () => {
    const { input, listbox } = await openAndReady();
    const ids = within(listbox)
      .getAllByRole('option')
      .map((option) => option.id);
    expect(ids.length).toBeGreaterThan(1);
    const activeId = () => input.getAttribute('aria-activedescendant');

    expect(activeId()).toBe(ids[0]);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(activeId()).toBe(ids[1]);
    fireEvent.keyDown(input, { key: 'End' });
    expect(activeId()).toBe(ids[ids.length - 1]);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(activeId()).toBe(ids[0]);
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(activeId()).toBe(ids[ids.length - 1]);
    fireEvent.keyDown(input, { key: 'Home' });
    expect(activeId()).toBe(ids[0]);
    expect(within(listbox).getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'false');
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });

  it('navigates and closes when Enter executes a navigation command', async () => {
    const { input, listbox, onClose } = await openAndReady();

    fireEvent.change(input, { target: { value: 'calendar' } });
    expect(within(listbox).getByRole('option', { name: 'Calendar' })).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(screen.getByTestId('route')).toHaveTextContent('/calendar');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape and restores focus to the opener', async () => {
    render(<OpenerHarness client={newClient()} />);
    const opener = screen.getByRole('button', { name: 'Opener' });
    opener.focus();
    fireEvent.click(opener);

    const input = await screen.findByRole('combobox');
    expect(input).toHaveFocus();
    fireEvent.keyDown(input, { key: 'Escape' });
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('deep-links 2:255 to the requested ayah', async () => {
    const { input, listbox, onClose } = await openAndReady();
    fireEvent.change(input, { target: { value: '2:255' } });
    expect(await within(listbox).findByRole('option', { name: /al-baqara/i })).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByTestId('route')).toHaveTextContent('/quran/2?ayah=255');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('falls back to the surah top for an out-of-range ayah (2:999)', async () => {
    const { input, listbox } = await openAndReady();
    fireEvent.change(input, { target: { value: '2:999' } });
    await within(listbox).findByRole('option', { name: /al-baqara/i });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByTestId('route')).toHaveTextContent('/quran/2');
    expect(screen.getByTestId('route')).not.toHaveTextContent('ayah');
  });

  it('opens a bare surah match at the surah top', async () => {
    const { input, listbox } = await openAndReady();
    fireEvent.change(input, { target: { value: 'yasin' } });
    await within(listbox).findByRole('option', { name: /yaseen/i });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByTestId('route')).toHaveTextContent('/quran/36');
  });

  it('logs today once, invalidates log queries, closes and announces confirmation', async () => {
    // First read is empty, every later read reports the fresh entry, so the
    // invalidation refetch can remove the command while the palette is open.
    vi.mocked(getPrayerLog).mockResolvedValueOnce([]).mockResolvedValue([FAJR_ENTRY]);
    const client = newClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const { onClose, rerenderPalette } = renderPalette({}, client);
    const input = await screen.findByRole('combobox');
    const listbox = screen.getByRole('listbox');
    await waitFor(() => expect(within(listbox).getAllByRole('option').length).toBeGreaterThan(0));

    fireEvent.change(input, { target: { value: 'fajr' } });
    const option = await within(listbox).findByRole('option', { name: /log fajr/i });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => expect(logPrayer).toHaveBeenCalledTimes(1));
    expect(logPrayer).toHaveBeenCalledWith('fajr', TODAY);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: logQueryKeys.all });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: logQueryKeys.analyticsAll });
    expect(onClose).toHaveBeenCalledTimes(1);
    // AC-4: the command disappears while the palette is still open, because the
    // invalidation refetches the now-populated log.
    await waitFor(() =>
      expect(within(listbox).queryByRole('option', { name: /log fajr/i })).not.toBeInTheDocument(),
    );
    expect(await screen.findByText(/logged fajr/i)).toBeInTheDocument();
    expect(screen.getByText(/on time/i)).toBeInTheDocument();
    rerenderPalette({ open: false });
    expect(option).not.toBeInTheDocument();
  });

  it('does not re-offer a prayer after the log is invalidated elsewhere', async () => {
    vi.mocked(getPrayerLog).mockResolvedValueOnce([]).mockResolvedValue([FAJR_ENTRY]);
    const { input, onClose, rerenderPalette, client } = await openAndReady();

    fireEvent.change(input, { target: { value: 'log fajr' } });
    await screen.findByRole('option', { name: /log fajr/i });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));

    rerenderPalette({ open: false });
    await client.invalidateQueries({ queryKey: logQueryKeys.all });
    rerenderPalette({ open: true });

    const listbox = await screen.findByRole('listbox');
    await waitFor(() =>
      expect(within(listbox).queryByRole('option', { name: /log fajr/i })).not.toBeInTheDocument(),
    );
  });

  it('keeps the palette open and retries after a failed write', async () => {
    vi.mocked(logPrayer).mockRejectedValueOnce(new Error('offline'));
    const { input, onClose } = await openAndReady();

    fireEvent.change(input, { target: { value: 'log fajr' } });
    await screen.findByRole('option', { name: /log fajr/i });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(await screen.findByText(/could not log the prayer/i)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    // The failed write must not leave the guard set.
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(logPrayer).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it('ignores a second Enter while the first write is still pending', async () => {
    let resolveWrite: (entry: LogEntry) => void = () => {};
    vi.mocked(logPrayer).mockReturnValue(
      new Promise<LogEntry>((resolve) => {
        resolveWrite = resolve;
      }),
    );
    const { input, onClose } = await openAndReady();

    fireEvent.change(input, { target: { value: 'fajr' } });
    await screen.findByRole('option', { name: /log fajr/i });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => expect(logPrayer).toHaveBeenCalledTimes(1));
    resolveWrite(FAJR_ENTRY);
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(logPrayer).toHaveBeenCalledTimes(1);
  });

  it('deep-links a surah name with a trailing ayah', async () => {
    const { input, listbox } = await openAndReady();
    fireEvent.change(input, { target: { value: 'al-baqara 255' } });
    await within(listbox).findByRole('option', { name: /al-baqara/i });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByTestId('route')).toHaveTextContent('/quran/2?ayah=255');
  });

  it('falls back to the surah top for a zero ayah (2:0)', async () => {
    const { input, listbox } = await openAndReady();
    fireEvent.change(input, { target: { value: '2:0' } });
    await within(listbox).findByRole('option', { name: /al-baqara/i });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByTestId('route')).toHaveTextContent('/quran/2');
    expect(screen.getByTestId('route')).not.toHaveTextContent('ayah');
  });

  it('omits a prayer already logged today', async () => {
    vi.mocked(getPrayerLog).mockResolvedValue([FAJR_ENTRY]);
    const { listbox } = await openAndReady();

    await waitFor(() =>
      expect(within(listbox).queryByRole('option', { name: /log fajr/i })).not.toBeInTheDocument(),
    );
    expect(within(listbox).getByRole('option', { name: /log dhuhr/i })).toBeInTheDocument();
  });

  it('never writes a prayer log on open or close (AC-10)', async () => {
    const { input, rerenderPalette } = await openAndReady();
    fireEvent.keyDown(input, { key: 'Escape' });
    rerenderPalette({ open: false });
    expect(getPrayerLog).toHaveBeenCalledWith(TODAY, TODAY);
    expect(logPrayer).not.toHaveBeenCalled();
  });

  it('contains Tab inside the dialog', async () => {
    const { input } = await openAndReady();
    fireEvent.keyDown(input, { key: 'Tab' });
    expect(input).toHaveFocus();
    fireEvent.keyDown(input, { key: 'Tab', shiftKey: true });
    expect(input).toHaveFocus();
  });

  it('ignores Enter and Escape during IME composition', async () => {
    const { input, onClose } = await openAndReady();
    fireEvent.change(input, { target: { value: 'calendar' } });

    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(screen.getByTestId('route')).not.toHaveTextContent('/calendar');
    fireEvent.keyDown(input, { key: 'Escape', isComposing: true });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('opens the shortcut sheet when the shortcuts command is selected', async () => {
    const onOpenShortcuts = vi.fn();
    const { onClose } = renderPalette({ onOpenShortcuts });
    const input = await screen.findByRole('combobox');
    fireEvent.change(input, { target: { value: 'shortcuts' } });

    fireEvent.click(within(screen.getByRole('listbox')).getByText('Show keyboard shortcuts'));

    expect(onClose).toHaveBeenCalledOnce();
    expect(onOpenShortcuts).toHaveBeenCalledOnce();
  });

  const JAKARTA = {
    city: null,
    latitude: -6.2088,
    longitude: 106.8456,
    timezone: 'Asia/Jakarta',
    location_timezone: 'Asia/Jakarta',
    timezone_source: 'manual_device',
    location_timezone_source: 'manual_device',
    timezone_fallback: false,
  } as const;

  function mockLocationAwareDates() {
    vi.mocked(todayDateString).mockImplementation((_now?: Date, timeZone?: string) =>
      timeZone === 'Asia/Jakarta' ? '2026-08-26' : TODAY,
    );
  }

  it('waits for the resolved location before fetching the log on open', async () => {
    let resolveLocation: (value: typeof JAKARTA) => void = () => {};
    vi.mocked(getResolvedLocation).mockReturnValue(
      new Promise<typeof JAKARTA>((resolve) => {
        resolveLocation = resolve;
      }),
    );
    mockLocationAwareDates();
    renderPalette();

    expect(await screen.findByRole('combobox')).toBeInTheDocument();
    expect(getPrayerLog).not.toHaveBeenCalled();

    resolveLocation(JAKARTA);

    await waitFor(() => expect(getPrayerLog).toHaveBeenCalledWith('2026-08-26', '2026-08-26'));
  });

  it('operates with the device-date fallback when location resolution fails', async () => {
    vi.mocked(getResolvedLocation).mockRejectedValueOnce(new Error('offline'));
    mockLocationAwareDates();
    const { listbox } = await openAndReady();

    await within(listbox).findByRole('group', { name: 'Prayers' });
    expect(getPrayerLog).toHaveBeenCalledWith(TODAY, TODAY);
  });
});
