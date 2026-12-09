// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import { WelcomeStep } from './welcome-step';

function stubMatchMedia(reducedMotion: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn(() => ({
      matches: reducedMotion,
      media: '(prefers-reduced-motion: reduce)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
}

beforeAll(async () => {
  await initI18n('en');
});

afterEach(() => {
  vi.useRealTimers();
});

describe('WelcomeStep', () => {
  it('auto-advances slides every five seconds', () => {
    stubMatchMedia(false);
    vi.useFakeTimers();
    render(<WelcomeStep />);
    expect(screen.getByRole('heading', { name: 'Prayer times & adhan' })).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole('heading', { name: 'Quran & recitation' })).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(screen.getByRole('heading', { name: 'Prayer times & adhan' })).toBeInTheDocument();
  });

  it('does not auto-advance when reduced motion is preferred', () => {
    stubMatchMedia(true);
    vi.useFakeTimers();
    render(<WelcomeStep />);
    act(() => {
      vi.advanceTimersByTime(15000);
    });
    expect(screen.getByRole('heading', { name: 'Prayer times & adhan' })).toBeInTheDocument();
  });

  it('navigates with arrow keys and clamps at the ends', () => {
    stubMatchMedia(true);
    const { container } = render(<WelcomeStep />);
    const section = container.querySelector('section') as HTMLElement;
    fireEvent.keyDown(section, { key: 'ArrowRight' });
    expect(screen.getByRole('heading', { name: 'Quran & recitation' })).toBeInTheDocument();
    fireEvent.keyDown(section, { key: 'ArrowRight' });
    fireEvent.keyDown(section, { key: 'ArrowRight' });
    expect(screen.getByRole('heading', { name: 'Prayer log & analytics' })).toBeInTheDocument();
    fireEvent.keyDown(section, { key: 'ArrowLeft' });
    expect(screen.getByRole('heading', { name: 'Quran & recitation' })).toBeInTheDocument();
  });

  it('jumps to a slide from the dot indicators', () => {
    stubMatchMedia(true);
    render(<WelcomeStep />);
    fireEvent.click(screen.getByRole('button', { name: 'Go to slide 3' }));
    expect(screen.getByRole('heading', { name: 'Prayer log & analytics' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to slide 3' })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });
});
