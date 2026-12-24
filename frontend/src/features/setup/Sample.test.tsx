import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from '../../test/page';
import { renderApp, startTestEngine, stopTestEngines } from '../../test/renderApp';

afterEach(() => stopTestEngines());

const ROLE_WORDS = {
  admin: 'Administrator',
  owner: 'Stall owner',
  kitchen: 'Kitchen staff',
  customer: 'Customer',
} as const;

describe('CT-SETUP-02 sample centre (FR21 fit 3 to 7, NFR04 fit 5)', () => {
  it('CT-SETUP-02 loads the sample centre and lists its sign-ins, each of which works', async () => {
    const factory = new IDBFactory();
    const engine = await startTestEngine({ factory });
    const { router } = renderApp('/', engine);
    await userEvent.click(await screen.findByRole('button', { name: 'Load sample centre' }));
    await screen.findByRole('heading', { level: 1, name: 'Medan Selera Seri Pagi' });
    await waitFor(() =>
      expect(
        page()
          .getAllByRole('link')
          .filter((l) => l.getAttribute('href')?.startsWith('/stalls/')),
      ).toHaveLength(6),
    );

    const logins = await engine.getSampleLogins();
    const roles = new Set(logins.map((l) => l.role));
    expect([...roles].sort()).toEqual(['admin', 'customer', 'kitchen', 'owner']);
    expect(new Set(logins.filter((l) => l.role === 'owner').map((l) => l.stall_name)).size).toBeGreaterThanOrEqual(2);
    expect(new Set(logins.filter((l) => l.role === 'kitchen').map((l) => l.stall_name)).size).toBeGreaterThanOrEqual(2);
    for (const login of logins) expect(login.email).toMatch(/@example\.com$/);

    for (const login of logins) {
      await router.navigate('/sign-in');
      const heading = await waitFor(() => page().getByRole('heading', { name: 'Sample sign-ins' }));
      const samples = within(heading.closest('section')!);
      await userEvent.click(samples.getByRole('button', { name: new RegExp(`^Use ${login.name}'s sign-in`) }));
      await userEvent.click(page().getByRole('button', { name: 'Sign in' }));
      await waitFor(() => {
        expect(page().queryByRole('alert')).toBeNull();
        expect(router.state.location.pathname).toBe('/');
      });
      await router.navigate('/account');
      const title = await waitFor(() => page().getByRole('heading', { level: 1, name: login.name }), { timeout: 4000 });
      expect(title.closest('header')).toHaveTextContent(`${ROLE_WORDS[login.role]} · ${login.email}`);
      // FR21 fit 6: sample accounts are not asked to change their password.
      expect(page().queryByText('Choose your own password')).not.toBeInTheDocument();
      await userEvent.click(await waitFor(() => page().getByRole('button', { name: 'Sign out' })));
      await waitFor(() => expect(router.state.location.pathname).toBe('/'));
      await within(screen.getByRole('navigation', { name: 'Main' })).findByRole('link', { name: 'Sign in' });
    }
  });

  it('CT-SETUP-02 keeps the sample centre in the browser that loaded it', async () => {
    const here = await startTestEngine({ factory: new IDBFactory() });
    const logins = await here.loadSampleCentre();
    const elsewhere = await startTestEngine({ factory: new IDBFactory() });
    expect(await elsewhere.getCentreStatus()).toMatchObject({ has_admin: false, has_stalls: false });
    expect(await elsewhere.getSampleLogins()).toEqual([]);
    for (const login of logins) {
      await expect(elsewhere.signIn({ email: login.email, password: login.password })).rejects.toMatchObject({
        code: 'invalid_credentials',
      });
    }
  });

  it('CT-SETUP-02 lets the administrator remove the sample centre, which brings back set-up', async () => {
    const engine = await startTestEngine({ factory: new IDBFactory() });
    const logins = await engine.loadSampleCentre();
    const admin = logins.find((l) => l.role === 'admin')!;
    await engine.signIn({ email: admin.email, password: admin.password });
    renderApp('/account', engine);
    await screen.findByRole('heading', { level: 1, name: admin.name });
    await userEvent.click(await page().findByRole('button', { name: 'Remove sample centre…' }));
    expect(page().getByRole('group')).toHaveTextContent(/deletes every sample stall, menu, account and order/);
    await userEvent.click(page().getByRole('button', { name: 'Remove sample centre' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Open your hawker centre' })).toBeInTheDocument();
    expect(await engine.getCentreStatus()).toEqual({ has_admin: false, has_stalls: false, sample_loaded: false });
    expect(await engine.listStalls()).toEqual([]);
    expect(await engine.currentSession()).toBeNull();
    await expect(engine.signIn({ email: admin.email, password: admin.password })).rejects.toMatchObject({
      code: 'invalid_credentials',
    });
  });
});
