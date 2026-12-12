import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADHAN_STOP_EVENT, useAdhanPlayback } from './adhan-playback';

function resetStore() {
  useAdhanPlayback.setState({ playing: false, promptVisible: false, stopHandler: null });
}

beforeEach(() => {
  resetStore();
});

describe('useAdhanPlayback', () => {
  it('tracks playing and prompt-visible state', () => {
    const store = useAdhanPlayback.getState();
    expect(store.playing).toBe(false);
    expect(store.promptVisible).toBe(false);

    store.markPlaying();
    store.setPromptVisible(true);
    expect(useAdhanPlayback.getState()).toMatchObject({ playing: true, promptVisible: true });

    useAdhanPlayback.getState().markStopped();
    expect(useAdhanPlayback.getState().playing).toBe(false);
  });

  it('routes stopAdhan to the registered handler (FR-1..FR-4)', () => {
    const handler = vi.fn(() => useAdhanPlayback.getState().markStopped());
    useAdhanPlayback.getState().registerStopHandler(handler);
    useAdhanPlayback.getState().markPlaying();

    useAdhanPlayback.getState().stopAdhan();

    expect(handler).toHaveBeenCalledTimes(1);
    expect(useAdhanPlayback.getState().playing).toBe(false);
  });

  it('is a safe no-op when no handler is registered (FR-4 idle tray click)', () => {
    expect(() => useAdhanPlayback.getState().stopAdhan()).not.toThrow();
    expect(useAdhanPlayback.getState().playing).toBe(false);
  });

  it('clears the handler on unregister so a later stop stays a no-op', () => {
    const handler = vi.fn();
    useAdhanPlayback.getState().registerStopHandler(handler);
    useAdhanPlayback.getState().registerStopHandler(null);

    useAdhanPlayback.getState().stopAdhan();

    expect(handler).not.toHaveBeenCalled();
  });

  it('exports the tray stop event name shared with the Rust runtime', () => {
    expect(ADHAN_STOP_EVENT).toBe('adhan-stop-requested');
  });
});
