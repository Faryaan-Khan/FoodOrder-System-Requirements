import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe';
import { dish, put, sampleCentre } from '../../test/order';
import { page } from '../../test/page';
import { renderApp, startTestEngine, stopTestEngines } from '../../test/renderApp';

afterEach(() => stopTestEngines());

const NOR = "Kak Nor's Nasi Lemak";
const SENG = 'Ah Seng Char Kway Teow';
const nav = () => within(screen.getByRole('navigation', { name: 'Main' }));
const heading = (name: string) => screen.findByRole('heading', { level: 1, name });

describe('CT-CART-01 adding to the cart (FR04 fit 1, 5)', () => {
  it('CT-CART-01 adds a dish, and the count and subtotal follow', async () => {
    const engine = await sampleCentre();
    const { path } = await dish(engine, NOR, 'Nasi lemak biasa');
    renderApp(path, engine);
    await heading('Nasi lemak biasa');
    await userEvent.click(page().getByRole('radio', { name: 'Medium' }));
    await userEvent.click(page().getByRole('button', { name: 'One more Nasi lemak biasa' }));
    await userEvent.click(page().getByRole('button', { name: 'Add 2 for RM 9.00' }));

    // Back on the stall's menu, with the order on the pad and in the bar.
    await heading(NOR);
    expect(await nav().findByRole('link', { name: 'Cart 2 dishes' })).toBeInTheDocument();
    const pad = await page().findByRole('complementary', { name: 'Your order' });
    expect(pad).toHaveTextContent('2 Nasi lemak biasa');
    expect(pad).toHaveTextContent('SubtotalRM 9.00');
    expect(page().getByRole('link', { name: 'See your order 2 dishes, RM 9.00' })).toBeInTheDocument();
  });

  it('CT-CART-01 asks before replacing the cart of another stall', async () => {
    const engine = await sampleCentre();
    await put(engine, NOR, 'Nasi lemak biasa', 2);
    const { path, stall } = await dish(engine, SENG, 'Vegetarian fried bee hoon');
    renderApp(path, engine);
    await heading('Vegetarian fried bee hoon');
    await nav().findByRole('link', { name: 'Cart 2 dishes' });

    const add = page().getByRole('button', { name: 'Add 1 for RM 8.00' });
    await userEvent.click(add);
    const question = await page().findByRole('group', { name: new RegExp(`dishes from ${NOR}`) });
    expect(within(question).getByRole('button', { name: 'Keep my cart' })).toHaveFocus();
    await userEvent.click(within(question).getByRole('button', { name: 'Keep my cart' }));
    expect((await engine.getCart()).lines).toHaveLength(1);
    expect((await engine.getCart()).stall_id).not.toBe(stall.id);

    await userEvent.click(page().getByRole('button', { name: 'Add 1 for RM 8.00' }));
    await userEvent.click(await page().findByRole('button', { name: 'Start a new cart' }));
    await heading(SENG);
    expect(await nav().findByRole('link', { name: 'Cart 1 dish' })).toBeInTheDocument();
    expect((await engine.getCart()).stall_id).toBe(stall.id);
  });

  it('CT-CART-01 says so when the same dish would pass 20, and leaves the cart alone', async () => {
    const engine = await sampleCentre();
    await put(engine, SENG, 'Vegetarian fried bee hoon', 20);
    const { path } = await dish(engine, SENG, 'Vegetarian fried bee hoon');
    renderApp(path, engine);
    await heading('Vegetarian fried bee hoon');
    await userEvent.click(await page().findByRole('button', { name: 'Add 1 for RM 8.00' }));
    expect(await page().findByRole('alert')).toHaveTextContent('You can order up to 20 of the same dish.');
    expect(await nav().findByRole('link', { name: 'Cart 20 dishes' })).toBeInTheDocument();
  });
});

describe('CT-CART-02 editing the cart (FR08 fit 1, 2, 4)', () => {
  it('CT-CART-02 removes a line at 0, updates the total, and is the same after a reload', async () => {
    const factory = new IDBFactory();
    const engine = await sampleCentre({ factory });
    await put(engine, NOR, 'Nasi lemak biasa');
    await put(engine, NOR, 'Teh tarik');
    const first = renderApp('/cart', engine);
    await heading('Cart');
    const list = await page().findByRole('list', { name: 'Dishes in this order' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    // 4.50 + 2.80, 3.00 delivery, 0.50 service.
    expect(page().getByRole('status')).toHaveTextContent('Your total is RM 10.80.');

    await userEvent.click(page().getByRole('button', { name: 'One more Nasi lemak biasa' }));
    await waitFor(() => expect(page().getByRole('status')).toHaveTextContent('Your total is RM 15.30.'));
    // At one, the minus button asks first, and keeping the dish changes nothing.
    const minus = () => page().getAllByRole('button', { name: 'Remove Teh tarik' })[0]!;
    await userEvent.click(minus());
    const question = page().getByRole('group', { name: 'Take Teh tarik off your order?' });
    expect(within(question).getByRole('button', { name: 'Keep it' })).toHaveFocus();
    await userEvent.click(within(question).getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(minus()).toHaveFocus());
    expect((await engine.getCart()).lines).toHaveLength(2);

    await userEvent.click(minus());
    await userEvent.click(page().getByRole('button', { name: 'Take it off' }));
    await waitFor(() => expect(page().getByRole('status')).toHaveTextContent('Your total is RM 12.50.'));
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(page().getByRole('heading', { name: 'Your order' })).toHaveFocus();

    await userEvent.click(page().getByRole('button', { name: 'Add a note for Nasi lemak biasa' }));
    const note = page().getByLabelText('Note for Nasi lemak biasa');
    expect(note).toHaveAttribute('maxlength', '140');
    await userEvent.type(note, 'Less sambal');
    await userEvent.click(page().getByRole('button', { name: 'Save note' }));
    expect(await page().findByText('Note: Less sambal')).toBeInTheDocument();
    expect(await axeViolations(first.container)).toEqual([]);
    first.unmount();

    renderApp('/cart', await startTestEngine({ factory }));
    await heading('Cart');
    const again = await page().findByRole('list', { name: 'Dishes in this order' });
    expect(within(again).getAllByRole('listitem')).toHaveLength(1);
    expect(again).toHaveTextContent('2 Nasi lemak biasa');
    expect(again).toHaveTextContent('Note: Less sambal');
  });

  it('CT-CART-02 asks before clearing, then offers the stalls', async () => {
    const engine = await sampleCentre();
    await put(engine, NOR, 'Teh tarik');
    renderApp('/cart', engine);
    await heading('Cart');
    await userEvent.click(await page().findByRole('button', { name: 'Clear the cart' }));
    const question = page().getByRole('group', { name: 'Take every dish off this order?' });
    await userEvent.click(within(question).getByRole('button', { name: 'Clear the cart' }));
    expect(await page().findByText(/Your cart is empty/)).toBeInTheDocument();
    expect(page().getByRole('link', { name: 'Browse the stalls' })).toHaveAttribute('href', '/');
    expect((await engine.getCart()).lines).toEqual([]);
  });

  it('CT-CART-02 keeps a dish that sold out, marked, and holds checkout until it is removed', async () => {
    const engine = await sampleCentre();
    await put(engine, NOR, 'Nasi lemak biasa');
    const { item } = await dish(engine, NOR, 'Teh tarik');
    await put(engine, NOR, 'Teh tarik');
    renderApp('/cart', engine);
    await heading('Cart');
    await page().findByRole('link', { name: 'Go to checkout' });
    const owner = (await engine.getSampleLogins()).find((l) => l.role === 'owner' && l.stall_name === NOR)!;
    await engine.signIn({ email: owner.email, password: owner.password });
    await engine.setItemAvailability(item.id, false);
    await engine.signOut();
    // The cart asks again when the tab comes back into view.
    document.dispatchEvent(new Event('visibilitychange'));
    expect(await page().findByText(/Remove it to order the rest/)).toBeInTheDocument();
    expect(page().getByRole('button', { name: 'Go to checkout' })).toBeDisabled();
    await userEvent.click(page().getByRole('button', { name: 'Remove Teh tarik' }));
    expect(await page().findByRole('link', { name: 'Go to checkout' })).toBeInTheDocument();
  });

  it('offers no cart to stall staff', async () => {
    const engine = await sampleCentre();
    const owner = (await engine.getSampleLogins()).find((l) => l.role === 'owner')!;
    await engine.signIn({ email: owner.email, password: owner.password });
    renderApp('/cart', engine);
    await heading('Cart');
    expect(await page().findByText(/Only customer accounts can order/)).toBeInTheDocument();
    expect(nav().queryByRole('link', { name: /^Cart/ })).not.toBeInTheDocument();
  });
});
