// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import { getSetting } from '@/lib/tauri';

vi.mock('@/lib/tauri', () => ({
  getSetting: vi.fn(),
}));

import { OnboardingGuard } from './onboarding-guard';

function renderGuard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<OnboardingGuard />}>
            <Route index element={<div>home</div>} />
          </Route>
          <Route path="/onboarding" element={<div>onboarding-page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeAll(async () => {
  await initI18n('en');
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('OnboardingGuard', () => {
  it('renders the protected content when onboarding is complete', async () => {
    vi.mocked(getSetting).mockResolvedValue('true');
    renderGuard();
    expect(await screen.findByText('home')).toBeInTheDocument();
    expect(vi.mocked(getSetting)).toHaveBeenCalledWith('onboarding_complete');
  });

  it('redirects to onboarding when the flag is absent', async () => {
    vi.mocked(getSetting).mockResolvedValue(null);
    renderGuard();
    expect(await screen.findByText('onboarding-page')).toBeInTheDocument();
  });

  it('redirects to onboarding when the flag is not true', async () => {
    vi.mocked(getSetting).mockResolvedValue('false');
    renderGuard();
    expect(await screen.findByText('onboarding-page')).toBeInTheDocument();
  });

  it('renders nothing while the flag is loading', () => {
    vi.mocked(getSetting).mockReturnValue(new Promise(() => {}));
    renderGuard();
    expect(screen.queryByText('home')).not.toBeInTheDocument();
    expect(screen.queryByText('onboarding-page')).not.toBeInTheDocument();
  });
});
