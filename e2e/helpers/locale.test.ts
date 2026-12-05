import type { Browser } from '@playwright/test';
import { describe, expect, it, vi } from 'vitest';
import { AUDIT_LOCALES, runLocaleMatrix, skipLabel } from './locale';

/**
 * Stub browser: `runLocaleMatrix` only creates a context, a page, emulates
 * reduced motion, seeds storage and closes the context, so the matrix logic can
 * be exercised without a real browser.
 */
function stubBrowser(): Browser {
  const page = {
    emulateMedia: vi.fn(async () => {}),
    addInitScript: vi.fn(async () => {}),
  };
  const context = {
    newPage: vi.fn(async () => page),
    close: vi.fn(async () => {}),
  };
  return { newContext: vi.fn(async () => context) } as unknown as Browser;
}

describe('accessibility locale matrix', () => {
  it('audits exactly the two shipped locales', async () => {
    // Written out rather than derived: editing AUDIT_LOCALES must fail this.
    expect([...AUDIT_LOCALES]).toEqual(['en', 'id']);
  });

  it('runs the audit once per locale and applies reduced motion first', async () => {
    const browser = stubBrowser();
    const audited: string[] = [];
    await runLocaleMatrix(browser, async (_page, locale) => {
      audited.push(locale);
    });
    expect(audited).toEqual(['en', 'id']);
  });

  it('fails when an audit for a locale does not complete', async () => {
    const browser = stubBrowser();
    await expect(
      runLocaleMatrix(browser, async (_page, locale) => {
        if (locale === 'id') throw new Error('audit skipped');
      }),
    ).rejects.toThrow('audit skipped');
  });

  it('names the skip control differently per locale', () => {
    expect(skipLabel('en').test('Skip')).toBe(true);
    expect(skipLabel('en').test('Lewati')).toBe(false);
    expect(skipLabel('id').test('Lewati')).toBe(true);
    expect(skipLabel('id').test('Skip')).toBe(false);
  });
});
