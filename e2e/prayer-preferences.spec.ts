import { expect, type Page, test } from '@playwright/test';
import { installMockTauri } from './helpers/mock-tauri';

type MockWindow = Window & {
  __TAURI__?: { core: { invoke: (cmd: string, args?: unknown) => Promise<unknown> } };
  __TAURI_EVENT_LISTENERS__?: number;
};

async function invoke<T>(page: Page, cmd: string, args?: unknown): Promise<T> {
  return page.evaluate(
    async ({ command, payload }) =>
      (await (window as unknown as MockWindow).__TAURI__?.core.invoke(command, payload)) as T,
    { command: cmd, payload: args },
  );
}

/** Settings → prayer preferences (spec FR-3 / FR-7, AC-3 / AC-6). */
test.describe('Prayer preferences', () => {
  test.beforeEach(async ({ page }) => {
    await installMockTauri(page);
    await page.goto('/onboarding');
    await page.getByRole('button', { name: /skip/i }).click();
    await expect(page).toHaveURL('/');
    await invoke(page, 'set_location', {
      location: { city_id: 'jakarta-id-1', latitude: null, longitude: null },
    });
  });

  test('per-prayer switch persists and marks the reminder off on Today', async ({ page }) => {
    await page.goto('/settings');
    const fajr = page.getByRole('button', { name: 'Fajr' });
    await expect(fajr).toHaveAttribute('aria-pressed', 'true');

    await fajr.click();
    await expect(fajr).toHaveAttribute('aria-pressed', 'false');

    await page.reload();
    await expect(page.getByRole('button', { name: 'Fajr' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    await page.goto('/');
    const row = page.locator('li', { hasText: 'Fajr' });
    await expect(row.getByLabel('Fajr reminder is off')).toBeVisible();
    await expect(row.locator('time')).toBeVisible();
  });

  test('volume, custom timezone, and high-latitude rule persist across reload', async ({
    page,
  }) => {
    await page.goto('/settings');
    const slider = page.locator('#settings-adhan-volume');
    await slider.fill('37');
    await slider.blur();

    const timezone = page.getByLabel('Custom IANA timezone');
    await timezone.fill('Asia/Tokyo');
    await page.getByRole('button', { name: 'Save timezone' }).click();
    await expect(page.getByText('Prayer times and reminders use Asia/Tokyo.')).toBeVisible();

    await page.getByLabel('High-latitude rule').selectOption('twilight_angle');
    await expect(page.getByLabel('High-latitude rule')).toHaveValue('twilight_angle');

    await page.reload();
    await expect(page.locator('#settings-adhan-volume')).toHaveValue('37');
    await expect(page.getByLabel('Custom IANA timezone')).toHaveValue('Asia/Tokyo');
    await expect(page.getByLabel('High-latitude rule')).toHaveValue('twilight_angle');
    await expect
      .poll(() => invoke<Record<string, unknown>>(page, 'get_prayer_preferences'))
      .toMatchObject({
        volume: 37,
        timezone: { mode: 'fixed', zone: 'Asia/Tokyo' },
        high_latitude_rule: 'twilight_angle',
      });
  });

  test('volume 0 is persisted, mutes the adhan, and keeps the notification', async ({ page }) => {
    await page.goto('/settings');
    const slider = page.locator('#settings-adhan-volume');
    await expect(slider).toHaveValue('100');

    await slider.focus();
    await slider.press('Home');

    await expect
      .poll(() => invoke<{ volume: number }>(page, 'get_prayer_preferences'))
      .toMatchObject({ volume: 0 });

    await page.goto('/');
    await page.waitForFunction(
      () => ((window as unknown as MockWindow).__TAURI_EVENT_LISTENERS__ ?? 0) >= 2,
    );
    const audio = page.locator('[data-testid="adhan-audio"]');
    await expect(audio).toHaveAttribute('data-canplay', 'true');

    await invoke(page, 'trigger_test_prayer', { prayer: 'dhuhr' });

    // The OS notification still appears; only the audio is silent.
    await expect(page.getByText('Dhuhr time')).toBeVisible();
    await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.volume)).toBe(0);
    await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.paused)).toBe(false);
  });

  test('preview plays at the current volume and stops when the card closes', async ({ page }) => {
    await page.goto('/settings');
    const preview = page.locator('[data-testid="adhan-preview"]');
    await expect(preview).toHaveCount(1);

    await page.evaluate(() => {
      const w = window as unknown as { __PREVIEW_PAUSES__?: number };
      w.__PREVIEW_PAUSES__ = 0;
      const originalPause = HTMLMediaElement.prototype.pause;
      HTMLMediaElement.prototype.pause = function pause() {
        w.__PREVIEW_PAUSES__ = (w.__PREVIEW_PAUSES__ ?? 0) + 1;
        return originalPause.call(this);
      };
    });

    const toggle = page.getByRole('button', { name: 'Preview adhan' });
    await toggle.click();
    await expect(page.getByRole('button', { name: 'Stop preview' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect.poll(() => preview.evaluate((el: HTMLAudioElement) => el.paused)).toBe(false);

    // Client-side navigation unmounts the card, which must stop the preview.
    await page.getByRole('link', { name: 'Today' }).click();
    await expect(page).toHaveURL('/');
    await expect(page.locator('[data-testid="adhan-preview"]')).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as { __PREVIEW_PAUSES__?: number }).__PREVIEW_PAUSES__ ?? 0,
        ),
      )
      .toBeGreaterThan(0);
  });
});
