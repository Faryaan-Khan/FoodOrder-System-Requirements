/// <reference lib="dom" />
import { expect, test, type Page } from '@playwright/test';

/** A fresh browser opens on set-up (FR21); load the sample centre to have stalls to browse. */
async function openSampleCentre(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Load sample centre' }).click({ timeout: 30_000 });
  await expect(page.getByRole('heading', { level: 1, name: 'Medan Selera Seri Pagi' })).toBeVisible();
}

// ST-02: a customer browses from the list into a menu, in a real browser on
// the production build. Loading the sample centre runs through the worker,
// the Rust core and IndexedDB (FR21).
test('ST-02 a customer browses from the stall list into a menu', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await openSampleCentre(page);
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

type PlateSample = { t: number; width: number; top: number; bottom: number; opacity: number; plates: number };

/** Records the current page's header plate on every frame for 1.5 s. */
async function samplePlate(page: Page) {
  await page.evaluate(() => {
    const samples: PlateSample[] = [];
    (window as unknown as { plateSamples: PlateSample[] }).plateSamples = samples;
    const start = performance.now();
    const tick = () => {
      const pageEl = document.querySelector('main [data-route-key]:not([inert])');
      const plates = pageEl ? Array.from(pageEl.querySelectorAll<HTMLElement>('header [data-plate]')) : [];
      const plate = plates[0];
      if (plate) {
        let opacity = 1;
        for (let el: HTMLElement | null = plate; el; el = el.parentElement) {
          opacity *= Number(getComputedStyle(el).opacity);
        }
        const box = plate.getBoundingClientRect();
        samples.push({
          t: performance.now() - start,
          width: box.width,
          top: box.top,
          bottom: box.bottom,
          opacity,
          plates: plates.length,
        });
      }
      if (performance.now() - start < 1500) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

async function plateSamples(page: Page) {
  await page.waitForTimeout(1600);
  return page.evaluate(() => (window as unknown as { plateSamples: PlateSample[] }).plateSamples);
}

/** One plate, solid all the way, growing from the row's size to the header's without shrinking back. */
function expectOneSolidPlateGrowing(samples: PlateSample[], fromWidth: number) {
  expect(samples.length).toBeGreaterThan(5);
  const final = samples.at(-1)!;
  expect(samples[0]!.width).toBeLessThan(final.width - 10);
  expect(Math.abs(samples[0]!.width - fromWidth)).toBeLessThan(12);
  expect(samples.some((s) => s.width > fromWidth + 4 && s.width < final.width - 4)).toBe(true);
  for (const [i, s] of samples.entries()) {
    expect(s.plates).toBe(1);
    expect(s.opacity).toBeGreaterThan(0.99);
    if (i > 0) expect(s.width).toBeGreaterThanOrEqual(samples[i - 1]!.width - 1);
  }
}

// ST-02, design check on the shared plate: tapping a stall row grows its plate
// into the stall header in one move. The header plate is there from the first
// frame, grows without jumping back, and stays solid while the rest of the
// page fades in around it.
test('ST-02 the stall plate grows from the tapped row into the stall header', async ({ page }) => {
  await openSampleCentre(page);
  const rows = page.locator('main a[href^="/stalls/"]');
  await expect(rows).toHaveCount(6, { timeout: 30_000 });
  const row = rows.nth(4);
  await row.scrollIntoViewIfNeeded();
  const from = (await row.locator('[data-plate]').boundingBox())!;

  await samplePlate(page);
  await row.click();
  expectOneSolidPlateGrowing(await plateSamples(page), from.width);
});

// ST-02 on a phone, far down the list: the plate starts where it was on screen
// and stays on screen all the way; the stall page opens at the top; Back
// returns to the same place in the list.
test('ST-02 from the bottom of a scrolled list on a phone, the plate stays on screen and Back returns there', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSampleCentre(page);
  const rows = page.locator('main a[href^="/stalls/"]');
  await expect(rows).toHaveCount(6, { timeout: 30_000 });
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const last = rows.last();
  await expect(last).toBeInViewport();
  const listScroll = await page.evaluate(() => window.scrollY);
  expect(listScroll).toBeGreaterThan(100);
  const headerAtList = await page.evaluate(() => {
    const w = window as unknown as { tapLog: string[] };
    w.tapLog = [];
    const t0 = performance.now();
    addEventListener('scroll', () =>
      w.tapLog.push(
        `${Math.round(performance.now() - t0)}ms y=${Math.round(scrollY)} h=${document.documentElement.scrollHeight}`,
      ),
    );
    return Math.round(document.querySelector('header')!.getBoundingClientRect().height);
  });
  console.log(`DBG header at list ${headerAtList}`);
  const from = (await last.locator('[data-plate]').boundingBox())!;
  const name = (await last.locator('[class*="_name_"]').textContent())!;

  await samplePlate(page);
  await last.click();
  const samples = await plateSamples(page);
  expectOneSolidPlateGrowing(samples, from.width);
  for (const s of samples) {
    expect(s.top).toBeGreaterThanOrEqual(-1);
    expect(s.bottom).toBeLessThanOrEqual(845);
  }
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  console.log(`DBG TAP ${await page.evaluate(() => (window as unknown as { tapLog: string[] }).tapLog.join(' ; '))}`);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  const before = await page.evaluate(() => {
    const w = window as unknown as { scrollLog: string[] };
    w.scrollLog = [];
    const t0 = performance.now();
    addEventListener('scroll', () =>
      w.scrollLog.push(
        `${Math.round(performance.now() - t0)}ms y=${Math.round(scrollY)} h=${document.documentElement.scrollHeight} pages=${document.querySelectorAll('[data-route-key]').length}`,
      ),
    );
    return document.documentElement.scrollHeight;
  });
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Medan Selera Seri Pagi' })).toBeVisible();
  const trace: string[] = [];
  for (let i = 0; i < 8; i++) {
    trace.push(
      await page.evaluate(
        () =>
          `y=${Math.round(window.scrollY)} h=${document.documentElement.scrollHeight} pages=${document.querySelectorAll('[data-route-key]').length} main=${Math.round(document.querySelector('main')!.getBoundingClientRect().height)} header=${Math.round(document.querySelector('header')!.getBoundingClientRect().height)}`,
      ),
    );
    await page.waitForTimeout(100);
  }
  const scrolls = await page.evaluate(() => (window as unknown as { scrollLog: string[] }).scrollLog.join(' ; '));
  console.log(`DBG listScroll=${listScroll} before=${before} ${trace.join(' | ')} SCROLLS ${scrolls}`);
  await expect(rows.last()).toBeInViewport();
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - listScroll), trace.join(' | ')).toBeLessThan(40);
});
