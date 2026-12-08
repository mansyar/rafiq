import { expect, type Page, test } from '@playwright/test';
import { installMockTauri } from './helpers/mock-tauri';

/**
 * The harmonized pages (Mihrab redesign Phase 3) render inside the shared
 * Layout content measure with no per-page width column. At both viewport
 * widths below, neither the document nor the Layout <main> may overflow
 * horizontally.
 */
async function expectNoHorizontalOverflow(page: Page, step: string): Promise<void> {
  const overflow = await page.evaluate(() => {
    const main = document.querySelector('main');
    return {
      document: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      main: main ? main.scrollWidth - main.clientWidth : 0,
    };
  });
  expect(
    overflow.document,
    `${step}: document overflows horizontally by ${overflow.document}px`,
  ).toBeLessThanOrEqual(1);
  expect(
    overflow.main,
    `${step}: main overflows horizontally by ${overflow.main}px`,
  ).toBeLessThanOrEqual(1);
}

const VIEWPORT_WIDTHS = [900, 1600] as const;

test.describe('Harmonized pages have no horizontal overflow', () => {
  test.beforeEach(async ({ page }) => {
    await installMockTauri(page);
    await page.goto('/onboarding');
    await page.getByRole('button', { name: /skip/i }).click();
    await expect(page).toHaveURL('/');
    await page.evaluate(async () => {
      const w = window as unknown as {
        __TAURI__?: { core: { invoke: (c: string, a?: unknown) => Promise<unknown> } };
      };
      await w.__TAURI__!.core.invoke('set_location', {
        location: { city_id: 'jakarta-id-1', latitude: null, longitude: null },
      });
    });
  });

  test('log has no horizontal overflow at 900px and 1600px', async ({ page }) => {
    for (const width of VIEWPORT_WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/log');
      await expect(page.locator('#page-log-title')).toBeVisible();
      await expectNoHorizontalOverflow(page, `log at ${width}px`);
    }
  });

  test('calendar has no horizontal overflow at 900px and 1600px', async ({ page }) => {
    for (const width of VIEWPORT_WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/calendar');
      await expect(page.locator('#page-calendar')).toBeVisible();
      await expectNoHorizontalOverflow(page, `calendar at ${width}px`);
    }
  });

  test('quran list has no horizontal overflow at 900px and 1600px', async ({ page }) => {
    for (const width of VIEWPORT_WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/quran');
      await expect(page.locator('#page-quran')).toBeVisible();
      await expectNoHorizontalOverflow(page, `quran list at ${width}px`);
    }
  });

  test('quran bookmarks has no horizontal overflow at 900px and 1600px', async ({ page }) => {
    for (const width of VIEWPORT_WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/quran/bookmarks');
      await expect(page.locator('#page-quran-bookmarks')).toBeVisible();
      await expectNoHorizontalOverflow(page, `quran bookmarks at ${width}px`);
    }
  });
});
