import { expect, type Page, test } from '@playwright/test';
import {
  type A11yViolation,
  expectNoViolationsOfAnyImpact,
  resetFocus,
  scanPage,
  waitForSettled,
} from '../helpers/a11y';
import { type AuditLocale, runLocaleMatrix, skipLabel } from '../helpers/locale';
import { installMockTauri } from '../helpers/mock-tauri';

test.describe.configure({ timeout: 180_000 });

/**
 * Reaches the authenticated home through onboarding Skip. `enterApp` is local
 * to keyboard.spec.ts (it is not exported), so its minimal steps are repeated
 * here rather than duplicated into a new shared helper.
 */
async function enterApp(page: Page, locale: AuditLocale): Promise<void> {
  await installMockTauri(page);
  await page.goto('/onboarding');
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByRole('button', { name: skipLabel(locale) }).click();
  await expect(page).toHaveURL(/\/$/);
}

/** Copy comes from the existing locale files; no new translation keys. */
function copy(locale: AuditLocale) {
  return locale === 'en'
    ? {
        palette: /^command palette$/i,
        empty: /^no matching commands$/i,
        sheet: /^keyboard shortcuts$/i,
      }
    : {
        palette: /^palette perintah$/i,
        empty: /^tidak ada perintah yang cocok$/i,
        sheet: /^pintasan keyboard$/i,
      };
}

/** Attach every finding, including non-blocking ones, for each scanned state. */
async function auditStep(page: Page, step: string): Promise<A11yViolation[]> {
  const violations = await scanPage(page);
  await test.info().attach(`${step}-violations`, {
    body: JSON.stringify(violations, null, 2),
    contentType: 'application/json',
  });
  return violations.map((violation) => ({ ...violation, step }));
}

test('P4.T1.1 command palette and shortcut sheet axe gate in en and id', async ({ browser }) => {
  await runLocaleMatrix(browser, async (page, locale) => {
    const labels = copy(locale);
    await enterApp(page, locale);

    // Closed page baseline.
    await waitForSettled(page, page.locator('#page-today'));
    let violations = await auditStep(page, `${locale}-closed`);
    expectNoViolationsOfAnyImpact(violations, `${locale}/closed`);

    // Open palette with its default command list.
    await resetFocus(page);
    await page.keyboard.press('Control+K');
    const palette = page.getByRole('dialog', { name: labels.palette });
    await expect(palette).toBeVisible();
    const combobox = palette.getByRole('combobox');
    await expect(combobox).toHaveAttribute('aria-expanded', 'true');
    await waitForSettled(page, palette.getByRole('listbox'));
    violations = await auditStep(page, `${locale}-palette-default`);
    expectNoViolationsOfAnyImpact(violations, `${locale}/palette-default`);

    // Filtered results.
    await combobox.fill('quran');
    await waitForSettled(page, palette.getByRole('listbox'));
    violations = await auditStep(page, `${locale}-palette-filtered`);
    expectNoViolationsOfAnyImpact(violations, `${locale}/palette-filtered`);

    // Empty results.
    // Empty results: "vvvv" matches no command label, keyword or surah name.
    await combobox.fill('vvvv');
    await expect(palette.getByText(labels.empty)).toBeVisible();
    await waitForSettled(page, palette.getByRole('listbox'));
    violations = await auditStep(page, `${locale}-palette-empty`);
    expectNoViolationsOfAnyImpact(violations, `${locale}/palette-empty`);

    // Shortcut sheet opened with "?" from a neutral focus point; a text field
    // would deliberately swallow the key.
    await page.keyboard.press('Escape');
    await expect(palette).toHaveCount(0);
    await waitForSettled(page, page.locator('#page-today'));
    await resetFocus(page);
    await page.keyboard.press('?');
    const sheet = page.getByRole('dialog', { name: labels.sheet });
    await expect(sheet).toBeVisible();
    await waitForSettled(page, sheet.getByRole('heading', { name: labels.sheet }));
    violations = await auditStep(page, `${locale}-sheet`);
    expectNoViolationsOfAnyImpact(violations, `${locale}/sheet`);
  });
});
