import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test, type Page } from '@playwright/test';

const STALL = "Kak Nor's Nasi Lemak";
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core'), 'utf8');

/**
 * The stalls keep Malaysian opening hours, so the page and the engine worker
 * both start at noon on a Tuesday, whatever time the test runs. Playwright's
 * own clock doesn't reach workers.
 */
const NOON = `{
  const RealDate = Date;
  const ahead = RealDate.parse('2026-12-22T04:00:00Z') - RealDate.now();
  globalThis.Date = class extends RealDate {
    constructor(...args) { args.length ? super(...args) : super(RealDate.now() + ahead); }
    static now() { return RealDate.now() + ahead; }
  };
}\n`;

async function openSampleCentre(page: Page) {
  await page.addInitScript(NOON);
  await page.route(/\/assets\/worker-.*\.js$/, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: NOON + (await response.text()) });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Load sample centre' }).click({ timeout: 30_000 });
  await expect(page.getByRole('heading', { level: 1, name: 'Medan Selera Seri Pagi' })).toBeVisible();
}

async function axeViolations(page: Page) {
  await page.evaluate(axeSource);
  return page.evaluate(async () => {
    const result = await (
      window as unknown as { axe: { run: () => Promise<{ violations: { id: string }[] }> } }
    ).axe.run();
    return result.violations.map(
      (v) => `${v.id}: ${(v as unknown as { nodes: { target: string[] }[] }).nodes[0]?.target.join(' ')}`,
    );
  });
}

// Reduced motion, so axe reads every page at full opacity rather than mid-fade.
test.use({ reducedMotion: 'reduce' });

// ST-03 (FR04 fit 1; FR05 fit 3, 4; FR13 fit 1; FR09 fit 1): the whole order,
// in a real browser on the production build with the Rust core.
test('ST-03 a customer customises a dish, edits the cart and places an order', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const nav = page.getByRole('navigation', { name: 'Main' });
  await openSampleCentre(page);

  // Signed out, a dish can already go in the cart.
  await page.locator('main a', { hasText: STALL }).first().click();
  await page.getByRole('link', { name: /^Nasi lemak ayam goreng/ }).click();
  const add = page.getByRole('button', { name: /^Add \d+ for/ });
  await expect(add).toBeDisabled();
  await page.getByRole('radio', { name: 'Medium' }).check();
  await page.getByRole('radio', { name: /Fried egg/ }).check();
  await expect(add).toHaveText('Add 1 for RM 14.00');
  expect(await axeViolations(page)).toEqual([]);
  await add.click();
  await expect(page.getByRole('heading', { level: 1, name: STALL })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Cart 1 dish' })).toBeVisible();

  await nav.getByRole('link', { name: /^Cart/ }).click();
  // The dish page is still fading out for a moment, with the same button on it.
  await expect(page.locator('main [data-route-key]')).toHaveCount(1);
  await page.getByRole('button', { name: 'One more Nasi lemak ayam goreng' }).click();
  await expect(page.getByText('Your total is RM 31.50.')).toBeAttached();
  expect(await axeViolations(page)).toEqual([]);
  await page.reload();
  await expect(page.getByText('Your total is RM 31.50.')).toBeAttached({ timeout: 15_000 });

  // Checkout asks for a sign-in and comes back.
  await page.getByRole('link', { name: 'Go to checkout' }).click();
  await page
    .getByRole('button', { name: /, Customer$/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Checkout' })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('input[name="address"]').first()).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Cash on delivery' })).toBeChecked();
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: 'Place order, RM 31.50' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Order A001' })).toBeVisible();
  await expect(page.getByText(/^Should arrive about/)).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Cart', exact: true })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('link', { name: 'Your orders' }).click();
  await expect(page.getByRole('list', { name: 'Your orders' }).getByRole('listitem').first()).toContainText(
    'Order A001',
  );
  expect(errors).toEqual([]);
});

// FR09 fit 2: the card rules come from the Rust core loaded in the page itself,
// so the card never goes to the engine worker.
test('ST-03 the practice card is checked in the page before the order goes in', async ({ page }) => {
  await openSampleCentre(page);
  await page.locator('main a', { hasText: STALL }).first().click();
  await page.getByRole('link', { name: /^Teh tarik/ }).click();
  await page.getByRole('radio', { name: 'Hot' }).check();
  await page.getByRole('radio', { name: 'Normal' }).check();
  await page.getByRole('button', { name: /^Add 1 for/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: STALL })).toBeVisible();
  await page.goto('/checkout');
  await page
    .getByRole('button', { name: /, Customer$/ })
    .first()
    .click({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('radio', { name: 'Practice card' }).check({ timeout: 15_000 });
  await page.getByLabel('Card number').fill('4242 4242 4242 4241');
  await page.getByLabel('Expiry date').fill('08/29');
  await page.getByLabel('Security code').fill('123');
  await page.getByRole('button', { name: /^Place order/ }).click();
  await expect(page.getByText('Check the card number. A digit looks wrong.')).toBeVisible();
  await page.getByLabel('Card number').fill('4242 4242 4242 4242');
  await page.getByRole('button', { name: /^Place order/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Order A001' })).toBeVisible();
  await expect(page.getByText('Practice card, no money taken')).toBeVisible();
});

// FR08 fit 1 on a phone: a slip of the thumb on minus can't lose the dish.
test('ST-03 minus at one asks before the dish leaves the cart', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSampleCentre(page);
  await page.locator('main a', { hasText: STALL }).first().click();
  await page.getByRole('link', { name: /^Teh tarik/ }).click();
  await page.getByRole('radio', { name: 'Hot' }).check();
  await page.getByRole('radio', { name: 'Normal' }).check();
  await page.getByRole('button', { name: /^Add 1 for/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: STALL })).toBeVisible();
  await page.goto('/cart');

  const more = page.getByRole('button', { name: 'One more Teh tarik' });
  // At one, minus is named for what it does.
  const minusAtOne = page.getByRole('button', { name: 'Remove Teh tarik' }).first();
  await more.click({ timeout: 15_000 });
  await page.getByRole('button', { name: 'One less Teh tarik' }).click();
  await minusAtOne.click();
  await expect(page.getByText('Take Teh tarik off your order?')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Keep it' })).toBeFocused();
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Keep it' }).click();
  await expect(more).toBeVisible();

  await minusAtOne.click();
  await page.getByRole('button', { name: 'Take it off' }).click();
  await expect(more).toHaveCount(0);
});

// NFR01 fit 2, NFR02: on v0.5.0 the stall page never left after its order pad
// had a dish in it, and the cart opened below it, off the screen.
test('ST-03 on a laptop every page leaves and the next one opens at the top', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1427, height: 700 });
  const blocked: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text())) blocked.push(message.text());
  });
  await openSampleCentre(page);
  const pages = page.locator('main [data-route-key]');
  const takesOver = async () => {
    // While both are there, the leaving page takes no room.
    const top = await pages.last().evaluate((el) => (el as HTMLElement).offsetTop);
    expect(top).toBe(0);
    await expect(pages).toHaveCount(1);
  };
  const opensAtTheTop = async (heading: string) => {
    await takesOver();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeInViewport();
  };

  await page.locator('main a', { hasText: STALL }).first().click();
  await opensAtTheTop(STALL);
  await page.getByRole('link', { name: /^Teh tarik/ }).click();
  await opensAtTheTop('Teh tarik');
  await page.getByRole('radio', { name: 'Hot' }).check();
  await page.getByRole('radio', { name: 'Normal' }).check();
  // Adding goes back to the menu, where you were in it.
  await page.getByRole('button', { name: /^Add 1 for/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: STALL })).toBeAttached();
  await takesOver();
  await page.locator('main a[href="/cart"]:visible').click();
  await opensAtTheTop('Cart');
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: STALL })).toBeAttached();
  await takesOver();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Settings' }).click();
  await opensAtTheTop('Settings');
  expect(blocked).toEqual([]);
});
