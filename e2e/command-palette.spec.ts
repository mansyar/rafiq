import { expect, test } from '@playwright/test';

import { installMockTauri } from './helpers/mock-tauri';

/**
 * FR-4/AC-4 end-to-end: a palette prayer command records today's row and the
 * Log page shows it. This is the only packaged-UI mutation spec in the track -
 * the a11y suite stays read-only.
 */
test('the palette logs today’s prayer and the log page shows it', async ({ page }) => {
  await installMockTauri(page);
  await page.goto('/onboarding');
  await page.getByRole('button', { name: /skip/i }).click();
  await expect(page).toHaveURL(/\/$/);

  // The log needs a resolved location before it can accept an entry.
  await page.evaluate(async () => {
    const tauri = (
      window as unknown as {
        __TAURI__: {
          core: { invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown> };
        };
      }
    ).__TAURI__;
    await tauri.core.invoke('set_location', {
      location: { city_id: 'jakarta-id-1', latitude: null, longitude: null },
    });
  });

  const palette = page.getByRole('dialog', { name: 'Command palette' });
  // The global listener attaches in an effect after the first paint.
  await expect(async () => {
    await page.keyboard.press('Control+K');
    await expect(palette).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });

  const combobox = palette.getByRole('combobox');
  await combobox.fill('log fajr');
  const option = palette.getByRole('option', { name: 'Log Fajr' });
  await expect(option).toBeVisible();
  await page.keyboard.press('Enter');

  await expect(page.getByText(/Logged Fajr · On time/i)).toBeVisible();
  await expect(palette).toHaveCount(0);

  // The mock records every log as on_time; this proves the palette writes the row
  // and renders the status it gets back, not the Rust window rule itself.
  const rows = await page.evaluate(async () => {
    const tauri = (
      window as unknown as {
        __TAURI__: {
          core: { invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown> };
        };
      }
    ).__TAURI__;
    return tauri.core.invoke('get_prayer_log', {
      from: '2020-01-01',
      to: '2035-12-31',
    });
  });
  const todayEntry = (rows as Array<{ log_date: string; prayer: string; status: string }>).find(
    (row) => row.prayer === 'fajr' && !row.log_date.startsWith('2026-07'),
  );
  expect(todayEntry, 'the palette must have written a Fajr row').toBeTruthy();
  expect(['on_time', 'qada']).toContain(todayEntry?.status);

  await page.goto('/log');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(main.getByText('Fajr', { exact: true }).first()).toBeVisible();
  await expect(main.getByText('On time').first()).toBeVisible();
});
