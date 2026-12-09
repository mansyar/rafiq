// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n } from '@/i18n';
import type { RecitationState } from '@/lib/recitation';

const h = vi.hoisted(() => ({
  state: {
    status: 'idle' as string,
    audioUrl: null as string | null,
    current: null as { surahId: number; ayah: number; global: number } | null,
    speed: 1,
    replayToken: 0,
    pendingAutoNav: null as number | null,
    autoAdvance: false,
    repeatMode: 'off' as string,
    error: null as string | null,
    pendingGlobals: [] as number[],
    fetchingTarget: null as number | null,
    audioStarted: vi.fn(),
    playbackFailed: vi.fn(),
    handleEnded: vi.fn(),
    pause: vi.fn(),
    stop: vi.fn(),
    play: vi.fn(),
    resume: vi.fn(),
    retry: vi.fn(),
    cycleSpeed: vi.fn(),
    setRepeatMode: vi.fn(),
    toggleAutoAdvance: vi.fn(),
  },
  recitation: undefined as RecitationState | undefined,
}));

vi.mock('@/lib/player-store', () => ({
  useRecitationPlayer: (selector: (value: typeof h.state) => unknown) => selector(h.state),
  useRecitationState: () => ({ data: h.recitation }),
}));

import { RecitationAudio, RecitationFooter, RecitationPlayButton } from './recitation-player';

const DEFAULT_RECITATION: RecitationState = {
  surah_id: 1,
  ayah_count: 7,
  first_global_ayah: 1,
  cached: [{ global_ayah: 1, file_path: '/a.mp3' }],
  last_played_ayah: 1,
  reciter: { name: 'Mishary', edition: 'x' },
};

function resetState(patch: Partial<typeof h.state> = {}) {
  Object.assign(
    h.state,
    {
      status: 'idle',
      audioUrl: null,
      current: null,
      speed: 1,
      replayToken: 0,
      pendingAutoNav: null,
      autoAdvance: false,
      repeatMode: 'off',
      error: null,
      pendingGlobals: [],
      fetchingTarget: null,
    },
    patch,
  );
  h.recitation = DEFAULT_RECITATION;
}

beforeAll(async () => {
  await initI18n('en');
});

beforeEach(() => {
  vi.clearAllMocks();
  resetState();
});

describe('RecitationPlayButton', () => {
  it('renders an enabled play control with the keyboard focus ring', () => {
    render(<RecitationPlayButton surahId={1} />);
    const button = screen.getByRole('button');
    expect(button).toBeEnabled();
    expect(button.className).toContain('focus-visible:outline-2');
    expect(button.className).toContain('bg-emerald-700');
  });

  it('starts playback from the last-played ayah when idle', () => {
    h.recitation = { ...DEFAULT_RECITATION, last_played_ayah: 3 };
    render(<RecitationPlayButton surahId={1} />);
    const button = screen.getByRole('button', { name: 'Play from ayah 3' });
    fireEvent.click(button);
    expect(h.state.play).toHaveBeenCalledWith(1, 3);
  });

  it('is disabled while the recitation state is loading', () => {
    h.recitation = undefined;
    render(<RecitationPlayButton surahId={1} />);
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('pauses while playing this surah', () => {
    resetState({
      status: 'playing',
      current: { surahId: 1, ayah: 2, global: 2 },
    });
    render(<RecitationPlayButton surahId={1} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(h.state.pause).toHaveBeenCalledTimes(1);
    expect(h.state.resume).not.toHaveBeenCalled();
  });

  it('resumes while paused on this surah', () => {
    resetState({
      status: 'paused',
      current: { surahId: 1, ayah: 2, global: 2 },
    });
    render(<RecitationPlayButton surahId={1} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play from ayah 1' }));
    expect(h.state.resume).toHaveBeenCalledTimes(1);
  });

  it('retries via play while a download is in flight for this surah', () => {
    resetState({
      status: 'fetching',
      current: { surahId: 1, ayah: 1, global: 1 },
    });
    render(<RecitationPlayButton surahId={1} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play from ayah 1' }));
    expect(h.state.play).toHaveBeenCalledWith(1, 1);
  });
});

describe('RecitationFooter', () => {
  it('shows the position, reciter, and stops playback', () => {
    resetState({
      status: 'playing',
      current: { surahId: 1, ayah: 2, global: 2 },
    });
    render(<RecitationFooter surahId={1} />);
    expect(screen.getByText('1 : 2')).toBeInTheDocument();
    expect(screen.getByText('Recited by Mishary')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(h.state.stop).toHaveBeenCalledTimes(1);
  });

  it('shows the calm retry affordance on download error', () => {
    resetState({ status: 'error', error: 'offline' });
    render(<RecitationFooter surahId={1} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t download the recitation.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(h.state.retry).toHaveBeenCalledTimes(1);
  });

  it('announces an in-flight download', () => {
    resetState({ status: 'fetching', fetchingTarget: 5 });
    render(<RecitationFooter surahId={1} />);
    expect(screen.getByRole('status')).toHaveTextContent('Downloading recitation');
  });

  it('announces lookahead downloads while playing', () => {
    resetState({
      status: 'playing',
      current: { surahId: 1, ayah: 1, global: 1 },
      pendingGlobals: [2, 3],
    });
    render(<RecitationFooter surahId={1} />);
    expect(screen.getByRole('status')).toHaveTextContent('Preparing 2 more ayahs');
  });

  it('shows the needs-download hint when the start ayah is not cached', () => {
    h.recitation = { ...DEFAULT_RECITATION, cached: [] };
    render(<RecitationFooter surahId={1} />);
    expect(screen.getByText('Audio downloads when you press play')).toBeInTheDocument();
  });

  it('shows the idle hint when the start ayah is cached and nothing plays', () => {
    render(<RecitationFooter surahId={1} />);
    expect(screen.getByText('Ready')).toBeInTheDocument();
  });

  it('wires the preference controls to the store', () => {
    resetState({ speed: 1.25 });
    render(<RecitationFooter surahId={1} />);
    fireEvent.click(screen.getByRole('button', { name: 'Playback speed 1.25' }));
    expect(h.state.cycleSpeed).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Ayah' }));
    expect(h.state.setRepeatMode).toHaveBeenCalledWith('ayah');
    fireEvent.click(screen.getByRole('button', { name: 'Continue to next surah' }));
    expect(h.state.toggleAutoAdvance).toHaveBeenCalledTimes(1);
  });
});

describe('RecitationAudio', () => {
  it('plays the ready file and applies the selected speed', () => {
    resetState({ status: 'playing', audioUrl: '/a.mp3', speed: 1.5 });
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play');
    render(<RecitationAudio surahId={1} />);
    const el = screen.getByTestId('recitation-audio') as HTMLAudioElement;
    expect(playSpy).toHaveBeenCalled();
    expect(el.playbackRate).toBe(1.5);
    playSpy.mockRestore();
  });

  it('reports a playback failure when play() rejects', async () => {
    resetState({ status: 'playing', audioUrl: '/a.mp3' });
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockRejectedValueOnce(new Error('blocked'));
    render(<RecitationAudio surahId={1} />);
    await waitFor(() =>
      expect(h.state.playbackFailed).toHaveBeenCalledWith('media-playback-error'),
    );
    playSpy.mockRestore();
  });

  it('pauses the element when the store pauses', () => {
    resetState({ status: 'playing', audioUrl: '/a.mp3' });
    const { rerender } = render(<RecitationAudio surahId={1} />);
    const el = screen.getByTestId('recitation-audio') as HTMLAudioElement;
    Object.defineProperty(el, 'paused', { get: () => false, configurable: true });
    const pauseSpy = vi.spyOn(HTMLMediaElement.prototype, 'pause');
    h.state.status = 'paused';
    rerender(<RecitationAudio surahId={1} />);
    expect(pauseSpy).toHaveBeenCalled();
    pauseSpy.mockRestore();
  });

  it('restarts the file when the replay token bumps while playing', () => {
    resetState({ status: 'playing', audioUrl: '/a.mp3' });
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play');
    const { rerender } = render(<RecitationAudio surahId={1} />);
    const callsAfterMount = playSpy.mock.calls.length;
    h.state.replayToken = 1;
    rerender(<RecitationAudio surahId={1} />);
    expect(playSpy.mock.calls.length).toBeGreaterThan(callsAfterMount);
    playSpy.mockRestore();
  });

  it('pauses on unmount', () => {
    const { unmount } = render(<RecitationAudio surahId={1} />);
    unmount();
    expect(h.state.pause).toHaveBeenCalledTimes(1);
  });

  it('stops playback when the viewer switches away from the playing surah', () => {
    resetState({
      status: 'playing',
      current: { surahId: 2, ayah: 1, global: 8 },
    });
    render(<RecitationAudio surahId={1} />);
    expect(h.state.stop).toHaveBeenCalledTimes(1);
  });

  it('does not stop while following an auto-advance boundary crossing', () => {
    resetState({
      status: 'playing',
      current: { surahId: 2, ayah: 1, global: 8 },
      pendingAutoNav: 2,
    });
    render(<RecitationAudio surahId={1} />);
    expect(h.state.stop).not.toHaveBeenCalled();

    resetState({
      status: 'playing',
      current: { surahId: 2, ayah: 1, global: 8 },
      autoAdvance: true,
      repeatMode: 'off',
    });
    render(<RecitationAudio surahId={1} />);
    expect(h.state.stop).not.toHaveBeenCalled();
  });

  it('forwards play, ended, and error media events to the store', () => {
    render(<RecitationAudio surahId={1} />);
    const el = screen.getByTestId('recitation-audio');
    fireEvent.play(el);
    expect(h.state.audioStarted).toHaveBeenCalledTimes(1);
    fireEvent(el, new Event('ended'));
    expect(h.state.handleEnded).toHaveBeenCalledTimes(1);
    fireEvent.error(el);
    expect(h.state.playbackFailed).toHaveBeenCalledWith('media-playback-error');
  });
});
