import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';

import { installMockTauri } from './helpers/mock-tauri';

test.describe('Adhan playback on prayer-time', () => {
  test.beforeEach(async ({ page }) => {
    await installMockTauri(page);
    await page.goto('/onboarding');
    await page.getByRole('button', { name: /skip/i }).click();
    await expect(page).toHaveURL('/');
  });

  const adhanAudio = (page: Page) => page.locator('[data-testid="adhan-audio"]');

  /**
   * `canplaythrough` may beat React's `useEffect`, so the Tauri-event
   * listeners (`prayer-fired` / `prayer-time` / `adhan-stop-requested`) may
   * not be registered yet. The mock exposes its live listener count — wait
   * for all three listeners.
   */
  async function waitForEventListeners(page: Page): Promise<void> {
    await page.waitForFunction(
      () =>
        ((window as unknown as { __TAURI_EVENT_LISTENERS__?: number }).__TAURI_EVENT_LISTENERS__ ??
          0) >= 3,
      undefined,
      { timeout: 10_000, polling: 100 },
    );
  }

  async function triggerPrayer(page: Page, prayer: string): Promise<void> {
    await page.evaluate(async (p) => {
      const invoke = (
        window as unknown as {
          __TAURI_INTERNALS__?: { invoke: (cmd: string, args?: unknown) => Promise<unknown> };
        }
      ).__TAURI_INTERNALS__!.invoke;
      await invoke('trigger_test_prayer', { prayer: p });
    }, prayer);
  }

  async function waitForPlaying(page: Page): Promise<void> {
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[data-testid="adhan-audio"]') as HTMLAudioElement | null;
        return Boolean(el) && !el!.paused && el!.currentTime > 0;
      },
      undefined,
      { timeout: 15_000, polling: 250 },
    );
  }

  /** Pause+reset contract: element paused AND rewound to the start. */
  async function expectStopped(page: Page): Promise<void> {
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[data-testid="adhan-audio"]') as HTMLAudioElement | null;
        return Boolean(el) && el!.paused && el!.currentTime === 0;
      },
      undefined,
      { timeout: 10_000, polling: 100 },
    );
  }

  async function readyPlayer(page: Page): Promise<void> {
    await expect(adhanAudio(page)).toHaveAttribute('data-canplay', 'true', {
      timeout: 10_000,
    });
    await waitForEventListeners(page);
  }

  /**
   * Count real `play()` attempts on the adhan element from before the prayer
   * is triggered. A DOM `play` event can be skipped when autoplay is blocked,
   * but the safety property is that no attempt happens at all when a gate is
   * off — so count calls, not events. Must be called before the trigger.
   */
  async function installPlayCounter(page: Page): Promise<void> {
    await page.evaluate(() => {
      const w = window as unknown as { __ADHAN_PLAY_CALLS__?: number };
      w.__ADHAN_PLAY_CALLS__ = 0;
      const originalPlay = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (
        this: HTMLMediaElement,
        ...args: Parameters<HTMLMediaElement['play']>
      ) {
        if (this.getAttribute('data-testid') === 'adhan-audio') {
          w.__ADHAN_PLAY_CALLS__ = (w.__ADHAN_PLAY_CALLS__ ?? 0) + 1;
        }
        return originalPlay.apply(this, args);
      };
    });
  }

  /**
   * "Stays silent" is asserted only after async playback has settled. The
   * caller has already waited for the prompt, but a fresh `<audio>` starts
   * with `paused === true`, so polling that alone would pass on poll 0.
   * Flush one IPC round-trip plus two rAF barriers so any pending
   * `getAdhanEnabled()` / `readVolume()` / `audio.play()` promises resolve,
   * then assert no play was attempted and the element stayed paused/rewound.
   */
  async function expectAdhanSilent(page: Page): Promise<void> {
    await page.evaluate(async () => {
      const invoke = (
        window as unknown as {
          __TAURI_INTERNALS__?: { invoke: (cmd: string, args?: unknown) => Promise<unknown> };
        }
      ).__TAURI_INTERNALS__!.invoke;
      await invoke('get_setting', { key: 'adhan_enabled' });
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
    });

    const state = await adhanAudio(page).evaluate((el) => {
      const audio = el as HTMLAudioElement;
      const w = window as unknown as { __ADHAN_PLAY_CALLS__?: number };
      return {
        playCalls: w.__ADHAN_PLAY_CALLS__ ?? 0,
        paused: audio.paused,
        currentTime: audio.currentTime,
      };
    });
    expect(state.playCalls).toBe(0);
    expect(state.paused).toBe(true);
    expect(state.currentTime).toBe(0);
  }

  test('plays the bundled adhan and shows the prompt when a prayer fires', async ({ page }) => {
    // Bundled CC0 tone finished loading (canplaythrough fired).
    await expect(adhanAudio(page)).toHaveAttribute('data-canplay', 'true', {
      timeout: 10_000,
    });
    await waitForEventListeners(page);

    // Scheduler simulation → real Tauri events reach both listeners.
    await page.evaluate(async () => {
      const invoke = (
        window as unknown as {
          __TAURI_INTERNALS__?: { invoke: (cmd: string, args?: unknown) => Promise<unknown> };
        }
      ).__TAURI_INTERNALS__!.invoke;
      await invoke('trigger_test_prayer', { prayer: 'dhuhr' });
    });

    // prayer-fired → always-on prompt card with the prayer name.
    await expect(page.getByText('Dhuhr time')).toBeVisible({ timeout: 10_000 });

    // prayer-time + enabled toggles → adhan audio actually starts.
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[data-testid="adhan-audio"]') as HTMLAudioElement | null;
        return Boolean(el) && !el!.paused && el!.currentTime > 0;
      },
      undefined,
      { timeout: 15_000, polling: 250 },
    );
  });

  test('stays silent when notification/adhan toggles are disabled', async ({ page }) => {
    await expect(adhanAudio(page)).toHaveAttribute('data-canplay', 'true', {
      timeout: 10_000,
    });
    await waitForEventListeners(page);

    // Persisted '0' for both gates (defaults are enabled; FR-5.x).
    await page.evaluate(async () => {
      const invoke = (
        window as unknown as {
          __TAURI_INTERNALS__?: { invoke: (cmd: string, args?: unknown) => Promise<unknown> };
        }
      ).__TAURI_INTERNALS__!.invoke;
      await invoke('set_setting', { key: 'notification_enabled', value: '0' });
      await invoke('set_setting', { key: 'adhan_enabled', value: '0' });
    });

    // Instrument play() before the trigger so a silent regression is caught.
    await installPlayCounter(page);

    // The command emits `prayer-fired` and then reports that both gates are
    // off (FR-5.x); the rejection is part of the contract, not a test failure.
    await expect(
      page.evaluate(async () => {
        const invoke = (
          window as unknown as {
            __TAURI_INTERNALS__?: { invoke: (cmd: string, args?: unknown) => Promise<unknown> };
          }
        ).__TAURI_INTERNALS__!.invoke;
        await invoke('trigger_test_prayer', { prayer: 'asr' });
      }),
    ).rejects.toThrow(/both notification and adhan are disabled/);

    // Prompt is always-on regardless of toggles…
    await expect(page.getByText('Asr time')).toBeVisible({ timeout: 10_000 });

    // …but the adhan must NOT play.
    await expectAdhanSilent(page);
  });

  test('stays silent when only the adhan master is disabled', async ({ page }) => {
    await expect(adhanAudio(page)).toHaveAttribute('data-canplay', 'true', {
      timeout: 10_000,
    });
    await waitForEventListeners(page);

    // Notifications stay enabled so the trigger succeeds; only adhan is off.
    await page.evaluate(async () => {
      const invoke = (
        window as unknown as {
          __TAURI_INTERNALS__?: { invoke: (cmd: string, args?: unknown) => Promise<unknown> };
        }
      ).__TAURI_INTERNALS__!.invoke;
      await invoke('set_setting', { key: 'adhan_enabled', value: '0' });
    });

    // Instrument play() before the trigger so a silent regression is caught.
    await installPlayCounter(page);

    await page.evaluate(async () => {
      const invoke = (
        window as unknown as {
          __TAURI_INTERNALS__?: { invoke: (cmd: string, args?: unknown) => Promise<unknown> };
        }
      ).__TAURI_INTERNALS__!.invoke;
      await invoke('trigger_test_prayer', { prayer: 'maghrib' });
    });

    await expect(page.getByText('Maghrib time')).toBeVisible({ timeout: 10_000 });

    await expectAdhanSilent(page);
  });

  test('prompt Stop adhan pauses and rewinds without closing the prompt (FR-1/FR-5)', async ({
    page,
  }) => {
    await readyPlayer(page);

    await triggerPrayer(page, 'dhuhr');
    await expect(page.getByText('Dhuhr time')).toBeVisible({ timeout: 10_000 });
    await waitForPlaying(page);

    await page.getByRole('button', { name: /stop adhan/i }).click();

    await expectStopped(page);
    // Stop only ends playback: the prompt stays open (prayer not logged or
    // dismissed by stopping) and the Stop control disappears once stopped.
    await expect(page.getByText('Dhuhr time')).toBeVisible();
    await expect(page.getByRole('button', { name: /stop adhan/i })).toHaveCount(0);

    // FR-5: a later prayer still fires and plays after stopping.
    await triggerPrayer(page, 'asr');
    await expect(page.getByText('Asr time')).toBeVisible({ timeout: 10_000 });
    await waitForPlaying(page);
    await expect(page.getByRole('button', { name: /stop adhan/i })).toBeVisible();
  });

  test('prompt Dismiss also stops playback (FR-2)', async ({ page }) => {
    await readyPlayer(page);

    await triggerPrayer(page, 'dhuhr');
    await expect(page.getByText('Dhuhr time')).toBeVisible({ timeout: 10_000 });
    await waitForPlaying(page);

    await page.getByRole('button', { name: 'Dismiss' }).click();

    await expectStopped(page);
    await expect(page.getByText('Dhuhr time')).toHaveCount(0);
  });

  test('prompt Esc also stops playback (FR-2)', async ({ page }) => {
    await readyPlayer(page);

    await triggerPrayer(page, 'dhuhr');
    await expect(page.getByText('Dhuhr time')).toBeVisible({ timeout: 10_000 });
    await waitForPlaying(page);

    await page.keyboard.press('Escape');

    await expectStopped(page);
    await expect(page.getByText('Dhuhr time')).toHaveCount(0);
  });

  test('in-window indicator offers Stop when the prompt is not visible (FR-3)', async ({
    page,
  }) => {
    await readyPlayer(page);

    // First firing: prompt shows; Dismiss stops playback and marks the
    // prayer dismissed for this session.
    await triggerPrayer(page, 'dhuhr');
    await expect(page.getByText('Dhuhr time')).toBeVisible({ timeout: 10_000 });
    await waitForPlaying(page);
    await page.getByRole('button', { name: 'Dismiss' }).click();
    await expectStopped(page);

    // Second firing: adhan plays again but the prompt stays suppressed, so
    // the minimal indicator is the stop surface.
    await triggerPrayer(page, 'dhuhr');
    await waitForPlaying(page);
    const indicator = page.getByTestId('adhan-playing-indicator');
    await expect(indicator).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Dhuhr time')).toHaveCount(0);

    await indicator.getByRole('button', { name: /stop adhan/i }).click();

    await expectStopped(page);
    await expect(indicator).toHaveCount(0);
  });

  test('tray stop event stops playback and is a safe no-op when idle (FR-4)', async ({ page }) => {
    await readyPlayer(page);

    await triggerPrayer(page, 'dhuhr');
    await expect(page.getByText('Dhuhr time')).toBeVisible({ timeout: 10_000 });
    await waitForPlaying(page);

    // Simulate the Rust tray runtime emitting the stop event.
    await page.evaluate(() => {
      const emit = (
        window as unknown as {
          __RAFIQ_EMIT_TAURI_EVENT__?: (event: string, payload: unknown) => void;
        }
      ).__RAFIQ_EMIT_TAURI_EVENT__!;
      emit('adhan-stop-requested', null);
    });

    await expectStopped(page);
    // Tray stop ends playback only; the prompt is left untouched.
    await expect(page.getByText('Dhuhr time')).toBeVisible();

    // Idle re-emission must stay a harmless no-op.
    await page.evaluate(() => {
      const emit = (
        window as unknown as {
          __RAFIQ_EMIT_TAURI_EVENT__?: (event: string, payload: unknown) => void;
        }
      ).__RAFIQ_EMIT_TAURI_EVENT__!;
      emit('adhan-stop-requested', null);
    });
    await expectStopped(page);
    await expect(page.getByText('Dhuhr time')).toBeVisible();
  });
});
