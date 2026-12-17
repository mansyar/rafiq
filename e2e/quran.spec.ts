import { expect, type Page, test } from '@playwright/test';
import { type AuditLocale, seedLocale, skipLabel } from './helpers/locale';
import { installMockTauri } from './helpers/mock-tauri';

async function openApp(page: Page, locale: AuditLocale): Promise<void> {
  await seedLocale(page, locale);
  await installMockTauri(page);
  await page.goto('/onboarding');
  await page.getByRole('button', { name: skipLabel(locale) }).click();
  await expect(page).toHaveURL('/');
}

async function isAyahInViewport(page: Page, ayah: number): Promise<boolean> {
  return page.locator(`[data-ayah="${ayah}"]`).evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return rect.top < window.innerHeight && rect.bottom > 0;
  });
}

test.describe('Quran Reader', () => {
  test.beforeEach(async ({ page }) => {
    await installMockTauri(page);
    await page.goto('/onboarding');
    await page.getByRole('button', { name: /skip/i }).click();
    await expect(page).toHaveURL('/');
  });

  test('lists 114 surahs and shows search count', async ({ page }) => {
    await page.goto('/quran');
    // List should contain 114 entries (mock returns full dataset)
    await expect(page.getByText(/114|surah/i).first()).toBeVisible({ timeout: 5_000 });
    // The Bookmarks entry also links under /quran/; only surah links count.
    const items = page.locator('a[href^="/quran/"]:not([href="/quran/bookmarks"])');
    await expect(items.first()).toBeVisible();
    await expect(items).toHaveCount(114, { timeout: 10_000 });
  });

  test('search filters to matching surahs (Al-Faatiha)', async ({ page }) => {
    await page.goto('/quran');
    // Only surah links count — the bookmarks header also links under /quran/.
    const links = page.locator('a[href^="/quran/"]:not([href="/quran/bookmarks"])');
    // Start from the confirmed full list: a count of 1 would otherwise pass
    // both "< 114" and "> 0" before the 300ms search debounce even runs.
    await expect(links).toHaveCount(114, { timeout: 10_000 });
    const input = page
      .locator('#quran-search, input[type="search"], input[placeholder*="Search" i]')
      .first();
    await expect(input).toBeVisible();
    await input.fill('Al-Faatiha');
    // Observe the debounced result list instead of sleeping 400 ms: the links
    // must drop below the full 114-surah list once filtering has applied.
    await expect.poll(() => links.count(), { timeout: 10_000 }).toBeLessThan(114);
    await expect.poll(() => links.count()).toBeGreaterThan(0);
    // Result should include Al-Faatiha (id 1) — transliteration is Al-Faatiha in dataset
    await expect(page.getByText(/Al-Faatiha/i).first()).toBeVisible();
  });

  test('reader shows surah with Arabic, translation toggle and nav', async ({ page }) => {
    await page.goto('/quran/1');
    // Surah 1 header and Arabic visible — reader uses region title; check transliteration + any Arabic ayah text
    await expect(page.getByText(/Al-Faatiha/i).first()).toBeVisible({ timeout: 5_000 });
    await expect(page.getByText(/Ayah 1/).first()).toBeVisible({ timeout: 5_000 });
    // Translation toggles sahih/clear/kemenag — click Clear
    const clearBtn = page.getByRole('button', { name: /clear/i }).first();
    if (await clearBtn.isVisible().catch(() => false)) {
      await clearBtn.click();
      await expect(clearBtn).toHaveAttribute('aria-pressed', 'true');
    }
    // Follow the reader's own "next surah" link instead of a second page.goto.
    // It is a client-side route transition: no second full document load and no
    // second 5.5 MB mock bootstrap, which is what consumed the 30 s test budget
    // on the constrained 2-worker macOS CI shard.
    await page.getByRole('link', { name: '2 →', exact: true }).click();
    await expect(page).toHaveURL(/\/quran\/2$/);
    // Bismillah gated: surah 1 and 9 hide, 2 shows — check 2 has Bismillah text
    await expect(page.getByText(/بِسْمِ/).first()).toBeVisible({ timeout: 5_000 });
    // Nav prev/next on surah 2
    await expect(page.getByRole('link', { name: /1|prev/i }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: /3|next/i }).first()).toBeVisible();
  });

  test('persisted translation survives reload', async ({ page }) => {
    await page.goto('/quran/1');
    await page
      .getByRole('button', { name: /kemenag/i })
      .first()
      .waitFor({ timeout: 5_000 });
    await page
      .getByRole('button', { name: /kemenag/i })
      .first()
      .click();
    await expect(page.getByRole('button', { name: /kemenag/i }).first()).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.reload();
    await expect(page.getByRole('button', { name: /kemenag/i }).first()).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

test.describe('Quran search', () => {
  test('unified surah and ayah results navigate to the reader jump target', async ({ page }) => {
    await openApp(page, 'en');
    await page.goto('/quran');
    const input = page.locator('#quran-search');
    await expect(input).toBeVisible();
    await input.fill('Yusuf');

    const surahSection = page.locator('section[aria-labelledby="quran-search-surahs"]');
    await expect(surahSection.getByRole('heading', { name: 'Surahs', exact: true })).toBeVisible();
    await expect(surahSection.locator('a[href="/quran/12"]')).toContainText('Yusuf');

    const ayahSection = page.locator('section[aria-labelledby="quran-search-ayahs"]');
    await expect(ayahSection.getByRole('heading', { name: 'Ayahs', exact: true })).toBeVisible();
    const ayahLink = ayahSection.locator('a[href="/quran/12?ayah=4"]');
    await expect(ayahLink).toBeVisible({ timeout: 10_000 });
    await expect(ayahLink).toContainText('12:4');
    await expect(ayahSection.locator('ul[aria-label="Ayahs"]')).toBeVisible();

    await ayahLink.click();
    await expect(page).toHaveURL(/\/quran\/12\?ayah=4$/);
    await expect(page.locator('[data-ayah="4"]')).toBeVisible({ timeout: 10_000 });
    await expect.poll(() => isAyahInViewport(page, 4), { timeout: 10_000 }).toBe(true);
  });

  test('shows the full surah list when the query drops below two characters', async ({ page }) => {
    await openApp(page, 'en');
    await page.goto('/quran');
    const surahLinks = page.locator('a[href^="/quran/"]:not([href="/quran/bookmarks"])');
    await expect(surahLinks).toHaveCount(114, { timeout: 10_000 });

    const input = page.locator('#quran-search');
    await input.fill('Yusuf');
    await expect(page.locator('a[href*="?ayah="]').first()).toBeVisible({ timeout: 10_000 });

    await input.fill('Y');
    await expect(page.locator('#quran-search-surahs')).toHaveCount(0);
    await expect(page.locator('#quran-search-ayahs')).toHaveCount(0);
    await expect(page.locator('a[href*="?ayah="]')).toHaveCount(0);
    await expect(surahLinks).toHaveCount(114, { timeout: 10_000 });
    await expect(page.getByText(/No results for/)).toHaveCount(0);
  });

  test('omits the empty section for single-section results', async ({ page }) => {
    await openApp(page, 'en');
    await page.goto('/quran');
    const input = page.locator('#quran-search');

    await input.fill('cow');
    const ayahSection = page.locator('section[aria-labelledby="quran-search-ayahs"]');
    await expect(ayahSection.getByRole('heading', { name: 'Ayahs', exact: true })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.locator('#quran-search-surahs')).toHaveCount(0);
    const ayahLinks = ayahSection.locator('a[href*="?ayah="]');
    await expect(ayahLinks).toHaveCount(9, { timeout: 10_000 });
    await expect(ayahSection.locator('a[href="/quran/2?ayah=67"]')).toBeVisible();

    await input.fill('Al-Faatiha');
    const surahSection = page.locator('section[aria-labelledby="quran-search-surahs"]');
    await expect(surahSection.getByRole('heading', { name: 'Surahs', exact: true })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.locator('#quran-search-ayahs')).toHaveCount(0);
    await expect(surahSection.locator('a[href="/quran/1"]')).toBeVisible();
  });

  test('shows the refine note and caps ayah rows at 50 for broad matches', async ({ page }) => {
    await openApp(page, 'en');
    await page.goto('/quran');
    await page.locator('#quran-search').fill('Allah');

    const ayahSection = page.locator('section[aria-labelledby="quran-search-ayahs"]');
    await expect(ayahSection.getByRole('heading', { name: 'Ayahs', exact: true })).toBeVisible({
      timeout: 10_000,
    });
    await expect(ayahSection.locator('a[href*="?ayah="]')).toHaveCount(50, { timeout: 10_000 });
    await expect(
      ayahSection.getByText('Showing first 50 of 2273 — refine your search', { exact: true }),
    ).toBeVisible();
    await expect(page.locator('#quran-search-surahs')).toHaveCount(0);
  });

  test('shows the localized empty state in English', async ({ page }) => {
    await openApp(page, 'en');
    await page.goto('/quran');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.locator('#quran-search').fill('zzzz');
    await expect(page.getByRole('status').filter({ hasText: 'No results for “zzzz”' })).toBeVisible(
      { timeout: 10_000 },
    );
    await expect(page.locator('#quran-search-surahs')).toHaveCount(0);
    await expect(page.locator('#quran-search-ayahs')).toHaveCount(0);
    await expect(page.locator('a[href*="?ayah="]')).toHaveCount(0);
  });

  test('shows the localized empty state in Indonesian', async ({ page }) => {
    await openApp(page, 'id');
    await page.goto('/quran');
    await expect(page.locator('html')).toHaveAttribute('lang', 'id');
    await page.locator('#quran-search').fill('zzzz');
    await expect(
      page.getByRole('status').filter({ hasText: 'Tidak ada hasil untuk “zzzz”' }),
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('#quran-search-surahs')).toHaveCount(0);
    await expect(page.locator('#quran-search-ayahs')).toHaveCount(0);
    await expect(page.locator('a[href*="?ayah="]')).toHaveCount(0);
  });

  test('Arabic ayah excerpts expose lang and rtl direction', async ({ page }) => {
    await openApp(page, 'en');
    await page.goto('/quran');
    await page.locator('#quran-search').fill('الرحمن');

    const ayahSection = page.locator('section[aria-labelledby="quran-search-ayahs"]');
    const firstRow = ayahSection.locator('li').first();
    await expect(firstRow).toBeVisible({ timeout: 10_000 });
    await expect(firstRow.locator('a[href="/quran/1?ayah=1"]')).toBeVisible();
    await expect(firstRow.getByText('Arabic', { exact: true })).toBeVisible();
    const arabic = firstRow.locator('p[lang="ar"][dir="rtl"]');
    await expect(arabic).toBeVisible();
    await expect(arabic).toHaveClass(/font-arabic/);
    const mark = arabic.locator('mark').first();
    await expect(mark).toBeVisible();
    await expect(mark).toHaveAttribute('lang', 'ar');
    await expect(mark).toHaveAttribute('dir', 'rtl');
  });
});
