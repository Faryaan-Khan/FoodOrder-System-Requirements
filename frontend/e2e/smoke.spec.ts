import { expect, test } from '@playwright/test';

// ST-08 walking skeleton: the built site loads, starts the engine worker, and
// the Rust core compiled to WebAssembly formats a price.
test('ST-08 the built site loads and the Rust engine answers', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Food Order: engine check' })).toBeVisible();
  await expect(page.getByTestId('engine-status')).toHaveText('Engine ready', { timeout: 20_000 });
  await expect(page.getByText('Rust core compiled to WebAssembly, loaded')).toBeVisible();
  await expect(page.getByTestId('core-price')).toHaveText('RM 12.90');
  expect(errors).toEqual([]);
});

test('ST-08 deep links load the app', async ({ page }) => {
  await page.goto('/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
});
