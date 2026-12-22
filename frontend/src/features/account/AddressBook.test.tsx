import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { manualClock } from '../../engine/clock';
import { axeViolations } from '../../test/axe';
import { page } from '../../test/page';
import { renderApp, startTestEngine, stopTestEngines } from '../../test/renderApp';

afterEach(() => stopTestEngines());

/** A signed-in customer in a browser with the sample centre loaded. */
async function customer(clock = manualClock(Date.UTC(2026, 11, 22, 2))) {
  const engine = await startTestEngine({ clock });
  await engine.loadSampleCentre();
  await engine.register({ name: 'Aisyah', email: 'aisyah@example.com', password: 'correct horse' });
  return engine;
}

async function addAddress(fields: { label: string; line1: string; postcode: string; city: string }) {
  await userEvent.click(page().getByRole('button', { name: 'Add an address' }));
  await userEvent.type(page().getByLabelText('Name for this address'), fields.label);
  await userEvent.type(page().getByLabelText('Address line 1'), fields.line1);
  await userEvent.type(page().getByLabelText('Postcode'), fields.postcode);
  await userEvent.type(page().getByLabelText('Town or city'), fields.city);
  await userEvent.click(page().getByRole('button', { name: 'Save address' }));
}

/** Each saved address as "label" or "label (default)", in order. */
function saved() {
  const list = page().queryByRole('list', { name: 'Saved addresses' });
  if (!list) return [];
  return within(list)
    .getAllByRole('listitem')
    .map((row) => {
      const label = row.querySelector('p')!;
      const name = label.firstChild!.textContent!;
      return label.textContent!.includes('Default') ? `${name} (default)` : name;
    });
}

describe('CT-ACC-01 delivery address book (FR11 fit 1, 3)', () => {
  it('CT-ACC-01 adds addresses, makes one the default, and edits one', async () => {
    const clock = manualClock(Date.UTC(2026, 11, 22, 2));
    const engine = await customer(clock);
    const { container } = renderApp('/account/addresses', engine);
    await screen.findByRole('heading', { level: 1, name: 'Delivery addresses' });
    expect(await page().findByText(/No addresses yet/)).toBeInTheDocument();

    await addAddress({ label: 'Hostel', line1: 'Block C, Room 12', postcode: '06010', city: 'Alor Setar' });
    await waitFor(() => expect(saved()).toEqual(['Hostel (default)']));
    clock.advance(60_000);
    await addAddress({ label: 'Faculty', line1: 'Jalan Tun Abdul Razak', postcode: '05200', city: 'Alor Setar' });
    await waitFor(() => expect(saved()).toEqual(['Hostel (default)', 'Faculty']));
    // The postcode keeps its leading zero.
    expect(page().getByText(/06010 Alor Setar/)).toBeInTheDocument();

    await userEvent.click(page().getByRole('button', { name: 'Make Faculty the default' }));
    await waitFor(() => expect(saved()).toEqual(['Hostel', 'Faculty (default)']));
    expect(page().getByRole('status')).toHaveTextContent('Faculty is now your default address.');
    expect(page().getByRole('status')).not.toHaveTextContent('Siap');
    // The default is the one checkout will fill in (FR11 fit 2, checked by CT-CHECKOUT-01 in v0.5.0).
    expect((await engine.listAddresses()).find((a) => a.is_default)?.label).toBe('Faculty');

    await userEvent.click(page().getByRole('button', { name: 'Edit Hostel' }));
    const label = page().getByLabelText('Name for this address');
    await userEvent.clear(label);
    await userEvent.type(label, 'Kolej');
    await userEvent.click(page().getByRole('button', { name: 'Save address' }));
    await waitFor(() => expect(saved()).toEqual(['Kolej', 'Faculty (default)']));
    expect(await axeViolations(container)).toEqual([]);
  });

  it('CT-ACC-01 rejects a postcode that is not five digits, inline', async () => {
    renderApp('/account/addresses', await customer());
    await screen.findByRole('heading', { level: 1, name: 'Delivery addresses' });
    await waitFor(() => page().getByRole('button', { name: 'Add an address' }));
    await addAddress({ label: 'Home', line1: '12 Jalan Mawar', postcode: '5O45', city: 'Kuala Lumpur' });
    const postcode = page().getByLabelText('Postcode');
    await waitFor(() => expect(postcode).toHaveAttribute('aria-invalid', 'true'));
    expect(postcode).toHaveAccessibleDescription('Use the 5-digit postcode, like 50450.');
    // Focus goes to the field that needs fixing.
    expect(postcode).toHaveFocus();
    expect(saved()).toEqual([]);
  });

  it('CT-ACC-01 makes the most recently added address the default when the default is removed', async () => {
    const clock = manualClock(Date.UTC(2026, 11, 22, 2));
    const engine = await customer(clock);
    for (const [label, postcode] of [
      ['Hostel', '06010'],
      ['Faculty', '05200'],
      ['Home', '50450'],
    ] as const) {
      clock.advance(60_000);
      await engine.addAddress({ label, line1: 'Line 1', postcode, city: 'Alor Setar' });
    }
    renderApp('/account/addresses', engine);
    await waitFor(() => expect(saved()).toEqual(['Hostel (default)', 'Faculty', 'Home']));
    // Remove asks first and says where the default goes; Keep leaves everything as it was.
    await userEvent.click(page().getByRole('button', { name: 'Remove Hostel' }));
    let question = page().getByRole('group', { name: /^Remove the Hostel address\?/ });
    expect(question).toHaveTextContent('Remove the Hostel address? Home becomes your default address.');
    expect(within(question).getByRole('button', { name: 'Keep' })).toHaveFocus();
    await userEvent.click(within(question).getByRole('button', { name: 'Keep' }));
    expect(saved()).toEqual(['Hostel (default)', 'Faculty', 'Home']);

    await userEvent.click(page().getByRole('button', { name: 'Remove Hostel' }));
    question = page().getByRole('group', { name: /^Remove the Hostel address\?/ });
    await userEvent.click(within(question).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(saved()).toEqual(['Faculty', 'Home (default)']));
    expect(page().getByRole('status')).toHaveTextContent('Your Hostel address has been removed.');
  });
});
