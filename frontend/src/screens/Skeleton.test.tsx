import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IDBFactory } from 'fake-indexeddb';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, describe, expect, it } from 'vitest';
import { EngineProvider } from '../app/EngineProvider';
import { routes } from '../app/routes';
import { startInThread, type EngineClient } from '../engine/host';
import type { FosCore } from '../engine/contract';
import { createFakeCore } from '../engine/testing/fakeCore';
import { MotionProvider, setMotionSetting } from '../motion';
import { axeViolations } from '../test/axe';

const engines: EngineClient[] = [];
afterEach(() => {
  engines.splice(0).forEach((e) => e.dispose());
  setMotionSetting('system');
});

/** What the v0.2.0 Rust build exports: the formatting rules only. */
function formattingOnlyCore(): FosCore {
  const full = createFakeCore();
  return { format_myr: full.format_myr } as unknown as FosCore;
}

async function renderSkeleton(core: FosCore = createFakeCore()) {
  const engine = await startInThread({
    core,
    indexedDB: new IDBFactory(),
    iterations: 1_000,
    channelName: `fos-skeleton-${Math.random()}`,
  });
  engines.push(engine);
  setMotionSetting('reduced');
  const router = createMemoryRouter(routes, { initialEntries: ['/'] });
  const view = render(
    <MotionProvider>
      <EngineProvider engine={engine}>
        <RouterProvider router={router} />
      </EngineProvider>
    </MotionProvider>,
  );
  return { engine, ...view };
}

describe('v0.2.0 skeleton screen (NFR08, NFR09)', () => {
  it('shows what the engine runs on', async () => {
    await renderSkeleton();
    expect(await screen.findByRole('heading', { name: 'Food Order: engine check' })).toBeInTheDocument();
    expect(await screen.findByText(/IndexedDB in this browser, schema version 1/)).toBeInTheDocument();
    expect(screen.getByText('The main thread')).toBeInTheDocument();
  });

  it('loads the sample centre through the engine and lists its stalls', async () => {
    const { container } = await renderSkeleton();
    await userEvent.click(await screen.findByRole('button', { name: 'Load sample centre' }));
    const list = await screen.findByRole('list', { name: 'Stalls' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(6);
    expect(within(list).getByText("Kak Nor's Nasi Lemak")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load sample centre' })).not.toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('runs on the v0.2.0 core, which has only the formatting rules', async () => {
    const { container } = await renderSkeleton(formattingOnlyCore());
    expect(await screen.findByText('RM 12.90')).toBeInTheDocument();
    expect(screen.getByText('Stalls, menus and orders arrive with the v0.3.0 core.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load sample centre' })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);
  });
});
