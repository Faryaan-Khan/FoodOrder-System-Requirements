import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IDBFactory } from 'fake-indexeddb';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { afterEach, describe, expect, it } from 'vitest';
import { EngineProvider } from '../app/EngineProvider';
import { routes } from '../app/routes';
import { startInThread, type EngineClient } from '../engine/host';
import { createFakeCore } from '../engine/testing/fakeCore';
import { MotionProvider, setMotionSetting } from '../motion';
import { axeViolations } from '../test/axe';

const engines: EngineClient[] = [];
afterEach(() => {
  engines.splice(0).forEach((e) => e.dispose());
  setMotionSetting('system');
});

async function renderSkeleton() {
  const engine = await startInThread({
    core: createFakeCore(),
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

describe('v0.2.0 skeleton screen (NFR09)', () => {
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
});
