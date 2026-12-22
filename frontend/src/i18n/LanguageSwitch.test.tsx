import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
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

describe('CT-I18N-02 language switch (FR22)', () => {
  it('changes the words in place, keeps what was typed and the page, and sets the page language', async () => {
    const { container, router } = renderApp('/', await sampleEngine());
    const search = await screen.findByRole('searchbox', { name: 'Search stalls or dishes' });
    await userEvent.type(search, 'mee');
    expect(document.documentElement.lang).toBe('en');

    await userEvent.click(screen.getByRole('button', { name: 'Bahasa Melayu' }));

    expect(await page().findByRole('searchbox', { name: 'Cari gerai atau hidangan' })).toHaveValue('mee');
    expect(screen.getByRole('link', { name: 'Gerai' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bahasa Melayu' })).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.lang).toBe('ms');
    expect(router.state.location.pathname).toBe('/');
    expect(localStorage.getItem('fos:language')).toBe('ms');
    expect(await axeViolations(container)).toEqual([]);

    await userEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(await page().findByRole('searchbox', { name: 'Search stalls or dishes' })).toHaveValue('mee');
  });

  it('shows names that stalls typed in as entered, marked so they are not translated', async () => {
    renderApp('/', await sampleEngine());
    await userEvent.click(await screen.findByRole('button', { name: 'Bahasa Melayu' }));
    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent('Medan Selera Seri Pagi');
    expect(heading).toHaveAttribute('translate', 'no');
    await waitFor(() => expect(page().getAllByRole('link').length).toBeGreaterThan(1));
    const names = document.querySelectorAll('[data-route-key]:not([inert]) [class*="_name_"]');
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(name).toHaveAttribute('translate', 'no');
  });
});
