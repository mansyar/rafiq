import { expect, type Page, test } from '@playwright/test';
import {
  type A11yViolation,
  expectNoBlockingViolations,
  expectNoViolationsOfAnyImpact,
  scanPage,
  waitForSettled,
} from '../helpers/a11y';
import { type AuditLocale, runLocaleMatrix, skipLabel } from '../helpers/locale';
import { installMockTauri } from '../helpers/mock-tauri';

/**
 * Axe gate for the Mihrab-redesign pages (Phase 3): Today (with its hero) and
 * the harmonized Calendar, Quran list, and Quran bookmarks pages, plus
 * dark-theme variants for Today and Calendar (P3.T3). The prayer
 * log is already covered by prayer-log.a11y.spec.ts. Scans are full-page so
 * the shared shell (sidebar + content measure) is audited with each page.
 */
async function auditStep(page: Page, step: string): Promise<A11yViolation[]> {
  const violations = await scanPage(page);
  await test.info().attach(`${step}-violations`, {
    body: JSON.stringify(violations, null, 2),
    contentType: 'application/json',
  });
  return violations.map((violation) => ({ ...violation, step }));
}

async function openApp(page: Page, locale: AuditLocale, opts?: { dark?: boolean }): Promise<void> {
  if (opts?.dark) {
    // Dark is class-based (src/index.css `@custom-variant dark`): add the
    // `dark` class to <html> before the first navigation so every load in
    // this test renders with the .dark tokens. At document-start
    // `documentElement` can still be null (the init script would throw
    // silently), so also apply on DOMContentLoaded before the app settles.
    await page.addInitScript(() => {
      const apply = () => document.documentElement?.classList.add('dark');
      apply();
      document.addEventListener('DOMContentLoaded', apply, { once: true });
    });
  }
  await installMockTauri(page);
  await page.goto('/onboarding');
  await expect(page.locator('html')).toHaveAttribute('lang', locale);
  await page.getByRole('button', { name: skipLabel(locale) }).click();
  await expect(page).toHaveURL('/');
  // Resolve a location so Today renders its hero (prayer times, countdown)
  // instead of the not-set guidance card.
  await page.evaluate(async () => {
    const w = window as unknown as {
      __TAURI__?: { core: { invoke: (command: string, args?: unknown) => Promise<unknown> } };
    };
    await w.__TAURI__!.core.invoke('set_location', {
      location: { city_id: 'jakarta-id-1', latitude: null, longitude: null },
    });
  });
}

test.describe('Harmonized pages accessibility', () => {
  test('today hero passes in en and id', async ({ browser }) => {
    await runLocaleMatrix(browser, async (page, locale) => {
      await openApp(page, locale);
      await page.goto('/');
      await waitForSettled(page, page.locator('#page-today'));
      // The hero is populated: a prayer <time> and the selected city render.
      await expect(page.locator('time').first()).toBeVisible();
      await expect(page.getByText(/Jakarta/i).first()).toBeVisible();
      const violations = await auditStep(page, `${locale}-today`);
      expectNoBlockingViolations(violations, `${locale}-today`);
      expectNoViolationsOfAnyImpact(violations, `${locale}-today`);
    });
  });

  test('calendar passes in en and id', async ({ browser }) => {
    await runLocaleMatrix(browser, async (page, locale) => {
      await openApp(page, locale);
      await page.goto('/calendar');
      await waitForSettled(page, page.locator('#page-calendar'));
      await expect(page.locator('[aria-current="date"]')).toBeVisible();
      const violations = await auditStep(page, `${locale}-calendar`);
      expectNoBlockingViolations(violations, `${locale}-calendar`);
      expectNoViolationsOfAnyImpact(violations, `${locale}-calendar`);
    });
  });

  test('today hero passes in dark theme in en and id', async ({ browser }) => {
    await runLocaleMatrix(browser, async (page, locale) => {
      await openApp(page, locale, { dark: true });
      await page.goto('/');
      await waitForSettled(page, page.locator('#page-today'));
      // The dark class from the init script is engaged (guards against a
      // silently-light scan), and the hero is populated as in the light test.
      await expect(page.locator('html')).toHaveClass(/dark/);
      await expect(page.locator('time').first()).toBeVisible();
      await expect(page.getByText(/Jakarta/i).first()).toBeVisible();
      const violations = await auditStep(page, `${locale}-today-dark`);
      expectNoBlockingViolations(violations, `${locale}-today-dark`);
      expectNoViolationsOfAnyImpact(violations, `${locale}-today-dark`);
    });
  });

  test('calendar passes in dark theme in en and id', async ({ browser }) => {
    await runLocaleMatrix(browser, async (page, locale) => {
      await openApp(page, locale, { dark: true });
      await page.goto('/calendar');
      await waitForSettled(page, page.locator('#page-calendar'));
      await expect(page.locator('html')).toHaveClass(/dark/);
      await expect(page.locator('[aria-current="date"]')).toBeVisible();
      const violations = await auditStep(page, `${locale}-calendar-dark`);
      expectNoBlockingViolations(violations, `${locale}-calendar-dark`);
      expectNoViolationsOfAnyImpact(violations, `${locale}-calendar-dark`);
    });
  });

  test('quran list passes in en and id', async ({ browser }) => {
    await runLocaleMatrix(browser, async (page, locale) => {
      await openApp(page, locale);
      await page.goto('/quran');
      await waitForSettled(page, page.locator('#page-quran'));
      await expect(
        page.locator('a[href^="/quran/"]:not([href="/quran/bookmarks"])').first(),
      ).toBeVisible();
      const listViolations = await auditStep(page, `${locale}-quran-list`);

      await page.locator('#quran-search').fill('Yusuf');
      const ayahRows = page.locator('a[href*="?ayah="]');
      await waitForSettled(page, ayahRows.first());
      const searchViolations = await auditStep(page, `${locale}-quran-search`);

      const violations = [...listViolations, ...searchViolations];
      expectNoBlockingViolations(violations, `${locale}-quran-list-and-search`);
      expectNoViolationsOfAnyImpact(violations, `${locale}-quran-list-and-search`);
    });
  });

  test('quran bookmarks passes in en and id', async ({ browser }) => {
    await runLocaleMatrix(browser, async (page, locale) => {
      await openApp(page, locale);
      await page.goto('/quran/bookmarks');
      await waitForSettled(page, page.locator('#page-quran-bookmarks'));
      const violations = await auditStep(page, `${locale}-quran-bookmarks`);
      expectNoBlockingViolations(violations, `${locale}-quran-bookmarks`);
      expectNoViolationsOfAnyImpact(violations, `${locale}-quran-bookmarks`);
    });
  });
});
