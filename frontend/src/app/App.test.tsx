import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { describe, expect, it } from 'vitest';
import type { EngineClient } from '../engine/host';
import { MotionProvider, setMotionSetting } from '../motion';
import { axeViolations } from '../test/axe';
import { EngineProvider } from './EngineProvider';
import { routes } from './routes';

const fakeEngine = { dispose: () => {}, subscribe: () => () => {} } as unknown as EngineClient;

function renderAt(path: string, engine: EngineClient | 'fail' = fakeEngine) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const provider =
    engine === 'fail' ? (
      <EngineProvider start={() => Promise.reject(new Error('IndexedDB blocked'))}>
        <RouterProvider router={router} />
      </EngineProvider>
    ) : (
      <EngineProvider engine={engine}>
        <RouterProvider router={router} />
      </EngineProvider>
    );
  const view = render(<MotionProvider>{provider}</MotionProvider>);
  return { ...view, router };
}

describe('app shell', () => {
  it('renders the stall list with one main landmark', async () => {
    renderAt('/stalls');
    expect(await screen.findByRole('heading', { level: 1, name: 'Stalls' })).toBeInTheDocument();
    expect(screen.getAllByRole('main')).toHaveLength(1);
    await waitFor(() => expect(document.title).toBe('Stalls · Food Order'));
  });

  it('offers a skip link to the main content', async () => {
    renderAt('/stalls');
    const skip = await screen.findByRole('link', { name: 'Skip to content' });
    expect(skip).toHaveAttribute('href', '#main');
  });

  it('marks the current page in the navigation', async () => {
    renderAt('/cart');
    await screen.findByRole('heading', { name: 'Cart' });
    expect(screen.getByRole('link', { name: 'Cart' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Stalls' })).not.toHaveAttribute('aria-current');
  });

  it('navigates between screens', async () => {
    setMotionSetting('reduced');
    renderAt('/stalls');
    await screen.findByRole('heading', { name: 'Stalls' });
    await userEvent.click(screen.getByRole('link', { name: 'Orders' }));
    const heading = await screen.findByRole('heading', { name: 'Your orders' });
    // Focus moves to the new page's heading so keyboard and screen reader users start there.
    await waitFor(() => expect(heading).toHaveFocus());
    setMotionSetting('system');
  });

  it('does not move focus on the first page load', async () => {
    renderAt('/stalls');
    const heading = await screen.findByRole('heading', { name: 'Stalls' });
    expect(heading).not.toHaveFocus();
  });

  it('lets the new page take clicks while the old one is still leaving', async () => {
    setMotionSetting('full');
    renderAt('/stalls');
    await screen.findByRole('heading', { name: 'Stalls' });
    await userEvent.click(screen.getByRole('link', { name: 'Orders' }));
    await screen.findByRole('heading', { name: 'Your orders' });
    // The leaving page, if still mounted, is inert; the new one is not.
    for (const page of document.querySelectorAll('[data-route-key]')) {
      expect(page.hasAttribute('inert')).toBe(page.getAttribute('data-route-key') !== '/orders');
    }
    await userEvent.click(screen.getByRole('link', { name: 'Cart' }));
    expect(await screen.findByRole('heading', { name: 'Cart' })).toBeInTheDocument();
    setMotionSetting('system');
  });

  it('routes nested stall and dish paths', async () => {
    const { router } = renderAt('/stalls/kak-nor/items/nasi-lemak');
    expect(await screen.findByRole('heading', { name: 'Dish' })).toBeInTheDocument();
    expect(router.state.matches.at(-1)?.params).toEqual({ stallId: 'kak-nor', itemId: 'nasi-lemak' });
  });

  it('shows a not found page for unknown paths', async () => {
    renderAt('/nowhere');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the stalls' })).toBeInTheDocument();
  });

  it('puts kitchen and admin screens on the night surface', async () => {
    const { container } = renderAt('/kitchen');
    await screen.findByRole('heading', { name: 'Kitchen' });
    expect(container.querySelector('[data-surface]')).toHaveAttribute('data-surface', 'night');
  });

  it('tells the visitor when local storage could not open', async () => {
    renderAt('/stalls', 'fail');
    expect(await screen.findByRole('alert')).toHaveTextContent("couldn't start in this browser");
  });

  it('AT-01 has no detectable accessibility problems on the shell', async () => {
    const { container } = renderAt('/stalls');
    await screen.findByRole('heading', { name: 'Stalls' });
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe('settings', () => {
  it('AT-03 lets the visitor reduce motion inside the app', async () => {
    renderAt('/settings');
    await screen.findByRole('heading', { name: 'Settings' });
    await userEvent.click(screen.getByRole('radio', { name: /Reduce motion/ }));
    expect(localStorage.getItem('motion-preference')).toBe('reduced');
    expect(document.documentElement.dataset.motion).toBe('reduced');
    await act(async () => setMotionSetting('system'));
    expect(screen.getByRole('radio', { name: /Match my device/ })).toBeChecked();
  });
});
