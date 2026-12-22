import { expect, test, type Page } from '@playwright/test';

/** Collects page errors and console errors, which a smoke test should never see. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

// ST-08: the built site loads, starts the engine worker, and the Rust core
// compiled to WebAssembly formats a price.
test('ST-08 the built site loads and the Rust engine answers', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/engine');
  await expect(page.getByRole('heading', { level: 1, name: 'Food Order: engine check' })).toBeVisible();
  await expect(page.getByTestId('engine-status')).toHaveText('Engine ready', { timeout: 20_000 });
  await expect(page.getByText('Rust core compiled to WebAssembly, loaded')).toBeVisible();
  await expect(page.getByTestId('core-price')).toHaveText('RM 12.90');
  expect(errors).toEqual([]);
});

// AS-06 in a real browser: a first visit sets out the sample centre through
// the worker, the Rust core and IndexedDB, and a stall's menu opens.
test('ST-08 a first visit shows the sample stalls and a stall menu opens', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Stalls' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Kak Nor's Nasi Lemak/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/6 stalls · \d open now/)).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search stalls and dishes' }).fill('satay');
  await expect(page.getByRole('link', { name: /min · RM/ })).toHaveCount(1);
  await page.getByRole('link', { name: /Pak Mat Satay/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Pak Mat Satay' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('ST-08 deep links load the app', async ({ page }) => {
  await page.goto('/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
});
