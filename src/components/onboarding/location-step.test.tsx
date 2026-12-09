// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';

vi.mock('@/components/location-picker', () => ({
  LocationPicker: ({ idPrefix }: { idPrefix: string }) => (
    <div data-testid="location-picker" data-prefix={idPrefix} />
  ),
}));

import { LocationStep } from './location-step';

beforeAll(async () => {
  await initI18n('en');
});

describe('LocationStep', () => {
  it('renders the shared picker with the onboarding id prefix', () => {
    render(<LocationStep />);
    expect(screen.getByRole('heading', { name: 'Set your location' })).toBeInTheDocument();
    expect(screen.getByTestId('location-picker')).toHaveAttribute('data-prefix', 'onboarding');
  });
});
