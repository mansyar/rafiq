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
 * Arabic-semantics gate, run in both supported locales (spec FR-3/FR-6). Each
 * page that renders Arabic is loaded, settled on its Arabic content, scanned
 * with axe, and checked for the `lang="ar"` + `dir="rtl"` contract in the
 * rendered DOM. The unit guard in `src/test/arabic-semantics.test.tsx` checks
 * the same contract for every component, including error/prop variants.
 */
async function auditStep(page: Page, step: string): Promise<A11yViolation[]> {
  const violations = await scanPage(page);
  await test.info().attach(`${step}-violations`, {
    body: JSON.stringify(violations, null, 2),
    contentType: 'application/json',
  });
  return violations.map((violation) => ({ ...violation, step }));
}

async function expectArabicSemantics(
  page: Page,
  step: string,
  path: string,
  locale: AuditLocale,
): Promise<void> {
  await page.goto(path);
  const arabic = page.locator('[lang="ar"]');
  await waitForSettled(page, arabic.first());
  await expect(page.locator('html')).toHaveAttribute('lang', locale);

  const invalid = await arabic.evaluateAll((nodes) =>
    nodes
      .filter(
        (node) =>
          node.getAttribute('dir') !== 'rtl' || !/\p{Script=Arabic}/u.test(node.textContent ?? ''),
      )
      .map((node) => node.outerHTML.slice(0, 160)),
  );
  expect(invalid, `${step}: every Arabic run needs dir="rtl" and Arabic text`).toEqual([]);
}

test.describe('Arabic semantics accessibility', () => {
  // Ten page loads plus per-page settle and scan; the suite default of 30s is
  // routinely exceeded on CI runners.
  test.describe.configure({ timeout: 180_000 });

  test('Arabic-bearing pages pass in en and id', async ({ browser }) => {
    await runLocaleMatrix(browser, async (page, locale) => {
      await installMockTauri(page);
      await page.goto('/onboarding');
      await page.getByRole('button', { name: skipLabel(locale) }).click();
      await expect(page).toHaveURL('/');
      await expect(page.locator('html')).toHaveAttribute('lang', locale);

      for (const surface of [
        { name: 'reflection', path: '/' },
        { name: 'quran-list', path: '/quran' },
        { name: 'calendar', path: '/calendar' },
      ]) {
        const step = `${locale}-${surface.name}`;
        await expectArabicSemantics(page, step, surface.path, locale);
        const violations = await auditStep(page, step);
        expectNoBlockingViolations(violations, step);
        expectNoViolationsOfAnyImpact(violations, step);
      }

      // Bookmarks start empty in the mock, so seed one to exercise the Arabic
      // surah-name path on that page as well.
      await page.evaluate(async () => {
        const w = window as unknown as {
          __TAURI__?: { core: { invoke: (command: string, args?: unknown) => Promise<unknown> } };
        };
        await w.__TAURI__!.core.invoke('add_quran_bookmark', {
          surahId: 1,
          ayahNumber: 1,
        });
      });
      const step = `${locale}-quran-bookmarks`;
      await expectArabicSemantics(page, step, '/quran/bookmarks', locale);
      const bookmarkViolations = await auditStep(page, step);
      expectNoBlockingViolations(bookmarkViolations, step);
      expectNoViolationsOfAnyImpact(bookmarkViolations, step);
    });
  });
});
