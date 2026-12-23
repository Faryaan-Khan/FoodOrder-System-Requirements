// @vitest-environment node
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { manualClock } from './clock';
import type { EngineEvent, FosCore, Order } from './contract';
import { ENGINE_SCHEMA } from './engine';
import { coreFunctions, withPartialCore } from './orderEngine';
import { startInThread, type EngineClient } from './host';
import type { AccountRecord } from './records';
import { openDatabase, transact } from './storage';
import { createFakeCore } from './testing/fakeCore';
import { loadRealCore } from './testing/realCore';
import { SAMPLE_LOGINS } from './sample';

// Engine host tests: the real host, storage, RPC and event bus. They run
// against a test double of the Rust core, and also against the real
// fos-engine WebAssembly package when FOS_ENGINE_PKG points at its pkg folder.

const realCore = await loadRealCore();
// The Rust core grows per release. The full suite runs against it once it
// exports every function the host calls; until then the real build runs the
// partial-core suite at the end of this file.
const FULL_CORE = coreFunctions(createFakeCore());
const realMissing = realCore ? FULL_CORE.filter((name) => !coreFunctions(realCore).includes(name)) : [];
const realIsFull = realCore !== null && realMissing.length === 0;
const cores: [string, () => FosCore][] = [
  ['test double', createFakeCore],
  ...(realIsFull ? ([['fos-engine wasm', () => realCore]] as [string, () => FosCore][]) : []),
];

const FAST = 1_000; // PBKDF2 iterations for tests
const START = Date.UTC(2026, 11, 20, 4, 0, 0); // 12:00 in Malaysia

type Tab = EngineClient & { tickDelivery(): Promise<number> };

let factory: IDBFactory;
let clock: ReturnType<typeof manualClock>;
let channelName: string;
let makeCore: () => FosCore = createFakeCore;
const tabs: Tab[] = [];

/** Opens a tab; the first one loads the sample centre unless `sample` is false. */
async function openTab(options: { online?: () => boolean; sample?: boolean } = {}): Promise<Tab> {
  const tab = await startInThread({
    core: makeCore(),
    clock,
    indexedDB: factory,
    iterations: FAST,
    channelName,
    online: options.online,
  });
  tabs.push(tab);
  if (options.sample !== false && !(await tab.getCentreStatus()).has_stalls) await tab.loadSampleCentre();
  return tab;
}

async function setRole(email: string, role: AccountRecord['role'], stallId: string | null) {
  const db = await openDatabase(ENGINE_SCHEMA, factory);
  await transact(db, 'accounts', 'readwrite', async (tx) => {
    const [account] = await tx.getAllByIndex<AccountRecord>('accounts', 'by_email', email.toLowerCase());
    await tx.put('accounts', { ...account!, role, stall_id: stallId });
  });
  db.close();
}

function collect(tab: Tab) {
  const events: EngineEvent[] = [];
  tab.subscribe((e) => events.push(e));
  return events;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

async function customerWithCart(tab: Tab, email = 'aisyah@example.com') {
  await tab.register({ name: 'Aisyah', email, password: 'correct horse' });
  const address = await tab.addAddress({
    label: 'Hostel',
    line1: 'Block C, Room 12',
    postcode: '06010',
    city: 'Alor Setar',
  });
  const [stall] = await tab.listStalls({ text: 'nasi lemak' });
  const menu = await tab.getMenu(stall!.id);
  const dish = menu.sections[0]!.items.find((i) => i.name === 'Nasi lemak biasa')!;
  const spice = dish.option_groups[0]!.choices[1]!.id;
  await tab.addToCart({ item_id: dish.id, option_ids: [spice], quantity: 2 });
  return { address, stall: stall!, menu, dish, spice };
}

beforeEach(() => {
  factory = new IDBFactory();
  clock = manualClock(START);
  channelName = `fos-test-${Math.random()}`;
});

afterEach(() => {
  for (const tab of tabs.splice(0)) tab.dispose();
});

describe.each(cores)('engine host on the %s', (_name, core) => {
  beforeEach(() => {
    makeCore = core;
  });

  describe('CT-ENG-01 engine host: catalogue', () => {
    it('lists the sample stalls with available dishes', async () => {
      const tab = await openTab();
      const stalls = await tab.listStalls();
      expect(stalls).toHaveLength(6);
      expect(stalls.map((s) => s.name)).toContain("Kak Nor's Nasi Lemak");
    });

    it('hides suspended stalls from customers', async () => {
      const tab = await openTab();
      await tab.signIn({ email: 'admin@example.com', password: 'sample-admin' });
      const [first] = await tab.listStalls();
      await tab.setStallSuspended(first!.id, true);
      await tab.signOut();
      const names = (await tab.listStalls()).map((s) => s.id);
      expect(names).not.toContain(first!.id);
      await expect(tab.getMenu(first!.id)).rejects.toMatchObject({ code: 'not_found' });
    });
  });

  describe('CT-ENG-01 engine host: accounts (FR01, NFR04)', () => {
    it('registers, keeps only a salted hash and signs back in', async () => {
      const tab = await openTab();
      const session = await tab.register({ name: 'Aisyah', email: 'Aisyah@Example.com', password: 'correct horse' });
      expect(session.account).toMatchObject({ role: 'customer', name: 'Aisyah', stall_id: null });

      const db = await openDatabase(ENGINE_SCHEMA, factory);
      const dump = JSON.stringify(
        await transact(
          db,
          ENGINE_SCHEMA.stores.map((s) => s.name),
          'readonly',
          async (tx) => Promise.all(ENGINE_SCHEMA.stores.map((s) => tx.getAll(s.name))),
        ),
      );
      db.close();
      expect(dump).not.toContain('correct horse');
      expect(dump).toContain('pbkdf2-sha256$');

      await tab.signOut();
      expect(await tab.currentSession()).toBeNull();
      const again = await tab.signIn({ email: 'aisyah@example.com', password: 'correct horse' });
      expect(again.account.id).toBe(session.account.id);
    });

    it('gives the same error for a wrong password and an unknown email', async () => {
      const tab = await openTab();
      await tab.register({ name: 'Aisyah', email: 'aisyah@example.com', password: 'correct horse' });
      await tab.signOut();
      const wrong = await tab.signIn({ email: 'aisyah@example.com', password: 'wrong horse' }).catch((e) => e);
      const unknown = await tab.signIn({ email: 'nobody@example.com', password: 'correct horse' }).catch((e) => e);
      expect(wrong).toMatchObject({ code: 'invalid_credentials' });
      expect(unknown).toMatchObject({ code: 'invalid_credentials', message: wrong.message });
    });

    it('refuses a second account with the same email', async () => {
      const tab = await openTab();
      await tab.register({ name: 'A', email: 'same@example.com', password: 'password 1' });
      await tab.signOut();
      await expect(
        tab.register({ name: 'B', email: 'SAME@example.com', password: 'password 2' }),
      ).rejects.toMatchObject({
        code: 'email_taken',
      });
    });

    it('keeps sessions per tab', async () => {
      const customer = await openTab();
      const other = await openTab();
      await customer.register({ name: 'Aisyah', email: 'aisyah@example.com', password: 'correct horse' });
      expect(await customer.currentSession()).not.toBeNull();
      expect(await other.currentSession()).toBeNull();
    });
  });

  describe('CT-ENG-01 engine host: cart and checkout (FR04, FR05)', () => {
    it('builds a cart signed out and refuses a second stall without consent', async () => {
      const tab = await openTab();
      const stalls = await tab.listStalls();
      const open = stalls.filter((s) => s.open_state.kind === 'open');
      const menus = await Promise.all(open.map((s) => tab.getMenu(s.id)));
      const plainItem = (m: (typeof menus)[number]) =>
        m?.sections
          .flatMap((s) => s.items)
          .find((i) => i.available && i.option_groups.every((g) => g.min_select === 0));
      // Two stalls that each have a dish with no required choices.
      const [a, b] = menus.filter((m) => plainItem(m));
      const plain = (m: (typeof menus)[number]) => plainItem(m)!;
      await tab.addToCart({ item_id: plain(a!).id, option_ids: [], quantity: 1 });
      await expect(tab.addToCart({ item_id: plain(b!).id, option_ids: [], quantity: 1 })).rejects.toMatchObject({
        code: 'cart_other_stall',
      });
      const cart = await tab.addToCart({
        item_id: plain(b!).id,
        option_ids: [],
        quantity: 1,
        replace_other_stall: true,
      });
      expect(cart.stall_id).toBe(b!.stall.id);
      expect(cart.lines).toHaveLength(1);
    });

    it('places an order, empties the cart and tells other tabs', async () => {
      const tab = await openTab();
      const kitchenTab = await openTab();
      const heard = collect(kitchenTab);
      const { address } = await customerWithCart(tab);
      const pricing = await tab.priceCart();
      expect(pricing).toMatchObject({ can_checkout: true, subtotal_sen: 900, service_fee_sen: 50 });

      const order = await tab.placeOrder({
        address_id: address.id,
        payment: { method: 'cash_on_delivery' },
        expected_total_sen: pricing.total_sen,
        idempotency_key: crypto.randomUUID(),
      });
      expect(order).toMatchObject({ status: 'placed', version: 1, number: 'A001', total_sen: pricing.total_sen });
      expect((await tab.getCart()).lines).toEqual([]);
      await settle();
      expect(heard).toContainEqual(expect.objectContaining({ type: 'order.placed' }));
    });

    it('returns the first order when the same idempotency key is sent twice', async () => {
      const tab = await openTab();
      const { address, dish, spice } = await customerWithCart(tab);
      const pricing = await tab.priceCart();
      const input = {
        address_id: address.id,
        payment: { method: 'card_simulated' as const },
        expected_total_sen: pricing.total_sen,
        idempotency_key: crypto.randomUUID(),
      };
      const first = await tab.placeOrder(input);
      await tab.addToCart({ item_id: dish.id, option_ids: [spice], quantity: 1 });
      const second = await tab.placeOrder(input);
      expect(second.id).toBe(first.id);
      expect((await tab.listMyOrders()).map((o) => o.id)).toEqual([first.id]);
    });

    it('refuses a stale total and sends the new pricing', async () => {
      const tab = await openTab();
      const { address } = await customerWithCart(tab);
      const error = await tab
        .placeOrder({
          address_id: address.id,
          payment: { method: 'cash_on_delivery' },
          expected_total_sen: 1,
          idempotency_key: crypto.randomUUID(),
        })
        .catch((e) => e);
      expect(error).toMatchObject({ code: 'price_changed' });
      expect(error.pricing.total_sen).toBeGreaterThan(1);
      expect((await tab.getCart()).lines).toHaveLength(1); // nothing was written
    });

    it('blocks placing an order while offline (NFR13)', async () => {
      const tab = await openTab({ online: () => false });
      const { address } = await customerWithCart(tab);
      await expect(
        tab.placeOrder({
          address_id: address.id,
          payment: { method: 'cash_on_delivery' },
          expected_total_sen: 0,
          idempotency_key: crypto.randomUUID(),
        }),
      ).rejects.toMatchObject({ code: 'offline' });
    });

    it('numbers orders per stall per Malaysian day', async () => {
      const tab = await openTab();
      const { address, dish, spice } = await customerWithCart(tab);
      const place = async () =>
        tab.placeOrder({
          address_id: address.id,
          payment: { method: 'cash_on_delivery' },
          expected_total_sen: (await tab.priceCart()).total_sen,
          idempotency_key: crypto.randomUUID(),
        });
      expect((await place()).number).toBe('A001');
      await tab.addToCart({ item_id: dish.id, option_ids: [spice], quantity: 1 });
      expect((await place()).number).toBe('A002');
      clock.advance(24 * 3_600_000);
      // The 12-hour session has expired by the next day, so sign in again.
      await expect(tab.listMyOrders()).rejects.toMatchObject({ code: 'unauthenticated' });
      await tab.signIn({ email: 'aisyah@example.com', password: 'correct horse' });
      await tab.addToCart({ item_id: dish.id, option_ids: [spice], quantity: 1 });
      expect((await place()).number).toBe('A001');
    });
  });

  describe('CT-ENG-01 engine host: kitchen and delivery (FR06, FR14, NFR11)', () => {
    async function placedOrder() {
      const customer = await openTab();
      const kitchen = await openTab();
      const { address, stall } = await customerWithCart(customer);
      const order = await customer.placeOrder({
        address_id: address.id,
        payment: { method: 'cash_on_delivery' },
        expected_total_sen: (await customer.priceCart()).total_sen,
        idempotency_key: crypto.randomUUID(),
      });
      await kitchen.register({ name: 'Cook', email: 'cook@example.com', password: 'kitchen password' });
      await setRole('cook@example.com', 'kitchen', stall.id);
      return { customer, kitchen, order, stall };
    }

    it('shows the order on the kitchen queue and moves it along', async () => {
      const { kitchen, order } = await placedOrder();
      const queue = await kitchen.getKitchenQueue();
      expect(queue.new.map((o) => o.id)).toEqual([order.id]);
      const accepted = await kitchen.acceptOrder(order.id, 1);
      const preparing = await kitchen.startPreparing(order.id, accepted.version);
      const ready = await kitchen.markReady(order.id, preparing.version);
      expect(ready).toMatchObject({ status: 'ready', version: 4 });
      expect(ready.delivery_plan).not.toBeNull();
    });

    it('refuses a stale version and returns the current order', async () => {
      const { kitchen, order } = await placedOrder();
      await kitchen.acceptOrder(order.id, 1);
      const error = await kitchen.rejectOrder(order.id, 1, 'too_busy').catch((e) => e);
      expect(error).toMatchObject({ code: 'version_conflict' });
      expect(error.current).toMatchObject({ status: 'accepted', version: 2 });
    });

    it('lets only one of two racing tabs win', async () => {
      const { kitchen, order } = await placedOrder();
      const second = await openTab();
      await second.signIn({ email: 'cook@example.com', password: 'kitchen password' });
      const results = await Promise.allSettled([
        kitchen.acceptOrder(order.id, 1),
        second.rejectOrder(order.id, 1, 'too_busy'),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const failed = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
      expect(failed.reason).toMatchObject({ code: expect.stringMatching(/version_conflict|invalid_transition/) });
    });

    it('CT-ENG-02 refuses kitchen moves from a customer', async () => {
      const { customer, order } = await placedOrder();
      await expect(customer.acceptOrder(order.id, 1)).rejects.toMatchObject({ code: 'forbidden' });
    });

    it('delivers on the simulated provider, in order, and never shows an earlier status', async () => {
      const { customer, kitchen, order } = await placedOrder();
      const seen: string[] = [];
      customer.subscribe((e) => {
        if ('order' in e && e.order.id === order.id) seen.push(e.order.status);
      });
      let current: Order = await kitchen.acceptOrder(order.id, 1);
      current = await kitchen.startPreparing(order.id, current.version);
      await kitchen.markReady(order.id, current.version);

      expect(await customer.tickDelivery()).toBe(0); // nothing due yet
      clock.advance(30 * 60_000); // every tab was closed for half an hour
      const tabA = customer.tickDelivery();
      const tabB = kitchen.tickDelivery(); // a second tab ticking at the same time
      const applied = (await tabA) + (await tabB);
      expect(applied).toBe(3);
      expect(await customer.getOrder(order.id)).toMatchObject({ status: 'delivered', version: 7 });
      await settle();
      expect(seen).toEqual(['accepted', 'preparing', 'ready', 'picked_up', 'on_the_way', 'delivered']);
    });
  });

  describe('CT-ENG-02 engine host: sessions end when the account goes (FR20, NFR05)', () => {
    it('signs a removed staff member out of every tab', async () => {
      const owner = await openTab();
      const cookTab = await openTab();
      // A sample stall with no sample staff of its own.
      const stall = (await owner.listStalls()).find((s) => s.name === 'Ah Seng Char Kway Teow');
      await owner.register({ name: 'Owner', email: 'owner@example.com', password: 'owner password' });
      await setRole('owner@example.com', 'owner', stall!.id);
      const cook = await owner.createStaffAccount({
        name: 'Cook',
        email: 'cook@example.com',
        temporary_password: 'temporary 1',
      });
      await cookTab.signIn({ email: 'cook@example.com', password: 'temporary 1' });
      await cookTab.changePassword('temporary 1', 'my own password');
      expect((await owner.listStaffAccounts()).map((a) => a.id)).toEqual([cook.id]);

      const ownerEvents = collect(owner);
      await owner.removeStaffAccount(cook.id);
      await expect(cookTab.getKitchenQueue()).rejects.toMatchObject({ code: 'unauthenticated' });
      expect(await cookTab.currentSession()).toBeNull();
      await settle();
      expect(ownerEvents).toContainEqual({ type: 'session.ended', account_id: cook.id });
    });

    it('deletes an account but keeps its orders, anonymised, for the stall', async () => {
      const tab = await openTab();
      const { address, stall } = await customerWithCart(tab);
      const order = await tab.placeOrder({
        address_id: address.id,
        payment: { method: 'cash_on_delivery' },
        expected_total_sen: (await tab.priceCart()).total_sen,
        idempotency_key: crypto.randomUUID(),
      });
      await expect(tab.deleteAccount('wrong password')).rejects.toMatchObject({ code: 'invalid_credentials' });
      await tab.deleteAccount('correct horse');
      expect(await tab.currentSession()).toBeNull();

      const staff = await openTab();
      await staff.register({ name: 'Cook', email: 'cook@example.com', password: 'kitchen password' });
      await setRole('cook@example.com', 'kitchen', stall.id);
      expect(await staff.getOrder(order.id)).toMatchObject({
        customer_name: 'Deleted customer',
        address: { line1: '' },
      });
      await expect(staff.signIn({ email: 'aisyah@example.com', password: 'correct horse' })).rejects.toMatchObject({
        code: 'invalid_credentials',
      });
    });
  });

  describe('CT-ENG-02 engine host: stall management (FR16, FR17)', () => {
    it('lets the owner add a dish and mark it sold out, and tells open views', async () => {
      const owner = await openTab();
      const viewer = await openTab();
      // A sample stall with no sample staff of its own.
      const stall = (await owner.listStalls()).find((s) => s.name === 'Ah Seng Char Kway Teow');
      await owner.register({ name: 'Owner', email: 'owner@example.com', password: 'owner password' });
      await setRole('owner@example.com', 'owner', stall!.id);
      const heard = collect(viewer);

      const section = await owner.createSection({ name: 'Specials' });
      const dish = await owner.createItem({
        section_id: section.id,
        name: 'Nasi kerabu',
        price_sen: 1100,
        option_groups: [
          { name: 'Side', min_select: 0, max_select: 1, choices: [{ name: 'Salted egg', price_delta_sen: 200 }] },
        ],
      });
      expect(dish.option_groups[0]!.choices[0]!.id).toMatch(/^[0-9a-f-]{36}$/);
      await owner.setItemAvailability(dish.id, false);
      const menu = await viewer.getMenu(stall!.id);
      expect(menu.sections.find((s) => s.id === section.id)!.items[0]!.available).toBe(false);
      await expect(owner.deleteSection(section.id)).rejects.toMatchObject({ code: 'validation_failed' });
      await settle();
      expect(heard.filter((e) => e.type === 'menu.changed').length).toBeGreaterThanOrEqual(3);
    });

    it('refuses menu edits from someone who does not own the stall', async () => {
      const tab = await openTab();
      await tab.register({ name: 'Aisyah', email: 'aisyah@example.com', password: 'correct horse' });
      await expect(tab.createSection({ name: 'Mine now' })).rejects.toMatchObject({ code: 'forbidden' });
    });
  });

  describe('CT-ENG-02 engine host: first run (CR-05, FR18)', () => {
    it('starts empty and loads the sample centre once', async () => {
      const tab = await openTab({ sample: false });
      expect(await tab.getCentreStatus()).toEqual({ has_admin: false, has_stalls: false, sample_loaded: false });
      expect(await tab.listStalls()).toEqual([]);
      expect(await tab.getSampleLogins()).toEqual([]);
      const logins = await tab.loadSampleCentre();
      expect(logins.map((l) => l.role).sort()).toEqual(['admin', 'customer', 'kitchen', 'kitchen', 'owner', 'owner']);
      expect(logins.every((l) => l.email.endsWith('@example.com'))).toBe(true);
      expect(await tab.getCentreStatus()).toEqual({ has_admin: true, has_stalls: true, sample_loaded: true });
      await expect(tab.loadSampleCentre()).rejects.toMatchObject({ code: 'forbidden' });
      const other = await openTab({ sample: false });
      expect(await other.getSampleLogins()).toHaveLength(6);
    });

    it('lets every sample account sign in straight away', async () => {
      const tab = await openTab();
      for (const login of await tab.getSampleLogins()) {
        const session = await tab.signIn({ email: login.email, password: login.password });
        expect(session.account.role).toBe(login.role);
        await tab.signOut();
      }
      await tab.signIn({ email: 'kitchen.mamak@example.com', password: 'sample-kitchen' });
      expect((await tab.getKitchenQueue()).new).toEqual([]);
    });

    it('sets up a real centre with an administrator, only once', async () => {
      const tab = await openTab({ sample: false });
      const session = await tab.setUpCentre({
        name: 'Mei Lin Tan',
        email: 'boss@example.com',
        password: 'centre password',
      });
      expect(session.account.role).toBe('admin');
      await expect(tab.loadSampleCentre()).rejects.toMatchObject({ code: 'forbidden' });
      const other = await openTab({ sample: false });
      await expect(
        other.setUpCentre({ name: 'Someone', email: 'other@example.com', password: 'another password' }),
      ).rejects.toMatchObject({ code: 'forbidden', message: 'This centre has already been set up.' });
    });

    it('makes a stall owner choose a new password before anything else', async () => {
      const admin = await openTab({ sample: false });
      await admin.setUpCentre({ name: 'Mei Lin Tan', email: 'boss@example.com', password: 'centre password' });
      const stall = await admin.createStall({
        name: 'Roti John Corner',
        cuisine: 'Malay',
        delivery_fee_sen: 300,
        owner: { name: 'Zul Hakim', email: 'zul@example.com', temporary_password: 'temporary 1' },
      });
      expect(stall.name).toBe('Roti John Corner');

      const owner = await openTab({ sample: false });
      const first = await owner.signIn({ email: 'zul@example.com', password: 'temporary 1' });
      expect(first.account).toMatchObject({ role: 'owner', must_change_password: true });
      await expect(owner.getMyStall()).rejects.toMatchObject({
        code: 'forbidden',
        message: 'Please choose a new password first.',
      });
      await expect(owner.changePassword('temporary 1', 'temporary 1')).rejects.toMatchObject({
        code: 'validation_failed',
        field_errors: [{ field: 'new_password', message: 'must be different from your current password' }],
      });
      await expect(owner.changePassword('temporary 1', 'short')).rejects.toMatchObject({
        code: 'validation_failed',
        field_errors: [{ field: 'new_password', message: 'must be at least 8 characters' }],
      });
      await expect(owner.changePassword('wrong', 'my own password')).rejects.toMatchObject({
        code: 'invalid_credentials',
      });
      const changed = await owner.changePassword('temporary 1', 'my own password');
      expect(changed.account).toMatchObject({ must_change_password: false });
      expect((await owner.getMyStall()).stall.id).toBe(stall.id);
    });

    it('lets the administrator give a sample stall an owner, once', async () => {
      const admin = await openTab();
      await admin.signIn({ email: 'admin@example.com', password: 'sample-admin' });
      const unowned = (await admin.listAllStalls()).find((s) => s.name === 'Cendol Kak Yah')!;
      const owner = await admin.assignStallOwner(unowned.id, {
        name: 'Yati Salleh',
        email: 'yati@example.com',
        temporary_password: 'temporary 2',
      });
      expect(owner).toMatchObject({ role: 'owner', stall_id: unowned.id });
      await expect(
        admin.assignStallOwner(unowned.id, {
          name: 'Second',
          email: 'second@example.com',
          temporary_password: 'temporary 3',
        }),
      ).rejects.toMatchObject({ code: 'validation_failed' });
    });

    it('lets the administrator remove the sample centre so set-up shows again', async () => {
      const admin = await openTab();
      const viewer = await openTab({ sample: false });
      await viewer.signIn({ email: 'customer@example.com', password: 'sample-customer' });
      await admin.signIn({ email: 'admin@example.com', password: 'sample-admin' });
      const viewerEvents = collect(viewer);
      await admin.removeSampleCentre();
      await settle();
      // One centre.reset for every tab, not one session.ended per account.
      expect(viewerEvents).toEqual([{ type: 'centre.reset' }]);
      expect(await admin.getCentreStatus()).toEqual({ has_admin: false, has_stalls: false, sample_loaded: false });
      expect(await admin.currentSession()).toBeNull();
      expect(await viewer.currentSession()).toBeNull();
      expect(await viewer.getCart()).toMatchObject({ lines: [] });
      // The tab is anonymous again, so customer-only calls are refused.
      await expect(viewer.listMyOrders()).rejects.toMatchObject({ code: 'forbidden' });
    });

    it('refuses to remove a real centre', async () => {
      const admin = await openTab({ sample: false });
      await admin.setUpCentre({ name: 'Mei Lin Tan', email: 'boss@example.com', password: 'centre password' });
      await expect(admin.removeSampleCentre()).rejects.toMatchObject({ code: 'forbidden' });
    });

    it('refuses first-run administration from anyone but the administrator', async () => {
      const tab = await openTab();
      await tab.signIn({ email: 'customer@example.com', password: 'sample-customer' });
      const [stall] = await tab.listStalls();
      await expect(
        tab.assignStallOwner(stall!.id, { name: 'X', email: 'x@example.com', temporary_password: 'temporary 4' }),
      ).rejects.toMatchObject({ code: 'forbidden' });
    });
  });
});

// The core functions the host's stall list calls.
const STALL_LIST = ['rank_stalls', 'search_catalogue', 'stall_summary'];
const partialCores: [string, () => FosCore][] = [
  ['test double with formatting only', () => ({ format_myr: createFakeCore().format_myr }) as unknown as FosCore],
  ...(realCore && !realIsFull ? ([['fos-engine wasm (partial)', () => realCore]] as [string, () => FosCore][]) : []),
];

describe.each(partialCores)('CT-ENG-01 engine host on a core without every function: %s', (_name, partial) => {
  let engine: Tab;

  beforeEach(async () => {
    engine = await startInThread({
      core: partial(),
      indexedDB: new IDBFactory(),
      iterations: FAST,
      channelName: `fos-partial-${Math.random()}`,
    });
  });
  afterEach(() => engine.dispose());

  it('starts and reports which core functions the build has', async () => {
    const info = await engine.getEngineInfo();
    expect(info.core.functions).toContain('format_myr');
    expect(info.core.sample_price).toBe('RM 12.90');
  });

  it('refuses work that needs a later core with a clear engine error, not a crash', async () => {
    const laterRelease = {
      code: 'internal',
      message: 'This part of the ordering system arrives in a later release.',
    };
    const core = partial();
    const has = coreFunctions(core);
    if (STALL_LIST.every((name) => has.includes(name))) {
      // From v0.3.0 the core lists stalls, so check a function this build still lacks.
      const missing = FULL_CORE.find((name) => !has.includes(name));
      expect(missing).toBeDefined();
      const guarded = withPartialCore(core) as unknown as Record<string, () => unknown>;
      expect(() => guarded[missing!]!()).toThrow(expect.objectContaining(laterRelease));
    } else {
      await expect(engine.listStalls()).rejects.toMatchObject(laterRelease);
    }
    await expect(engine.tickDelivery()).resolves.toBe(0);
  });
});

// The host writes the fixed sample sign-ins without asking the core on every
// load (the v0.3.0 Rust build has no account rules yet), so they are checked
// here against every core that has the rules, the real one included.
describe('AS-06 sample sign-ins meet the registration rules (FR01)', () => {
  const withRules = [
    ['test double', createFakeCore()] as const,
    ...(realCore && coreFunctions(realCore).includes('validate_registration')
      ? ([['fos-engine wasm', realCore]] as const)
      : []),
  ];
  it.each(withRules)('on the %s', (_name, core) => {
    for (const login of SAMPLE_LOGINS) {
      expect(core.validate_registration({ name: login.name, email: login.email, password: login.password })).toEqual({
        ok: true,
        value: null,
      });
    }
  });
});
