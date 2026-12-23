import charKwayTeow from '../assets/dishes/char-kway-teow.jpg';
import satay from '../assets/dishes/satay.jpg';
import satayLarge from '../assets/dishes/satay-large.jpg';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { manualClock } from '../engine/clock';
import { axeViolations } from '../test/axe';
import { renderApp, startTestEngine, stopTestEngines } from '../test/renderApp';

afterEach(() => {
  stopTestEngines();
  vi.useRealTimers();
});

/** Monday 21 Dec 2026, 4:00 pm in Malaysia: two sample stalls open, four closed (Ah Seng rests on Mondays). */
const MONDAY_4PM = Date.UTC(2026, 11, 21, 8, 0, 0);

/** The page that is current, not one still leaving after a navigation. */
function page() {
  return within(document.querySelector<HTMLElement>('[data-route-key]:not([inert])')!);
}

/** The stall rows on the list, in order, by the name each row shows. */
function stallNames() {
  return page()
    .queryAllByRole('link')
    .filter((l) => l.getAttribute('href')?.startsWith('/stalls/'))
    .map((l) => l.querySelector('[class*="_name_"]')?.textContent);
}

async function listOf(count: number) {
  await waitFor(() => expect(stallNames()).toHaveLength(count), { timeout: 4000 });
}

async function openStall(name: string) {
  await userEvent.click(await page().findByRole('link', { name: new RegExp(`^${name}`) }));
  await waitFor(() => expect(page().getByRole('heading', { level: 1 })).toHaveTextContent(name));
  // The signboard shows at once from the row; wait for the menu under it too.
  await waitFor(() => expect(page().queryByText('Loading the menu')).not.toBeInTheDocument());
}

/** An engine with the sample centre loaded, as after choosing Load sample centre (FR21). */
async function sampleEngine(options?: Parameters<typeof startTestEngine>[0]) {
  const engine = await startTestEngine(options);
  await engine.loadSampleCentre();
  return engine;
}

describe('Browsing a loaded centre (FR02, FR21)', () => {
  it('opens on the stall list once the sample centre is loaded', async () => {
    renderApp('/', await sampleEngine());
    await listOf(6);
    expect(screen.getByRole('heading', { level: 1, name: 'Medan Selera Seri Pagi' })).toBeInTheDocument();
    expect(document.title).toBe('Stalls | Food Order');
  });
});

describe('CT-BROWSE-01 stall rows (FR02 fit 3, 4)', () => {
  // The screen words times against the device clock, so it reads the same moment as the engine.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(MONDAY_4PM);
  });

  it('CT-BROWSE-01 shows name, cuisine, rating, delivery time and fee on every row', async () => {
    renderApp('/', await sampleEngine({ clock: manualClock(MONDAY_4PM) }));
    await listOf(6);
    const row = page().getByRole('link', { name: /^Ah Seng Char Kway Teow/ });
    expect(row).toHaveTextContent('Chinese');
    // No typed ratings: a stall shows stars only once people rate its orders.
    expect(row).toHaveTextContent('No ratings yet');
    expect(row).not.toHaveTextContent('New.');
    expect(row).toHaveTextContent(/About \d+ min, RM \d+\.\d\d delivery/);
    // Only the stalls that joined the centre this week carry the Baru tag.
    const rows = page()
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.startsWith('/stalls/'));
    const marked = rows.filter((link) => /New\./.test(link.textContent ?? ''));
    expect(marked.map((link) => link.querySelector('[translate="no"]')?.textContent)).toEqual(
      expect.arrayContaining(['Penang Laksa Corner', 'Cendol Kak Yah']),
    );
    expect(marked).toHaveLength(2);
    // The sample stall's plate carries a photo of its dish.
    expect(row.querySelector('[data-plate] img')).toHaveAttribute('src', charKwayTeow);
    expect(within(row).queryByText('AS')).not.toBeInTheDocument();
    // Open stalls say when they close, all day, not only in their last hour.
    expect(page().getByRole('link', { name: /^Penang Laksa Corner/ })).toHaveTextContent('Closes 8:00 pm');
  });

  it('CT-BROWSE-01 lists closed stalls after the open ones, marked with when they open', async () => {
    renderApp('/', await sampleEngine({ clock: manualClock(MONDAY_4PM) }));
    await listOf(6);
    const closedHeading = page().getByRole('heading', { level: 2, name: 'Closed now' });
    const lists = page()
      .getAllByRole('list')
      .filter((l) => l.querySelector('a[href^="/stalls/"]'));
    expect(lists).toHaveLength(2);
    expect(closedHeading.compareDocumentPosition(lists[1]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const closed = within(lists[1]!).getAllByRole('link');
    // Each closed row's name is its visible text, so it reads the stall and when it opens (WCAG 2.5.3).
    const names = closed.map((l) => l.textContent ?? '');
    for (const [stall, opens] of [
      ["Kak Nor's Nasi Lemak", 'Opens Tuesday 7:00 am'],
      ['Mamak Ali', 'Opens 6:00 pm'],
      ['Pak Mat Satay', 'Opens 5:00 pm'],
    ]) {
      expect(names.some((n) => n.includes(stall!) && n.includes(opens!))).toBe(true);
    }
    // A closed stall's menu still opens, read-only (FR02 fit 4).
    await openStall('Mamak Ali');
    expect(page().getByText(/Opens 6:00 pm, but you can still look at the menu\./)).toBeInTheDocument();
  });

  it('CT-BROWSE-01 AT-01 has no detectable accessibility problems on the stall list', async () => {
    const { container } = renderApp('/', await sampleEngine({ clock: manualClock(MONDAY_4PM) }));
    await listOf(6);
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('CT-BROWSE-03 search, filter chips and empty state (FR07 fit 2, 4)', () => {
  it('CT-BROWSE-03 finds stalls by a dish name and shows which dishes matched', async () => {
    const { router } = renderApp('/', await sampleEngine());
    await listOf(6);
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search stalls or dishes' }), 'satay');
    await waitFor(() => expect(stallNames()).toEqual(['Pak Mat Satay']), { timeout: 4000 });
    expect(screen.getByRole('status')).toHaveTextContent('1 stall');
    expect(router.state.location.search).toBe('?q=satay');
    await waitFor(() =>
      expect(page().getByText(/^Has:/)).toHaveTextContent('Has: Satay ayam, 10 sticks, Satay daging'),
    );
  });

  it('CT-BROWSE-03 combines chips with a query and clears them all in one action', async () => {
    const { router } = renderApp('/', await sampleEngine());
    await listOf(6);
    await userEvent.click(screen.getByRole('button', { name: 'Malay' }));
    await userEvent.click(screen.getByRole('button', { name: 'Halal' }));
    expect(screen.getByRole('button', { name: 'Malay' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.type(screen.getByRole('searchbox'), 'nasi');
    await waitFor(() => expect(stallNames()).toEqual(["Kak Nor's Nasi Lemak"]), { timeout: 4000 });
    await userEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    await listOf(6);
    expect(router.state.location.search).toBe('');
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Malay' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('CT-BROWSE-03 names the query when nothing matches and offers a way back', async () => {
    renderApp('/?q=pani%20puri', await sampleEngine());
    expect(await screen.findByText('Nothing for “pani puri”')).toBeInTheDocument();
    expect(screen.getByText('Try another dish or clear the filters.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear search and filters' }));
    await listOf(6);
  });

  it('CT-BROWSE-03 clears the search text with Escape', async () => {
    renderApp('/?q=satay', await sampleEngine());
    const box = await screen.findByRole('searchbox');
    await userEvent.type(box, '{Escape}');
    expect(box).toHaveValue('');
  });

  it('CT-BROWSE-03 ignores diet values it does not know', async () => {
    renderApp('/?diet=keto&diet=halal', await sampleEngine());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Halal' })).toHaveAttribute('aria-pressed', 'true'));
    await waitFor(() => expect(stallNames().length).toBeGreaterThan(0), { timeout: 4000 });
  });
});

describe('CT-BROWSE-02 stall menu (FR03 fit 1, 2, 3, 4)', () => {
  it('CT-BROWSE-02 groups dishes by section with RM prices, tags and sold-out dishes', async () => {
    renderApp('/', await sampleEngine());
    await listOf(6);
    await openStall("Kak Nor's Nasi Lemak");
    const sections = page().getAllByRole('heading', { level: 2 });
    expect(sections.length).toBeGreaterThan(1);
    const dish = page().getByRole('link', { name: /^Nasi lemak biasa/ });
    expect(within(dish).getByText(/^RM \d+\.\d\d$/)).toBeInTheDocument();
    expect(within(dish).getByRole('list', { name: 'Dietary tags' })).toHaveTextContent('Halal');
  });

  it('CT-BROWSE-02 marks a sold-out dish in words and does not let it be opened', async () => {
    renderApp('/', await sampleEngine());
    await listOf(6);
    await openStall('Pak Mat Satay');
    const soldOut = page().getByText('Sold out').closest('[aria-disabled="true"]');
    expect(soldOut).toHaveTextContent('Satay perut, 10 sticks');
    expect(soldOut?.closest('a')).toBeNull();
    expect(page().queryByRole('link', { name: /Satay perut/ })).not.toBeInTheDocument();
  });

  it("CT-BROWSE-02 shows the stall's signboard from the tapped row while its menu is still loading", async () => {
    const engine = await sampleEngine();
    // A menu that never arrives once the list is up: the header must not wait for it.
    // The engine client forwards every call to the worker, so the stall goes on a wrapper.
    let stallMenus = false;
    const stalled = new Proxy(engine, {
      get: (target, prop, receiver) =>
        prop === 'getMenu' && stallMenus ? () => new Promise(() => {}) : Reflect.get(target, prop, receiver),
    });
    renderApp('/', stalled, 'full');
    await listOf(6);
    stallMenus = true;
    await userEvent.click(page().getByRole('link', { name: /^Pak Mat Satay/ }));
    await waitFor(() => expect(page().getByRole('heading', { level: 1 })).toHaveTextContent('Pak Mat Satay'));
    const header = page().getByRole('banner');
    // No broken picture under the header: the drawing belongs on the plate.
    const pictures = [...document.querySelectorAll('[data-route-key]:not([inert]) img')];
    expect(pictures.filter((img) => !img.closest('[data-plate]'))).toHaveLength(0);
    // The plate came across with the row, carrying the stall's dish.
    expect(header.querySelector('[data-plate] img')).toHaveAttribute('src', satay);
    expect(header).toHaveTextContent(/min, RM \d+\.\d\d delivery/);
    expect(await page().findByRole('status')).toHaveTextContent('Loading the menu');
    // Give a real menu time to arrive, so the check below proves it was held back.
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(page().queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
  });

  it('CT-BROWSE-02 jumps between sections with a bar that marks where you are', async () => {
    renderApp('/', await sampleEngine());
    await listOf(6);
    await openStall("Kak Nor's Nasi Lemak");
    // The rail (from 1024px) and the bar (below) mark the same section; CSS shows one of them.
    const [rail, bar] = page().getAllByRole('navigation', { name: 'Menu sections' });
    const links = within(bar!).getAllByRole('link');
    const railLinks = within(rail!).getAllByRole('link');
    expect(links[0]).toHaveAttribute('aria-current', 'location');
    await userEvent.click(links[1]!);
    expect(links[1]).toHaveAttribute('aria-current', 'location');
    expect(links[0]).not.toHaveAttribute('aria-current');
    expect(railLinks[1]).toHaveAttribute('aria-current', 'location');
  });

  it('CT-BROWSE-02 shows a dish with its price, option rules and add-on prices', async () => {
    const { container } = renderApp('/', await sampleEngine());
    await listOf(6);
    await openStall("Kak Nor's Nasi Lemak");
    await userEvent.click(page().getByRole('link', { name: /^Nasi lemak ayam goreng/ }));
    await waitFor(() => expect(page().getByRole('heading', { level: 1 })).toHaveTextContent('Nasi lemak ayam goreng'));
    expect(page().getByRole('heading', { name: /Spice level\s+Pick 1/ })).toBeInTheDocument();
    expect(page().getAllByText(/^\+RM \d+\.\d\d$/).length).toBeGreaterThan(0);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('CT-BROWSE-02 says so when a stall is not there', async () => {
    renderApp('/stalls/nowhere', await sampleEngine());
    expect(await screen.findByRole('heading', { name: 'Stall not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to all stalls' })).toBeInTheDocument();
  });
});

describe('full-size stall photo (FR02)', () => {
  it('opens the stall photo full size from the header plate, with its credit, and closes on Esc', async () => {
    renderApp('/', await sampleEngine());
    await listOf(6);
    await openStall('Pak Mat Satay');
    const open = page().getByRole('button', { name: 'See the photo of Pak Mat Satay full size' });
    await userEvent.click(open);
    const viewer = await screen.findByRole('dialog', { name: 'Food from Pak Mat Satay' });
    expect(within(viewer).getByRole('img', { name: 'Food from Pak Mat Satay' })).toHaveAttribute('src', satayLarge);
    expect(viewer).toHaveTextContent('Photo by Alpha from Melbourne, Australia, CC BY-SA 2.0');
    expect(within(viewer).getByRole('button', { name: 'Close' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(open).toHaveFocus();
  });

  it('closes with the close button and with a tap outside the photo', async () => {
    renderApp('/', await sampleEngine());
    await listOf(6);
    await openStall('Pak Mat Satay');
    const open = page().getByRole('button', { name: 'See the photo of Pak Mat Satay full size' });
    await userEvent.click(open);
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await userEvent.click(open);
    await userEvent.click(await screen.findByRole('dialog'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
