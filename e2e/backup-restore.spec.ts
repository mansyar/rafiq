import { expect, test } from '@playwright/test';
import { installMockTauri } from './helpers/mock-tauri';
import { invokeTauri } from './helpers/tauri';

/**
 * Backup & restore critical paths (spec AC-1, AC-2, AC-3, AC-8; plan Phase 6).
 * Runs against the mocked Tauri backend, whose `export_backup` /
 * `inspect_backup` / `restore_backup` family persists the seven-table envelope
 * in localStorage — the same shape the Rust core writes.
 */
const EXPORT_PATH = '/tmp/mock/backup/rafiq-backup-20261204-1200.json';
const CORRUPT_PATH = '/tmp/mock/backup/corrupt.json';
const LOG_RANGE = { from: '2026-01-01', to: '2026-12-31' };

interface PrayerLogRow {
  log_date: string;
  prayer: string;
  status: string;
}

interface BackupPreview {
  exported_at: string;
  app_version: string;
  schema_version: number;
  counts: Record<string, number>;
}

function prayerLogKey(row: PrayerLogRow): string {
  return `${row.log_date}|${row.prayer}|${row.status}`;
}

async function readPrayerLog(page: Parameters<typeof invokeTauri>[0]) {
  return invokeTauri<PrayerLogRow[]>(page, 'get_prayer_log', LOG_RANGE);
}

test.describe('Backup & restore', () => {
  test.beforeEach(async ({ page }) => {
    await installMockTauri(page);
    // Complete onboarding so the guard lets us reach /settings
    await page.goto('/onboarding');
    await page.getByRole('button', { name: /skip/i }).click();
    await expect(page).toHaveURL('/');
    await page.goto('/settings');
  });

  test('export writes the live database and a later restore reproduces it', async ({ page }) => {
    const before = await readPrayerLog(page);
    expect(before.length).toBeGreaterThan(0);

    await page.getByRole('button', { name: 'Export backup' }).click();
    await expect(page.getByText('Backup saved.')).toBeVisible();

    // FR-1: the save dialog received the timestamped default filename.
    const dialogCalls = await page.evaluate(
      () =>
        (
          window as unknown as {
            __RAFIQ_DIALOG_CALLS__?: Array<{ command: string; args: unknown }>;
          }
        ).__RAFIQ_DIALOG_CALLS__ ?? [],
    );
    const saveCall = dialogCalls.find((call) => call.command === 'plugin:dialog|save');
    expect(saveCall).toBeTruthy();
    const saveArgs = saveCall?.args as { options?: { defaultPath?: string } } | undefined;
    expect(saveArgs?.options?.defaultPath ?? '').toMatch(/rafiq-backup-\d{8}-\d{4}\.json$/);

    // AC-1: the file exists at the chosen path and its counts match the live db.
    const preview = await invokeTauri<BackupPreview>(page, 'inspect_backup', {
      path: EXPORT_PATH,
    });
    expect(preview.counts.prayer_log).toBe(before.length);

    // The mocked snapshot list renders both fixtures.
    await expect(page.getByText('Before upgrading from v3 to v4')).toBeVisible();
    await expect(page.getByText('Before a restore')).toBeVisible();

    // Change the data after the export, then restore over it.
    await invokeTauri(page, 'log_prayer', { prayer: 'isha', date: '2026-07-04' });
    expect((await readPrayerLog(page)).length).toBe(before.length + 1);

    await page.getByRole('button', { name: 'Restore from backup' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Replace all data?')).toBeVisible();
    await expect(dialog.getByRole('row', { name: /Prayer log/ }).locator('td')).toHaveText(
      String(before.length),
    );

    await dialog.getByRole('button', { name: 'Restore and replace' }).click();
    // The restore reloads the webview; poll so both the reload and the
    // `backup:restored` handler can settle.
    await expect
      .poll(async () => (await readPrayerLog(page)).length, { timeout: 15_000 })
      .toBe(before.length);

    const after = await readPrayerLog(page);
    expect(after.map(prayerLogKey).sort()).toEqual(before.map(prayerLogKey).sort());
    await expect(page.locator('#page-settings')).toHaveText('Settings');
  });

  test('cancelling the summary changes nothing', async ({ page }) => {
    await page.getByRole('button', { name: 'Export backup' }).click();
    await expect(page.getByText('Backup saved.')).toBeVisible();

    await invokeTauri(page, 'log_prayer', { prayer: 'isha', date: '2026-07-04' });
    const changed = await readPrayerLog(page);

    await page.getByRole('button', { name: 'Restore from backup' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();

    // AC-8: nothing was replaced.
    expect(await readPrayerLog(page)).toEqual(changed);
  });

  test('a corrupt file surfaces its localized code and no raw code', async ({ page }) => {
    const before = await readPrayerLog(page);
    await page.evaluate((path) => {
      (window as unknown as { __RAFIQ_MOCK_OPEN_PATH__?: string }).__RAFIQ_MOCK_OPEN_PATH__ = path;
    }, CORRUPT_PATH);

    await page.getByRole('button', { name: 'Restore from backup' }).click();

    await expect(page.getByText(/This backup is damaged/)).toBeVisible();
    await expect(page.getByText('E_CHECKSUM')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // AC-3: a failed inspect never mutates the database.
    expect(await readPrayerLog(page)).toEqual(before);
  });
});
