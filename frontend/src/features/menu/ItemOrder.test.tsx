import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe';
import { dish, sampleCentre } from '../../test/order';
import { page } from '../../test/page';
import { renderApp, stopTestEngines } from '../../test/renderApp';
import { manualClock } from '../../engine/clock';

afterEach(() => stopTestEngines());

const NOR = "Kak Nor's Nasi Lemak";

describe('CT-CART-03 choosing options (FR13 fit 1, 2)', () => {
  it('CT-CART-03 keeps Add off until the required group has a choice, and prices the choices', async () => {
    const engine = await sampleCentre();
    const { path } = await dish(engine, NOR, 'Nasi lemak ayam goreng');
    const { container } = renderApp(path, engine);
    await screen.findByRole('heading', { level: 1, name: 'Nasi lemak ayam goreng' });
    const add = page().getByRole('button', { name: /^Add 1 for/ });
    expect(add).toBeDisabled();
    expect(add).toHaveAccessibleDescription('Choose an option under Spice level first.');
    expect(await axeViolations(container)).toEqual([]);

    await userEvent.click(page().getByRole('radio', { name: 'Not spicy' }));
    expect(add).toBeEnabled();
    await userEvent.click(page().getByRole('radio', { name: /Fried egg/ }));
    await userEvent.click(page().getByRole('checkbox', { name: /Extra sambal/ }));
    expect(add).toHaveTextContent('Add 1 for RM 15.00');
    // An optional single choice can be taken back.
    await userEvent.click(page().getByRole('radio', { name: 'None' }));
    expect(add).toHaveTextContent('Add 1 for RM 13.50');
  });

  it('CT-CART-03 stops at the most a group allows and says why', async () => {
    const engine = await sampleCentre();
    const { path, item } = await dish(engine, NOR, 'Nasi lemak ayam goreng');
    const owner = (await engine.getSampleLogins()).find((l) => l.role === 'owner' && l.stall_name === NOR)!;
    await engine.signIn({ email: owner.email, password: owner.password });
    await engine.updateItem(item.id, {
      section_id: item.section_id,
      name: item.name,
      description: item.description,
      price_sen: item.price_sen,
      tags: item.tags,
      option_groups: item.option_groups.map((g) => (g.name === 'Add sides' ? { ...g, max_select: 2 } : g)),
    });
    await engine.signOut();
    renderApp(path, engine);
    await screen.findByRole('heading', { level: 1, name: item.name });
    await userEvent.click(page().getByRole('checkbox', { name: /Beef rendang/ }));
    await userEvent.click(page().getByRole('checkbox', { name: /Sambal squid/ }));
    const third = page().getByRole('checkbox', { name: /Extra sambal/ });
    expect(third).toBeDisabled();
    expect(page().getByRole('group', { name: /Add sides/ })).toHaveAccessibleDescription(
      "That's 2, the most you can pick here. Untick one to change it.",
    );
    await userEvent.click(page().getByRole('checkbox', { name: /Sambal squid/ }));
    expect(third).toBeEnabled();
  });

  it('takes no orders while the stall is closed', async () => {
    const engine = await sampleCentre({ clock: manualClock(Date.UTC(2026, 11, 22, 14)) });
    const { path } = await dish(engine, NOR, 'Nasi lemak biasa');
    renderApp(path, engine);
    await screen.findByRole('heading', { level: 1, name: 'Nasi lemak biasa' });
    expect(await page().findByText(/This stall isn't taking orders now/)).toBeInTheDocument();
    expect(page().getByRole('button', { name: /^Add 1 for/ })).toBeDisabled();
  });
});
