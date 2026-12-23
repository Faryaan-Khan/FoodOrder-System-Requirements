import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { setMotionSetting } from '../motion';
import { axeViolations } from '../test/axe';
import { renderApp, startTestEngine, stopTestEngines } from '../test/renderApp';

afterEach(stopTestEngines);

/** A browser that already has a centre: the sample one (FR21). */
async function loadedEngine() {
  const engine = await startTestEngine();
  await engine.loadSampleCentre();
  return engine;
}

describe('app shell', () => {
  it('opens on the stall list with one main landmark', async () => {
    renderApp('/', await loadedEngine());
    expect(await screen.findByRole('heading', { level: 1, name: 'Medan Selera Seri Pagi' })).toBeInTheDocument();
    expect(screen.getAllByRole('main')).toHaveLength(1);
    await waitFor(() => expect(document.title).toBe('Stalls | Food Order'));
  });

  it('sends the old stall address to the stall list', async () => {
    const { router } = renderApp('/stalls', await startTestEngine());
    await screen.findByRole('heading', { level: 1, name: 'Medan Selera Seri Pagi' });
    expect(router.state.location.pathname).toBe('/');
  });

  it('offers a skip link to the main content', async () => {
    renderApp('/', await loadedEngine());
    const skip = await screen.findByRole('link', { name: 'Skip to content' });
    expect(skip).toHaveAttribute('href', '#main');
  });

  it('marks the current page in the navigation', async () => {
    renderApp('/settings', await startTestEngine());
    await screen.findByRole('heading', { name: 'Settings' });
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Stalls' })).not.toHaveAttribute('aria-current');
  });

  it('navigates between screens and moves focus to the new heading', async () => {
    renderApp('/', await loadedEngine());
    await screen.findByRole('heading', { level: 1, name: 'Medan Selera Seri Pagi' });
    await userEvent.click(screen.getByRole('link', { name: 'Settings' }));
    const heading = await screen.findByRole('heading', { level: 1, name: 'Settings' });
    // Focus moves to the new page's heading so keyboard and screen reader users start there.
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it('does not move focus on the first page load', async () => {
    renderApp('/', await loadedEngine());
    const heading = await screen.findByRole('heading', { level: 1, name: 'Medan Selera Seri Pagi' });
    expect(heading).not.toHaveFocus();
  });

  it('lets the new page take clicks while the old one is still leaving', async () => {
    renderApp('/', await loadedEngine(), 'full');
    await screen.findByRole('heading', { level: 1, name: 'Medan Selera Seri Pagi' });
    await userEvent.click(screen.getByRole('link', { name: 'Settings' }));
    await screen.findByRole('heading', { level: 1, name: 'Settings' });
    // The leaving page, if still mounted, is inert and still shows its own screen; the new one is not inert.
    for (const page of document.querySelectorAll('[data-route-key]')) {
      const leaving = page.getAttribute('data-route-key') !== '/settings';
      expect(page.hasAttribute('inert')).toBe(leaving);
      expect(page.querySelector('h1')?.textContent).toBe(leaving ? 'Medan Selera Seri Pagi' : 'Settings');
    }
    expect(screen.getAllByRole('heading', { level: 1, name: 'Settings' })).toHaveLength(1);
    await userEvent.click(screen.getByRole('link', { name: 'Stalls' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Medan Selera Seri Pagi' })).toBeInTheDocument();
  });

  it('routes nested stall and dish paths', async () => {
    const { router } = renderApp('/stalls/kak-nor/items/nasi-lemak', await startTestEngine());
    expect(await screen.findByRole('heading', { name: 'Dish not found' })).toBeInTheDocument();
    expect(router.state.matches.at(-1)?.params).toEqual({ stallId: 'kak-nor', itemId: 'nasi-lemak' });
  });

  it('shows a not found page for unknown paths', async () => {
    renderApp('/nowhere', await startTestEngine());
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the stalls' })).toBeInTheDocument();
  });

  it('puts kitchen and admin screens on the night surface', async () => {
    const { container } = renderApp('/kitchen', await startTestEngine());
    await screen.findByRole('heading', { name: 'Kitchen' });
    expect(container.querySelector('[data-surface]')).toHaveAttribute('data-surface', 'night');
  });

  it('tells the visitor when local storage could not open', async () => {
    renderApp('/', 'fail');
    expect(await screen.findByText(/couldn't start in this browser/)).toBeInTheDocument();
  });

  it('AT-01 has no detectable accessibility problems on the shell', async () => {
    const { container } = renderApp('/settings', await startTestEngine());
    await screen.findByRole('heading', { name: 'Settings' });
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('settings', () => {
  it('AT-03 lets the visitor reduce motion inside the app', async () => {
    renderApp('/settings', await startTestEngine(), 'system');
    await screen.findByRole('heading', { name: 'Settings' });
    await userEvent.click(screen.getByRole('radio', { name: /Reduce motion/ }));
    expect(localStorage.getItem('motion-preference')).toBe('reduced');
    expect(document.documentElement.dataset.motion).toBe('reduced');
    await act(async () => setMotionSetting('system'));
    expect(screen.getByRole('radio', { name: /Match my device/ })).toBeChecked();
  });

  it('links to the engine check', async () => {
    renderApp('/settings', await startTestEngine());
    await userEvent.click(await screen.findByRole('link', { name: 'How the ordering system runs in this browser' }));
    expect(await screen.findByRole('heading', { name: 'Food Order: engine check' })).toBeInTheDocument();
  });

  it('credits each sample dish photo with its author and licence', async () => {
    renderApp('/settings', await startTestEngine());
    const credits = within(await screen.findByRole('region', { name: 'Photos in the sample centre' }));
    expect(credits.getAllByRole('listitem')).toHaveLength(6);
    expect(credits.getByRole('link', { name: 'Satay' })).toHaveAttribute(
      'href',
      'https://commons.wikimedia.org/wiki/File:Chicken_satay_86.jpg',
    );
    expect(credits.getByText(/photo by Alpha from Melbourne, Australia/)).toBeInTheDocument();
    expect(credits.getAllByRole('link', { name: 'CC BY-SA 4.0' })[0]).toHaveAttribute(
      'href',
      'https://creativecommons.org/licenses/by-sa/4.0/',
    );
  });
});
