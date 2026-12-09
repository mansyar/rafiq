// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RecitationState } from './recitation';

const getSettingMock = vi.fn();
const setSettingMock = vi.fn();
const getRecitationStateMock = vi.fn();

vi.mock('./tauri', () => ({
  getSetting: (...args: unknown[]) => getSettingMock(...args),
  setSetting: (...args: unknown[]) => setSettingMock(...args),
  isTauri: () => false,
}));

vi.mock('./recitation', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getRecitationState: (...args: unknown[]) => getRecitationStateMock(...args),
}));

import { useRecitationState } from './player-store';

const fixture: RecitationState = {
  surah_id: 2,
  ayah_count: 286,
  first_global_ayah: 8,
  cached: [],
  last_played_ayah: 4,
  reciter: { name: 'Mishary Rashid Alafasy', edition: 'ar.alafasy' },
};

function makeWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
}

describe('useRecitationState', () => {
  beforeEach(() => {
    getSettingMock.mockReset();
    setSettingMock.mockReset();
    getRecitationStateMock.mockReset();
    getSettingMock.mockResolvedValue(null);
    setSettingMock.mockResolvedValue(undefined);
  });

  it('reports loading, then the surah state for the requested id', async () => {
    getRecitationStateMock.mockResolvedValue(fixture);
    const { result } = renderHook(() => useRecitationState(2), { wrapper: makeWrapper() });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.data).toEqual(fixture);
    expect(getRecitationStateMock).toHaveBeenCalledWith(2);
  });
});
