// @vitest-environment jsdom
import { getVersion } from '@tauri-apps/api/app';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import { Layout } from './layout';

vi.mock('@tauri-apps/api/app', () => ({ getVersion: vi.fn() }));
vi.mock('@/lib/tauri', () => ({ setWindowTitle: vi.fn() }));

function renderLayout() {
  return render(
    <MemoryRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<p>Home</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

beforeAll(async () => {
  await initI18n();
});

beforeEach(() => {
  vi.mocked(getVersion).mockReset();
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
