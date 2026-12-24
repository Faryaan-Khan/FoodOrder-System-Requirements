import { render, screen, waitFor } from '@testing-library/react';
import { usePresence } from 'motion/react';
import { afterEach, describe, expect, it } from 'vitest';
import { RouteTransition } from './RouteTransition';
import { setMotionSetting } from './useMotionPreference';

afterEach(() => setMotionSetting('system'));

describe('NFR01 route transition layout', () => {
  it('takes the leaving page out of the flow so only the new page takes space', async () => {
    setMotionSetting('full');
    const { rerender } = render(
      <RouteTransition routeKey="/a">
        <p>Page A</p>
      </RouteTransition>,
    );
    rerender(
      <RouteTransition routeKey="/b">
        <p>Page B</p>
      </RouteTransition>,
    );

    expect(screen.getByText('Page B')).toBeInTheDocument();
    const leaving = screen.getByText('Page A').closest<HTMLElement>('[data-route-key]')!;
    // jsdom has no layout, so this checks the class; checkout.spec.ts checks the positions in a browser.
    expect(leaving.className).toContain('leaving');
    expect(leaving).toHaveAttribute('inert');
    const entering = screen.getByText('Page B').closest<HTMLElement>('[data-route-key]')!;
    expect(entering.className).not.toContain('leaving');
    expect(entering).not.toHaveAttribute('inert');
  });

  it('takes the old page away even when something animated inside it never finishes leaving', async () => {
    setMotionSetting('full');
    const Stuck = () => {
      usePresence(); // Registers as leaving, and never says it is done.
      return <p>Page A</p>;
    };
    const { rerender } = render(
      <RouteTransition routeKey="/a">
        <Stuck />
      </RouteTransition>,
    );
    rerender(
      <RouteTransition routeKey="/b">
        <p>Page B</p>
      </RouteTransition>,
    );
    await waitFor(() => expect(screen.queryByText('Page A')).not.toBeInTheDocument());
  });
});
