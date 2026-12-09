// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import { getCalculationMethod, setCalculationMethod } from '@/lib/prayer';

vi.mock('@/lib/prayer', () => ({
  CALCULATION_METHODS: ['muslim_world_league', 'isna'],
  DEFAULT_CALCULATION_METHOD: 'muslim_world_league',
  getCalculationMethod: vi.fn(),
  setCalculationMethod: vi.fn(),
}));

import { MethodStep } from './method-step';

function renderStep() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MethodStep />
    </QueryClientProvider>,
  );
}

beforeAll(async () => {
  await initI18n('en');
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getCalculationMethod).mockResolvedValue('muslim_world_league' as never);
  vi.mocked(setCalculationMethod).mockResolvedValue(undefined);
});

describe('MethodStep', () => {
  it('presses the persisted method', async () => {
    vi.mocked(getCalculationMethod).mockResolvedValue('isna' as never);
    renderStep();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'ISNA' })).toHaveAttribute('aria-pressed', 'true'),
    );
  });

  it('disables the methods while the saved value loads', () => {
    vi.mocked(getCalculationMethod).mockReturnValue(new Promise(() => {}));
    renderStep();
    expect(screen.getByRole('button', { name: 'Muslim World League' })).toBeDisabled();
  });

  it('persists the clicked method', async () => {
    renderStep();
    await waitFor(() => expect(screen.getByRole('button', { name: 'ISNA' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'ISNA' }));
    await waitFor(() => expect(setCalculationMethod).toHaveBeenCalledWith('isna'));
  });

  it('surfaces a persistence failure as an alert', async () => {
    vi.mocked(setCalculationMethod).mockRejectedValue(new Error('persist boom'));
    renderStep();
    await waitFor(() => expect(screen.getByRole('button', { name: 'ISNA' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'ISNA' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('persist boom');
  });
});
