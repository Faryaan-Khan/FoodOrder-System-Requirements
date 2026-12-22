import { expect, test } from '@playwright/test';

// ST-01: a visitor registers, signs out and signs back in (FR01 fit 1, 3).
test('ST-01 a visitor registers, the session survives a reload, and only the right password signs in', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const nav = page.getByRole('navigation', { name: 'Main' });

  await page.goto('/');
  await page.getByRole('button', { name: 'Load sample centre' }).click({ timeout: 30_000 });
  await expect(page.getByRole('heading', { level: 1, name: 'Medan Selera Seri Pagi' })).toBeVisible();

  await nav.getByRole('link', { name: 'Sign in' }).click();
  await page.getByRole('link', { name: 'Create account' }).click();
  await page.getByLabel('Your name').fill('Aisyah');
  await page.getByLabel('Email').fill('aisyah@example.com');
  await page.getByLabel('Password', { exact: true }).fill('correct horse');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(nav.getByRole('link', { name: 'Account' })).toBeVisible({ timeout: 15_000 });

  // The session belongs to this tab and survives a reload.
  await page.reload();
  await expect(nav.getByRole('link', { name: 'Account' })).toBeVisible({ timeout: 15_000 });

  await nav.getByRole('link', { name: 'Account' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Aisyah' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(nav.getByRole('link', { name: 'Sign in' })).toBeVisible();

  await nav.getByRole('link', { name: 'Sign in' }).click();
  await page.getByLabel('Email').fill('aisyah@example.com');
  await page.getByLabel('Password', { exact: true }).fill('wrong horse');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText("That email and password don't match.");

  await page.getByLabel('Password', { exact: true }).fill('correct horse');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(nav.getByRole('link', { name: 'Account' })).toBeVisible({ timeout: 15_000 });
  expect(errors).toEqual([]);
});
