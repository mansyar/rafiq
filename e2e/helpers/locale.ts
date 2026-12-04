import { type Browser, expect, type Page } from '@playwright/test';

/** The locales the accessibility gate must cover (spec FR-3). */
export const AUDIT_LOCALES = ['en', 'id'] as const;
export type AuditLocale = (typeof AUDIT_LOCALES)[number];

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
 * fails unless every entry of AUDIT_LOCALES actually completed. A locale can
 * therefore never be silently dropped from the matrix: removing its case from
 * the list shrinks `completed` and the final assertion fails.
 */
export async function runLocaleMatrix(
  browser: Browser,
  audit: (page: Page, locale: AuditLocale) => Promise<void>,
): Promise<void> {
  const completed: AuditLocale[] = [];
  for (const locale of AUDIT_LOCALES) {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await seedLocale(page, locale);
      await audit(page, locale);
      completed.push(locale);
    } finally {
      await context.close();
    }
  }
  expect(completed, 'the accessibility gate must audit every supported locale').toEqual([
    ...AUDIT_LOCALES,
  ]);
}
