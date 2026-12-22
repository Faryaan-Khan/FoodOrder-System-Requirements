import { expect, test } from '@playwright/test';

// FR22: a first visit follows the browser's language, the switch changes the
// words without a reload, and the choice outlives a reload on this device.
test.use({ locale: 'ms-MY' });

test('a Malay browser opens in Bahasa Melayu and keeps a switch to English', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ms');
  await expect(page.getByRole('heading', { level: 1, name: 'Buka pusat penjaja anda' })).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole('button', { name: 'Muatkan pusat contoh' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Medan Selera Seri Pagi' })).toBeVisible();

  const search = page.getByRole('searchbox', { name: 'Cari gerai atau hidangan' });
  await search.fill('mee');
  let loads = 0;
  page.on('load', () => loads++);
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('searchbox', { name: 'Search stalls or dishes' })).toHaveValue('mee');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(loads).toBe(0);

  await page.reload();
  await expect(page.getByRole('link', { name: 'Stalls', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');
});
