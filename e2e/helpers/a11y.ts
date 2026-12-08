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
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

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
export async function scanPage(page: Page, scope?: string): Promise<A11yViolation[]> {
  const builder = new AxeBuilder({ page }).withTags(WCAG_TAGS);
  if (scope) builder.include(scope);
  const results = await builder.analyze();
  return results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact ?? null,
    targets: violation.nodes.flatMap((node) =>
      node.target.map((selector) => (Array.isArray(selector) ? selector.join(' ') : selector)),
    ),
  }));
}

/** Fail the gate on serious/critical findings, naming each rule and target. */
export function expectNoBlockingViolations(violations: A11yViolation[], context?: string): void {
  const blocking = violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  const where = context ? `${context}: ` : '';
  const detail = blocking
    .map((violation) => {
      const step = violation.step ? `${violation.step}: ` : '';
      return `${step}${violation.impact}: ${violation.id} -> ${violation.targets.join(', ')}`;
    })
    .join('\n');
  expect(blocking, `${where}Blocking accessibility violations:\n${detail}`).toEqual([]);
}

/**
 * Fail on a finding of any impact. The audited surfaces must reach zero
 * violations of every severity (FR-4, AC-1), not merely zero blocking ones;
 * the blocking filter exists so the guard spec can prove which impacts stop a
 * build.
 */
export function expectNoViolationsOfAnyImpact(violations: A11yViolation[], context?: string): void {
  const where = context ? `${context}: ` : '';
  const detail = violations
    .map((violation) => {
      const step = violation.step ? `${violation.step}: ` : '';
      return `${step}${violation.impact ?? 'unknown'}: ${violation.id} -> ${violation.targets.join(', ')}`;
    })
    .join('\n');
  expect(violations, `${where}Accessibility violations of any impact:\n${detail}`).toEqual([]);
}

// ── Keyboard / focus helpers (FR-5, NFR-4) ─────────────────────────────────

/** Controls a keyboard user can actually reach with Tab. */
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

interface FocusStyle {
  outlineStyle: string;
  outlineWidth: string;
  outlineColor: string;
  boxShadow: string;
  color: string;
  backgroundColor: string;
  borderColor: string;
}

const EMPTY_FOCUS_STYLE: FocusStyle = {
  outlineStyle: 'none',
  outlineWidth: '0px',
  outlineColor: 'transparent',
  boxShadow: 'none',
  color: '',
  backgroundColor: '',
  borderColor: '',
};

/** A control as it was rendered before focus reached it. */
export interface FocusableRecord {
  index: number;
  tag: string;
  className: string;
  name: string;
  style: FocusStyle;
}

/** What the browser reports as focused after a real key press. */
export interface FocusState {
  index: number | null;
  tag: string;
  className: string;
  name: string;
  hidden: boolean;
  style: FocusStyle | null;
}

interface FocusSnapshot {
  controls: FocusableRecord[];
  active: FocusState;
}

/**
 * Mark every tabbable control and read the active element in the same frame.
 * Both the baseline styles and the focused styles come from `getComputedStyle`
 * in the page, so Tailwind's `focus-visible:` rules are measured as rendered.
 */
async function focusSnapshot(page: Page): Promise<FocusSnapshot> {
  return page.evaluate((selector) => {
    const nameOf = (element: Element): string => {
      const labelledBy = element.getAttribute('aria-labelledby');
      const labelledText = labelledBy
        ? labelledBy
            .split(/\s+/)
            .map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
            .join(' ')
        : '';
      const raw = labelledBy
        ? labelledText
        : (element.getAttribute('aria-label') ??
          element.getAttribute('title') ??
          element.textContent ??
          '');
      return raw.replace(/\s+/g, ' ').trim();
    };
    const styleOf = (element: Element): FocusStyle => {
      const style = getComputedStyle(element);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
        outlineColor: style.outlineColor,
        boxShadow: style.boxShadow,
        color: style.color,
        backgroundColor: style.backgroundColor,
        borderColor: style.borderColor,
      };
    };

    document.querySelectorAll('[data-a11y-focus-index]').forEach((node) => {
      node.removeAttribute('data-a11y-focus-index');
    });
    const controls = Array.from(document.querySelectorAll<HTMLElement>(selector)).map(
      (element, index) => {
        element.setAttribute('data-a11y-focus-index', String(index));
        return {
          index,
          tag: element.tagName.toLowerCase(),
          className: String(element.className).slice(0, 200),
          name: nameOf(element),
          style: styleOf(element),
        };
      },
    );

    const active = document.activeElement;
    if (
      !(active instanceof HTMLElement) ||
      active === document.body ||
      active === document.documentElement
    ) {
      return {
        controls,
        active: {
          index: null,
          tag: active?.tagName.toLowerCase() ?? 'none',
          className: '',
          name: '',
          hidden: false,
          style: null,
        },
      };
    }
    const visibility = getComputedStyle(active);
    const hidden =
      active.hasAttribute('hidden') ||
      active.closest('[hidden]') !== null ||
      active.closest('[inert]') !== null ||
      active.closest('[aria-hidden="true"]') !== null ||
      visibility.visibility === 'hidden' ||
      visibility.display === 'none' ||
      Number(visibility.opacity) === 0;
    const rawIndex = active.getAttribute('data-a11y-focus-index');
    return {
      controls,
      active: {
        index: rawIndex === null ? null : Number(rawIndex),
        tag: active.tagName.toLowerCase(),
        className: String(active.className).slice(0, 200),
        name: nameOf(active),
        hidden,
        style: styleOf(active),
      },
    };
  }, FOCUSABLE_SELECTOR);
}

/** Index the tab order so later key presses can be attributed to a control. */
export async function markFocusables(page: Page): Promise<FocusableRecord[]> {
  return (await focusSnapshot(page)).controls;
}

/** Read keyboard focus without ever calling `element.focus()`. */
export async function readFocus(page: Page): Promise<FocusState> {
  return (await focusSnapshot(page)).active;
}

/** Actionable description used in assertion messages. */
export function describeFocus(state: FocusState): string {
  return `<${state.tag}> class="${state.className}" name="${state.name}"`;
}

/** Start each keyboard probe from the same point at the top of the document. */
export async function resetFocus(page: Page): Promise<void> {
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
    document.querySelector('[data-scroll-region]')?.scrollTo(0, 0);
  });
}

/**
 * Assert that the focused control paints a visible keyboard indicator.
 * An outline, a box shadow (Tailwind ring), or a computed colour change each
 * count; absence of all three is a failure naming the element.
 */
export async function expectVisibleFocusIndicator(
  page: Page,
  baselines: FocusableRecord[],
  step = 'focus',
): Promise<void> {
  const state = await readFocus(page);
  const prefix = step ? `${step}: ` : '';
  expect(
    state.index,
    `${prefix}focus left the tracked controls (${describeFocus(state)})`,
  ).not.toBeNull();
  const baseline = baselines.find((candidate) => candidate.index === state.index);
  expect(
    baseline,
    `${prefix}an untracked control received focus (${describeFocus(state)})`,
  ).toBeDefined();
  expect(
    state.hidden,
    `${prefix}focus entered hidden or inert content (${describeFocus(state)})`,
  ).toBe(false);

  const focused = state.style ?? EMPTY_FOCUS_STYLE;
  const idle = baseline?.style ?? EMPTY_FOCUS_STYLE;
  const outline =
    focused.outlineStyle !== 'none' &&
    focused.outlineStyle !== 'hidden' &&
    Number.parseFloat(focused.outlineWidth) > 0 &&
    !/transparent|rgba\(0,\s*0,\s*0,\s*0\)/.test(focused.outlineColor);
  const shadow = focused.boxShadow !== 'none' && focused.boxShadow.trim().length > 0;
  const colourChange =
    focused.color !== idle.color ||
    focused.backgroundColor !== idle.backgroundColor ||
    focused.borderColor !== idle.borderColor;
  expect(
    outline || shadow || colourChange,
    `${prefix}no visible focus indicator on ${describeFocus(state)} (outline=${focused.outlineStyle} ${focused.outlineWidth} ${focused.outlineColor}, boxShadow=${focused.boxShadow})`,
  ).toBe(true);
}

/**
 * Tab through every reachable control, asserting a visible indicator on each.
 * Stops when Tab wraps to the first control or out of the document, and never
 * silently skips a focused element.
 */
export async function auditFocusTraversal(
  page: Page,
  step: string,
  maxPresses = 60,
): Promise<FocusableRecord[]> {
  await resetFocus(page);
  const baselines = await markFocusables(page);
  const seen = new Set<number>();
  const visited: FocusableRecord[] = [];
  let warmUps = 0;
  for (let press = 1; press <= maxPresses; press++) {
    await page.keyboard.press('Tab');
    const state = await readFocus(page);
    expect(
      state.hidden,
      `${step}: Tab ${press} entered hidden or inert content (${describeFocus(state)})`,
    ).toBe(false);
    if (state.index === null) {
      // After a step change the previously focused control is unmounted; Chromium
      // consumes the first Tab to move focus to BODY before the next press reaches
      // a real control. Tolerate that warm-up only at the very start, and only for
      // BODY — every other null focus remains a failure.
      if (state.tag === 'body' && visited.length === 0 && warmUps < 3) {
        warmUps++;
        continue;
      }
      expect(visited.length, `${step}: Tab never entered the page's controls`).toBeGreaterThan(0);
      break;
    }
    if (seen.has(state.index)) break; // Tab wrapped back to the first control.
    seen.add(state.index);
    await expectVisibleFocusIndicator(page, baselines, `${step} (Tab ${press})`);
    const control = baselines.find((candidate) => candidate.index === state.index);
    if (control) visited.push(control);
  }
  expect(visited.length, `${step}: no focusable controls were reached`).toBeGreaterThan(0);
  return visited;
}

/** Reach a named control with real Tab presses and return how many it took. */
export async function tabToNamedControl(
  page: Page,
  name: RegExp | string,
  step: string,
  maxPresses = 60,
): Promise<number> {
  await resetFocus(page);
  const baselines = await markFocusables(page);
  const matches = (value: string): boolean =>
    typeof name === 'string' ? value === name : name.test(value);
  for (let press = 1; press <= maxPresses; press++) {
    await page.keyboard.press('Tab');
    const state = await readFocus(page);
    expect(
      state.hidden,
      `${step}: Tab ${press} entered hidden or inert content (${describeFocus(state)})`,
    ).toBe(false);
    if (matches(state.name)) {
      await expectVisibleFocusIndicator(page, baselines, `${step} (${name})`);
      return press;
    }
  }
  throw new Error(`${step}: no control named ${name} reached within ${maxPresses} Tab presses`);
}

/**
 * Escape closes a transient surface exactly once and returns focus to its
 * opener. Works for modal dialogs and the log's inline confirm state.
 */
export async function expectEscapeRestoresFocus(
  page: Page,
  transient: Locator,
  opener: Locator,
  step: string,
): Promise<void> {
  await expect(transient, `${step}: transient UI should be open`).toHaveCount(1);
  await expect(transient, `${step}: transient UI should be visible`).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(transient, `${step}: one Escape must close it exactly once`).toHaveCount(0);
  await expect(opener, `${step}: focus must return to the opener`).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(transient, `${step}: a second Escape must not bring it back`).toHaveCount(0);
}
