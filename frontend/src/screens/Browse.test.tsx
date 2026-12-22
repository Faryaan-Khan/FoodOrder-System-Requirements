import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { FosCore } from '../engine/contract';
import { createFakeCore } from '../engine/testing/fakeCore';
import { axeViolations } from '../test/axe';
import { renderApp, startTestEngine, stopTestEngines } from '../test/renderApp';

afterEach(stopTestEngines);

/** The page that is current, not one still leaving after a navigation. */
function page() {
  return within(document.querySelector<HTMLElement>('[data-route-key]:not([inert])')!);
}

/** The stall rows on the wall, by name. */
function stallNames() {
  return page()
    .queryAllByRole('link', { name: /min · RM/ })
    .map((l) => l.querySelector('[class*="_name_"]')?.textContent);
}

/** Waits for the wall to show `count` stalls. */
async function wallOf(count: number) {
  await waitFor(() => expect(stallNames()).toHaveLength(count), { timeout: 4000 });
}

/** The v0.3.0 Rust build: browsing rules and formatting, but no account rules yet. */
function browseOnlyCore(): FosCore {
  const full = createFakeCore() as unknown as Record<string, unknown>;
  const keep = ['open_state', 'stall_summary', 'rank_stalls', 'search_catalogue', 'format_myr', 'authorize'];
  return Object.fromEntries(Object.entries(full).filter(([name]) => keep.includes(name))) as unknown as FosCore;
}

describe('AS-06 first visit', () => {
  it('sets out the sample stalls and menus by itself', async () => {
    const engine = await startTestEngine();
    renderApp('/', engine);
    await wallOf(6);
    expect((await engine.getCentreStatus()).sample_loaded).toBe(true);
    expect(screen.getByText(/6 stalls · \d open now/)).toBeInTheDocument();
    // Each row shows two dishes from the stall's board, with prices.
    const kakNor = screen.getByRole('link', { name: /Kak Nor's Nasi Lemak/ });
    expect(within(kakNor).getByText('Nasi lemak ayam goreng')).toBeInTheDocument();
  });

  it('works on a core that has only the browsing rules, like the v0.3.0 Rust build', async () => {
    renderApp('/', await startTestEngine({ core: browseOnlyCore() }));
    await wallOf(6);
  });

  it('leaves a browser that already has stalls alone', async () => {
    const engine = await startTestEngine();
    await engine.loadSampleCentre();
    renderApp('/', engine);
    await wallOf(6);
    expect(screen.queryByText(/Setting out the stalls/)).not.toBeInTheDocument();
  });
});

describe('stall list search and filters (FR07)', () => {
  it('finds stalls by a dish name and says how many match', async () => {
    const { router } = renderApp('/', await startTestEngine());
    await wallOf(6);
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search stalls and dishes' }), 'satay');
    await waitFor(() => expect(stallNames()).toEqual(['Pak Mat Satay']), { timeout: 4000 });
    expect(screen.getByText('1 stall matches')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?q=satay');
  });

  it('offers a way back when nothing matches', async () => {
    renderApp('/?q=pizza', await startTestEngine());
    expect(await screen.findByText('No stall has that today.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear search and filters' }));
    await wallOf(6);
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });

  it('filters by cuisine and diet with toggle buttons', async () => {
    renderApp('/', await startTestEngine());
    await wallOf(6);
    const malay = screen.getByRole('button', { name: 'Malay' });
    await userEvent.click(malay);
    expect(malay).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(stallNames().sort()).toEqual(["Kak Nor's Nasi Lemak", 'Pak Mat Satay']), {
      timeout: 4000,
    });
    await userEvent.click(malay);
    await userEvent.click(screen.getByRole('button', { name: 'Vegetarian' }));
    await waitFor(() => expect(stallNames()).toContain('Ah Seng Char Kway Teow'), { timeout: 4000 });
  });

  it('AT-01 has no detectable accessibility problems on the stall list', async () => {
    const { container } = renderApp('/', await startTestEngine());
    await wallOf(6);
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('stall menu and dish (FR03, FR13)', () => {
  it('opens a stall, shows its sections and marks sold-out dishes', async () => {
    renderApp('/', await startTestEngine());
    await userEvent.click(await screen.findByRole('link', { name: /Pak Mat Satay/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Pak Mat Satay' })).toBeInTheDocument();
    const perut = page().getByRole('link', { name: /Satay perut/ });
    expect(within(perut).getByText('Habis')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All stalls' })).toBeInTheDocument();
  });

  it('jumps between menu sections with tabs that mark where you are', async () => {
    renderApp('/', await startTestEngine());
    await userEvent.click(await screen.findByRole('link', { name: /Kak Nor's Nasi Lemak/ }));
    await waitFor(() => expect(page().getByRole('heading', { level: 1 })).toHaveTextContent("Kak Nor's Nasi Lemak"));
    const tabs = await page().findByRole('navigation', { name: 'Menu sections' });
    const links = within(tabs).getAllByRole('link');
    expect(links.length).toBeGreaterThan(1);
    expect(links[0]).toHaveAttribute('aria-current', 'location');
    await userEvent.click(links[1]!);
    expect(links[1]).toHaveAttribute('aria-current', 'location');
    expect(links[0]).not.toHaveAttribute('aria-current');
  });

  it('shows a dish with its price and option rules', async () => {
    const { container } = renderApp('/', await startTestEngine());
    await userEvent.click(await screen.findByRole('link', { name: /Kak Nor's Nasi Lemak/ }));
    await waitFor(() => expect(page().getByRole('heading', { level: 1 })).toHaveTextContent("Kak Nor's Nasi Lemak"));
    await userEvent.click(await page().findByRole('link', { name: /Nasi lemak ayam goreng/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Nasi lemak ayam goreng' })).toBeInTheDocument();
    expect(page().getByRole('heading', { name: /Spice level\s+Pick 1/ })).toBeInTheDocument();
    expect(page().getByText(/^RM \d+\.\d\d$/)).toBeInTheDocument();
    expect(page().getByRole('link', { name: /Kak Nor's Nasi Lemak/ })).toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('says so when a stall is not there', async () => {
    renderApp('/stalls/nowhere', await startTestEngine());
    expect(await screen.findByRole('heading', { name: 'Stall not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to all stalls' })).toBeInTheDocument();
  });
});
