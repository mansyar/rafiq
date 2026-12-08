import { expect, test } from '@playwright/test';
import { installMockTauri, seedContentPacks } from './helpers/mock-tauri';

/**
 * Content-pack critical paths (FR-10, FR-11, AC-8). The mock backend mirrors
 * the Rust `PackStatus` / `PackInspection` JSON shapes and drives validation
 * branches from the chosen path, so the UI paths (inspect → confirm → apply)
 * run without a real signature verifier.
 */
function sectionOf(page: Parameters<typeof installMockTauri>[0]) {
  return page.locator('section[aria-labelledby="content-packs-title"]');
}

async function choosePack(page: Parameters<typeof installMockTauri>[0], path: string) {
  await page.evaluate((value) => {
    const w = window as unknown as { __RAFIQ_MOCK_OPEN_PATH__?: string };
    w.__RAFIQ_MOCK_OPEN_PATH__ = value;
  }, path);
}

test.describe('Content packs', () => {
  test.beforeEach(async ({ page }) => {
    await installMockTauri(page);
    await page.goto('/onboarding');
    await page.getByRole('button', { name: /skip/i }).click();
    await expect(page).toHaveURL('/');
    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: 'Content packs' })).toBeVisible();
  });

  test('lists all three packs with localized names and no raw i18n keys', async ({ page }) => {
    const section = sectionOf(page);
    await expect(section.getByRole('heading', { name: 'Quran' })).toBeVisible();
    await expect(section.getByRole('heading', { name: 'Cities' })).toBeVisible();
    await expect(section.getByRole('heading', { name: 'Daily & Hijri events' })).toBeVisible();
    expect(await section.textContent()).not.toContain('names.daily_hijri');
  });

  test('import inspects the pack and installs it only after confirmation', async ({ page }) => {
    await choosePack(page, '/tmp/packs/quran-1.2.0.rafiqpack');
    await page.getByRole('button', { name: 'Import pack Quran' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Install this pack?' })).toBeVisible();
    await expect(dialog.getByText('version 1.2.0')).toBeVisible();
    await expect(dialog.getByText('Newer than the active version')).toBeVisible();

    const dialogCalls = await page.evaluate(
      () =>
        (
          window as unknown as {
            __RAFIQ_DIALOG_CALLS__?: Array<{ command: string; args: unknown }>;
          }
        ).__RAFIQ_DIALOG_CALLS__ ?? [],
    );
    const openCall = [...dialogCalls]
      .reverse()
      .find((call) => call.command === 'plugin:dialog|open');
    const options = (openCall?.args as { options?: { filters?: Array<{ extensions: string[] }> } })
      ?.options;
    expect(options?.filters?.[0]?.extensions).toEqual(['rafiqpack', 'zip']);

    await dialog.getByRole('button', { name: 'Install pack' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Pack installed.' })).toBeVisible();
    await expect(page.getByText('Active version 1.2.0 (installed)')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('inspects and installs a daily/Hijri pack chosen by its daily path', async ({ page }) => {
    await choosePack(page, '/tmp/packs/daily-hijri-1.1.0.rafiqpack');
    await page.getByRole('button', { name: 'Import pack Daily & Hijri events' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Install this pack?' })).toBeVisible();
    await expect(dialog.getByText('Daily & Hijri events', { exact: true })).toBeVisible();
    await expect(dialog.getByText('version 1.1.0')).toBeVisible();
    await expect(dialog.getByText('Newer than the active version')).toBeVisible();

    await dialog.getByRole('button', { name: 'Install pack' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Pack installed.' })).toBeVisible();
    const dailyPack = sectionOf(page)
      .locator(':scope > div.rounded-card')
      .filter({ has: page.getByRole('heading', { name: 'Daily & Hijri events', exact: true }) });
    await expect(dailyPack.getByText('Active version 1.1.0 (installed)')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('rejects a downgrade with a calm localized message', async ({ page }) => {
    await choosePack(page, '/tmp/packs/quran-0.9.0.rafiqpack');
    await page.getByRole('button', { name: 'Import pack Quran' }).click();

    await expect(
      sectionOf(page)
        .getByRole('status')
        .filter({ hasText: 'older than the one currently active' }),
    ).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await page.locator('body').textContent()).not.toContain('E_DOWNGRADE');
  });

  test('rejects an invalid archive without exposing the raw error', async ({ page }) => {
    await choosePack(page, '/tmp/packs/invalid.rafiqpack');
    await page.getByRole('button', { name: 'Import pack Cities' }).click();

    await expect(
      sectionOf(page).getByRole('status').filter({ hasText: 'not a valid Rafiq content pack' }),
    ).toBeVisible();
    expect(await page.locator('body').textContent()).not.toContain('E_ARCHIVE');
  });

  test('rolls back to the kept previous version after confirmation', async ({ page }) => {
    await seedContentPacks(page, {
      quran: {
        active_version: '1.1.0',
        active_source: 'installed',
        previous_version: '1.0.0',
      },
    });
    await page.reload();

    const opener = page.getByRole('button', { name: 'Roll back Quran' });
    await opener.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Roll back this pack?' })).toBeVisible();
    await expect(dialog.getByText('version 1.0.0')).toBeVisible();
    await dialog.getByRole('button', { name: 'Roll back', exact: true }).click();

    await expect(
      page.getByRole('status').filter({ hasText: 'Previous version restored.' }),
    ).toBeVisible();
    await expect(page.getByText('Active version 1.0.0 (installed)')).toBeVisible();
    await expect(opener).toBeFocused();
  });

  test('resets an installed pack to its bundled version', async ({ page }) => {
    await choosePack(page, '/tmp/packs/quran-1.2.0.rafiqpack');
    await page.getByRole('button', { name: 'Import pack Quran' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Install pack' }).click();
    await expect(page.getByText('Active version 1.2.0 (installed)')).toBeVisible();

    await page.getByRole('button', { name: 'Reset to bundled Quran' }).click();
    await expect(
      page.getByRole('dialog').getByRole('heading', { name: 'Reset to the bundled pack?' }),
    ).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Reset to bundled' }).click();

    await expect(
      page.getByRole('status').filter({ hasText: 'Bundled version restored.' }),
    ).toBeVisible();
    await expect(page.getByText('Active version 1.1.0 (bundled)')).toBeVisible();
    await expect(page.getByText('No previous version')).toHaveCount(3);
  });

  test('shows a recovery notice after a failed pack is ignored', async ({ page }) => {
    await seedContentPacks(page, {
      quran: {
        recovery_notice: {
          pack_id: 'quran',
          reason: 'validation',
          failed_source: 'installed',
          failed_version: '0.9.0',
          fallback_source: 'bundled',
          fallback_version: '1.1.0',
          detected_at: '2026-12-07T00:00:00Z',
        },
      },
    });
    await page.reload();

    await expect(page.getByText(/Rafiq skipped an invalid Quran pack/)).toBeVisible();
    await expect(page.getByText(/using 1\.1\.0 from bundled instead/)).toBeVisible();
  });
});
