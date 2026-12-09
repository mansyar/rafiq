// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import { setSetting } from '@/lib/tauri';

vi.mock('@/lib/tauri', () => ({
  setSetting: vi.fn(),
  loadPersistedLocale: vi.fn(async () => null),
}));

vi.mock('@/components/location-picker', () => ({
  LocationPicker: () => <div data-testid="location-picker" />,
}));

vi.mock('@/lib/prayer', () => ({
  CALCULATION_METHODS: ['muslim_world_league'],
  DEFAULT_CALCULATION_METHOD: 'muslim_world_league',
  getCalculationMethod: vi.fn(async () => 'muslim_world_league'),
  setCalculationMethod: vi.fn(async () => {}),
}));

import { Onboarding } from './onboarding';

function renderWizard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Onboarding />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

beforeAll(async () => {
  // WelcomeStep reads prefers-reduced-motion; jsdom has no matchMedia.
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: () => ({ matches: true }),
  });
  await initI18n('en');
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(setSetting).mockResolvedValue(undefined);
});

describe('Onboarding wizard shell', () => {
  it('starts on the welcome step with Back disabled and Step 1 of 4', () => {
    renderWizard();
    expect(screen.getByText('Step 1 of 4')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
    expect(screen.getByRole('heading', { name: 'Welcome to Rafiq' })).toBeInTheDocument();
  });

  it('advances through the steps and back', async () => {
    renderWizard();
    // language
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(
      await screen.findByRole('heading', { name: 'Choose your language' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Step 2 of 4')).toBeInTheDocument();
    // location
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('heading', { name: 'Set your location' })).toBeInTheDocument();
    expect(screen.getByTestId('location-picker')).toBeInTheDocument();
    // method (last step shows Finish)
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('heading', { name: 'Calculation method' })).toBeInTheDocument();
    expect(screen.getByText('Step 4 of 4')).toBeInTheDocument();
    // back to location
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('heading', { name: 'Set your location' })).toBeInTheDocument();
  });

  it('Skip persists completion and syncs the guard cache', async () => {
    const client = renderWizard();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    await waitFor(() => expect(setSetting).toHaveBeenCalledWith('onboarding_complete', 'true'));
    expect(client.getQueryData(['setting', 'onboarding_complete'])).toBe('true');
  });

  it('Finish persists completion even when persistence fails', async () => {
    vi.mocked(setSetting).mockRejectedValue(new Error('unavailable'));
    const client = renderWizard();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('button', { name: 'Finish' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    await waitFor(() =>
      expect(client.getQueryData(['setting', 'onboarding_complete'])).toBe('true'),
    );
  });
});
