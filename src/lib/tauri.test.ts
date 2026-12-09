// @vitest-environment jsdom
import { invoke } from '@tauri-apps/api/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getSetting, isTauri, loadPersistedLocale, setSetting, setWindowTitle } from './tauri';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));

const setTitleMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({ setTitle: setTitleMock }),
}));

const invokeMock = vi.mocked(invoke);

function setTauriInternals(present: boolean): void {
  if (present) {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
  } else {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  }
}

describe('tauri setting helpers', () => {
  beforeEach(() => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue(undefined);
    setTitleMock.mockClear();
    setTauriInternals(false);
  });

  afterEach(() => {
    setTauriInternals(false);
  });

  it('getSetting returns the stored value', async () => {
    invokeMock.mockResolvedValue('en');
    await expect(getSetting('locale')).resolves.toBe('en');
    expect(invokeMock).toHaveBeenCalledWith('get_setting', { key: 'locale' });
  });

  it('getSetting returns null when the backend rejects', async () => {
    invokeMock.mockRejectedValue(new Error('backend unavailable'));
    await expect(getSetting('locale')).resolves.toBeNull();
  });

  it('setSetting persists the value', async () => {
    await setSetting('locale', 'id');
    expect(invokeMock).toHaveBeenCalledWith('set_setting', { key: 'locale', value: 'id' });
  });

  it('loadPersistedLocale reads the locale setting', async () => {
    invokeMock.mockResolvedValue('id');
    await expect(loadPersistedLocale()).resolves.toBe('id');
    expect(invokeMock).toHaveBeenCalledWith('get_setting', { key: 'locale' });
  });

  it('isTauri reflects __TAURI_INTERNALS__ presence', () => {
    expect(isTauri()).toBe(false);
    setTauriInternals(true);
    expect(isTauri()).toBe(true);
  });

  it('setWindowTitle is a no-op outside Tauri', async () => {
    await setWindowTitle('Rafiq');
    expect(setTitleMock).not.toHaveBeenCalled();
  });

  it('setWindowTitle updates the native title inside Tauri', async () => {
    setTauriInternals(true);
    await setWindowTitle('Rafiq — Today');
    expect(setTitleMock).toHaveBeenCalledWith('Rafiq — Today');
  });
});
