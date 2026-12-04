import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

/** A single axe finding, reduced to the fields the gate and baseline need. */
export interface A11yViolation {
  id: string;
  impact: string | null;
  targets: string[];
  /** Set by callers aggregating several surfaces into one gate. */
  step?: string;
}

/** WCAG 2.2 A/AA coverage for the gate (FR-1). */
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/**
 * Wait for the caller's content to be visible and for any in-flight async
 * region to finish updating. Uses Playwright polling assertions, never a
 * fixed sleep.
 *
 * Motion is frozen for every scan (NFR-3): axe's color-contrast rule sampled
 * mid-transition reports findings that vanish on the next run, so determinism
 * requires reduced motion, disabled CSS transitions/animations, and two
 * painted frames before analysis. Kept here so every spec inherits it.
 */
export async function waitForSettled(page: Page, content: Locator): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addStyleTag({
    content:
      '*,*::before,*::after{transition:none!important;animation:none!important;animation-duration:0s!important}',
  });
  await expect(content).toBeVisible();
  await expect.poll(async () => page.locator('[aria-busy="true"]').count()).toBe(0);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
}

/** Run axe against the WCAG 2.2 A/AA tags and return every finding. */
export async function scanPage(page: Page): Promise<A11yViolation[]> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact ?? null,
    targets: violation.nodes.flatMap((node) =>
      node.target.map((selector) => (Array.isArray(selector) ? selector.join(' ') : selector)),
    ),
  }));
}

/** Fail the gate on serious/critical findings, naming each rule and target. */
export function expectNoBlockingViolations(violations: A11yViolation[]): void {
  const blocking = violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  const detail = blocking
    .map((violation) => {
      const step = violation.step ? `${violation.step}: ` : '';
      return `${step}${violation.impact}: ${violation.id} -> ${violation.targets.join(', ')}`;
    })
    .join('\n');
  expect(blocking, `Blocking accessibility violations:\n${detail}`).toEqual([]);
}
