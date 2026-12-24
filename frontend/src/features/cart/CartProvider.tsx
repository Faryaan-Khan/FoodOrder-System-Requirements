import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AddToCartInput, Cart, CartPricing, Menu } from '../../engine/contract';
import { useEngineState } from '../../app/EngineProvider';
import { useSession } from '../../app/SessionProvider';
import { isEngineError, type EngineClient } from '../../engine/host';

/** The cart, what it costs, and the menu its dishes come from. */
export type CartView = { cart: Cart; pricing: CartPricing; menu: Menu | null };

type CartState = {
  /** 'unavailable' for stall staff and administrators, who don't order. */
  status: 'loading' | 'ready' | 'unavailable' | 'failed';
  view: CartView | null;
  /** Dishes in the cart, counted before the engine has answered. */
  count: number;
  /** Goes up on every add, so the count can pulse once. */
  adds: number;
  /** These reject with an EngineError, and the cart shows what the engine has. */
  add: (input: AddToCartInput) => Promise<void>;
  setQuantity: (lineId: string, quantity: number) => Promise<void>;
  setNote: (lineId: string, note: string | null) => Promise<void>;
  clear: () => Promise<void>;
  refresh: () => Promise<void>;
};

const nothing = () => Promise.resolve();
const CartContext = createContext<CartState>({
  status: 'loading',
  view: null,
  count: 0,
  adds: 0,
  add: nothing,
  setQuantity: nothing,
  setNote: nothing,
  clear: nothing,
  refresh: nothing,
});

const countOf = (cart: Cart | undefined) => cart?.lines.reduce((sum, line) => sum + line.quantity, 0) ?? 0;

async function loadCart(engine: EngineClient): Promise<CartView> {
  const [cart, pricing] = await Promise.all([engine.getCart(), engine.priceCart()]);
  // A stall taken out of the centre leaves its dishes in the cart, marked as gone.
  const menu = cart.stall_id ? await engine.getMenu(cart.stall_id).catch(() => null) : null;
  return { cart, pricing, menu };
}

/**
 * One cart for every screen (FR04, FR08). The engine keeps it on the device
 * and does all the pricing; this holds the latest answer, shows a new count or
 * quantity at once, and asks again when a menu, stall or fee changes, when
 * someone signs in or out, and when the tab comes back into view.
 */
export function CartProvider({ children }: { children: ReactNode }) {
  const engine = useEngineState();
  const client = engine.status === 'ready' ? engine.engine : null;
  const resets = engine.status === 'ready' ? engine.resets : 0;
  const { status: sessionStatus, session } = useSession();
  const who = sessionStatus === 'checking' ? null : (session?.account.id ?? 'signed-out');
  const [state, setState] = useState<{ status: CartState['status']; view: CartView | null }>({
    status: 'loading',
    view: null,
  });
  const [extra, setExtra] = useState(0);
  const [adds, setAdds] = useState(0);
  // Only the answer to the latest request counts; an older one would undo a newer change on screen.
  const latest = useRef(0);

  const refresh = useCallback((): Promise<void> => {
    if (!client) return Promise.resolve();
    const mine = ++latest.current;
    const show = (next: { status: CartState['status']; view: CartView | null }) => {
      if (mine !== latest.current) return;
      setExtra(0);
      setState(next);
    };
    return loadCart(client).then(
      (view) => show({ status: 'ready', view }),
      (error: unknown) => {
        const staff = isEngineError(error) && error.code === 'forbidden';
        show({ status: staff ? 'unavailable' : 'failed', view: null });
      },
    );
  }, [client]);

  useEffect(() => {
    if (!client || who === null) return;
    void refresh();
    const unsubscribe = client.subscribe((event) => {
      if (
        event.type === 'menu.changed' ||
        event.type === 'stall.changed' ||
        event.type === 'settings.changed' ||
        event.type === 'order.placed'
      ) {
        void refresh();
      }
    });
    // Another tab may have changed the cart meanwhile.
    const onShow = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onShow);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [client, who, resets, refresh]);

  /** Runs one change, then shows what the engine has, whether or not it agreed. */
  const change = useCallback(
    async (run: (engine: EngineClient) => Promise<unknown>) => {
      if (!client) return;
      latest.current += 1;
      try {
        await run(client);
      } finally {
        await refresh();
      }
    },
    [client, refresh],
  );

  const actions = useMemo(
    () => ({
      add: (input: AddToCartInput) => {
        if (!input.replace_other_stall) setExtra((n) => n + input.quantity);
        return change(async (e) => {
          await e.addToCart(input);
          setAdds((n) => n + 1);
        });
      },
      setQuantity: (lineId: string, quantity: number) => {
        setState((s) => (s.view ? { ...s, view: withQuantity(s.view, lineId, quantity) } : s));
        return change((e) => e.setLineQuantity(lineId, quantity));
      },
      setNote: (lineId: string, note: string | null) => change((e) => e.setLineNote(lineId, note)),
      clear: () => change((e) => e.clearCart()),
      refresh,
    }),
    [change, refresh],
  );

  const value = useMemo(
    () => ({ ...state, count: countOf(state.view?.cart) + extra, adds, ...actions }),
    [state, extra, adds, actions],
  );
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

/** The cart with one line's quantity changed, until the engine's own answer replaces it. */
function withQuantity(view: CartView, lineId: string, quantity: number): CartView {
  const set = <L extends { line_id: string; quantity: number }>(lines: L[]) =>
    lines.flatMap((l) => (l.line_id !== lineId ? [l] : quantity > 0 ? [{ ...l, quantity }] : []));
  return {
    ...view,
    cart: { ...view.cart, lines: set(view.cart.lines) },
    pricing: { ...view.pricing, lines: set(view.pricing.lines) },
  };
}

export function useCart(): CartState {
  return useContext(CartContext);
}
