import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe';
import { page } from '../../test/page';
import { renderApp, startTestEngine, stopTestEngines } from '../../test/renderApp';

afterEach(() => stopTestEngines());

/** A browser with a centre already set up, so the app opens normally. */
async function centre() {
  const engine = await startTestEngine();
  await engine.loadSampleCentre();
  return engine;
}

async function fill(fields: Record<string, string>) {
  for (const [label, value] of Object.entries(fields)) {
    const input = page().getByLabelText(label);
    await userEvent.clear(input);
    await userEvent.type(input, value);
  }
}

const nav = () => within(screen.getByRole('navigation', { name: 'Main' }));

describe('CT-AUTH-01 register, sign in and sign out (FR01 fit 1 to 4, NFR05 fit 1)', () => {
  it('CT-AUTH-01 asks only for name, email and password to register', async () => {
    const { container } = renderApp('/sign-in?mode=register', await centre());
    await screen.findByRole('heading', { level: 1, name: 'Create your account' });
    const form = page().getByRole('button', { name: 'Create account' }).closest('form')!;
    const fields = [...form.querySelectorAll('input')].map((i) => i.name);
    expect(fields).toEqual(['name', 'email', 'password']);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('CT-AUTH-01 creates the account and signs the new customer in', async () => {
    const engine = await centre();
    const { router } = renderApp('/sign-in?mode=register', engine);
    await screen.findByRole('heading', { level: 1, name: 'Create your account' });
    await fill({ 'Your name': 'Aisyah', Email: 'aisyah@example.com', Password: 'correct horse' });
    await userEvent.click(page().getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(await nav().findByRole('link', { name: 'Account' })).toBeInTheDocument();
    expect((await engine.currentSession())?.account).toMatchObject({ name: 'Aisyah', role: 'customer' });
  });

  it('CT-AUTH-01 refuses an email already registered without saying whether it exists', async () => {
    const engine = await centre();
    await engine.register({ name: 'First', email: 'taken@example.com', password: 'first password' });
    await engine.signOut();
    renderApp('/sign-in?mode=register', engine);
    await screen.findByRole('heading', { level: 1, name: 'Create your account' });
    await fill({ 'Your name': 'Second', Email: 'taken@example.com', Password: 'second password' });
    await userEvent.click(page().getByRole('button', { name: 'Create account' }));
    const alert = await page().findByRole('alert');
    expect(alert).toHaveTextContent("We couldn't create an account with these details.");
    expect(alert.textContent).not.toMatch(/exists|already|registered|taken/i);
    expect(await engine.currentSession()).toBeNull();
  });

  it('CT-AUTH-01 shows an inline message for a password under 8 characters', async () => {
    renderApp('/sign-in?mode=register', await centre());
    await screen.findByRole('heading', { level: 1, name: 'Create your account' });
    await fill({ 'Your name': 'Aisyah', Email: 'aisyah@example.com', Password: 'seven77' });
    await userEvent.click(page().getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(page().getByLabelText('Password')).toHaveAttribute('aria-invalid', 'true'));
    expect(page().getByLabelText('Password')).toHaveAccessibleDescription(/Use at least 8 characters/);
  });

  it('CT-AUTH-01 refuses a wrong password and starts no session', async () => {
    const engine = await centre();
    await engine.register({ name: 'Aisyah', email: 'aisyah@example.com', password: 'correct horse' });
    await engine.signOut();
    renderApp('/sign-in', engine);
    await screen.findByRole('heading', { level: 1, name: 'Sign in' });
    await fill({ Email: 'aisyah@example.com', Password: 'wrong horse' });
    await userEvent.click(page().getByRole('button', { name: 'Sign in' }));
    expect(await page().findByRole('alert')).toHaveTextContent("That email and password don't match.");
    expect(await engine.currentSession()).toBeNull();
    expect(nav().getByRole('link', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('CT-AUTH-01 signs in, goes back to the page that asked, and signs out', async () => {
    const engine = await centre();
    await engine.register({ name: 'Aisyah', email: 'aisyah@example.com', password: 'correct horse' });
    await engine.signOut();
    const { router } = renderApp('/account/addresses', engine);
    // Signed out, the address book sends you to sign in first.
    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
    await screen.findByRole('heading', { level: 1, name: 'Sign in' });
    await fill({ Email: 'aisyah@example.com', Password: 'correct horse' });
    await userEvent.click(page().getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/account/addresses'));

    await router.navigate('/account');
    await userEvent.click(await waitFor(() => page().getByRole('button', { name: 'Sign out' })));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(await nav().findByRole('link', { name: 'Sign in' })).toBeInTheDocument();
    expect(await engine.currentSession()).toBeNull();
  });

  it('CT-AUTH-01 keeps what was typed when switching between the two tabs', async () => {
    renderApp('/sign-in', await centre());
    await screen.findByRole('heading', { level: 1, name: 'Sign in' });
    await fill({ Email: 'aisyah@example.com' });
    await userEvent.click(page().getByRole('link', { name: 'Create account' }));
    await screen.findByRole('heading', { level: 1, name: 'Create your account' });
    expect(page().getByLabelText('Email')).toHaveValue('aisyah@example.com');
  });
});
