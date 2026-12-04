// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const captured = vi.hoisted(() => ({
  callback: undefined as undefined | ((event: { payload: unknown }) => void),
}));
const native = vi.hoisted(() => ({ value: false }));

vi.mock('@/lib/tauri', () => ({ isTauri: () => native.value }));

vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn(async (_event: string, callback: (event: { payload: unknown }) => void) => {
    captured.callback = callback;
    return () => {};
  }),
}));

vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn(), save: vi.fn() }));

vi.mock('@/lib/ipc', () => ({
  exportBackup: vi.fn(),
  inspectBackup: vi.fn(),
  listSnapshots: vi.fn(),
  restoreBackup: vi.fn(),
  restoreSnapshot: vi.fn(),
}));

import { listen } from '@tauri-apps/api/event';
import { open, save } from '@tauri-apps/plugin-dialog';
import { initI18n } from '@/i18n';
import {
  type BackupPreview,
  exportBackup,
  inspectBackup,
  listSnapshots,
  restoreBackup,
  restoreSnapshot,
  type SnapshotEntry,
} from '@/lib/ipc';
import { DataBackupSection } from './data-backup-section';
import { formatSnapshotTimestamp } from './messages';

const preview: BackupPreview = {
  exported_at: '2026-12-03T21:15:00Z',
  app_version: '1.5.0',
  schema_version: 4,
  counts: {
    meta: 2,
    settings: 5,
    prayer_log: 120,
    recitation: 3,
    quran_bookmarks: 7,
    quran_surah_notes: 4,
    quran_progress: 12,
  },
};

const snapshots: SnapshotEntry[] = [
  { path: '/home/u/.rafiq/snapshots/one.db', timestamp: '20261204T081500Z', reason: 'pre-restore' },
  {
    path: '/home/u/.rafiq/snapshots/two.db',
    timestamp: '20261101T120000Z',
    reason: 'pre-migration-v2-to-v4',
  },
];

function renderSection() {
  const onReload = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <DataBackupSection onReload={onReload} />
    </QueryClientProvider>,
  );
  return { ...view, onReload };
}

async function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

beforeAll(async () => {
  await initI18n();
});

beforeEach(() => {
  vi.clearAllMocks();
  native.value = false;
  vi.mocked(listSnapshots).mockResolvedValue([]);
  vi.mocked(save).mockResolvedValue(null);
  vi.mocked(open).mockResolvedValue(null);
});

describe('DataBackupSection export', () => {
  it('does nothing when the save dialog is cancelled', async () => {
    renderSection();
    await waitFor(() => expect(listSnapshots).toHaveBeenCalled());

    await click('Export backup');

    expect(save).toHaveBeenCalledOnce();
    expect(exportBackup).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('exports to the chosen path with a timestamped default name', async () => {
    vi.mocked(save).mockResolvedValue('/tmp/rafiq.json');
    renderSection();
    await waitFor(() => expect(listSnapshots).toHaveBeenCalled());

    await click('Export backup');

    expect(await screen.findByText('Backup saved.')).toBeInTheDocument();
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        defaultPath: expect.stringMatching(/^rafiq-backup-\d{8}-\d{4}\.json$/),
      }),
    );
    expect(exportBackup).toHaveBeenCalledWith('/tmp/rafiq.json');
  });

  it('renders a known error code as a localized message, never the code', async () => {
    vi.mocked(save).mockResolvedValue('/tmp/rafiq.json');
    vi.mocked(exportBackup).mockRejectedValue({ code: 'E_IO', message: 'E_IO: permission denied' });
    renderSection();
    await waitFor(() => expect(listSnapshots).toHaveBeenCalled());

    await click('Export backup');

    expect(await screen.findByText('Could not read or write the backup file.')).toBeInTheDocument();
    expect(screen.queryByText(/E_IO/)).toBeNull();
  });
});

describe('DataBackupSection restore', () => {
  it('leaves state untouched when the file picker is cancelled', async () => {
    renderSection();
    await waitFor(() => expect(listSnapshots).toHaveBeenCalled());

    await click('Restore from backup');

    expect(open).toHaveBeenCalledOnce();
    expect(inspectBackup).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows the summary and cancels without restoring', async () => {
    vi.mocked(open).mockResolvedValue('/tmp/rafiq.json');
    vi.mocked(inspectBackup).mockResolvedValue(preview);
    renderSection();
    await waitFor(() => expect(listSnapshots).toHaveBeenCalled());

    await click('Restore from backup');

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Replace all data?')).toBeInTheDocument();
    expect(within(dialog).getByText('App version')).toBeInTheDocument();
    expect(within(dialog).getByText('1.5.0')).toBeInTheDocument();
    expect(within(dialog).getByText('Schema version')).toBeInTheDocument();
    expect(within(dialog).getByText('4', { selector: 'dd' })).toBeInTheDocument();
    expect(within(dialog).getByRole('table')).toBeInTheDocument();
    expect(within(dialog).getByText('Prayer log')).toBeInTheDocument();
    expect(within(dialog).getByText('120')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(restoreBackup).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('restores after explicit confirmation and reloads the app', async () => {
    vi.mocked(open).mockResolvedValue('/tmp/rafiq.json');
    vi.mocked(inspectBackup).mockResolvedValue(preview);
    vi.mocked(restoreBackup).mockResolvedValue({
      source_schema_version: 4,
      counts: preview.counts,
      pre_restore_snapshot: null,
    });
    const { onReload } = renderSection();
    await waitFor(() => expect(listSnapshots).toHaveBeenCalled());

    await click('Restore from backup');
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restore and replace' }));

    await waitFor(() => expect(restoreBackup).toHaveBeenCalledWith('/tmp/rafiq.json'));
    expect(onReload).toHaveBeenCalledOnce();
    expect(await screen.findByText('Backup restored. Reloading…')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('falls back to the server message for an unknown code', async () => {
    vi.mocked(open).mockResolvedValue('/tmp/rafiq.json');
    vi.mocked(inspectBackup).mockRejectedValue({
      code: 'E_SOMETHING',
      message: 'unexpected failure',
    });
    renderSection();
    await waitFor(() => expect(listSnapshots).toHaveBeenCalled());

    await click('Restore from backup');

    expect(
      await screen.findByText('Could not complete the operation: unexpected failure'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/E_SOMETHING/)).toBeNull();
  });
});

describe('ConfirmDialog focus management', () => {
  async function openRestoreDialog() {
    vi.mocked(open).mockResolvedValue('/tmp/rafiq.json');
    vi.mocked(inspectBackup).mockResolvedValue(preview);
    renderSection();
    await waitFor(() => expect(listSnapshots).toHaveBeenCalled());
    await click('Restore from backup');
    return screen.findByRole('dialog');
  }

  it('focuses the first control when the dialog opens', async () => {
    const dialog = await openRestoreDialog();

    const first = dialog.querySelector<HTMLElement>('button:not([disabled])');

    expect(document.activeElement).toBe(first);
  });

  it('wraps backwards from the first control to the last', async () => {
    const dialog = await openRestoreDialog();
    const buttons = within(dialog).getAllByRole('button');
    const last = buttons[buttons.length - 1];

    buttons[0].focus();
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });

    expect(document.activeElement).toBe(last);
  });

  it('keeps focus inside the dialog while the restore is pending', async () => {
    vi.mocked(restoreBackup).mockReturnValue(new Promise<never>(() => {}));
    const dialog = await openRestoreDialog();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Restore and replace' }));
    await waitFor(() => {
      const buttons = within(dialog).queryAllByRole('button');
      expect(buttons.every((button) => button.hasAttribute('disabled'))).toBe(true);
    });

    fireEvent.keyDown(dialog, { key: 'Tab' });

    expect(dialog.contains(document.activeElement)).toBe(true);
  });
});

describe('DataBackupSection snapshots', () => {
  it('lists snapshots newest-first with localized reasons', async () => {
    vi.mocked(listSnapshots).mockResolvedValue(snapshots);
    renderSection();

    expect(await screen.findByText('Before a restore')).toBeInTheDocument();
    expect(screen.getByText('Before upgrading from v2 to v4')).toBeInTheDocument();
    expect(screen.getByText(formatSnapshotTimestamp('20261204T081500Z', 'en'))).toBeInTheDocument();
    expect(screen.queryByText('No snapshots yet.')).not.toBeInTheDocument();
  });

  it('confirms before restoring a snapshot', async () => {
    vi.mocked(listSnapshots).mockResolvedValue(snapshots);
    vi.mocked(restoreSnapshot).mockResolvedValue({
      source_schema_version: 4,
      counts: preview.counts,
      pre_restore_snapshot: null,
    });
    const { onReload } = renderSection();
    await screen.findByText('Before a restore');

    fireEvent.click(screen.getAllByRole('button', { name: /^Restore snapshot from/ })[0]);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Restore this snapshot?')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restore and replace' }));

    await waitFor(() =>
      expect(restoreSnapshot).toHaveBeenCalledWith('/home/u/.rafiq/snapshots/one.db'),
    );
    expect(restoreBackup).not.toHaveBeenCalled();
    expect(onReload).toHaveBeenCalledOnce();
  });
});

describe('DataBackupSection restore event', () => {
  it('reloads on backup:restored and unsubscribes on unmount', async () => {
    native.value = true;
    const unsubscribe = vi.fn();
    vi.mocked(listen).mockImplementation(async (_event, callback) => {
      captured.callback = callback as (event: { payload: unknown }) => void;
      return unsubscribe;
    });
    const { onReload, unmount } = renderSection();

    await waitFor(() =>
      expect(listen).toHaveBeenCalledWith('backup:restored', expect.any(Function)),
    );
    act(() => captured.callback?.({ payload: {} }));
    expect(onReload).toHaveBeenCalledOnce();

    unmount();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });
});
