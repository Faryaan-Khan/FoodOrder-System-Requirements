import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe';
import { page } from '../../test/page';
import { renderApp, startTestEngine, stopTestEngines } from '../../test/renderApp';

afterEach(() => stopTestEngines());

describe('CT-SETUP-01 first-run set-up (FR21 fit 1, 2)', () => {
  it('CT-SETUP-01 opens an empty browser on the set-up screen with both choices', async () => {
    const { container } = renderApp('/', await startTestEngine());
    expect(await screen.findByRole('heading', { level: 1, name: 'Open your hawker centre' })).toBeInTheDocument();
    expect(page().getByRole('heading', { name: 'Try the sample centre' })).toBeInTheDocument();
    expect(page().getByRole('heading', { name: 'Set up your centre' })).toBeInTheDocument();
    expect(page().getByRole('button', { name: 'Load sample centre' })).toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('CT-SETUP-01 creates exactly one administrator, signs them in, and never shows set-up again', async () => {
    const factory = new IDBFactory();
    const engine = await startTestEngine({ factory });
    const { router } = renderApp('/', engine);
    await screen.findByRole('heading', { level: 1, name: 'Open your hawker centre' });
    await userEvent.type(page().getByLabelText('Your name'), 'Puan Rohana');
    await userEvent.type(page().getByLabelText('Email'), 'rohana@example.com');
    await userEvent.type(page().getByLabelText('Password'), 'kopi-o-kosong');
    await userEvent.click(page().getByRole('button', { name: 'Set up and sign in' }));

    // Signed in as the administrator, on a centre with no stalls yet.
    expect(await screen.findByText('No stalls are listed yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Account' })).toBeInTheDocument();
    expect((await engine.currentSession())?.account.role).toBe('admin');

    await router.navigate('/set-up');
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await expect(
      engine.setUpCentre({ name: 'Someone else', email: 'other@example.com', password: 'another password' }),
    ).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('CT-SETUP-01 lets only one of two tabs set up the centre at the same moment', async () => {
    const factory = new IDBFactory();
    const one = await startTestEngine({ factory });
    const two = await startTestEngine({ factory });
    const results = await Promise.allSettled([
      one.setUpCentre({ name: 'First', email: 'first@example.com', password: 'first password' }),
      two.setUpCentre({ name: 'Second', email: 'second@example.com', password: 'second password' }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: { code: 'forbidden' } });
  });

  it('CT-SETUP-01 points out each field that needs fixing', async () => {
    renderApp('/set-up', await startTestEngine());
    await screen.findByRole('heading', { level: 1, name: 'Open your hawker centre' });
    await userEvent.type(page().getByLabelText('Email'), 'not an email');
    await userEvent.type(page().getByLabelText('Password'), 'short');
    await userEvent.click(page().getByRole('button', { name: 'Set up and sign in' }));
    expect(await page().findByRole('alert')).toHaveTextContent('Check the fields marked below.');
    expect(page().getByLabelText('Your name')).toHaveAccessibleDescription(/Enter your name/);
    // Focus moves to the first field that needs fixing.
    expect(page().getByLabelText('Your name')).toHaveFocus();
    expect(page().getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(page().getByLabelText('Password')).toHaveAccessibleDescription(/At least 8 characters.*Use at least 8/);
  });
});
