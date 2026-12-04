import { expect, type Page, test } from '@playwright/test';
import {
  type A11yViolation,
  expectNoBlockingViolations,
  expectNoViolationsOfAnyImpact,
  scanPage,
  waitForSettled,
} from '../helpers/a11y';
import { runLocaleMatrix, skipLabel } from '../helpers/locale';
import { installMockTauri } from '../helpers/mock-tauri';

/**
 * Quran-reader axe gate, run in both supported locales (spec FR-3). Scans the
 * held loading state and the settled surah state. Both waits are on real page
 * content (the loading status and the Arabic ayah paragraph), never timers.
 */
async function auditStep(page: Page, step: string): Promise<A11yViolation[]> {
  const violations = await scanPage(page);
  await test.info().attach(`${step}-violations`, {
    body: JSON.stringify(violations, null, 2),
    contentType: 'application/json',
  });
  return violations.map((violation) => ({ ...violation, step }));
}

/**
 * Holds the mocked `get_surah` invoke behind a flag so the loading state can
 * be scanned deterministically. Registered after `installMockTauri`, whose
 * init script installs the same invoke on both `__TAURI__.core` and
 * `__TAURI_INTERNALS__`. Tauri v2 calls the internals one, so both references
 * must be wrapped. The test releases the flag from the page and then waits for
 * the ayah locator; no Playwright sleep or fixed timeout is involved.
 */
async function holdSurahLoad(page: Page): Promise<void> {
  await page.addInitScript(() => {
    type Invoke = (command: string, args?: unknown) => Promise<unknown>;
    const w = window as unknown as {
      __TAURI__?: { core: { invoke: Invoke } };
      __TAURI_INTERNALS__?: { invoke: Invoke };
      __A11Y_RELEASE_SURAH__?: boolean;
    };
    const internals = w.__TAURI_INTERNALS__;
    const core = w.__TAURI__?.core;
    const original = internals?.invoke ?? core?.invoke;
    if (!original) return;

    const held: Invoke = async (command, args) => {
      if (command === 'get_surah' && !w.__A11Y_RELEASE_SURAH__) {
        await new Promise<void>((resolve) => {
          const wait = () => (w.__A11Y_RELEASE_SURAH__ ? resolve() : setTimeout(wait, 25));
          wait();
        });
      }
      return original(command, args);
    };
    if (internals) internals.invoke = held;
    if (core) core.invoke = held;
  });
}

test.describe('Quran reader accessibility', () => {
  test('loading and loaded surah states pass in en and id', async ({ browser }) => {
    await runLocaleMatrix(browser, async (page, locale) => {
      await installMockTauri(page);
      await holdSurahLoad(page);

      await page.goto('/onboarding');
      await page.getByRole('button', { name: skipLabel(locale) }).click();
      await expect(page).toHaveURL('/');
      await page.goto('/quran/1');

      const loading = page.locator(
        'section[aria-labelledby="quran-reader-title"] p[role="status"]',
      );
      await waitForSettled(page, loading);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      const loadingViolations = await auditStep(page, `${locale}-quran-loading`);

      await page.evaluate(() => {
        (window as unknown as { __A11Y_RELEASE_SURAH__?: boolean }).__A11Y_RELEASE_SURAH__ = true;
      });

      // Wait on Arabic content, not a timer: the surah is readable only once
      // the first ayah's Arabic paragraph has actually been rendered.
      const ayah = page.locator('[data-ayah="1"] p[lang="ar"]');
      await waitForSettled(page, ayah);
      await expect(ayah).toHaveAttribute('dir', 'rtl');
      await expect(page.locator('[data-ayah="1"] p[lang="ar"] span[dir="ltr"]')).toBeVisible();
      const title = page.getByRole('heading', { level: 1 });
      await expect(title).toBeVisible();
      await expect(title.locator('span[lang="ar"][dir="rtl"]')).toBeVisible();
      const loadedViolations = await auditStep(page, `${locale}-quran-loaded`);

      expectNoBlockingViolations([...loadingViolations, ...loadedViolations]);
      expectNoViolationsOfAnyImpact([...loadingViolations, ...loadedViolations]);
    });
  });
});
