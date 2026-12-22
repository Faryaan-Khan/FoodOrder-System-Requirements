import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { manualClock } from '../../engine/clock';
import { axeViolations } from '../../test/axe';
import { page } from '../../test/page';
import { renderApp, startTestEngine, stopTestEngines } from '../../test/renderApp';

afterEach(() => stopTestEngines());

/** Every record in every object store of the engine's database, as JSON text. */
async function everything(factory: IDBFactory): Promise<string[]> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = factory.open('fos');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const out: string[] = [];
  for (const name of db.objectStoreNames) {
    const rows = await new Promise<unknown[]>((resolve, reject) => {
      const request = db.transaction(name).objectStore(name).getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    for (const row of rows) out.push(`${name}: ${JSON.stringify(row)}`);
  }
  db.close();
  return out;
}

describe('CT-ACC-02 account deletion (NFR05 fit 1, 2, 3)', () => {
  it('CT-ACC-02 removes the account, its addresses and cart, and keeps the order anonymised', async () => {
    const factory = new IDBFactory();
    // Tuesday 22 Dec 2026, 9:00 am in Malaysia: the nasi lemak stall is open.
    const engine = await startTestEngine({ factory, clock: manualClock(Date.UTC(2026, 11, 22, 1)) });
    await engine.loadSampleCentre();
    await engine.register({ name: 'Zainab Ismail', email: 'zainab@example.com', password: 'correct horse' });
    const address = await engine.addAddress({
      label: 'Rumah',
      line1: 'Lot 7, Kampung Telok Sena',
      postcode: '06550',
      city: 'Alor Setar',
    });
    const [stall] = await engine.listStalls({ text: 'nasi lemak' });
    const dish = (await engine.getMenu(stall!.id)).sections[0]!.items.find((i) => i.name === 'Nasi lemak biasa')!;
    await engine.addToCart({ item_id: dish.id, option_ids: [dish.option_groups[0]!.choices[0]!.id], quantity: 1 });
    const order = await engine.placeOrder({
      address_id: address.id,
      payment: { method: 'cash_on_delivery' },
      expected_total_sen: (await engine.priceCart()).total_sen,
      idempotency_key: crypto.randomUUID(),
    });
    await engine.addToCart({ item_id: dish.id, option_ids: [dish.option_groups[0]!.choices[0]!.id], quantity: 1 });

    const { container, router } = renderApp('/account', engine);
    await userEvent.click(await waitFor(() => page().getByRole('link', { name: 'Delete my account' })));
    await screen.findByRole('heading', { level: 1, name: 'Delete your account' });
    // What goes and what stays is on the page before the password is asked for.
    expect(page().getByRole('region', { name: 'Deleted now' })).toHaveTextContent(/addresses.*cart/s);
    expect(page().getByRole('region', { name: 'Kept by the stalls' })).toHaveTextContent('“Deleted customer”');
    expect(await axeViolations(container)).toEqual([]);

    await userEvent.type(page().getByLabelText('Your password'), 'wrong horse');
    await userEvent.click(page().getByRole('button', { name: 'Delete my account' }));
    await waitFor(() =>
      expect(page().getByLabelText('Your password')).toHaveAccessibleDescription(/isn't your password/),
    );
    expect(await engine.currentSession()).not.toBeNull();

    await userEvent.clear(page().getByLabelText('Your password'));
    await userEvent.type(page().getByLabelText('Your password'), 'correct horse');
    await userEvent.click(page().getByRole('button', { name: 'Delete my account' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Your account is deleted' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/account/delete');
    expect(await engine.currentSession()).toBeNull();

    // NFR05 fit 2: nothing of the customer's is left in any storage area.
    const stored = await everything(factory);
    const mine = stored.filter((r) => /zainab|Zainab|Telok Sena|06550/.test(r));
    expect(mine).toEqual([]);
    for (const area of [localStorage, sessionStorage]) {
      for (let i = 0; i < area.length; i++) expect(area.getItem(area.key(i)!)).not.toMatch(/zainab/i);
    }
    expect(stored.filter((r) => r.startsWith('carts:') && r.includes(dish.id))).toEqual([]);

    // NFR05 fit 3: the stall keeps the order, as placed by "Deleted customer".
    const kept = stored.find((r) => r.startsWith('orders:') && r.includes(order.id))!;
    expect(kept).toContain('"customer_name":"Deleted customer"');
    expect(kept).toContain(`"total_sen":${order.total_sen}`);
    await expect(engine.signIn({ email: 'zainab@example.com', password: 'correct horse' })).rejects.toMatchObject({
      code: 'invalid_credentials',
    });
  });
});
