import { type Browser, expect, type Page } from '@playwright/test';

/**
 * The locales the accessibility gate must cover (spec FR-3). Frozen separately
 * from `AUDIT_LOCALES` so the matrix cannot be shrunk by editing one list: the
 * gate asserts both the audited list and the completed runs against this.
 */
export const REQUIRED_LOCALES = ['en', 'id'] as const;
export type AuditLocale = (typeof REQUIRED_LOCALES)[number];
export const AUDIT_LOCALES: readonly AuditLocale[] = REQUIRED_LOCALES;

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
 * fails unless every required locale actually completed. A locale can
 * therefore never be silently dropped from the matrix: removing it from
 * AUDIT_LOCALES fails the first assertion, and a run that silently skips it
 * fails the second.
 */
export async function runLocaleMatrix(
  browser: Browser,
  audit: (page: Page, locale: AuditLocale) => Promise<void>,
): Promise<void> {
  expect([...AUDIT_LOCALES], 'the audit list must contain every required locale').toEqual([
    ...REQUIRED_LOCALES,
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
    ...REQUIRED_LOCALES,
  ]);
}
