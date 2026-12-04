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
 * Prayer-log axe gate in both supported locales (spec FR-3). Uses the same
 * mocked Tauri flow as e2e/log.spec.ts and scans both the populated and empty
 * states. Full findings (including non-blocking ones) are attached per state
 * as the Phase 2 before/after baseline.
 */
async function auditStep(page: Page, step: string): Promise<A11yViolation[]> {
  const violations = await scanPage(page);
  await test.info().attach(`${step}-violations`, {
    body: JSON.stringify(violations, null, 2),
    contentType: 'application/json',
  });
  return violations.map((violation) => ({ ...violation, step }));
}

/** Copy comes from the existing locale files; no new translation keys. */
function copy(locale: AuditLocale) {
  return locale === 'en'
    ? {
        today: /^today$/i,
        removeFajr: /remove fajr/i,
        empty: /no prayers logged yet/i,
      }
    : {
        today: /^hari ini$/i,
        removeFajr: /hapus subuh/i,
        empty: /belum ada catatan salat/i,
      };
}

/**
 * Opens the log with a deterministic clock and a resolved location. The mock
 * seeds July 2026 entries, so a July "today" yields the populated state and an
 * August "today" yields the empty one.
 */
async function openLog(page: Page, today: string, locale: AuditLocale): Promise<void> {
  await installMockTauri(page);
  await page.addInitScript((mockToday) => {
    (window as unknown as Record<string, unknown>).__RAFIQ_MOCK_TODAY__ = mockToday;
  }, today);
  await page.clock.setFixedTime(new Date(`${today}T12:00:00Z`));

  await page.goto('/onboarding');
  await expect(page.locator('html')).toHaveAttribute('lang', locale);
  await page.getByRole('button', { name: skipLabel(locale) }).click();
  await expect(page).toHaveURL('/');
  await page.evaluate(async () => {
    const w = window as unknown as {
      __TAURI__?: { core: { invoke: (command: string, args?: unknown) => Promise<unknown> } };
    };
    await w.__TAURI__!.core.invoke('set_location', {
      location: { city_id: 'jakarta-id-1', latitude: null, longitude: null },
    });
  });

  await page.goto('/log');
  await waitForSettled(page, page.getByRole('heading', { name: copy(locale).today, level: 2 }));
  // Every log query renders a `role=status` placeholder while loading. None
  // remain once the page is interactive, so no loading frame is ever scanned.
  await expect(page.locator('[role="status"]')).toHaveCount(0);
}

test.describe('Prayer log accessibility', () => {
  test('populated log passes in en and id', async ({ browser }) => {
    await runLocaleMatrix(browser, async (page, locale) => {
      await openLog(page, '2026-07-03', locale);
      // Confirm the state under test before scanning: the seeded Fajr entry is
      // present, so the status toggle and weekly cells have real data.
      await expect(page.getByRole('button', { name: copy(locale).removeFajr })).toBeVisible();
      const violations = await auditStep(page, `${locale}-log-with-entries`);
      expectNoBlockingViolations(violations, `${locale}-log-with-entries`);
      expectNoViolationsOfAnyImpact(violations, `${locale}-log-with-entries`);
    });
  });

  test('empty log passes in en and id', async ({ browser }) => {
    await runLocaleMatrix(browser, async (page, locale) => {
      await openLog(page, '2026-08-25', locale);
      await expect(page.getByText(copy(locale).empty)).toBeVisible();
      const violations = await auditStep(page, `${locale}-log-empty`);
      expectNoBlockingViolations(violations, `${locale}-log-empty`);
      expectNoViolationsOfAnyImpact(violations, `${locale}-log-empty`);
    });
  });
});
