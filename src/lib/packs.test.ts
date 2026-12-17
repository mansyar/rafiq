import type { QueryClient } from '@tanstack/react-query';
import { invoke } from '@tauri-apps/api/core';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import {
  CONTENT_PACKS_QUERY_KEY,
  inspectContentPack,
  installContentPack,
  invalidateAfterPackChange,
  listContentPacks,
  type PackInspection,
  type PackStatus,
  packErrorMessage,
  parsePackError,
  resetContentPack,
  rollbackContentPack,
} from './packs';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));

const STATUS: PackStatus = {
  pack_id: 'quran',
  active_version: '1.1.0',
  active_source: 'installed',
  bundled_version: '1.0.0',
  previous_version: '1.0.0',
  can_rollback: true,
  can_reset: true,
  recovery_notice: null,
  active_created_at: '2026-01-01T00:00:00Z',
  active_license: 'CC BY-SA 3.0',
};

const INSPECTION: PackInspection = {
  pack_id: 'quran',
  version: '1.2.0',
  created_at: '2026-02-01T00:00:00Z',
  payload_bytes: 4096,
  payload_sha256: 'sha',
  license: 'CC BY-SA 3.0',
  min_app_version: '1.6.0',
  current_active_version: '1.1.0',
  is_upgrade: true,
};

function stubClient() {
  return {
    invalidateQueries: vi.fn(
      async (options: { queryKey: readonly unknown[] }) => options.queryKey.length,
    ),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('pack IPC wrappers', () => {
  it('lists packs with no arguments', async () => {
    vi.mocked(invoke).mockResolvedValue([STATUS]);
    await expect(listContentPacks()).resolves.toEqual([STATUS]);
    expect(invoke).toHaveBeenCalledWith('list_content_packs');
  });

  it('inspects a pack by path', async () => {
    vi.mocked(invoke).mockResolvedValue(INSPECTION);
    await expect(inspectContentPack('/tmp/quran.rafiqpack')).resolves.toEqual(INSPECTION);
    expect(invoke).toHaveBeenCalledWith('inspect_content_pack', {
      path: '/tmp/quran.rafiqpack',
    });
  });

  it('installs by path and returns the new status', async () => {
    vi.mocked(invoke).mockResolvedValue(STATUS);
    await expect(installContentPack('/tmp/quran.rafiqpack')).resolves.toEqual(STATUS);
    expect(invoke).toHaveBeenCalledWith('install_content_pack', { path: '/tmp/quran.rafiqpack' });
  });

  it('rolls back with a camelCase packId', async () => {
    vi.mocked(invoke).mockResolvedValue(STATUS);
    await expect(rollbackContentPack('cities')).resolves.toEqual(STATUS);
    expect(invoke).toHaveBeenCalledWith('rollback_content_pack', { packId: 'cities' });
  });

  it('resets with a camelCase packId', async () => {
    vi.mocked(invoke).mockResolvedValue(STATUS);
    await expect(resetContentPack('quran')).resolves.toEqual(STATUS);
    expect(invoke).toHaveBeenCalledWith('reset_content_pack', { packId: 'quran' });
  });
});

describe('invalidateAfterPackChange', () => {
  it('refreshes pack status and only Quran data for quran', async () => {
    const client = stubClient();
    await invalidateAfterPackChange(client as unknown as QueryClient, 'quran');
    const keys = client.invalidateQueries.mock.calls.map(([options]) => options.queryKey);
    expect(keys).toContainEqual([...CONTENT_PACKS_QUERY_KEY]);
    expect(keys).toContainEqual(['quran-list']);
    expect(keys).toContainEqual(['quran-ayah-search']);
    expect(keys).toContainEqual(['quran-notes']);
    expect(keys.some((key) => key[0] === 'city-search')).toBe(false);
  });

  it('refreshes pack status and only city data for cities', async () => {
    const client = stubClient();
    await invalidateAfterPackChange(client as unknown as QueryClient, 'cities');
    const keys = client.invalidateQueries.mock.calls.map(([options]) => options.queryKey);
    expect(keys).toContainEqual([...CONTENT_PACKS_QUERY_KEY]);
    expect(keys).toContainEqual(['city-search']);
    expect(keys).toContainEqual(['resolved-location']);
    expect(keys.some((key) => key[0] === 'quran-surah')).toBe(false);
  });

  it('refreshes pack status and only daily/Hijri data for daily_hijri', async () => {
    const client = stubClient();
    await invalidateAfterPackChange(client as unknown as QueryClient, 'daily_hijri');
    const keys = client.invalidateQueries.mock.calls.map(([options]) => options.queryKey);
    expect(keys).toContainEqual([...CONTENT_PACKS_QUERY_KEY]);
    expect(keys).toContainEqual(['daily-content']);
    expect(keys).toContainEqual(['hijri-grid']);
    expect(keys).toContainEqual(['upcoming-hijri-events']);
    expect(keys.some((key) => key[0] === 'city-search')).toBe(false);
    expect(keys.some((key) => key[0] === 'quran-surah')).toBe(false);
    expect(keys.some((key) => key[0] === 'quran-ayah-search')).toBe(false);
  });
});

describe('packErrorMessage', () => {
  beforeAll(async () => {
    await initI18n();
  });

  it('reads a code and message from an object rejection', () => {
    expect(parsePackError({ code: 'E_SIGNATURE', message: 'E_SIGNATURE: bad key' })).toEqual({
      code: 'E_SIGNATURE',
      message: 'E_SIGNATURE: bad key',
    });
  });

  it('reads a code prefix from a string rejection', () => {
    expect(parsePackError('E_BUSY: still working')).toEqual({
      code: 'E_BUSY',
      message: 'E_BUSY: still working',
    });
  });

  it.each([
    ['E_ARCHIVE', 'not a valid Rafiq content pack'],
    ['E_VALIDATION', 'incomplete or not supported'],
    ['E_SIGNATURE', 'signature could not be verified'],
    ['E_DIGEST', 'checksum'],
    ['E_IO', 'Could not read or write'],
    ['E_BUSY', 'still running'],
    ['E_DOWNGRADE', 'older than'],
    ['E_NO_PREVIOUS', 'no previous version'],
  ])('localizes %s without echoing the code', async (code, fragment) => {
    const { t } = await import('i18next');
    const message = packErrorMessage(t, { code, message: `${code}: detail` });
    expect(message).toContain(fragment);
    expect(message).not.toContain(code);
  });

  it('strips an unknown code prefix from the server detail', async () => {
    const { t } = await import('i18next');
    const message = packErrorMessage(t, 'E_FUTURE: something new');
    expect(message).toContain('something new');
    expect(message).not.toContain('E_FUTURE');
  });
});
