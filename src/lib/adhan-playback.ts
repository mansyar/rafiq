import { create } from 'zustand';

/**
 * Shared scheduled-adhan playback state (FR-1..FR-5).
 *
 * `AdhanPlayer` owns the hidden `<audio>` element: it registers a
 * pause-and-reset stop handler here and reports playing state changes.
 * The prayer prompt, the in-window playing indicator, and the tray stop
 * event all funnel through `stopAdhan`, so every surface pauses and
 * rewinds the same element. Stopping only affects the current playback —
 * it never logs the prayer and never touches scheduler state.
 */
interface AdhanPlaybackState {
  /** True while the adhan audio is playing. */
  playing: boolean;
  /** True while the prayer prompt card is visible. */
  promptVisible: boolean;
  /** Pause+reset handler registered by `AdhanPlayer`; `null` when unmounted. */
  stopHandler: (() => void) | null;
  markPlaying: () => void;
  markStopped: () => void;
  setPromptVisible: (visible: boolean) => void;
  registerStopHandler: (handler: (() => void) | null) => void;
  /** Stops current playback; safe no-op when nothing is registered/playing. */
  stopAdhan: () => void;
}

export const useAdhanPlayback = create<AdhanPlaybackState>((set, get) => ({
  playing: false,
  promptVisible: false,
  stopHandler: null,

  markPlaying: () => set({ playing: true }),
  markStopped: () => set({ playing: false }),
  setPromptVisible: (visible) => set({ promptVisible: visible }),
  registerStopHandler: (handler) => set({ stopHandler: handler }),

  stopAdhan: () => {
    get().stopHandler?.();
  },
}));

/** Tauri event emitted by the tray "Stop adhan" item (FR-4). */
export const ADHAN_STOP_EVENT = 'adhan-stop-requested';
