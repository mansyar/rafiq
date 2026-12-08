import { expect, test } from '@playwright/test';
import { installMockTauri } from './helpers/mock-tauri';

test.describe('Today + Daily Reflection', () => {
  test.beforeEach(async ({ page }) => {
    await installMockTauri(page);
    // Complete onboarding so guard lets us reach Today
    await page.goto('/onboarding');
    await page.getByRole('button', { name: /skip/i }).click();
    await expect(page).toHaveURL('/');
  });

  test('shows notSet warning when no location, then prayer times after Jakarta set', async ({
    page,
  }) => {
    // Fresh mock has no location — Today should show guidance to Settings
    await page.goto('/');
    await expect(page.getByText(/set.*location|not.*set|choose.*city/i).first()).toBeVisible({
      timeout: 5_000,
    });

    // Set Jakarta via Tauri invoke (mirrors LocationStep search_cities→set_location)
    await page.evaluate(async () => {
      const w = window as unknown as {
        __TAURI__?: { core: { invoke: (c: string, a?: unknown) => Promise<unknown> } };
      };
      await w.__TAURI__!.core.invoke('set_location', {
        location: { city_id: 'jakarta-id-1', latitude: null, longitude: null },
      });
    });
    await page.reload();
    // Prayer cards should appear — 6 rows Fajr..Isha
    await expect(page.getByText(/Jakarta/i).first()).toBeVisible();
    for (const name of ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']) {
      await expect(page.getByText(name, { exact: false }).first()).toBeVisible();
    }
    await expect(page.getByText(/Asia\/Jakarta/i).first()).toBeVisible();
  });

  test('daily reflection card renders ayah link and navigates to reader', async ({ page }) => {
    await page.evaluate(async () => {
      const w = window as unknown as {
        __TAURI__?: { core: { invoke: (c: string, a?: unknown) => Promise<unknown> } };
      };
      await w.__TAURI__!.core.invoke('set_location', {
        location: { city_id: 'jakarta-id-1', latitude: null, longitude: null },
      });
    });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    // Daily card labelled "Daily Reflection"
    await expect(page.getByText(/daily reflection/i).first()).toBeVisible({ timeout: 10_000 });
    // WCAG 2.5.3: the ayah link is named by its visible content (surah,
    // reference and ayah text), so scope the lookup to the Ayah section.
    const ayahLink = page
      .getByRole('region', { name: /ayah of the day/i })
      .getByRole('link')
      .first();
    await expect(ayahLink).toBeVisible({ timeout: 5_000 });
    await expect(ayahLink).toHaveAttribute('href', /\/quran\/\d+/);
    await ayahLink.click();
    await expect(page).toHaveURL(/\/quran\/\d+/);
  });

  test('prayer prompt fires via trigger_test_prayer', async ({ page }) => {
    await page.evaluate(async () => {
      const w = window as unknown as {
        __TAURI__?: { core: { invoke: (c: string, a?: unknown) => Promise<unknown> } };
      };
      await w.__TAURI__!.core.invoke('set_location', {
        location: { city_id: 'jakarta-id-1', latitude: null, longitude: null },
      });
    });
    await page.goto('/');
    await page.evaluate(async () => {
      const w = window as unknown as {
        __TAURI__?: { core: { invoke: (c: string, a?: unknown) => Promise<unknown> } };
      };
      await w.__TAURI__!.core.invoke('trigger_test_prayer', { prayer: 'fajr' });
    });
    // Mock creates #mock-prayer-prompt fallback; PrayerPrompt may also render
    await expect(page.locator('#mock-prayer-prompt, [role="dialog"]').first()).toBeVisible({
      timeout: 5_000,
    });
    await expect(page.getByText(/fajr/i).first()).toBeVisible();
  });

  test('today shell and hero have no horizontal overflow at 900px and 1600px', async ({ page }) => {
    await page.evaluate(async () => {
      const w = window as unknown as {
        __TAURI__?: { core: { invoke: (c: string, a?: unknown) => Promise<unknown> } };
      };
      await w.__TAURI__!.core.invoke('set_location', {
        location: { city_id: 'jakarta-id-1', latitude: null, longitude: null },
      });
    });
    await page.goto('/');
    await expect(page.locator('#page-today')).toBeVisible();
    await expect(page.getByText(/Jakarta/i).first()).toBeVisible();

    for (const width of [900, 1600] as const) {
      await page.setViewportSize({ width, height: 800 });
      await expect(page.locator('#page-today')).toBeVisible();
      const overflow = await page.evaluate(() => {
        const main = document.querySelector('main');
        return {
          document: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          main: main ? main.scrollWidth - main.clientWidth : 0,
        };
      });
      expect(
        overflow.document,
        `today at ${width}px: document overflows horizontally by ${overflow.document}px`,
      ).toBeLessThanOrEqual(1);
      expect(
        overflow.main,
        `today at ${width}px: main overflows horizontally by ${overflow.main}px`,
      ).toBeLessThanOrEqual(1);
    }
  });
});

// Regression: the selected city zone — not the device zone — drives both the
// prayer clock and the calendar date. The browser context is Los Angeles while
// Jakarta is selected, and the instant/date boundary differs between them.
test.describe('Today follows the selected city zone over the device zone', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test.beforeEach(async ({ page }) => {
    // 10:30 in Los Angeles on 20 August; 00:30 on 21 August in Jakarta.
    await page.clock.setFixedTime(new Date('2026-08-20T17:30:00Z'));
    await installMockTauri(page);
    await page.goto('/onboarding');
    await page.getByRole('button', { name: /skip/i }).click();
    await expect(page).toHaveURL('/');
  });

  test('renders Jakarta prayer times and date while the device is in Los Angeles', async ({
    page,
  }) => {
    await page.evaluate(async () => {
      const w = window as unknown as {
        __TAURI__?: { core: { invoke: (c: string, a?: unknown) => Promise<unknown> } };
      };
      await w.__TAURI__!.core.invoke('set_location', {
        location: { city_id: 'jakarta-id-1', latitude: null, longitude: null },
      });
    });
    await page.goto('/');

    // The active timezone is the city's, shown in the meta row and footnote.
    await expect(page.getByText(/Asia\/Jakarta/).first()).toBeVisible();

    // The location-local calendar date (21 August), not the device date.
    await expect(page.getByText('2026-08-21').first()).toBeVisible();

    // Fajr is the mocked 2026-08-21T04:50:00Z instant rendered in Jakarta.
    const fajrTime = page.locator('li').filter({ hasText: /Fajr/i }).first().locator('time');
    await expect(fajrTime).toHaveAttribute('datetime', '2026-08-21T04:50:00Z');
    await expect(fajrTime).toHaveText('11:50');

    // The device-zone rendering is never the displayed Fajr time.
    await expect(fajrTime).not.toHaveText('04:50');
  });
});
