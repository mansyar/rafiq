import { expect, type Page, test } from '@playwright/test';
import {
  type A11yViolation,
  expectNoBlockingViolations,
  scanPage,
  waitForSettled,
} from '../helpers/a11y';
import { installMockTauri } from '../helpers/mock-tauri';

/**
 * Onboarding axe gate — default `en` locale only (the `id` matrix is Phase 3).
 * Drives the same mocked Tauri flow as e2e/onboarding.spec.ts and scans each
 * step. Full findings (including non-blocking ones) are attached as the
 * Phase 2 before/after baseline. All steps are scanned before the single gate
 * assertion, so a failure reports every step instead of stopping at the first.
 */
async function auditStep(page: Page, step: string): Promise<A11yViolation[]> {
  const violations = await scanPage(page);
  await test.info().attach(`${step}-violations`, {
    body: JSON.stringify(violations, null, 2),
    contentType: 'application/json',
  });
  return violations.map((violation) => ({ ...violation, step }));
}

test.describe('Onboarding accessibility (en)', () => {
  test.beforeEach(async ({ page }) => {
    await installMockTauri(page);
  });

  test('welcome, language, location and method steps have no blocking WCAG 2.2 A/AA violations', async ({
    page,
  }) => {
    await page.goto('/onboarding');
    await waitForSettled(page, page.getByRole('heading', { level: 1 }).first());
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    const allViolations = await auditStep(page, 'welcome');

    const next = page.getByRole('button', { name: /^next$/i });
    const steps = [
      { name: 'language', heading: /language/i },
      { name: 'location', heading: /location/i },
      { name: 'method', heading: /method/i },
    ];
    for (const step of steps) {
      await next.click();
      await waitForSettled(page, page.getByRole('heading', { name: step.heading }));
      if (step.name === 'method') {
        // The method query initially renders disabled buttons; scanning that
        // loading state produced transient contrast noise. Wait for the real,
        // interactive state with a bounded Playwright assertion.
        const methodButtons = page.locator('button[aria-pressed]');
        await expect(methodButtons.first()).toBeVisible();
        await expect(page.locator('button[aria-pressed]:disabled')).toHaveCount(0);
      }
      allViolations.push(...(await auditStep(page, step.name)));
    }

    expectNoBlockingViolations(allViolations);
  });
});
