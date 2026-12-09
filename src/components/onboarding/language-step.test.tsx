// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import { loadPersistedLocale, setSetting } from '@/lib/tauri';

vi.mock('@/lib/tauri', () => ({
  loadPersistedLocale: vi.fn(),
  setSetting: vi.fn(),
}));

import { LanguageStep } from './language-step';

beforeAll(async () => {
  await initI18n('en');
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loadPersistedLocale).mockResolvedValue(null);
  vi.mocked(setSetting).mockResolvedValue(undefined);
});

describe('LanguageStep', () => {
  it('preselects the persisted locale', async () => {
    vi.mocked(loadPersistedLocale).mockResolvedValue('id');
    render(<LanguageStep />);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Bahasa Indonesia' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
  });

  it('falls back to the system language when nothing is persisted', async () => {
    Object.defineProperty(window.navigator, 'language', { value: 'id-ID', configurable: true });
    render(<LanguageStep />);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Bahasa Indonesia' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
  });

  it('applies and persists the chosen locale immediately', async () => {
    render(<LanguageStep />);
    await waitFor(() => expect(loadPersistedLocale).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Bahasa Indonesia' }));
    await waitFor(() => expect(setSetting).toHaveBeenCalledWith('locale', 'id'));
    expect(screen.getByRole('button', { name: 'Bahasa Indonesia' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('still applies the choice when persistence is unavailable', async () => {
    vi.mocked(setSetting).mockRejectedValue(new Error('no tauri'));
    render(<LanguageStep />);
    await waitFor(() => expect(loadPersistedLocale).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Bahasa Indonesia' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Bahasa Indonesia' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
  });
});
