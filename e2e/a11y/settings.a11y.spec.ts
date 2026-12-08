import { expect, type Page, test } from '@playwright/test';
import {
  type A11yViolation,
  expectNoBlockingViolations,
  expectNoViolationsOfAnyImpact,
  scanPage,
  waitForSettled,
} from '../helpers/a11y';
import { runLocaleMatrix, skipLabel } from '../helpers/locale';
import { installMockTauri, seedContentPacks } from '../helpers/mock-tauri';

/** Settings content-pack states must be axe-clean in every supported locale. */
const CONTENT_PACKS_SCOPE = 'section[aria-labelledby="content-packs-title"]';

async function auditStep(page: Page, step: string): Promise<A11yViolation[]> {
  const violations = await scanPage(page, CONTENT_PACKS_SCOPE);
  await test.info().attach(`${step}-violations`, {
    body: JSON.stringify(violations, null, 2),
    contentType: 'application/json',
  });
  return violations.map((violation) => ({ ...violation, step }));
}

async function choosePack(page: Page, path: string) {
  await page.evaluate((value) => {
    const w = window as unknown as { __RAFIQ_MOCK_OPEN_PATH__?: string };
    w.__RAFIQ_MOCK_OPEN_PATH__ = value;
  }, path);
}

test.describe('Settings accessibility', () => {
  test('content-pack states pass in en and id', async ({ browser }) => {
    await runLocaleMatrix(browser, async (page, locale) => {
      await installMockTauri(page);
      await page.goto('/onboarding');
      await page.getByRole('button', { name: skipLabel(locale) }).click();
      await expect(page).toHaveURL('/');
      await page.goto('/settings');

      const section = page.locator(CONTENT_PACKS_SCOPE);
      await waitForSettled(page, section.locator('h3').first());
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      const settled = await auditStep(page, `${locale}-content-packs-settled`);

      // The third listed pack must show its localized label, never the raw key.
      const dailyLabel = locale === 'en' ? 'Daily & Hijri events' : 'Peristiwa harian & Hijri';
      await expect(section.getByRole('heading', { name: dailyLabel })).toBeVisible();
      expect(await section.textContent()).not.toContain('names.daily_hijri');

      // Inspect-before-install confirmation.
      await choosePack(page, '/tmp/packs/quran-1.2.0.rafiqpack');
      await section
        .getByRole('button', { name: /Import pack Quran|Impor paket Al-Qur'an/ })
        .click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      const installDialog = await auditStep(page, `${locale}-content-packs-install-dialog`);
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);

      // Calm localized failure feedback.
      await choosePack(page, '/tmp/packs/invalid.rafiqpack');
      await section
        .getByRole('button', { name: /Import pack Quran|Impor paket Al-Qur'an/ })
        .click();
      const failure = section.getByText(
        /not a valid Rafiq content pack|bukan paket konten Rafiq yang valid/i,
      );
      await expect(failure).toBeVisible();
      await waitForSettled(page, failure);
      const error = await auditStep(page, `${locale}-content-packs-error`);

      // Recovery notice banner.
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
        daily_hijri: {
          recovery_notice: {
            pack_id: 'daily_hijri',
            reason: 'validation',
            failed_source: 'installed',
            failed_version: '0.9.0',
            fallback_source: 'bundled',
            fallback_version: '1.0.0',
            detected_at: '2026-12-07T00:00:00Z',
          },
        },
      });
      await page.reload();
      await waitForSettled(page, section.locator('h3').first());
      const recovery = await auditStep(page, `${locale}-content-packs-recovery`);

      // Recovery copy goes through packName too: the daily label must be localized.
      await expect(section.getByRole('status').filter({ hasText: dailyLabel })).toBeVisible();
      expect(await section.textContent()).not.toContain('names.daily_hijri');

      const all = [...settled, ...installDialog, ...error, ...recovery];
      expectNoBlockingViolations(all, `${locale} content packs`);
      expectNoViolationsOfAnyImpact(all, `${locale} content packs`);
    });
  });
});
