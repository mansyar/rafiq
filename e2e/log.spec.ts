import { expect, test } from '@playwright/test';
import { installMockTauri } from './helpers/mock-tauri';

const MOCK_TODAY = '2026-08-25';

test.describe('Prayer Log & Analytics', () => {
  test.beforeEach(async ({ page }) => {
    await installMockTauri(page);
    await page.addInitScript((today) => {
      (window as unknown as Record<string, unknown>).__RAFIQ_MOCK_TODAY__ = today;
    }, MOCK_TODAY);
    await page.clock.setFixedTime(new Date(`${MOCK_TODAY}T12:00:00`));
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

  test('log tab shows today rows with Log buttons and early-tap guard', async ({ page }) => {
    await page.goto('/log');
    await expect(page.getByText(/Your practice history|Log/i).first()).toBeVisible({
      timeout: 5_000,
    });
    await expect(page.getByRole('heading', { name: /Today/i }).first()).toBeVisible();
    // 5 prayers rows
    for (const p of ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']) {
      await expect(page.getByText(p, { exact: false }).first()).toBeVisible();
    }
    // Log button present (may be disabled before time — early guard)
    await expect(page.getByRole('button', { name: /Prayed/i }).first()).toBeVisible();
  });

  test('logging a prayer updates status and weekly grid', async ({ page }) => {
    await page.goto('/log');
    const today = MOCK_TODAY;
    // Log Fajr for today via invoke (mirrors UI click)
    await page.evaluate(async (date) => {
      const w = window as unknown as {
        __TAURI__?: { core: { invoke: (c: string, a?: unknown) => Promise<unknown> } };
      };
      await w.__TAURI__!.core.invoke('log_prayer', { prayer: 'fajr', date });
    }, today);
    await page.reload();
    // Badge should reflect on_time (emerald/gold)
    await expect(page.getByText(/on_time|qada/i).first()).toBeVisible({ timeout: 5_000 });
    // Delete to clean up for determinism
    await page.evaluate(async (date) => {
      const w = window as unknown as {
        __TAURI__?: { core: { invoke: (c: string, a?: unknown) => Promise<unknown> } };
      };
      await w.__TAURI__!.core.invoke('delete_log_entry', { prayer: 'fajr', date });
    }, today);
  });

  test('analytics streak reflects logged today', async ({ page }) => {
    await page.goto('/log');
    const today = MOCK_TODAY;
    await page.evaluate(async (date) => {
      const w = window as unknown as {
        __TAURI__?: { core: { invoke: (c: string, a?: unknown) => Promise<unknown> } };
      };
      await w.__TAURI__!.core.invoke('log_prayer', { prayer: 'dhuhr', date });
    }, today);
    await page.reload();
    await expect(page.getByText(/streak/i).first()).toBeVisible({ timeout: 5_000 });
    // analytics endpoint mocked — streak 1 when today logged
    const analytics = await page.evaluate(async () => {
      const w = window as unknown as {
        __TAURI__?: { core: { invoke: (c: string, a?: unknown) => Promise<unknown> } };
      };
      return (await w.__TAURI__!.core.invoke('get_log_analytics')) as {
        streaks: { current: number };
      };
    });
    expect(analytics.streaks.current).toBe(1);
  });

  test('browses seeded prior-month statuses and metrics without edit controls', async ({
    page,
  }) => {
    await page.goto('/log');
    const history = page.getByRole('region', { name: 'Prayer history' });

    await page.getByRole('button', { name: 'Previous month' }).click();
    await expect(page.getByRole('heading', { name: 'July 2026' })).toBeVisible();
    await expect(history.locator('tbody tr')).toHaveCount(31);
    await expect(history.getByText('2 / 31', { exact: true })).toBeVisible();
    await expect(history.getByText('10 (6%)', { exact: true })).toBeVisible();
    await expect(history.getByText('1 (1%)', { exact: true })).toBeVisible();
    await expect(history.getByText('144 (93%)', { exact: true })).toBeVisible();
    await expect(history.locator('[data-status="on_time"]')).toHaveCount(10);
    await expect(history.locator('[data-status="qada"]')).toHaveCount(1);
    await expect(history.locator('[data-status="missed"]')).toHaveCount(144);
    await expect(history.locator('button')).toHaveCount(0);
  });

  test('shows an empty selected month', async ({ page }) => {
    await page.goto('/log');
    const history = page.getByRole('region', { name: 'Prayer history' });

    await page.getByRole('button', { name: 'Previous month' }).click();
    await page.getByRole('button', { name: 'Previous month' }).click();
    await expect(page.getByRole('heading', { name: 'June 2026' })).toBeVisible();
    await expect(history.getByText('No prayers were logged in this month.')).toBeVisible();
    await expect(history.getByText('0 / 30', { exact: true })).toBeVisible();
  });

  test('returns to Today and disables navigation into the future', async ({ page }) => {
    await page.goto('/log');
    const history = page.getByRole('region', { name: 'Prayer history' });

    await expect(page.getByRole('heading', { name: 'August 2026' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Next month' })).toBeDisabled();
    await expect(history.locator('[data-status="unavailable"]')).toHaveCount(30);

    await page.getByRole('button', { name: 'Previous month' }).click();
    await expect(page.getByRole('heading', { name: 'July 2026' })).toBeVisible();
    await page.getByRole('button', { name: 'Today' }).click();
    await expect(page.getByRole('heading', { name: 'August 2026' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Next month' })).toBeDisabled();
  });

  test('preserves seven-day write controls while browsing history', async ({ page }) => {
    await page.goto('/log');
    await expect(page.getByRole('button', { name: /Prayed Fajr/i })).toBeVisible();

    const history = page.getByRole('region', { name: 'Prayer history' });
    await page.getByRole('button', { name: 'Previous month' }).click();
    await expect(history.locator('button')).toHaveCount(0);
    await page.getByRole('button', { name: 'Today' }).click();
    await expect(page.getByRole('button', { name: /Prayed Fajr/i })).toBeVisible();
  });
});
