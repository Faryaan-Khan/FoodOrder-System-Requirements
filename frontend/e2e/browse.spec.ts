/// <reference lib="dom" />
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

// ST-02, design check on the shared plate: tapping a stall row lower down the
// list grows its plate into the stall header in one move. The header plate is
// there from the first frame, grows without jumping back, and stays solid
// while the rest of the page fades in around it.
test('ST-02 the stall plate grows from the tapped row into the stall header', async ({ page }) => {
  await page.goto('/');
  const rows = page.locator('main a[href^="/stalls/"]');
  await expect(rows).toHaveCount(6, { timeout: 30_000 });
  const row = rows.nth(4);
  await row.scrollIntoViewIfNeeded();
  const from = (await row.locator('[class*="_plate_"]').boundingBox())!;

  await page.evaluate(() => {
    type Sample = { t: number; width: number; top: number; opacity: number; plates: number };
    const samples: Sample[] = [];
    (window as unknown as { plateSamples: Sample[] }).plateSamples = samples;
    const start = performance.now();
    const tick = () => {
      const pageEl = document.querySelector('main [data-route-key]:not([inert])');
      const plates = pageEl ? Array.from(pageEl.querySelectorAll<HTMLElement>('header [class*="_plate_"]')) : [];
      const plate = plates[0];
      if (plate) {
        let opacity = 1;
        for (let el: HTMLElement | null = plate; el; el = el.parentElement) {
          opacity *= Number(getComputedStyle(el).opacity);
        }
        const box = plate.getBoundingClientRect();
        samples.push({ t: performance.now() - start, width: box.width, top: box.top, opacity, plates: plates.length });
      }
      if (performance.now() - start < 1500) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await row.click();
  await page.waitForTimeout(1600);

  const samples = await page.evaluate(
    () =>
      (
        window as unknown as {
          plateSamples: { t: number; width: number; top: number; opacity: number; plates: number }[];
        }
      ).plateSamples,
  );
  expect(samples.length).toBeGreaterThan(5);
  const final = samples.at(-1)!;
  // It starts from the row's size and grows to the header's, through sizes in between.
  expect(samples[0]!.width).toBeLessThan(final.width - 10);
  expect(Math.abs(samples[0]!.width - from.width)).toBeLessThan(12);
  expect(samples.some((s) => s.width > from.width + 4 && s.width < final.width - 4)).toBe(true);
  // One plate, solid all the way, and it never shrinks back on the way.
  for (const [i, s] of samples.entries()) {
    expect(s.plates).toBe(1);
    expect(s.opacity).toBeGreaterThan(0.99);
    if (i > 0) expect(s.width).toBeGreaterThanOrEqual(samples[i - 1]!.width - 1);
  }
});
