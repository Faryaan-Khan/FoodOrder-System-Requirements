import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RouteTransition } from './RouteTransition';
import { setMotionSetting } from './useMotionPreference';

afterEach(() => setMotionSetting('system'));

describe('NFR01 route transition layout', () => {
  it('takes the leaving page out of the flow so only the new page takes space', async () => {
    setMotionSetting('full');
    // jsdom has no layout; give pages a size so Motion can pin the leaving one.
    const real = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const style = real(el, pseudo);
      if (!(el as HTMLElement).dataset?.routeKey) return style;
      return new Proxy(style, {
        get: (target, prop) => (prop === 'width' ? '400px' : prop === 'height' ? '300px' : Reflect.get(target, prop)),
      });
    });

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
    await waitFor(() => expect(leaving.dataset.motionPopId).toBeDefined());
    expect(leaving).toHaveAttribute('inert');
    const entering = screen.getByText('Page B').closest<HTMLElement>('[data-route-key]')!;
    expect(entering.dataset.motionPopId).toBeUndefined();
    expect(entering).not.toHaveAttribute('inert');
  });
});
