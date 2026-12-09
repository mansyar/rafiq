import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AUTO_ADVANCE_KEY, PLAYBACK_SPEED_KEY, REPEAT_MODE_KEY } from './playback-prefs';
import { useRecitationPlayer } from './player-store';
import type { CachedFile, PlayerPosition, RecitationState } from './recitation';

vi.mock('./tauri', () => ({
  getSetting: (...args: unknown[]) => getSettingMock(...args),
  setSetting: (...args: unknown[]) => setSettingMock(...args),
  // Tests run outside Tauri: file URLs pass through unchanged.
  isTauri: () => false,
}));

const getSettingMock = vi.fn();
const setSettingMock = vi.fn();

const getRecitationStateMock = vi.fn();
const fetchAyahAudioMock = vi.fn();

// Partial mock: keep the pure machine intact, intercept only the IO wrappers
// the store glue calls (`handleEnded` looks up the next surah's metadata).
vi.mock('./recitation', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getRecitationState: (...args: unknown[]) => getRecitationStateMock(...args),
  fetchAyahAudio: (...args: unknown[]) => fetchAyahAudioMock(...args),
}));

/** Fresh module (and thus fresh store) so startup hydration is observable. */
const loadStore = async () => {
  vi.resetModules();
  return await import('./player-store');
};

const settleSettings = async () => {
  await vi.waitFor(() => {
    expect(getSettingMock).toHaveBeenCalled();
  });
};

const file = (global: number): CachedFile => ({
  global_ayah: global,
  file_path: `/cache/recitation/${global}.mp3`,
});

const pos = (surahId: number, ayah: number, firstGlobal: number): PlayerPosition => ({
  surahId,
  ayah,
  global: firstGlobal + ayah - 1,
});

// Surah 2 spans globals 8..293 (286 ayahs); Surah 3 starts at 294.
const S2_START = 8;
const S2_END = 293;

const surah3Fixture = (): RecitationState => ({
  surah_id: 3,
  ayah_count: 286,
  first_global_ayah: 294,
  cached: [],
  last_played_ayah: null,
  reciter: { name: 'Mishary Rashid Alafasy', edition: 'ar.alafasy' },
});

describe('playback preference store wiring (FR-1/FR-2)', () => {
  beforeEach(() => {
    getSettingMock.mockReset();
    setSettingMock.mockReset();
    setSettingMock.mockResolvedValue(undefined);
    getSettingMock.mockResolvedValue(null);
    // Deterministic baseline for the shared store instance.
    useRecitationPlayer.setState({
      speed: 1,
      repeatMode: 'off',
      autoAdvance: false,
      status: 'idle',
      current: null,
      pendingGlobals: [],
      fetchingTarget: false,
      error: null,
      audioUrl: null,
      cachedFiles: [],
      surahEndGlobal: null,
      surahStartGlobal: null,
      pendingAutoNav: null,
      replayToken: 0,
    });
  });

  it('hydrates persisted preferences on startup', async () => {
    getSettingMock.mockImplementation((key: string) =>
      Promise.resolve(
        { [PLAYBACK_SPEED_KEY]: '2', [REPEAT_MODE_KEY]: 'surah', [AUTO_ADVANCE_KEY]: 'true' }[
          key
        ] ?? null,
      ),
    );
    const { useRecitationPlayer: fresh } = await loadStore();
    await settleSettings();
    expect(fresh.getState().speed).toBe(2);
    expect(fresh.getState().repeatMode).toBe('surah');
    expect(fresh.getState().autoAdvance).toBe(true);
  });

  it('cycleSpeed advances the preset and writes through', () => {
    useRecitationPlayer.getState().cycleSpeed();
    expect(useRecitationPlayer.getState().speed).toBe(1.25);
    expect(setSettingMock).toHaveBeenCalledWith(PLAYBACK_SPEED_KEY, '1.25');

    // Wrapping past 2x persists the wrapped value too.
    useRecitationPlayer.setState({ speed: 2 });
    useRecitationPlayer.getState().cycleSpeed();
    expect(useRecitationPlayer.getState().speed).toBe(0.75);
    expect(setSettingMock).toHaveBeenCalledWith(PLAYBACK_SPEED_KEY, '0.75');
  });

  it('setRepeatMode updates the mode and writes through', () => {
    useRecitationPlayer.getState().setRepeatMode('ayah');
    expect(useRecitationPlayer.getState().repeatMode).toBe('ayah');
    expect(setSettingMock).toHaveBeenCalledWith(REPEAT_MODE_KEY, 'ayah');
  });

  it('toggleAutoAdvance flips the toggle and writes through both ways', () => {
    useRecitationPlayer.getState().toggleAutoAdvance();
    expect(useRecitationPlayer.getState().autoAdvance).toBe(true);
    expect(setSettingMock).toHaveBeenLastCalledWith(AUTO_ADVANCE_KEY, 'true');

    useRecitationPlayer.getState().toggleAutoAdvance();
    expect(useRecitationPlayer.getState().autoAdvance).toBe(false);
    expect(setSettingMock).toHaveBeenLastCalledWith(AUTO_ADVANCE_KEY, 'false');
  });
});

describe('handleEnded boundary routing (FR-3/FR-4)', () => {
  beforeEach(() => {
    getSettingMock.mockReset();
    setSettingMock.mockReset();
    getRecitationStateMock.mockReset();
    fetchAyahAudioMock.mockReset();
    setSettingMock.mockResolvedValue(undefined);
    getSettingMock.mockResolvedValue(null);
    // Default: every fetch "downloads" a file for its requested global ayah.
    fetchAyahAudioMock.mockImplementation((global: number) =>
      Promise.resolve({ global_ayah: global, file_path: `/cache/recitation/${global}.mp3` }),
    );
    useRecitationPlayer.setState({
      speed: 1,
      repeatMode: 'off',
      autoAdvance: false,
      status: 'playing',
      current: null,
      pendingGlobals: [],
      fetchingTarget: false,
      error: null,
      audioUrl: null,
      cachedFiles: [],
      surahEndGlobal: null,
      surahStartGlobal: null,
      pendingAutoNav: null,
      replayToken: 0,
    });
  });

  it('acts as a plain advance mid-surah when repeat mode is off (FR-3.1)', () => {
    useRecitationPlayer.setState({
      current: pos(2, 285, S2_START),
      surahStartGlobal: S2_START,
      surahEndGlobal: S2_END,
      cachedFiles: [file(293)],
    });

    useRecitationPlayer.getState().handleEnded();

    const s = useRecitationPlayer.getState();
    expect(s.current).toEqual(pos(2, 286, S2_START));
    expect(s.audioUrl).toBe('/cache/recitation/293.mp3');
    expect(fetchAyahAudioMock).not.toHaveBeenCalled(); // 293 already cached
    expect(s.pendingAutoNav).toBeNull();
  });

  it('replays the ayah in place under repeat-ayah, without touching the URL (FR-3)', () => {
    useRecitationPlayer.setState({
      repeatMode: 'ayah',
      current: pos(2, 285, S2_START),
      surahStartGlobal: S2_START,
      surahEndGlobal: S2_END,
      cachedFiles: [file(292)],
      audioUrl: '/cache/recitation/292.mp3',
    });

    useRecitationPlayer.getState().handleEnded();

    const s = useRecitationPlayer.getState();
    expect(s.replayToken).toBe(1);
    expect(s.current).toEqual(pos(2, 285, S2_START));
    expect(s.status).toBe('playing');
    expect(s.audioUrl).toBe('/cache/recitation/292.mp3');
    expect(fetchAyahAudioMock).not.toHaveBeenCalled();
  });

  it('wraps to ayah 1 at the surah boundary under repeat-surah (FR-3)', () => {
    useRecitationPlayer.setState({
      repeatMode: 'surah',
      current: pos(2, 286, S2_START),
      surahStartGlobal: S2_START,
      surahEndGlobal: S2_END,
      cachedFiles: [file(S2_START)],
      audioUrl: '/cache/recitation/293.mp3',
    });

    useRecitationPlayer.getState().handleEnded();

    const s = useRecitationPlayer.getState();
    expect(s.current).toEqual(pos(2, 1, S2_START));
    expect(s.status).toBe('playing'); // target (8) is cached
    expect(s.audioUrl).toBe('/cache/recitation/8.mp3');
    expect(s.pendingGlobals).toEqual([9, 10, 11]);
    expect(fetchAyahAudioMock).toHaveBeenCalledTimes(3); // 9, 10, 11
    expect(s.pendingAutoNav).toBeNull(); // same surah — reader must not move
  });

  it('auto-advances into the next surah and flags the reader to follow (FR-4)', async () => {
    getRecitationStateMock.mockResolvedValue(surah3Fixture());
    // Hang the fetch so the intermediate state is deterministic.
    fetchAyahAudioMock.mockReturnValue(new Promise(() => {}));
    useRecitationPlayer.setState({
      autoAdvance: true,
      current: pos(2, 286, S2_START),
      surahStartGlobal: S2_START,
      surahEndGlobal: S2_END,
      cachedFiles: [file(293)],
    });

    useRecitationPlayer.getState().handleEnded();

    await vi.waitFor(() => {
      expect(getRecitationStateMock).toHaveBeenCalledWith(3);
    });
    const s = useRecitationPlayer.getState();
    expect(s.current).toEqual({ surahId: 3, ayah: 1, global: 294 });
    expect(s.status).toBe('fetching'); // target 294 not yet downloaded
    expect(s.pendingGlobals).toEqual([295, 296, 297]); // bounded by surah 3's end
    expect(fetchAyahAudioMock).toHaveBeenCalledWith(294);
    expect(s.pendingAutoNav).toBe(3); // reader navigates, then consumes
  });

  it('hard-stops after the final surah even with auto-advance on (AC-4)', () => {
    useRecitationPlayer.setState({
      autoAdvance: true,
      speed: 1.5,
      current: pos(114, 7, 6104), // at the boundary: global == surahEndGlobal
      surahStartGlobal: 6104,
      surahEndGlobal: 6110,
      cachedFiles: [],
    });

    useRecitationPlayer.getState().handleEnded();

    const s = useRecitationPlayer.getState();
    expect(s.status).toBe('idle');
    expect(s.current).toBeNull();
    expect(getRecitationStateMock).not.toHaveBeenCalled();
    expect(s.speed).toBe(1.5); // preferences survive the stop
  });

  it('keeps the v1 stop-at-end behavior when mode is off and auto-advance is off', () => {
    useRecitationPlayer.setState({
      current: pos(2, 286, S2_START),
      surahStartGlobal: S2_START,
      surahEndGlobal: S2_END,
      cachedFiles: [file(293)],
      audioUrl: '/cache/recitation/293.mp3',
    });

    useRecitationPlayer.getState().handleEnded();

    const s = useRecitationPlayer.getState();
    expect(s.status).toBe('idle');
    expect(s.current).toBeNull();
    expect(s.audioUrl).toBeNull();
    expect(s.pendingAutoNav).toBeNull();
  });

  it('is a safe no-op when nothing is playing', () => {
    useRecitationPlayer.setState({ status: 'idle', current: null });

    useRecitationPlayer.getState().handleEnded();

    expect(useRecitationPlayer.getState().status).toBe('idle');
    expect(getRecitationStateMock).not.toHaveBeenCalled();
    expect(fetchAyahAudioMock).not.toHaveBeenCalled();
  });

  it('ignores a stale ended when playback moved elsewhere during the lookup', async () => {
    let resolveNext!: (value: RecitationState) => void;
    getRecitationStateMock.mockReturnValue(
      new Promise<RecitationState>((resolve) => {
        resolveNext = resolve;
      }),
    );
    useRecitationPlayer.setState({
      autoAdvance: true,
      current: pos(2, 286, S2_START),
      surahStartGlobal: S2_START,
      surahEndGlobal: S2_END,
      cachedFiles: [file(293)],
    });

    useRecitationPlayer.getState().handleEnded();

    // While the next-surah lookup is pending, the user starts another surah.
    useRecitationPlayer.setState({ current: pos(5, 1, 201), status: 'playing' });
    resolveNext(surah3Fixture());

    await vi.waitFor(() => {
      expect(getRecitationStateMock).toHaveBeenCalled();
    });
    const s = useRecitationPlayer.getState();
    expect(s.current).toEqual(pos(5, 1, 201)); // untouched by the late event
    expect(s.pendingAutoNav).toBeNull();
  });

  it('consumeAutoNav clears the pending navigation flag', () => {
    useRecitationPlayer.setState({ pendingAutoNav: 3 });
    useRecitationPlayer.getState().consumeAutoNav();
    expect(useRecitationPlayer.getState().pendingAutoNav).toBeNull();
  });
});

describe('playback failure handling (media errors)', () => {
  beforeEach(() => {
    getSettingMock.mockReset();
    setSettingMock.mockReset();
    getRecitationStateMock.mockReset();
    fetchAyahAudioMock.mockReset();
    setSettingMock.mockResolvedValue(undefined);
    getSettingMock.mockResolvedValue(null);
    fetchAyahAudioMock.mockImplementation((global: number) =>
      Promise.resolve({ global_ayah: global, file_path: `/cache/recitation/${global}.mp3` }),
    );
    useRecitationPlayer.setState({
      speed: 1,
      repeatMode: 'off',
      autoAdvance: false,
      status: 'playing',
      current: pos(2, 1, S2_START),
      pendingGlobals: [9, 10, 11],
      fetchingTarget: false,
      error: null,
      audioUrl: '/cache/recitation/8.mp3',
      cachedFiles: [file(S2_START), file(S2_START + 1), file(S2_START + 2)],
      surahEndGlobal: S2_END,
      surahStartGlobal: S2_START,
      pendingAutoNav: null,
      replayToken: 0,
    });
  });

  it('playbackFailed surfaces the error through the store error path', () => {
    useRecitationPlayer.getState().playbackFailed('media decode error');
    const s = useRecitationPlayer.getState();
    expect(s.status).toBe('paused');
    expect(s.error).toBe('media decode error');
    expect(s.current).toEqual(pos(2, 1, S2_START));
  });

  it('retry re-attempts local playback without re-downloading the current file', () => {
    useRecitationPlayer.setState({ status: 'paused', error: 'media decode error' });
    useRecitationPlayer.getState().retry();
    const s = useRecitationPlayer.getState();
    expect(s.status).toBe('playing');
    expect(s.error).toBeNull();
    // The current file (global 8) is cached — no re-download. Only the
    // re-planned lookahead is fetched: 9 and 10 are cached, so just 11.
    expect(fetchAyahAudioMock).not.toHaveBeenCalledWith(S2_START);
    expect(fetchAyahAudioMock.mock.calls.map(([g]) => g)).toEqual([11]);
  });

  it('resume from the transport re-attempts playback and clears the error', () => {
    useRecitationPlayer.setState({ status: 'paused', error: 'media decode error' });
    useRecitationPlayer.getState().resume();
    const s = useRecitationPlayer.getState();
    expect(s.status).toBe('playing');
    expect(s.error).toBeNull();
  });
});

const surah2Fixture = (cached: CachedFile[]): RecitationState => ({
  surah_id: 2,
  ayah_count: 286,
  first_global_ayah: S2_START,
  cached,
  last_played_ayah: 1,
  reciter: { name: 'Mishary Rashid Alafasy', edition: 'ar.alafasy' },
});

describe('transport actions (play/advance/pause/stop/retry)', () => {
  beforeEach(() => {
    getSettingMock.mockReset();
    setSettingMock.mockReset();
    getRecitationStateMock.mockReset();
    fetchAyahAudioMock.mockReset();
    setSettingMock.mockResolvedValue(undefined);
    getSettingMock.mockResolvedValue(null);
    fetchAyahAudioMock.mockImplementation((global: number) =>
      Promise.resolve({ global_ayah: global, file_path: `/cache/recitation/${global}.mp3` }),
    );
    useRecitationPlayer.setState({
      speed: 1,
      repeatMode: 'off',
      autoAdvance: false,
      status: 'idle',
      current: null,
      pendingGlobals: [],
      fetchingTarget: false,
      error: null,
      audioUrl: null,
      cachedFiles: [],
      surahEndGlobal: null,
      surahStartGlobal: null,
      pendingAutoNav: null,
      replayToken: 0,
    });
  });

  it('play starts immediately when the target ayah is cached', async () => {
    getRecitationStateMock.mockResolvedValue(surah2Fixture([file(S2_START)]));
    await useRecitationPlayer.getState().play(2, 1);
    const s = useRecitationPlayer.getState();
    expect(s.status).toBe('playing');
    expect(s.current).toEqual(pos(2, 1, S2_START));
    expect(s.audioUrl).toBe('/cache/recitation/8.mp3');
    expect(fetchAyahAudioMock).not.toHaveBeenCalledWith(S2_START);
    expect(s.surahStartGlobal).toBe(S2_START);
    expect(s.surahEndGlobal).toBe(S2_END);
  });

  it('play fetches an uncached target and hands it to the audio element', async () => {
    getRecitationStateMock.mockResolvedValue(surah2Fixture([]));
    await useRecitationPlayer.getState().play(2, 1);
    expect(fetchAyahAudioMock).toHaveBeenCalledWith(S2_START);
    await vi.waitFor(() => {
      const s = useRecitationPlayer.getState();
      expect(s.audioUrl).toBe('/cache/recitation/8.mp3');
      expect(s.cachedFiles.map((c) => c.global_ayah)).toContain(S2_START);
    });
  });

  it('play surfaces a download failure through fetchFailed', async () => {
    getRecitationStateMock.mockResolvedValue(surah2Fixture([]));
    fetchAyahAudioMock.mockRejectedValue(new Error('offline'));
    await useRecitationPlayer.getState().play(2, 1);
    await vi.waitFor(() => {
      expect(useRecitationPlayer.getState().error).toBe('offline');
    });
  });

  it('advance with nothing playing stops safely', () => {
    useRecitationPlayer.getState().advance();
    const s = useRecitationPlayer.getState();
    expect(s.status).toBe('idle');
    expect(s.current).toBeNull();
  });

  it('advance at the surah end stops', () => {
    useRecitationPlayer.setState({
      status: 'playing',
      current: pos(2, 286, S2_START),
      surahStartGlobal: S2_START,
      surahEndGlobal: S2_END,
      cachedFiles: [file(S2_END)],
    });
    useRecitationPlayer.getState().advance();
    expect(useRecitationPlayer.getState().status).toBe('idle');
    expect(useRecitationPlayer.getState().current).toBeNull();
  });

  it('advance to an uncached ayah fetches it', async () => {
    useRecitationPlayer.setState({
      status: 'playing',
      current: pos(2, 1, S2_START),
      surahStartGlobal: S2_START,
      surahEndGlobal: S2_END,
      cachedFiles: [],
    });
    useRecitationPlayer.getState().advance();
    expect(fetchAyahAudioMock).toHaveBeenCalledWith(S2_START + 1);
    await vi.waitFor(() => {
      expect(useRecitationPlayer.getState().audioUrl).toBe('/cache/recitation/9.mp3');
    });
  });

  it('pause halts playback but keeps the position', () => {
    useRecitationPlayer.setState({
      status: 'playing',
      current: pos(2, 3, S2_START),
      surahStartGlobal: S2_START,
      surahEndGlobal: S2_END,
    });
    useRecitationPlayer.getState().pause();
    const s = useRecitationPlayer.getState();
    expect(s.status).toBe('paused');
    expect(s.current).toEqual(pos(2, 3, S2_START));
  });

  it('stop clears the audio URL and pending auto-nav', () => {
    useRecitationPlayer.setState({
      status: 'playing',
      current: pos(2, 3, S2_START),
      audioUrl: '/cache/recitation/10.mp3',
      pendingAutoNav: 3,
    });
    useRecitationPlayer.getState().stop();
    const s = useRecitationPlayer.getState();
    expect(s.status).toBe('idle');
    expect(s.audioUrl).toBeNull();
    expect(s.pendingAutoNav).toBeNull();
  });

  it('audioStarted moves a fetching transport to playing', () => {
    useRecitationPlayer.setState({
      status: 'fetching',
      current: pos(2, 1, S2_START),
      surahEndGlobal: S2_END,
    });
    useRecitationPlayer.getState().audioStarted();
    expect(useRecitationPlayer.getState().status).toBe('playing');
  });

  it('retry is a no-op without a current position or surah bounds', () => {
    useRecitationPlayer.getState().retry();
    expect(fetchAyahAudioMock).not.toHaveBeenCalled();

    useRecitationPlayer.setState({ current: pos(2, 1, S2_START), surahEndGlobal: null });
    useRecitationPlayer.getState().retry();
    expect(fetchAyahAudioMock).not.toHaveBeenCalled();
  });

  it('retry fetches an uncached current ayah and dedupes in-flight fetches', async () => {
    // Surah 5 starts at global 606; a range no earlier test left in-flight.
    useRecitationPlayer.setState({
      status: 'paused',
      error: 'offline',
      current: pos(5, 1, 606),
      surahStartGlobal: 606,
      surahEndGlobal: 782,
      cachedFiles: [file(607), file(608), file(609)],
    });
    fetchAyahAudioMock.mockReturnValue(new Promise(() => {}));
    useRecitationPlayer.getState().retry();
    useRecitationPlayer.getState().retry();
    expect(fetchAyahAudioMock.mock.calls.filter(([g]) => g === 606)).toHaveLength(1);
  });

  it('handleEnded degrades to a hard stop when the next-surah lookup fails', async () => {
    getRecitationStateMock.mockRejectedValue(new Error('db gone'));
    useRecitationPlayer.setState({
      status: 'playing',
      autoAdvance: true,
      current: pos(2, 286, S2_START),
      surahStartGlobal: S2_START,
      surahEndGlobal: S2_END,
      cachedFiles: [file(S2_END)],
    });
    useRecitationPlayer.getState().handleEnded();
    await vi.waitFor(() => {
      expect(useRecitationPlayer.getState().status).toBe('idle');
    });
    expect(useRecitationPlayer.getState().current).toBeNull();
  });
});
