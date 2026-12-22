import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { paths } from '../app/paths';
import { axeViolations } from '../test/axe';
import { renderApp, startTestEngine, stopTestEngines } from '../test/renderApp';

afterEach(() => stopTestEngines());

function page() {
  return within(document.querySelector<HTMLElement>('[data-route-key]:not([inert])')!);
}

async function sampleEngine() {
  const engine = await startTestEngine();
  await engine.loadSampleCentre();
  return engine;
}

describe('CT-I18N-01 language switch (FR22)', () => {
  it('changes the words in place, keeps what was typed and the page, and sets the page language', async () => {
    const { container, router } = renderApp('/', await sampleEngine());
    const search = await screen.findByRole('searchbox', { name: 'Search stalls or dishes' });
    await userEvent.type(search, 'mee');
    expect(document.documentElement.lang).toBe('en');

    const before = screen.getByRole('button', { name: 'EN, English' });
    expect(before).toHaveAccessibleDescription('Switch to Bahasa Melayu');
    await userEvent.click(before);

    expect(await page().findByRole('searchbox', { name: 'Cari gerai atau hidangan' })).toHaveValue('mee');
    expect(screen.getByRole('link', { name: 'Gerai' })).toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'BM, Bahasa Melayu' });
    expect(toggle).toHaveTextContent('BM');
    expect(toggle).toHaveAccessibleDescription('Tukar ke bahasa Inggeris');
    expect(toggle).toHaveFocus();
    expect(await screen.findByText('Bahasa Melayu', { selector: '[aria-live]' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('ms');
    expect(router.state.location.pathname).toBe('/');
    expect(localStorage.getItem('fos:language')).toBe('ms');
    expect(await axeViolations(container)).toEqual([]);

    await userEvent.click(screen.getByRole('button', { name: /^BM, Bahasa Melayu/ }));
    expect(await page().findByRole('searchbox', { name: 'Search stalls or dishes' })).toHaveValue('mee');
  });

  it('shows names that stalls typed in as entered, marked so they are not translated', async () => {
    renderApp('/', await sampleEngine());
    await userEvent.click(await screen.findByRole('button', { name: /^EN, English/ }));
    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent('Medan Selera Seri Pagi');
    expect(heading).toHaveAttribute('translate', 'no');
    await waitFor(() => expect(page().getAllByRole('link').length).toBeGreaterThan(1));
    const names = document.querySelectorAll('[data-route-key]:not([inert]) [class*="_name_"]');
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(name).toHaveAttribute('translate', 'no');
    // The hand tags stay in Malay in both languages (Tutup, Habis, Baru, Siap).
    for (const tag of document.querySelectorAll('[data-route-key]:not([inert]) [class*="_tag_"]')) {
      expect(tag).toHaveAttribute('translate', 'no');
      expect(tag).toHaveAttribute('lang', 'ms');
    }
  });

  it('is on every screen and switches each one without leaving it', async () => {
    const engine = await sampleEngine();
    // Set-up only stays on screen in a browser with no centre yet.
    const empty = await startTestEngine();
    const stall = (await engine.listStalls())[0]!;
    const item = (await engine.getMenu(stall.id)).sections.flatMap((s) => s.items)[0]!;
    // paths.order takes an order id; any id shows its screen.
    const every = Object.entries(paths).map(([key, p]) =>
      typeof p === 'string'
        ? p
        : key === 'item'
          ? paths.item(stall.id, item.id)
          : key === 'stall'
            ? paths.stall(stall.id)
            : paths.order('any'),
    );
    for (const path of every) {
      const { router, unmount } = renderApp(path, path === paths.setUp ? empty : engine);
      await screen.findByRole('heading', { level: 1 });
      // Wait for any redirect of the screen itself (signed-out pages go to sign in) to settle.
      let last = '';
      await waitFor(
        () => {
          const now = router.state.location.pathname;
          const settled = now === last;
          last = now;
          expect(settled).toBe(true);
        },
        { interval: 60 },
      );
      const before = router.state.location;
      await userEvent.click(await screen.findByRole('button', { name: /^EN, English/ }));
      expect(await screen.findByText('Langkau ke kandungan'), path).toBeInTheDocument();
      expect(document.documentElement.lang, path).toBe('ms');
      expect(router.state.location.pathname, path).toBe(before.pathname);
      unmount();
      localStorage.removeItem('fos:language');
    }
  });
});
