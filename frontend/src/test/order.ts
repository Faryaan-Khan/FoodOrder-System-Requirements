import type { Menu, MenuItem, Order, PlaceOrderInput } from '../engine/contract';
import { manualClock } from '../engine/clock';
import { startTestEngine, type TestEngine } from './renderApp';

/** Tuesday 22 December 2026, 12:00 in Malaysia, when the sample stalls are open. */
export const lunchtime = () => manualClock(Date.UTC(2026, 11, 22, 4));

/** A browser with the sample centre loaded, at lunchtime. */
export async function sampleCentre(options: Parameters<typeof startTestEngine>[0] = {}) {
  const engine = await startTestEngine({ clock: lunchtime(), ...options });
  await engine.loadSampleCentre();
  return engine;
}

/** A stall's menu and one of its dishes, by name. */
export async function dish(engine: TestEngine, stallName: string, dishName: string) {
  const stall = (await engine.listStalls()).find((s) => s.name === stallName)!;
  const menu: Menu = await engine.getMenu(stall.id);
  const item: MenuItem = menu.sections.flatMap((s) => s.items).find((i) => i.name === dishName)!;
  return { stall, menu, item, path: `/stalls/${stall.id}/items/${item.id}` };
}

/** Puts a dish in the cart with the first choice of every required group. */
export async function put(engine: TestEngine, stallName: string, dishName: string, quantity = 1) {
  const { item } = await dish(engine, stallName, dishName);
  const option_ids = item.option_groups.flatMap((g) => g.choices.slice(0, g.min_select).map((c) => c.id));
  return engine.addToCart({ item_id: item.id, option_ids, quantity });
}

/** The engine with every placeOrder call written down: what the page sent, and the answer. */
export function watchOrders(engine: TestEngine) {
  const calls: { input: PlaceOrderInput; answer: Promise<Order> }[] = [];
  const watched = new Proxy(engine, {
    get(target, name, receiver) {
      if (name !== 'placeOrder') return Reflect.get(target, name, receiver) as unknown;
      return (input: PlaceOrderInput) => {
        const answer = target.placeOrder(input);
        calls.push({ input, answer });
        return answer;
      };
    },
  });
  return { watched, calls };
}
