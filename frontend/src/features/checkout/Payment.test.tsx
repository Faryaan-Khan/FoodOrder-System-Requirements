import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { put, sampleCentre, watchOrders } from '../../test/order';
import { page } from '../../test/page';
import { renderApp, stopTestEngines } from '../../test/renderApp';

// The page loads the core over the network; tests read the built package from disk, or use the test double.
vi.mock('../../engine/loadCore', async () => {
  const { loadRealCore } = await import('../../engine/testing/realCore');
  const { createFakeCore } = await import('../../engine/testing/fakeCore');
  return { loadCore: async () => (await loadRealCore()) ?? createFakeCore(), coreVersion: () => null };
});

afterEach(() => {
  stopTestEngines();
  sessionStorage.clear();
});

const CARD = '4242 4242 4242 4242';
const EXPIRY = '11/47';
const CVV = '739';
const NOR = "Kak Nor's Nasi Lemak";

async function ready(factory = new IDBFactory()) {
  const engine = await sampleCentre({ factory });
  await engine.register({ name: 'Aisyah', email: 'aisyah@example.com', password: 'correct horse' });
  await engine.addAddress({ label: 'Hostel', line1: 'Block C', postcode: '06010', city: 'Alor Setar' });
  await put(engine, NOR, 'Teh tarik');
  const { watched, calls } = watchOrders(engine);
  renderApp('/checkout', watched);
  await screen.findByRole('heading', { level: 1, name: 'Checkout' });
  await page().findByRole('radio', { name: 'Hostel' });
  return { engine, calls };
}
const place = () => userEvent.click(page().getByRole('button', { name: /^Place order/ }));

/** Everything this browser has kept: every IndexedDB record, both web storages and cookies. */
async function kept(factory: IDBFactory): Promise<string> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = factory.open('fos');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const out: unknown[] = [{ ...localStorage }, { ...sessionStorage }, document.cookie];
  for (const name of db.objectStoreNames) {
    out.push(
      await new Promise((resolve, reject) => {
        const request = db.transaction(name).objectStore(name).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }),
    );
  }
  db.close();
  return JSON.stringify(out);
}

describe('CT-CHECKOUT-02 paying (FR09 fit 1, 2, 3; NFR04 fit 2)', () => {
  it('CT-CHECKOUT-02 takes cash without a card form', async () => {
    const { engine } = await ready();
    expect(page().getByRole('radio', { name: 'Cash on delivery' })).toBeChecked();
    expect(page().queryByLabelText('Card number')).not.toBeInTheDocument();
    await place();
    await screen.findByRole('heading', { level: 1, name: 'Order A001' });
    expect((await engine.listMyOrders())[0]!.payment).toEqual({
      method: 'cash_on_delivery',
      status: 'due_on_delivery',
    });
  });

  it('CT-CHECKOUT-02 rejects a wrong number inline and keeps card details out of storage, logs and the order', async () => {
    const logged: unknown[] = [];
    for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void logged.push(...args));
    }
    const factory = new IDBFactory();
    const { engine, calls } = await ready(factory);
    await userEvent.click(page().getByRole('radio', { name: 'Practice card' }));
    const number = page().getByLabelText('Card number');
    await userEvent.type(number, '4242 4242 4242 4241');
    await userEvent.type(page().getByLabelText('Expiry date'), '01/20');
    await userEvent.type(page().getByLabelText('Security code'), '7');
    await place();
    expect(await page().findByText('Check the card number. A digit looks wrong.')).toBeInTheDocument();
    expect(number).toHaveFocus();
    expect(page().getByLabelText('Expiry date')).toHaveAttribute('aria-invalid', 'true');
    expect(page().getByLabelText('Security code')).toHaveAttribute('aria-invalid', 'true');
    expect(await engine.listMyOrders()).toEqual([]);

    for (const [label, value] of [
      ['Card number', CARD],
      ['Expiry date', EXPIRY],
      ['Security code', CVV],
    ] as const) {
      const field = page().getByLabelText(label);
      await userEvent.clear(field);
      await userEvent.type(field, value);
    }
    await place();
    await screen.findByRole('heading', { level: 1, name: 'Order A001' });
    const [order] = await engine.listMyOrders();
    expect(order!.payment).toEqual({ method: 'card_simulated', status: 'paid_simulated' });

    const everywhere = `${await kept(factory)} ${logged.map(String).join(' ')} ${JSON.stringify(calls.map((c) => c.input))}`;
    for (const secret of [CARD, CARD.replaceAll(' ', ''), EXPIRY, `"${CVV}"`]) expect(everywhere).not.toContain(secret);
    expect(everywhere).not.toMatch(/cvv/i);
  });
});
