import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test, type Page } from '@playwright/test';

// AT-15 (FR22, NFR14): a first visit follows the browser's language, the
// switch works from the keyboard and changes the words without a reload, the
// choice outlives a reload, and the stall list and sign-in pass axe in Malay.
// Reduced motion, so axe reads every row at full opacity rather than mid-fade.
test.use({ locale: 'ms-MY', reducedMotion: 'reduce' });

const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core'), 'utf8');

async function axeViolations(page: Page) {
  await page.evaluate(axeSource);
  return page.evaluate(async () => {
    const result = await (
      window as unknown as { axe: { run: () => Promise<{ violations: { id: string }[] }> } }
    ).axe.run();
    // The rule id and the first offending element, so a failure says where to look.
    return result.violations.map(
      (v) => `${v.id}: ${(v as unknown as { nodes: { target: string[] }[] }).nodes[0]?.target.join(' ')}`,
    );
  });
}

test('AT-15 a Malay browser opens in Bahasa Melayu and switches by keyboard', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ms');
  await expect(page.getByRole('heading', { level: 1, name: 'Buka pusat penjaja anda' })).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole('button', { name: 'Muatkan pusat contoh' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Medan Selera Seri Pagi' })).toBeVisible();
  await expect(page.locator('main a[href^="/stalls/"]').first()).toBeVisible({ timeout: 30_000 });
  expect(await axeViolations(page)).toEqual([]);

  await page.goto('/sign-in');
  await expect(page.getByRole('heading', { level: 1, name: 'Log masuk' })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await page.goto('/');
  const search = page.getByRole('searchbox', { name: 'Cari gerai atau hidangan' });
  await search.fill('mee');
  let loads = 0;
  page.on('load', () => loads++);
  // Tab to the switch and press Enter, then Space back, as a keyboard user would.
  const toggle = page.getByRole('button', { name: /^BM, Bahasa Melayu/ });
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('searchbox', { name: 'Search stalls or dishes' })).toHaveValue('mee');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: /^EN, English/ })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ms');
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(loads).toBe(0);

  await page.reload();
  await expect(page.getByRole('link', { name: 'Stalls', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^EN, English/ })).toHaveText('EN');
});
