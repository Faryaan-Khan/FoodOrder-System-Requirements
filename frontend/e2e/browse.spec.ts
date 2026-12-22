import { expect, test } from '@playwright/test';

// ST-02: a customer browses from the list into a menu, in a real browser on
// the production build. The first visit also sets out the sample centre
// through the worker, the Rust core and IndexedDB (AS-06).
test('ST-02 a customer browses from the stall list into a menu', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Medan Selera Seri Pagi' })).toBeVisible();
  const rows = page.locator('main a[href^="/stalls/"]');
  await expect(rows).toHaveCount(6, { timeout: 30_000 });

  await page.getByRole('searchbox', { name: 'Search stalls or dishes' }).fill('satay');
  await expect(rows).toHaveCount(1);
  await expect(page.getByText(/^Has: Satay/)).toBeVisible();
  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(rows).toHaveCount(6);

  // The first row is the top-rated open stall (FR02 fit 1); its menu opens grouped by section (FR03 fit 1).
  const first = rows.first();
  const name = (await first.locator('[class*="_name_"]').textContent())!;
  await first.click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
  await expect(page.getByText(/^RM \d+\.\d\d$/).first()).toBeVisible();
  expect(errors).toEqual([]);
});
