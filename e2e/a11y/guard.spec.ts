import { expect, type Page, test } from '@playwright/test';
import {
  type A11yViolation,
  expectNoBlockingViolations,
  expectNoViolationsOfAnyImpact,
  scanPage,
  waitForSettled,
} from '../helpers/a11y';
import { installMockTauri } from '../helpers/mock-tauri';

/** Marker for every node this spec injects, so removal is exact and total. */
const GUARD_MARKER = 'data-a11y-guard';

/** Find a reported rule by id, failing with the full findings when absent. */
function requireViolation(violations: A11yViolation[], id: string): A11yViolation {
  const found = violations.find((violation) => violation.id === id);
  if (!found) {
    throw new Error(`axe did not report ${id}: ${JSON.stringify(violations)}`);
  }
  return found;
}

/** Attach findings so a CI rerun shows the ids/impacts actually observed. */
async function attachFindings(name: string, violations: A11yViolation[]): Promise<void> {
  await test.info().attach(name, {
    body: JSON.stringify(violations, null, 2),
    contentType: 'application/json',
  });
}

/** Open a real, settled surface and prove it is clean before injecting. */
async function openCleanSurface(page: Page): Promise<void> {
  await installMockTauri(page);
  await page.goto('/onboarding');
  await waitForSettled(page, page.getByRole('heading', { level: 1 }).first());
  expectNoBlockingViolations(await scanPage(page));
}

/** Remove only this spec's injected nodes, leaving the product DOM untouched. */
async function removeInjectedNodes(page: Page): Promise<void> {
  await page.evaluate((marker) => {
    document.querySelectorAll(`[${marker}]`).forEach((node) => {
      node.remove();
    });
  }, GUARD_MARKER);
}

test.describe('Axe gate guard', () => {
  test('injected violations fail the gate; removing them restores a clean scan', async ({
    page,
  }) => {
    await openCleanSurface(page);

    // Real runtime DOM edits, never a route or a product component (FR-9).
    await page.evaluate((marker) => {
      const unnamed = document.createElement('button');
      unnamed.setAttribute(marker, 'button-name');
      document.querySelector('main')?.append(unnamed);

      const lowContrast = document.createElement('p');
      lowContrast.setAttribute(marker, 'color-contrast');
      lowContrast.setAttribute('style', 'color:#aaa;background:#fff');
      lowContrast.textContent =
        'Accessibility audit guard sample text with insufficient contrast against its background.';
      document.querySelector('main')?.append(lowContrast);
    }, GUARD_MARKER);

    const injected = await scanPage(page);
    await attachFindings('injected-violations', injected);

    const unnamedButton = requireViolation(injected, 'button-name');
    expect(
      unnamedButton.impact,
      'axe 4.14 reports button-name at serious or critical impact',
    ).toMatch(/^(serious|critical)$/);
    expect(unnamedButton.targets.some((target) => target.includes('button-name'))).toBe(true);

    const lowContrastText = requireViolation(injected, 'color-contrast');
    expect(lowContrastText.impact, 'axe 4.14 reports color-contrast at serious impact').toBe(
      'serious',
    );
    expect(lowContrastText.targets.some((target) => target.includes('color-contrast'))).toBe(true);

    await expect(async () => expectNoBlockingViolations(injected)).rejects.toThrow(
      /Blocking accessibility violations/,
    );

    await removeInjectedNodes(page);
    const clean = await scanPage(page);
    await attachFindings('clean-violations', clean);
    expectNoBlockingViolations(clean);
    expect(clean.some((violation) => violation.id === 'button-name')).toBe(false);
    expect(clean.some((violation) => violation.id === 'color-contrast')).toBe(false);
  });

  test('moderate findings are reported only; the same finding at serious blocks', async ({
    page,
  }) => {
    await openCleanSurface(page);

    await page.evaluate((marker) => {
      // The plan's bare-paragraph sample: `region` is best-practice in axe 4.14, so
      // the gate's WCAG tag filter reports nothing for it. It stays injected as
      // evidence that best-practice findings never block, and the moderate sample
      // the filter does select is a WCAG-tagged rule below.
      const outsideLandmark = document.createElement('p');
      outsideLandmark.setAttribute(marker, 'region');
      outsideLandmark.textContent = 'Guard sample paragraph outside every landmark.';
      document.body.append(outsideLandmark);

      // A moderate WCAG-tagged finding the gate does report (probed on axe 4.14.1):
      // a viewport that forbids zoom fails 1.4.4 at moderate impact.
      const viewport = document.createElement('meta');
      viewport.setAttribute(marker, 'meta-viewport');
      viewport.setAttribute('name', 'viewport');
      viewport.setAttribute('content', 'user-scalable=no');
      document.head.append(viewport);
    }, GUARD_MARKER);

    const findings = await scanPage(page);
    await attachFindings('moderate-violations', findings);

    const moderate = requireViolation(findings, 'meta-viewport');
    expect(moderate.impact, 'axe 4.14 reports meta-viewport at moderate impact').toBe('moderate');
    // Non-blocking: a plain await, not a rejected-expect assertion. The
    // any-impact assertion, which the surface specs rely on, must still reject.
    await expectNoBlockingViolations([moderate]);
    expectNoViolationsOfAnyImpact([]);
    await expect(async () => expectNoViolationsOfAnyImpact([moderate])).rejects.toThrow(
      /of any impact/,
    );

    // Same rule, same target - only the impact changes to a blocking one.
    const serious = { ...moderate, impact: 'serious' };
    await expect(async () => expectNoBlockingViolations([serious])).rejects.toThrow(
      /Blocking accessibility violations/,
    );

    await removeInjectedNodes(page);
    const clean = await scanPage(page);
    await attachFindings('moderate-clean-violations', clean);
    expectNoBlockingViolations(clean);
    expect(clean.some((violation) => violation.id === 'meta-viewport')).toBe(false);
  });
});
