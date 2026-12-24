import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe';
import { dish, lunchtime, put, sampleCentre, watchOrders } from '../../test/order';
import { page } from '../../test/page';
import { renderApp, startTestEngine, stopTestEngines, type TestEngine } from '../../test/renderApp';

afterEach(() => {
  stopTestEngines();
  sessionStorage.clear();
});

const NOR = "Kak Nor's Nasi Lemak";
const register = (engine: TestEngine) =>
  engine.register({ name: 'Aisyah', email: 'aisyah@example.com', password: 'correct horse' });
const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name });
const place = () => page().findByRole('button', { name: /^Place order/ });

describe('CT-CHECKOUT-01 placing an order (FR05 fit 1, 3; FR11 fit 2)', () => {
  it('CT-CHECKOUT-01 keeps the order button off with an empty cart', async () => {
    const engine = await sampleCentre();
    await register(engine);
    renderApp('/checkout', engine);
    await heading('Checkout');
    expect(await place()).toBeDisabled();
    expect(await page().findByText('Add a dish to your cart before you order.')).toBeInTheDocument();
  });

  it('CT-CHECKOUT-01 needs an address, which can be added here', async () => {
    const engine = await sampleCentre();
    await register(engine);
    await put(engine, NOR, 'Teh tarik');
    const { container } = renderApp('/checkout', engine);
    await heading('Checkout');
    expect(await page().findByText('Add an address before you order.')).toBeInTheDocument();
    expect(await place()).toBeDisabled();

    await userEvent.click(page().getByRole('button', { name: 'Add an address' }));
    await userEvent.type(page().getByLabelText('Name for this address'), 'Hostel');
    await userEvent.type(page().getByLabelText('Address line 1'), 'Block C, Room 12');
    await userEvent.type(page().getByLabelText('Postcode'), '06010');
    await userEvent.type(page().getByLabelText('Town or city'), 'Alor Setar');
    await userEvent.click(page().getByRole('button', { name: 'Save address' }));
    expect(await page().findByRole('radio', { name: 'Hostel' })).toBeChecked();
    expect(await place()).toBeEnabled();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('CT-CHECKOUT-01 fills in the default address, refuses a stale total, then places the order', async () => {
    const factory = new IDBFactory();
    const engine = await sampleCentre({ factory });
    await register(engine);
    await engine.addAddress({ label: 'Hostel', line1: 'Block C', postcode: '06010', city: 'Alor Setar' });
    const second = await engine.addAddress({
      label: 'Faculty',
      line1: 'Block A',
      postcode: '05200',
      city: 'Alor Setar',
    });
    await engine.setDefaultAddress(second.id);
    await put(engine, NOR, 'Teh tarik', 2);
    const { item } = await dish(engine, NOR, 'Teh tarik');
    const { watched, calls } = watchOrders(engine);
    const { router } = renderApp('/checkout', watched);
    await heading('Checkout');
    expect(await page().findByRole('radio', { name: 'Faculty' })).toBeChecked();
    // 2 at 2.80, 3.00 delivery, 0.50 service.
    expect(await place()).toHaveTextContent('Place order, RM 9.10');

    // The price goes up on another device, which this page hasn't heard about.
    const other = await startTestEngine({ factory, clock: lunchtime() });
    const owner = (await other.getSampleLogins()).find((l) => l.role === 'owner' && l.stall_name === NOR)!;
    await other.signIn({ email: owner.email, password: owner.password });
    await other.updateItem(item.id, {
      section_id: item.section_id,
      name: item.name,
      price_sen: 300,
      tags: item.tags,
      option_groups: item.option_groups,
    });
    await userEvent.click(await place());
    expect(await page().findByRole('alert')).toHaveTextContent(
      'The price changed while you were here. Your new total is RM 9.50.',
    );
    await expect(calls[0]!.answer).rejects.toMatchObject({ code: 'price_changed' });
    expect(await engine.listMyOrders()).toEqual([]);

    await waitFor(async () => expect(await place()).toHaveTextContent('Place order, RM 9.50'));
    await userEvent.click(await place());
    await heading('Order A001');
    const [order] = await engine.listMyOrders();
    expect(router.state.location.pathname).toBe(`/orders/${order!.id}`);
    expect(order).toMatchObject({ total_sen: 950, address: { label: 'Faculty' } });
    expect(page().getByText(/^Should arrive about \d+:\d\d [ap]m$/)).toBeInTheDocument();
    expect(page().getByRole('status')).toHaveTextContent(`Your order is with ${NOR}.`);
    expect((await engine.getCart()).lines).toEqual([]);
    const nav = within(screen.getByRole('navigation', { name: 'Main' }));
    await waitFor(() => expect(nav.getByRole('link', { name: 'Cart' })).toBeInTheDocument());

    // FR05 fit 4: it is in the order history.
    await userEvent.click(page().getByRole('link', { name: 'Your orders' }));
    await heading('Your orders');
    const list = await page().findByRole('list', { name: 'Your orders' });
    expect(within(list).getAllByRole('link')[0]).toHaveTextContent('Order A001');
  });

  it('keeps the cart and says why when the browser is offline', async () => {
    const engine = await sampleCentre();
    await register(engine);
    await engine.addAddress({ label: 'Hostel', line1: 'Block C', postcode: '06010', city: 'Alor Setar' });
    await put(engine, NOR, 'Teh tarik');
    renderApp('/checkout', engine);
    await heading('Checkout');
    await page().findByRole('radio', { name: 'Hostel' });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await userEvent.click(await place());
    expect(await page().findByRole('alert')).toHaveTextContent("You're offline");
    expect((await engine.getCart()).lines).toHaveLength(1);
  });

  it('sends someone signed out to sign in first', async () => {
    const engine = await sampleCentre();
    const { router } = renderApp('/checkout', engine);
    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
    expect(router.state.location.state).toEqual({ from: '/checkout' });
  });
});
