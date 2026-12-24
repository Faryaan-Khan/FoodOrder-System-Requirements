import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import type { FosCore } from '../../engine/contract';
import { DEVICE_CART_KEY } from '../../engine/records';
import { createFakeCore } from '../../engine/testing/fakeCore';
import { loadRealCore } from '../../engine/testing/realCore';
import { put, sampleCentre } from '../../test/order';
import { startTestEngine, stopTestEngines } from '../../test/renderApp';

afterEach(() => stopTestEngines());

/** Replaces what the device has stored as its cart, the way damaged storage would. */
async function store(factory: IDBFactory, cart: unknown) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = factory.open('fos');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('carts', 'readwrite');
    tx.objectStore('carts').put({ device: DEVICE_CART_KEY, cart });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

const real = await loadRealCore();
const cores: [string, FosCore][] = [
  ['the test double', createFakeCore()],
  ...(real ? [['the Rust core', real] as [string, FosCore]] : []),
];

describe.each(cores)('UT-WEB-01 the stored cart, with %s (NFR06 fit 1, 2)', (_name, core) => {
  it('UT-WEB-01 loads unchanged after a restart', async () => {
    const factory = new IDBFactory();
    const engine = await sampleCentre({ factory, core });
    const saved = await put(engine, "Kak Nor's Nasi Lemak", 'Teh tarik', 3);
    expect(await (await startTestEngine({ factory, core })).getCart()).toEqual(saved);
  });

  it.each([
    ['text that is not JSON', '{"lines": ['],
    ['a cart from another schema', { schema: 99, items: [{ sku: 'x' }] }],
    ['an empty string', ''],
    ['lines that are not lines', { stall_id: 'x', lines: 'three', updated_at: 'yesterday' }],
  ])('UT-WEB-01 starts a new cart from %s', async (_what, damaged) => {
    const factory = new IDBFactory();
    const engine = await sampleCentre({ factory, core });
    await store(factory, damaged);
    expect((await engine.getCart()).lines).toEqual([]);
    expect((await engine.priceCart()).total_sen).toBe(0);
    // And the new cart works.
    expect((await put(engine, "Kak Nor's Nasi Lemak", 'Teh tarik')).lines).toHaveLength(1);
  });
});
