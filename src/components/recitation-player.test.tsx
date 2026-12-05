// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';

vi.mock('@/lib/player-store', () => {
  const state = {
    status: 'idle',
    current: null,
    speed: 1,
    repeatMode: 'off',
    autoAdvance: false,
    play: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    stop: vi.fn(),
  };
  return {
    useRecitationPlayer: (selector: (value: typeof state) => unknown) => selector(state),
    useRecitationState: () => ({ data: { last_played_ayah: 3 } }),
  };
});

import { RecitationPlayButton } from './recitation-player';

beforeAll(async () => {
  await initI18n('en');
});

describe('RecitationPlayButton', () => {
  it('renders an enabled play control with the keyboard focus ring', () => {
    render(<RecitationPlayButton surahId={1} />);
    const button = screen.getByRole('button');
    expect(button).toBeEnabled();
    // FR-5: the plain player buttons must show a visible keyboard indicator.
    expect(button.className).toContain('focus-visible:outline-2');
    // FR-4: white on emerald-700 clears the 4.5:1 contrast threshold.
    expect(button.className).toContain('bg-emerald-700');
  });
});
