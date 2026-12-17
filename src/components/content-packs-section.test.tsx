// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { open } from '@tauri-apps/plugin-dialog';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  resetContentPack,
  rollbackContentPack,
} from '@/lib/packs';
import { ContentPacksSection } from './content-packs-section';

vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn() }));

vi.mock('@/lib/packs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/packs')>();
  return {
    ...actual,
    listContentPacks: vi.fn(),
    inspectContentPack: vi.fn(),
    installContentPack: vi.fn(),
    rollbackContentPack: vi.fn(),
    resetContentPack: vi.fn(),
    invalidateAfterPackChange: vi.fn(async () => {}),
  };
});

const QURAN: PackStatus = {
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

const CITIES: PackStatus = {
  ...QURAN,
  pack_id: 'cities',
  active_version: '2.1.0',
  active_source: 'bundled',
  bundled_version: '2.1.0',
  previous_version: null,
  can_rollback: false,
  can_reset: true,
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

function renderSection(statuses: PackStatus[] = [QURAN, CITIES]) {
  vi.mocked(listContentPacks).mockResolvedValue(statuses);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ContentPacksSection />
    </QueryClientProvider>,
  );
}

async function ready(statuses: PackStatus[] = [QURAN, CITIES]) {
  renderSection(statuses);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Import pack Quran' })).toBeEnabled(),
  );
}

beforeAll(async () => {
  await initI18n();
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(listContentPacks).mockResolvedValue([QURAN, CITIES]);
  vi.mocked(open).mockResolvedValue(null);
});

describe('ContentPacksSection', () => {
  it('shows both packs with active, bundled, and previous versions', async () => {
    await ready();
    expect(screen.getByRole('heading', { name: 'Quran' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Cities' })).toBeInTheDocument();
    expect(screen.getByText('Active version 1.1.0 (installed)')).toBeInTheDocument();
    expect(screen.getByText('Bundled version 1.0.0')).toBeInTheDocument();
    expect(screen.getByText('Previous version 1.0.0')).toBeInTheDocument();
    expect(screen.getByText('No previous version')).toBeInTheDocument();
  });

  it('shows a recovery notice without treating it as an error', async () => {
    await ready([
      {
        ...QURAN,
        recovery_notice: {
          pack_id: 'quran',
          reason: 'bad signature',
          failed_source: 'installed',
          failed_version: '1.9.0',
          fallback_source: 'bundled',
          fallback_version: '1.0.0',
          detected_at: '2026-03-01T00:00:00Z',
        },
      },
      CITIES,
    ]);
    expect(screen.getByRole('status').textContent).toContain('1.0.0');
    expect(screen.getByRole('status').textContent).toContain('1.9.0');
  });

  it('inspects before confirming an install and restores focus on Escape', async () => {
    await ready();
    vi.mocked(open).mockResolvedValue('/tmp/quran.rafiqpack');
    vi.mocked(inspectContentPack).mockResolvedValue(INSPECTION);
    const opener = screen.getByRole('button', { name: 'Import pack Quran' });
    opener.focus();
    fireEvent.click(opener);

    const dialog = await screen.findByRole('dialog');
    expect(vi.mocked(installContentPack)).not.toHaveBeenCalled();
    expect(dialog.textContent).toContain('1.2.0');
    expect(dialog.textContent).toContain('4,096 bytes');
    expect(dialog.textContent).toContain('Newer than the active version');

    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(opener).toHaveFocus();
  });

  it('installs after confirmation and invalidates Quran data only', async () => {
    await ready();
    vi.mocked(open).mockResolvedValue('/tmp/quran.rafiqpack');
    vi.mocked(inspectContentPack).mockResolvedValue(INSPECTION);
    vi.mocked(installContentPack).mockResolvedValue({ ...QURAN, active_version: '1.2.0' });
    fireEvent.click(screen.getByRole('button', { name: 'Import pack Quran' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Install pack' }));

    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Pack installed.'));
    expect(installContentPack).toHaveBeenCalledWith('/tmp/quran.rafiqpack');
    expect(invalidateAfterPackChange).toHaveBeenCalledWith(expect.anything(), 'quran');
  });

  it('localizes an install failure and hides the raw code', async () => {
    await ready();
    vi.mocked(open).mockResolvedValue('/tmp/old.rafiqpack');
    vi.mocked(inspectContentPack).mockResolvedValue({ ...INSPECTION, is_upgrade: false });
    vi.mocked(installContentPack).mockRejectedValue({
      code: 'E_DOWNGRADE',
      message: 'E_DOWNGRADE: old',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Import pack Quran' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Install pack' }));

    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        'This pack is older than the one currently active.',
      ),
    );
    expect(screen.getByRole('status').textContent).not.toContain('E_DOWNGRADE');
  });

  it('does not open a confirmation when the picker is cancelled', async () => {
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Import pack Quran' }));
    await waitFor(() => expect(inspectContentPack).not.toHaveBeenCalled());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('rolls back the targeted pack after confirmation', async () => {
    await ready();
    vi.mocked(rollbackContentPack).mockResolvedValue(QURAN);
    const opener = screen.getByRole('button', { name: 'Roll back Quran' });
    opener.focus();
    fireEvent.click(opener);
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('version 1.0.0');
    fireEvent.click(screen.getByRole('button', { name: 'Roll back' }));

    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe('Previous version restored.'),
    );
    expect(rollbackContentPack).toHaveBeenCalledWith('quran');
    expect(invalidateAfterPackChange).toHaveBeenCalledWith(expect.anything(), 'quran');
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('resets the targeted pack to bundled after confirmation', async () => {
    await ready();
    vi.mocked(resetContentPack).mockResolvedValue(CITIES);
    fireEvent.click(screen.getByRole('button', { name: /Reset to bundled Cities/ }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('2.1.0');
    fireEvent.click(screen.getByRole('button', { name: 'Reset to bundled' }));

    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe('Bundled version restored.'),
    );
    expect(resetContentPack).toHaveBeenCalledWith('cities');
    expect(invalidateAfterPackChange).toHaveBeenCalledWith(expect.anything(), 'cities');
  });

  it('closes on Escape while an install is pending and keeps focus on the opener', async () => {
    await ready();
    vi.mocked(open).mockResolvedValue('/tmp/quran.rafiqpack');
    vi.mocked(inspectContentPack).mockResolvedValue(INSPECTION);
    let finish: ((status: PackStatus) => void) | undefined;
    vi.mocked(installContentPack).mockImplementation(
      () =>
        new Promise<PackStatus>((resolve) => {
          finish = resolve;
        }),
    );
    const opener = screen.getByRole('button', { name: 'Import pack Quran' });
    opener.focus();
    fireEvent.click(opener);
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Install pack' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(opener).toHaveFocus();
    finish?.(QURAN);
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Pack installed.'));
  });

  it('localizes a picker failure', async () => {
    await ready();
    vi.mocked(open).mockRejectedValue({ code: 'E_IO', message: 'E_IO: denied' });
    fireEvent.click(screen.getByRole('button', { name: 'Import pack Cities' }));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe('Could not read or write the pack file.'),
    );
  });

  it('uses the content packs query key', async () => {
    await ready();
    expect(CONTENT_PACKS_QUERY_KEY).toEqual(['content-packs']);
  });
});
