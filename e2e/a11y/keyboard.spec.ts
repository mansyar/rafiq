import { expect, type Page, test } from '@playwright/test';
import {
  auditFocusTraversal,
  describeFocus,
  expectEscapeRestoresFocus,
  readFocus,
  resetFocus,
  tabToNamedControl,
  waitForSettled,
} from '../helpers/a11y';
import { type AuditLocale, runLocaleMatrix, skipLabel } from '../helpers/locale';
import { installMockTauri, seedContentPacks } from '../helpers/mock-tauri';

test.describe.configure({ timeout: 180_000 });

/** Accessible names differ per locale; every regex is anchored to the label. */
const LABELS = {
  en: {
    today: /^today$/i,
    next: /^next$/i,
    finish: /^finish$/i,
    removeFajr: /^remove fajr$/i,
    cancel: /^cancel$/i,
    surahNote: /^add surah note$/i,
    ayahNote: /^add note for ayah 1$/i,
    saveNote: /^save note$/i,
    savingNote: /^saving/i,
    quranNav: /^quran$/i,
    packImport: /^Import pack Quran$/i,
    packRollback: /^Roll back Quran$/i,
    packReset: /^Reset to bundled Quran$/i,
    packInstall: /^Install pack$/i,
    packInstallDialog: /^Install this pack\?$/i,
  },
  id: {
    today: /^hari ini$/i,
    next: /^lanjut$/i,
    finish: /^selesai$/i,
    removeFajr: /^hapus subuh$/i,
    cancel: /^batal$/i,
    surahNote: /^tambah catatan surah$/i,
    ayahNote: /^tambah catatan untuk ayat 1$/i,
    saveNote: /^simpan catatan$/i,
    savingNote: /^menyimpan/i,
    quranNav: /^al-qur/i,
    packImport: /^Impor paket Al-Qur'an$/i,
    packRollback: /^Kembalikan Al-Qur'an$/i,
    packReset: /^Kembalikan ke bawaan Al-Qur'an$/i,
    packInstall: /^Pasang paket$/i,
    packInstallDialog: /^Pasang paket ini\?$/i,
  },
} satisfies Record<AuditLocale, Record<string, RegExp>>;

/** Command palette and shortcut sheet names, from src/i18n/locales/{en,id}.json. */
const COMMAND_LABELS = {
  en: {
    palette: /^command palette$/i,
    sheet: /^keyboard shortcuts$/i,
    log: /^log$/i,
  },
  id: {
    palette: /^palette perintah$/i,
    sheet: /^pintasan keyboard$/i,
    log: /^catatan$/i,
  },
} satisfies Record<AuditLocale, Record<string, RegExp>>;

type Invoke = (command: string, args?: unknown) => Promise<unknown>;

interface TauriWindow {
  __TAURI__: { core: { invoke: Invoke } };
  __TAURI_INTERNALS__: { invoke: Invoke };
  __A11Y_RELEASE_SAVE__?: boolean;
  __A11Y_RELEASE_INSTALL__?: boolean;
  __RAFIQ_MOCK_TODAY__?: string;
  __RAFIQ_MOCK_OPEN_PATH__?: string;
}

/** Reach the app's real entry point via onboarding Skip, with the mock installed. */
async function enterApp(page: Page, locale: AuditLocale): Promise<void> {
  await installMockTauri(page);
  await page.goto('/onboarding');
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByRole('button', { name: skipLabel(locale) }).click();
  await expect(page).toHaveURL(/\/$/);
}

/** Fix the date before the app boots so the log shows its populated fixture. */
async function fixLogDate(page: Page): Promise<void> {
  await page.addInitScript(() => {
    (window as unknown as TauriWindow).__RAFIQ_MOCK_TODAY__ = '2026-07-03';
  });
  await page.clock.setFixedTime(new Date('2026-07-03T12:00:00Z'));
}

/** Seed the resolved location so the no-location branch is not in the tab order. */
async function seedLocation(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const w = window as unknown as TauriWindow;
    await w.__TAURI__.core.invoke('set_location', {
      location: { city_id: 'jakarta-id-1', latitude: null, longitude: null },
    });
  });
}

/**
 * Hold the note-save commands so the dialog can be inspected mid-action.
 * Released explicitly after the Escape assertions so no mutation stays stuck.
 */
async function holdNoteSave(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as TauriWindow;
    const original = w.__TAURI_INTERNALS__.invoke;
    const held: Invoke = (command, args) => {
      if (command !== 'set_quran_bookmark_note' && command !== 'add_quran_bookmark') {
        return original(command, args);
      }
      return new Promise<unknown>((resolve) => {
        const poll = () => {
          if (w.__A11Y_RELEASE_SAVE__) resolve(original(command, args));
          else requestAnimationFrame(poll);
        };
        poll();
      });
    };
    w.__TAURI__.core.invoke = held;
    w.__TAURI_INTERNALS__.invoke = held;
  });
}

async function releaseNoteSave(page: Page): Promise<void> {
  await page.evaluate(() => {
    (window as unknown as TauriWindow).__A11Y_RELEASE_SAVE__ = true;
  });
}

/** Holds `install_content_pack` so mid-action Escape can be asserted. */
async function holdPackInstall(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as TauriWindow;
    const original = w.__TAURI_INTERNALS__.invoke;
    const held: Invoke = (command, args) => {
      if (command !== 'install_content_pack') return original(command, args);
      return new Promise<unknown>((resolve) => {
        const poll = () => {
          if (w.__A11Y_RELEASE_INSTALL__) resolve(original(command, args));
          else requestAnimationFrame(poll);
        };
        poll();
      });
    };
    w.__TAURI__.core.invoke = held;
    w.__TAURI_INTERNALS__.invoke = held;
  });
}

async function choosePack(page: Page, path: string): Promise<void> {
  await page.evaluate((value) => {
    (window as unknown as TauriWindow).__RAFIQ_MOCK_OPEN_PATH__ = value;
  }, path);
}

test('P4.T1/P4.T2 onboarding is fully traversable with visible focus', async ({ browser }) => {
  await runLocaleMatrix(browser, async (page, locale) => {
    const labels = LABELS[locale];
    await installMockTauri(page);
    await page.goto('/onboarding');
    await expect(page).toHaveURL(/\/onboarding$/);

    for (const step of ['welcome', 'language', 'location', 'method']) {
      await waitForSettled(page, page.getByRole('heading', { level: 1 }).first());
      if (step === 'method') {
        await expect
          .poll(async () => page.locator('button[aria-pressed]:disabled').count())
          .toBe(0);
      }
      const name = `${locale}/onboarding/${step}`;
      await auditFocusTraversal(page, name);
      // Skip is the documented entry contract: reachable and keyboard-activatable.
      await tabToNamedControl(page, skipLabel(locale), `${name}/skip`);

      if (step !== 'method') {
        const before = await page.getByRole('heading', { level: 1 }).first().textContent();
        await tabToNamedControl(page, labels.next, `${name}/next`);
        await page.keyboard.press('Enter');
        await expect(page.getByRole('heading', { level: 1 }).first()).not.toHaveText(before ?? '');
      } else {
        await tabToNamedControl(page, labels.finish, `${name}/finish`);
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(/\/$/);
      }
    }
  });
});

test('P4.T1/P4.T2/P4.T3 prayer log keyboard traversal and inline confirm', async ({ browser }) => {
  await runLocaleMatrix(browser, async (page, locale) => {
    const labels = LABELS[locale];
    await fixLogDate(page);
    await enterApp(page, locale);
    await seedLocation(page);
    await page.goto('/log');
    await waitForSettled(page, page.getByRole('heading', { level: 1 }).first());
    await expect(page.getByRole('heading', { name: labels.today })).toBeVisible();
    await expect(page.locator('[role="status"]')).toHaveCount(0);

    const controls = await auditFocusTraversal(page, `${locale}/log`);
    // The today actions and week-grid buttons must all be in the tab order.
    expect(controls.some((control) => labels.removeFajr.test(control.name))).toBe(true);
    expect(controls.filter((control) => control.tag === 'button').length).toBeGreaterThan(5);

    await tabToNamedControl(page, labels.removeFajr, `${locale}/log/remove-fajr`);
    await page.keyboard.press('Enter');
    const cancel = page.getByRole('button', { name: labels.cancel });
    const opener = page.getByRole('button', { name: labels.removeFajr });
    await expectEscapeRestoresFocus(page, cancel, opener, `${locale}/log/confirm`);
    await expect(page.getByRole('button', { name: labels.removeFajr })).toBeVisible();
  });
});

test('P4.T1/P4.T2/P4.T3 Quran reader traversal, dialogs and mid-action Escape', async ({
  browser,
}) => {
  await runLocaleMatrix(browser, async (page, locale) => {
    const labels = LABELS[locale];
    await enterApp(page, locale);
    await page.goto('/quran/1');
    await waitForSettled(page, page.locator('[data-ayah="1"] p[lang="ar"]').first());
    await expect(page.locator('[data-ayah="1"] p[lang="ar"]').first()).toBeVisible();

    const controls = await auditFocusTraversal(page, `${locale}/quran-reader`);
    expect(controls.some((control) => labels.surahNote.test(control.name))).toBe(true);
    expect(controls.some((control) => labels.ayahNote.test(control.name))).toBe(true);

    // Surah note dialog: open from the keyboard, Escape once, focus back on opener.
    const surahDialog = page.getByTestId('quran-surah-note-dialog');
    await tabToNamedControl(page, labels.surahNote, `${locale}/quran-reader/surah-note`);
    await page.keyboard.press('Enter');
    await waitForSettled(page, surahDialog.getByRole('textbox'));
    await expectEscapeRestoresFocus(
      page,
      surahDialog,
      page.getByRole('button', { name: labels.surahNote }),
      `${locale}/quran-reader/surah-note/escape`,
    );

    // Ayah note dialog: same contract, plus Escape while the save is in flight.
    const noteDialog = page.getByTestId('quran-note-dialog');
    await tabToNamedControl(page, labels.ayahNote, `${locale}/quran-reader/ayah-note`);
    await page.keyboard.press('Enter');
    await waitForSettled(page, noteDialog.getByRole('textbox'));
    await expectEscapeRestoresFocus(
      page,
      noteDialog,
      page.getByRole('button', { name: labels.ayahNote }),
      `${locale}/quran-reader/ayah-note/escape`,
    );

    await holdNoteSave(page);
    try {
      await tabToNamedControl(page, labels.ayahNote, `${locale}/quran-reader/ayah-note/pending`);
      await page.keyboard.press('Enter');
      await waitForSettled(page, noteDialog.getByRole('textbox'));
      await page.keyboard.type('a11y focus');
      await page.keyboard.press('Tab'); // Cancel
      await page.keyboard.press('Tab'); // Save note
      await expect(noteDialog.getByRole('button', { name: labels.saveNote })).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(noteDialog.getByText(labels.savingNote)).toBeVisible();
      // Focus must stay inside the modal while the buttons are disabled.
      await expect
        .poll(async () => noteDialog.evaluate((node) => node.contains(document.activeElement)))
        .toBe(true);
      const focused = await readFocus(page);
      expect(focused.tag, `pending dialog lost focus (${describeFocus(focused)})`).not.toBe('body');
      await expectEscapeRestoresFocus(
        page,
        noteDialog,
        page.getByRole('button', { name: labels.ayahNote }),
        `${locale}/quran-reader/ayah-note/mid-action`,
      );
    } finally {
      await releaseNoteSave(page);
    }
  });
});

test('P4.T1/P4.T2 Arabic-bearing home surface traversal and semantics', async ({ browser }) => {
  await runLocaleMatrix(browser, async (page, locale) => {
    const labels = LABELS[locale];
    await enterApp(page, locale);
    await seedLocation(page);
    await page.goto('/');
    await waitForSettled(page, page.locator('[lang="ar"]').first());

    await auditFocusTraversal(page, `${locale}/arabic-home`);
    await tabToNamedControl(page, labels.quranNav, `${locale}/arabic-home/quran-nav`);

    const arabic = await page.locator('[lang="ar"]').evaluateAll((nodes) =>
      nodes.map((node) => ({
        dir: node.getAttribute('dir'),
        text: node.textContent?.trim() ?? '',
      })),
    );
    expect(arabic.length).toBeGreaterThan(0);
    expect(arabic.every((node) => node.dir === 'rtl' && /[\u0600-\u06FF]/.test(node.text))).toBe(
      true,
    );
  });
});

test('P4.T2.1 command palette keyboard model and single-dialog guard', async ({ browser }) => {
  await runLocaleMatrix(browser, async (page, locale) => {
    const labels = COMMAND_LABELS[locale];
    await enterApp(page, locale);
    await resetFocus(page);

    // Ctrl+K opens the palette and leaves keyboard focus in its combobox. The
    // global listener attaches in an effect after the first paint, so retry the
    // press until the dialog appears instead of assuming mount order.
    const palette = page.getByRole('dialog', { name: labels.palette });
    await expect(async () => {
      await page.keyboard.press('Control+K');
      await expect(palette).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 10_000 });
    const combobox = palette.getByRole('combobox');
    await expect(combobox).toBeFocused();
    await expect(combobox).toHaveAttribute('aria-expanded', 'true');

    // ArrowDown moves aria-activedescendant to the second option, which is the
    // only option marked selected.
    const options = palette.getByRole('option');
    await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowDown');
    const secondId = await options.nth(1).getAttribute('id');
    expect(secondId, 'the second option needs an id for aria-activedescendant').not.toBeNull();
    expect(await combobox.getAttribute('aria-activedescendant')).toBe(secondId);
    await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(options.nth(0)).toHaveAttribute('aria-selected', 'false');

    // End/Home jump to the last/first result, and ArrowUp wraps from the top to
    // the bottom - all with real key presses, not synthetic events.
    const optionCount = await options.count();
    const lastId = await options.nth(optionCount - 1).getAttribute('id');
    const firstId = await options.nth(0).getAttribute('id');
    await page.keyboard.press('End');
    await expect(combobox).toHaveAttribute('aria-activedescendant', lastId ?? '');
    await expect(options.nth(optionCount - 1)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Home');
    await expect(combobox).toHaveAttribute('aria-activedescendant', firstId ?? '');
    await page.keyboard.press('ArrowUp');
    await expect(combobox).toHaveAttribute('aria-activedescendant', lastId ?? '');
    await page.keyboard.press('ArrowDown');
    await expect(combobox).toHaveAttribute('aria-activedescendant', firstId ?? '');

    // Typing filters; Enter runs the first result and closes the palette.
    await combobox.fill('log');
    await expect(options.first()).toHaveText(labels.log);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/log$/);
    await expect(palette).toHaveCount(0);
    // The log route must finish mounting before the next global press.
    await waitForSettled(page, page.getByRole('heading', { level: 1 }).first());

    // Escape closes the palette and restores the element that opened it.
    const logLink = page
      .getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('link', { name: labels.log });
    await logLink.focus();
    await page.keyboard.press('Control+K');
    await expectEscapeRestoresFocus(page, palette, logLink, `${locale}/palette/escape`);

    // "?" reaches the sheet from a link, never from a text field.
    await page.keyboard.press('?');
    const sheet = page.getByRole('dialog', { name: labels.sheet });
    await expectEscapeRestoresFocus(page, sheet, logLink, `${locale}/sheet/escape`);

    // FR-10: a second Ctrl+K on an open palette must not stack dialogs.
    await page.keyboard.press('Control+K');
    await expect(palette).toHaveCount(1);
    await page.keyboard.press('Control+K');
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(palette).toHaveCount(0);
  });
});

test('P5.T2 Content packs keyboard traversal and Escape focus return', async ({ browser }) => {
  await runLocaleMatrix(browser, async (page, locale) => {
    const labels = LABELS[locale];
    await enterApp(page, locale);
    await seedContentPacks(page, {
      quran: { active_source: 'installed', previous_version: '1.0.0' },
    });
    await page.goto('/settings');
    const section = page.locator('section[aria-labelledby="content-packs-title"]');
    await waitForSettled(page, section.getByRole('heading', { level: 3 }).first());

    // All three pack actions are reachable with real Tab presses. The settings
    // page has a long tab order, so target each named control instead of relying
    // on a full-page traversal that can wrap before reaching this section.
    await tabToNamedControl(page, labels.packImport, `${locale}/content-packs/import`, 120);
    await tabToNamedControl(page, labels.packRollback, `${locale}/content-packs/rollback`, 120);
    await tabToNamedControl(page, labels.packReset, `${locale}/content-packs/reset`, 120);

    // Keyboard activation opens the inspect-before-install modal; Escape closes
    // it and returns focus to the Import pack button that opened it.
    const imported = section.getByRole('button', { name: labels.packImport });
    await tabToNamedControl(page, labels.packImport, `${locale}/content-packs/import`, 120);
    await choosePack(page, '/tmp/packs/quran-1.2.0.rafiqpack');
    // Tab back to Import: the traversal assertions ended on the Reset button.
    await tabToNamedControl(page, labels.packImport, `${locale}/content-packs/import-again`, 120);
    await page.keyboard.press('Enter');
    const installDialog = page.getByRole('dialog', { name: labels.packInstallDialog });
    await expect(installDialog).toBeVisible();
    await expectEscapeRestoresFocus(
      page,
      installDialog,
      imported,
      `${locale}/content-packs/install/escape`,
    );

    // Escape must also work while an install is pending, keeping focus inside
    // the dialog and restoring it to the still-visible opener afterwards.
    await holdPackInstall(page);
    try {
      await imported.focus();
      await page.keyboard.press('Enter');
      await expect(installDialog).toBeVisible();
      await tabToNamedControl(
        page,
        labels.packInstall,
        `${locale}/content-packs/install/confirm`,
        120,
      );
      await page.keyboard.press('Enter');
      await expect
        .poll(async () => installDialog.evaluate((node) => node.contains(document.activeElement)))
        .toBe(true);
      const focused = await readFocus(page);
      expect(focused.tag, `pending dialog lost focus (${describeFocus(focused)})`).not.toBe('body');
      await expectEscapeRestoresFocus(
        page,
        installDialog,
        imported,
        `${locale}/content-packs/install/mid-action`,
      );
    } finally {
      await page.evaluate(() => {
        (window as unknown as TauriWindow).__A11Y_RELEASE_INSTALL__ = true;
      });
    }
  });
});
