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

  test('sidebar stays stationary at 900x600 while main scrolls', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 600 });
    // Log is a long page (history table) at this height, so the main
    // scroll region overflows while the sidebar must not move.
    await page.goto('/log');
    await expect(page.locator('#page-log-title')).toBeVisible();

    const sidebar = page.locator('aside');
    const versionFooter = page.getByTestId('app-version');
    await expect(sidebar).toBeVisible();
    await expect(versionFooter).toBeVisible();

    const sidebarBefore = await sidebar.boundingBox();
    const footerBefore = await versionFooter.boundingBox();
    expect(sidebarBefore).not.toBeNull();
    expect(footerBefore).not.toBeNull();

    const scrollRegion = page.locator('[data-scroll-region]');
    const { scrollTopBefore, scrollable } = await scrollRegion.evaluate((el) => ({
      scrollTopBefore: el.scrollTop,
      scrollable: el.scrollHeight - el.clientHeight,
    }));
    expect(scrollable, 'main scroll region should overflow at 900x600').toBeGreaterThan(200);

    await scrollRegion.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect
      .poll(async () => scrollRegion.evaluate((el) => el.scrollTop))
      .toBeGreaterThan(scrollTopBefore + 200);

    const sidebarAfter = await sidebar.boundingBox();
    const footerAfter = await versionFooter.boundingBox();
    expect(sidebarAfter).toEqual(sidebarBefore);
    expect(footerAfter).toEqual(footerBefore);
    await expect(sidebar).toBeVisible();
    await expect(versionFooter).toBeVisible();
  });
});
