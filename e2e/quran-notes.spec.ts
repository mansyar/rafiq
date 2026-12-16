import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { installMockTauri } from './helpers/mock-tauri';

const FIXTURE_MP3 = readFileSync(path.join('e2e', 'fixtures', 'silence.mp3'));
const MOCK_MP3_URL = /\/tmp\/mock\/recitation\/(?:[1-9]|10)\.mp3$/;

type MockState = {
  quranBookmarks: Array<{ surah_id: number; ayah_number: number; note: string | null }>;
  quranSurahNotes: Array<{ surah_id: number; note: string }>;
  quranProgress: Array<{ surah_id: number; last_ayah: number }>;
};

async function openApp(page: Page) {
  await installMockTauri(page);
  await page.goto('/onboarding');
  await page.getByRole('button', { name: /skip/i }).click();
  await expect(page).toHaveURL('/');
}

async function mockState(page: Page): Promise<MockState> {
  return page.evaluate(() => {
    const raw = localStorage.getItem('rafiq:e2e:mock');
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      quranBookmarks: parsed.quranBookmarks ?? [],
      quranSurahNotes: parsed.quranSurahNotes ?? [],
      quranProgress: parsed.quranProgress ?? [],
    };
  });
}

async function bookmarkAyah(page: Page, surahId: number, ayah: number) {
  await page.goto(`/quran/${surahId}`);
  const control = page.getByTestId(`ayah-bookmark-controls-${ayah}`);
  await control.getByRole('button', { name: `Bookmark ayah ${ayah}`, exact: true }).click();
  await expect(
    control.getByRole('button', { name: `Remove bookmark for ayah ${ayah}`, exact: true }),
  ).toBeVisible();
}

/**
 * Seed a bookmark through the mock IPC instead of rendering a whole surah.
 * The 286-ayah Al-Baqara render is the expensive step that made this suite's
 * reload test exceed its 30 s budget on the constrained 2-worker CI shard;
 * setup state does not need that DOM.
 */
async function seedBookmark(page: Page, surahId: number, ayah: number): Promise<void> {
  await page.evaluate(
    async ({ surahId, ayah }) => {
      const invoke = (
        window as unknown as {
          __TAURI_INTERNALS__?: { invoke: (cmd: string, args?: unknown) => Promise<unknown> };
        }
      ).__TAURI_INTERNALS__!.invoke;
      await invoke('add_quran_bookmark', { surahId, ayahNumber: ayah });
    },
    { surahId, ayah },
  );
}

async function isAyahInViewport(page: Page, ayah: number) {
  return page.locator(`[data-ayah="${ayah}"]`).evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return rect.top < window.innerHeight && rect.bottom > 0;
  });
}

test.describe('Quran bookmarks, notes, and reading progress', () => {
  test('bookmark persists across reload', async ({ page }) => {
    await openApp(page);
    await bookmarkAyah(page, 1, 2);

    await page.reload();
    const control = page.getByTestId('ayah-bookmark-controls-2');
    await expect(
      control.getByRole('button', { name: 'Remove bookmark for ayah 2', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  test('ayah note roundtrips add, edit, and clear while the bookmark survives', async ({
    page,
  }) => {
    await openApp(page);
    await bookmarkAyah(page, 1, 3);

    const control = page.getByTestId('ayah-bookmark-controls-3');
    await control.getByRole('button', { name: 'Edit note for ayah 3', exact: true }).click();
    let dialog = page.getByTestId('quran-note-dialog');
    await dialog.getByRole('textbox').fill('Reflect on the guidance in this ayah');
    await dialog.getByRole('button', { name: 'Save note', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(
      control.getByRole('button', { name: 'Edit note for ayah 3', exact: true }),
    ).toBeVisible();
    await expect(control.getByText('Note', { exact: true })).toBeVisible();

    await page.reload();
    await expect(control.getByText('Note', { exact: true })).toBeVisible();
    await control.getByRole('button', { name: 'Edit note for ayah 3', exact: true }).click();
    dialog = page.getByTestId('quran-note-dialog');
    await expect(dialog.getByRole('textbox')).toHaveValue('Reflect on the guidance in this ayah');
    await dialog.getByRole('textbox').fill('Updated reflection');
    await dialog.getByRole('button', { name: 'Save note', exact: true }).click();
    await expect(dialog).toBeHidden();

    await control.getByRole('button', { name: 'Edit note for ayah 3', exact: true }).click();
    dialog = page.getByTestId('quran-note-dialog');
    await expect(dialog.getByRole('textbox')).toHaveValue('Updated reflection');
    await dialog.getByRole('button', { name: 'Clear note', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(control.getByText('Note', { exact: true })).toBeHidden();
    await expect(
      control.getByRole('button', { name: 'Remove bookmark for ayah 3', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');

    await page.reload();
    await expect(control.getByText('Note', { exact: true })).toBeHidden();
    await expect(
      control.getByRole('button', { name: 'Remove bookmark for ayah 3', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');

    await page.reload();
    await expect(
      page
        .getByTestId('ayah-bookmark-controls-3')
        .getByRole('button', { name: 'Edit note for ayah 3', exact: true }),
    ).toBeVisible();
  });

  test('ayah notes round-trip astral Unicode across a reload', async ({ page }) => {
    await openApp(page);
    await bookmarkAyah(page, 1, 4);

    const control = page.getByTestId('ayah-bookmark-controls-4');
    await control.getByRole('button', { name: 'Edit note for ayah 4', exact: true }).click();
    const dialog = page.getByTestId('quran-note-dialog');
    await dialog.getByRole('textbox').fill('Moonlight 🌙 over the guidance');
    await dialog.getByRole('button', { name: 'Save note', exact: true }).click();
    await expect(dialog).toBeHidden();

    await page.reload();
    await control.getByRole('button', { name: 'Edit note for ayah 4', exact: true }).click();
    await expect(dialog.getByRole('textbox')).toHaveValue('Moonlight 🌙 over the guidance');
  });

  test('surah note roundtrips through the reader and the bookmarks view', async ({ page }) => {
    await openApp(page);
    await bookmarkAyah(page, 1, 2);

    await page.getByRole('button', { name: 'Add surah note', exact: true }).click();
    const dialog = page.getByTestId('quran-surah-note-dialog');
    await dialog.getByRole('textbox').fill('Opening surah study note');
    await dialog.getByRole('button', { name: 'Save note', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Surah note saved', { exact: true })).toBeVisible();

    await page.goto('/quran/bookmarks');
    await expect(page.locator('#page-quran-bookmarks')).toHaveText('Bookmarks');
    await expect(page.getByText('Opening surah study note', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Edit note Al-Faatiha$/ })).toBeVisible();
  });

  test('bookmarks view navigates, groups, jumps, and deletes', async ({ page }) => {
    await openApp(page);
    await page.goto('/quran/bookmarks');
    await expect(page.getByText('No bookmarks yet', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Browse the Quran', exact: true })).toHaveAttribute(
      'href',
      '/quran',
    );

    await bookmarkAyah(page, 1, 2);
    // Seed 2:255 without a second full Al-Baqara render; the jump below still
    // renders that surah once to prove the deep-link lands on the ayah.
    await seedBookmark(page, 2, 255);

    await page.goto('/quran/bookmarks');
    await expect(page.getByTestId('bookmark-1:2')).toBeVisible();
    await expect(page.getByTestId('bookmark-2:255')).toBeVisible();
    await expect(page.getByRole('heading', { name: /^1\. Al-Faatiha/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /^2\. Al-Baqara/ })).toBeVisible();

    const jump = page.getByRole('link', { name: 'Jump to Al-Baqara ayah 255', exact: true });
    await expect(jump).toHaveAttribute('href', '/quran/2?ayah=255');
    await jump.click();
    await expect(page).toHaveURL(/\/quran\/2\?ayah=255$/);
    await expect.poll(() => isAyahInViewport(page, 255)).toBe(true);

    await page.goto('/quran/bookmarks');
    await expect(page.getByRole('button', { name: /^Add surah note Al-Faatiha$/ })).toBeVisible();
    await page.getByRole('button', { name: /^Add surah note Al-Faatiha$/ }).click();
    const surahDialog = page.getByTestId('quran-surah-note-dialog');
    await surahDialog.getByRole('textbox').fill('Saved on the bookmarks page');
    await surahDialog.getByRole('button', { name: 'Save note', exact: true }).click();
    await expect(surahDialog).toBeHidden();
    await expect(page.getByText('Saved on the bookmarks page', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Edit note Al-Faatiha$/ })).toBeVisible();

    await page
      .getByRole('button', { name: 'Delete bookmark for Al-Baqara ayah 255', exact: true })
      .click();
    await expect(page.getByTestId('bookmark-2:255')).toBeHidden();
    await page.reload();
    await expect(page.getByTestId('bookmark-2:255')).toBeHidden();
    await expect(page.getByTestId('bookmark-1:2')).toBeVisible();

    const state = await mockState(page);
    expect(state.quranBookmarks.map((b) => `${b.surah_id}:${b.ayah_number}`)).toEqual(['1:2']);
  });

  test('reading progress becomes a Continue pill and only jumps when clicked', async ({ page }) => {
    await openApp(page);
    await page.goto('/quran/2');
    await page.locator('[data-ayah="10"]').evaluate((element) => {
      element.scrollIntoView({ block: 'start' });
    });

    await expect
      .poll(async () => (await mockState(page)).quranProgress.length, { timeout: 5000 })
      .toBe(1);
    const [{ last_ayah: storedAyah }] = (await mockState(page)).quranProgress;
    expect(storedAyah).toBeGreaterThan(1);

    await page.goto('/quran/2');
    const pill = page.getByTestId('quran-continue');
    await expect(pill).toBeVisible();
    await expect(pill).toHaveText(`Continue at ayah ${storedAyah}`);
    expect(await isAyahInViewport(page, storedAyah)).toBe(false);

    await page.goto('/quran');
    const continueCard = page.getByTestId('quran-list-continue');
    await expect(continueCard).toBeVisible();
    await expect(continueCard).toHaveAttribute('href', `/quran/2?ayah=${storedAyah}`);
    await continueCard.click();
    await expect(page).toHaveURL(new RegExp(`/quran/2\\?ayah=${storedAyah}$`));
    await expect.poll(() => isAyahInViewport(page, storedAyah), { timeout: 10_000 }).toBe(true);
  });

  test('recitation follow-scroll does not write reading progress', async ({ page }) => {
    await openApp(page);
    // Repeat the short fixture so playback stays active across the debounce window.
    const longMp3 = Buffer.concat(Array.from({ length: 40 }, () => FIXTURE_MP3));
    await page.route(MOCK_MP3_URL, (route) =>
      route.fulfill({ body: longMp3, contentType: 'audio/mpeg' }),
    );
    await page.addInitScript(() => {
      const internals = (
        window as unknown as {
          __TAURI_INTERNALS__?: {
            invoke: (cmd: string, args?: unknown, opts?: unknown) => Promise<unknown>;
          };
        }
      ).__TAURI_INTERNALS__;
      if (!internals) return;
      const wrapped = internals.invoke.bind(internals);
      (window as unknown as { __PROGRESS_CALLS__: number }).__PROGRESS_CALLS__ = 0;
      internals.invoke = (cmd, args, opts) => {
        if (cmd === 'report_quran_progress') {
          (window as unknown as { __PROGRESS_CALLS__: number }).__PROGRESS_CALLS__++;
        }
        return wrapped(cmd, args, opts);
      };
    });

    await page.goto('/quran/1');
    const player = page.locator('[aria-label="Recitation player"]');
    // Click Play without Playwright's auto-scroll: the reader must start in
    // follow mode with ayah 1 already in view.
    await player
      .getByRole('button', { name: 'Play', exact: true })
      .evaluate((element) => (element as HTMLElement).click());
    await expect(player.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
    await expect(page.getByTestId('jump-to-recitation')).toBeHidden();

    // Wait for the passive scroll listener to observe each step (one frame)
    // instead of a fixed 100 ms sleep.
    for (let step = 0; step < 12; step += 1) {
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            window.scrollBy(0, 2);
            requestAnimationFrame(() => resolve());
          }),
      );
    }
    // The 800 ms progress debounce is restarted on every scroll step, so the
    // window must be measured from the last step — not from playback start.
    // Snapshot the audio position right after the loop, then wait for a full
    // debounce window of playback beyond it before asserting no write happened.
    const timeAfterScroll = await page.evaluate(() => {
      const audio = document.querySelector(
        '[data-testid="recitation-audio"]',
      ) as HTMLAudioElement | null;
      return audio?.currentTime ?? 0;
    });
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const audio = document.querySelector(
              '[data-testid="recitation-audio"]',
            ) as HTMLAudioElement | null;
            return audio?.currentTime ?? 0;
          }),
        { timeout: 10_000 },
      )
      .toBeGreaterThan(timeAfterScroll + 0.8);
    await expect(page.getByTestId('jump-to-recitation')).toBeHidden();
    expect(
      await page.evaluate(
        () => (window as unknown as { __PROGRESS_CALLS__: number }).__PROGRESS_CALLS__,
      ),
    ).toBe(0);

    await player
      .getByRole('button', { name: 'Stop', exact: true })
      .evaluate((element) => (element as HTMLElement).click());
    await page.locator('[data-ayah="5"]').evaluate((element) => {
      element.scrollIntoView({ block: 'start' });
    });
    await expect
      .poll(
        async () =>
          page.evaluate(
            () => (window as unknown as { __PROGRESS_CALLS__: number }).__PROGRESS_CALLS__,
          ),
        { timeout: 5000 },
      )
      .toBeGreaterThan(0);
  });
});
