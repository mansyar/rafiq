import { invoke } from '@tauri-apps/api/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  exportBackup,
  inspectBackup,
  listSnapshots,
  restoreBackup,
  restoreSnapshot,
} from '@/lib/ipc';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));

const invokeMock = vi.mocked(invoke);

describe('backup command wrappers', () => {
  beforeEach(() => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue(undefined);
  });

  it('sends the chosen path to export_backup', async () => {
    await exportBackup('C:/backups/rafiq.json');

    expect(invokeMock).toHaveBeenCalledWith('export_backup', {
      path: 'C:/backups/rafiq.json',
    });
  });

  it('asks inspect_backup for the summary of a chosen path', async () => {
    await inspectBackup('/tmp/rafiq.json');

    expect(invokeMock).toHaveBeenCalledWith('inspect_backup', {
      path: '/tmp/rafiq.json',
    });
  });

  it('restores a backup from its path', async () => {
    await restoreBackup('/tmp/rafiq.json');

    expect(invokeMock).toHaveBeenCalledWith('restore_backup', {
      path: '/tmp/rafiq.json',
    });
  });

  it('lists snapshots without arguments', async () => {
    await listSnapshots();

    expect(invokeMock).toHaveBeenCalledWith('list_snapshots');
  });

  it('restores a snapshot from its path', async () => {
    await restoreSnapshot('/data/snapshots/rafiq-one.db');

    expect(invokeMock).toHaveBeenCalledWith('restore_snapshot', {
      path: '/data/snapshots/rafiq-one.db',
    });
  });

  it('passes the resolved value straight back to the caller', async () => {
    const preview = {
      exported_at: '2026-12-04T00:00:00Z',
      app_version: '1.5.0',
      schema_version: 4,
      counts: { meta: 1, settings: 0 },
    };
    invokeMock.mockResolvedValue(preview);

    await expect(inspectBackup('/tmp/rafiq.json')).resolves.toBe(preview);
  });
});
