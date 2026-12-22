import { expect, test } from '@playwright/test';

// ST-13: the sample centre stays in the browser that loaded it (FR21 fit 4,
// NFR04 fit 5). Two Playwright contexts have separate storage, like two
// browsers on two devices.
test('ST-13 the sample centre stays in the browser that loaded it', async ({ browser }) => {
  const first = await browser.newContext();
  const here = await first.newPage();
  await here.goto('/');
  await expect(here.getByRole('heading', { level: 1, name: 'Open your hawker centre' })).toBeVisible({
    timeout: 30_000,
  });
  await here.getByRole('button', { name: 'Load sample centre' }).click();
  await expect(here.locator('main a[href^="/stalls/"]')).toHaveCount(6, { timeout: 30_000 });
  await here.goto('/sign-in');
  const samples = here.getByRole('region', { name: 'Sample sign-ins' });
  await expect(samples).toBeVisible();
  const customer = samples.getByRole('listitem').filter({ hasText: 'Customer' }).first();
  const email = await customer.locator('[data-sample="email"]').textContent();
  const password = ((await customer.locator('[data-sample="password"]').textContent()) ?? '').replace(/^Password /, '');

  const second = await browser.newContext();
  const elsewhere = await second.newPage();
  await elsewhere.goto('/');
  await expect(elsewhere.getByRole('heading', { level: 1, name: 'Open your hawker centre' })).toBeVisible({
    timeout: 30_000,
  });
  await expect(elsewhere.locator('a[href^="/stalls/"]')).toHaveCount(0);
  await elsewhere.goto('/sign-in');
  await expect(elsewhere.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  await expect(elsewhere.getByRole('region', { name: 'Sample sign-ins' })).toHaveCount(0);
  await elsewhere.getByLabel('Email').fill(email!.trim());
  await elsewhere.getByLabel('Password', { exact: true }).fill(password!.trim());
  await elsewhere.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(elsewhere.getByRole('alert')).toHaveText("That email and password don't match.");

  await first.close();
  await second.close();
});
