import { render } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { EngineProvider } from '../app/EngineProvider';
import { routes } from '../app/routes';
import { startInThread, type EngineClient } from '../engine/host';
import type { Clock } from '../engine/clock';
import type { FosCore } from '../engine/contract';
import { createFakeCore } from '../engine/testing/fakeCore';
import { I18nProvider } from '../i18n';
import { MotionProvider, setMotionSetting, type MotionSetting } from '../motion';

export type TestEngine = EngineClient & { tickDelivery(): Promise<number> };

const started: TestEngine[] = [];

/** A real engine host on the main thread, with the core test double and in-memory IndexedDB. */
export async function startTestEngine(options: { core?: FosCore; factory?: IDBFactory; clock?: Clock } = {}) {
  const engine = (await startInThread({
    core: options.core ?? createFakeCore(),
    indexedDB: options.factory ?? new IDBFactory(),
    iterations: 1_000,
    clock: options.clock,
    channelName: `fos-ui-${Math.random()}`,
  })) as TestEngine;
  started.push(engine);
  return engine;
}

/** Closes every engine a test started; call from afterEach. */
export function stopTestEngines() {
  for (const engine of started.splice(0)) engine.dispose();
  setMotionSetting('system');
  localStorage.removeItem('fos:language');
}

/** Renders the whole app at `path` on the given engine. Motion is reduced unless a test asks for more. */
export function renderApp(path: string, engine: EngineClient | 'fail', motion: MotionSetting = 'reduced') {
  setMotionSetting(motion);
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
  const view = render(
    <I18nProvider>
      <MotionProvider>{provider}</MotionProvider>
    </I18nProvider>,
  );
  return { ...view, router };
}
