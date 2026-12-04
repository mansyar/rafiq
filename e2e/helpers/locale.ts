import { type Browser, expect, type Page } from '@playwright/test';

/** The locales the accessibility gate must cover (spec FR-3). */
export const AUDIT_LOCALES = ['en', 'id'] as const;
export type AuditLocale = (typeof AUDIT_LOCALES)[number];

/**
 * Second, independent copy of the required coverage, written out by hand so it
 * cannot be shrunk by the same edit that changes `AUDIT_LOCALES`. A locale
 * dropped from the list above therefore fails here instead of quietly
 * halving the matrix.
 */
const EXPECTED_COVERAGE = ['en', 'id'] as const;

const STORAGE_KEY = 'rafiq:e2e:mock';

/** Accessible name of the onboarding Skip control in each locale. */
export function skipLabel(locale: AuditLocale): RegExp {
  return locale === 'en' ? /^skip$/i : /^lewati$/i;
}

/**
 * Seeds the persisted locale before the app boots. `src/main.tsx` awaits
 * `loadPersistedLocale()` before the first render, so this must be registered
 * before the first `page.goto` (and before `installMockTauri`, which snapshots
 * `settings` into its in-memory mock).
 *
 * Merges into any existing persisted state instead of replacing it, so other
 * specs can seed prayer-log rows or locations independently.
 */
export async function seedLocale(page: Page, locale: AuditLocale): Promise<void> {
  await page.addInitScript(
    ({ key, wanted }) => {
      let persisted: { settings?: Record<string, string> } = {};
      try {
        const raw = localStorage.getItem(key);
        if (raw) persisted = JSON.parse(raw) as { settings?: Record<string, string> };
      } catch {}
      localStorage.setItem(
        key,
        JSON.stringify({
          ...persisted,
          settings: { ...(persisted.settings ?? {}), locale: wanted },
        }),
      );
    },
    { key: STORAGE_KEY, wanted: locale },
  );
}

/**
 * Runs an audit once per supported locale in an isolated browser context and
 * fails unless the list still covers every required locale and every one of
 * them actually completed. Two independent assertions guard the matrix: the
 * list itself (against the hand-written literal above) and the completed runs
 * (against the list), so neither an edited list nor a silently skipped locale
 * can leave the gate green.
 */
export async function runLocaleMatrix(
  browser: Browser,
  audit: (page: Page, locale: AuditLocale) => Promise<void>,
): Promise<void> {
  expect([...AUDIT_LOCALES], 'the audit list must contain every required locale').toEqual([
    ...EXPECTED_COVERAGE,
  ]);
  const completed: AuditLocale[] = [];
  for (const locale of AUDIT_LOCALES) {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      // Before the first navigation: components that read matchMedia at mount
      // (the onboarding carousel) must already see reduced motion, otherwise
      // they keep auto-advancing during the scan (NFR-3).
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await seedLocale(page, locale);
      await audit(page, locale);
      completed.push(locale);
    } finally {
      await context.close();
    }
  }
  expect(completed, 'the accessibility gate must audit every required locale').toEqual([
    ...AUDIT_LOCALES,
  ]);
}
