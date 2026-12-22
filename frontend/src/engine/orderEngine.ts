import type { Clock } from './clock';
import type {
  Account,
  ActorContext,
  AddToCartInput,
  Address,
  AddressInput,
  Cart,
  CartPricing,
  CatalogueQuery,
  CoreAction,
  CreateStaffInput,
  CreateStallInput,
  EngineEvent,
  FosCore,
  Id,
  KitchenQueue,
  Menu,
  MenuItem,
  MenuItemInput,
  MenuSection,
  Order,
  OrderEngine,
  OrderStatus,
  PlaceOrderInput,
  PlatformSettings,
  PlatformSettingsInput,
  RegisterInput,
  RejectionReason,
  ReorderResult,
  SectionInput,
  Session,
  SignInInput,
  Stall,
  StallSettingsInput,
  StallSummary,
  TransitionAction,
  TransitionActor,
} from './contract';
import { hashPassword, verifyPassword } from './crypto';
import { EngineFailure, fail, toEngineFailure, unwrap } from './errors';
import { malaysiaDay, newToken, orderNumber, slugify, uuidv7 } from './ids';
import type {
  AccountRecord,
  AddressRecord,
  CartRecord,
  CounterRecord,
  CredentialRecord,
  IdempotencyRecord,
  MenuRecord,
  SessionRecord,
  SettingsRecord,
  StallRecord,
} from './records';
import { DEVICE_CART_KEY } from './records';
import { SAMPLE_CUSTOMER_ADDRESS, SAMPLE_LOGINS, type SampleLogin } from './sample';
import { buildSampleStalls, defaultSettings } from './sampleCentreSeed';
import { transact, type Tx } from './storage';

/** First run: no server, so each browser holds its own centre and sets it up once. */
export interface CentreStatus {
  has_admin: boolean;
  has_stalls: boolean;
  sample_loaded: boolean;
}

/** First-run operations, proposed for engine-api.ts; the host serves them until the contract adds them. */
export interface FirstRunOperations {
  getCentreStatus(): Promise<CentreStatus>;
  /** Creates the administrator and signs in. Only while this browser has no administrator. */
  setUpCentre(input: RegisterInput): Promise<Session>;
  /** Writes the sample stalls, menus and one account per role. Only into an empty browser. */
  loadSampleCentre(): Promise<SampleLogin[]>;
  /** The sample sign-ins, if this browser loaded the sample centre; otherwise empty. */
  getSampleLogins(): Promise<SampleLogin[]>;
  /** Gives a stall without an owner its owner account. Administrator only. */
  assignStallOwner(stallId: Id, input: CreateStaffInput): Promise<Account>;
  /**
   * Removes the sample centre and everything in this browser's engine
   * storage, so the first-run screen shows again. Administrator only, and only
   * when the sample centre was loaded.
   */
  removeSampleCentre(): Promise<void>;
  /** Replaces the password; required before anything else for temporary passwords (FR18 fit 5, FR20 fit 4). */
  changePassword(current: string, next: string): Promise<Session>;
}

/** What is running, for the v0.2.0 skeleton screen and support. */
export interface EngineInfo {
  /** Where the host runs: a dedicated Web Worker, or the main thread in tests. */
  host: 'worker' | 'main-thread';
  core: {
    kind: 'wasm' | 'test-double';
    version: string | null;
    /** The FosCore functions this build of the core exports. Each release adds more. */
    functions: string[];
    /** format_myr(1290) run inside the core, proving it executes; null if the build lacks it. */
    sample_price: string | null;
  };
  storage: { kind: 'indexeddb'; schema_version: number };
}

export interface DiagnosticOperations {
  getEngineInfo(): Promise<EngineInfo>;
}

/** The OrderEngine without `subscribe`, which lives on the main thread (see host.ts). */
export type HostEngine = Omit<OrderEngine, 'subscribe'> &
  FirstRunOperations &
  DiagnosticOperations & {
    /** Hands the tab's stored token to the worker after it starts. */
    attachSession(token: string | null): Promise<void>;
    /** Applies due steps of the simulated delivery provider. Called every second. */
    tickDelivery(): Promise<number>;
  };

export type HostDeps = {
  db: IDBDatabase;
  core: FosCore;
  clock: Clock;
  publish: (event: EngineEvent) => void;
  /** Called when the tab's token changes, so the main thread can store it. */
  onToken?: (token: string | null, remember: boolean) => void;
  /** PBKDF2 iterations; tests lower it. */
  iterations?: number;
  /** Reported by getEngineInfo. */
  info?: { host: EngineInfo['host']; core: { kind: EngineInfo['core']['kind']; version: string | null } };
  online?: () => boolean;
};

export const DEFAULT_SETTINGS: Omit<PlatformSettings, 'updated_at'> = { service_fee_sen: 50, travel_minutes: 15 };
const SESSION_HOURS = 12;
const REMEMBER_DAYS = 30;
const IDEMPOTENCY_MS = 24 * 3_600_000;
const ANONYMOUS: ActorContext = { account_id: null, role: 'anonymous', stall_id: null };
const PROVIDER: TransitionActor = { account_id: null, role: 'delivery_provider', stall_id: null };
const DELIVERY_STATUSES: OrderStatus[] = ['ready', 'picked_up', 'on_the_way'];

const ALL = [
  'meta',
  'accounts',
  'credentials',
  'sessions',
  'addresses',
  'stalls',
  'menus',
  'settings',
  'carts',
  'orders',
  'idempotency',
  'counters',
];

/**
 * The engine host: loads records, asks the Rust core to decide, writes the
 * result in one IndexedDB transaction, then publishes the event. Business
 * rules live in the core; this file is I/O, sessions and ids.
 */
/** Names of the functions a core build exports (a wasm-bindgen module or a plain object). */
export function coreFunctions(core: object): string[] {
  const names = new Set<string>();
  for (let o: object | null = core; o && o !== Object.prototype; o = Object.getPrototypeOf(o)) {
    for (const name of Object.getOwnPropertyNames(o)) {
      if (
        name !== 'default' &&
        name !== 'constructor' &&
        typeof (core as Record<string, unknown>)[name] === 'function'
      ) {
        names.add(name);
      }
    }
  }
  return [...names].sort();
}

/**
 * The Rust core grows release by release (v0.2.0 ships only the formatting
 * rules). A call to a function this build lacks fails cleanly with an
 * EngineError instead of a TypeError, so the host runs on any slice.
 */
export function withPartialCore(core: FosCore): FosCore {
  return new Proxy(core, {
    get(target, name, receiver) {
      const value = Reflect.get(target, name, receiver) as unknown;
      if (typeof name !== 'string' || typeof value === 'function' || name === 'then') return value;
      return () => {
        throw new EngineFailure({
          code: 'internal',
          message: 'This part of the ordering system arrives in a later release.',
        });
      };
    },
  });
}

export function createHostEngine(deps: HostDeps): HostEngine {
  const { db, clock } = deps;
  const core = withPartialCore(deps.core);
  const functions = coreFunctions(deps.core);
  const iterations = deps.iterations;
  const online = deps.online ?? (() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  let token: string | null = null;

  const nowIso = () => new Date(clock.now()).toISOString();

  /** Runs `work` in one transaction; events it returns are published only after the commit. */
  async function write<T>(stores: string[], work: (tx: Tx, events: EngineEvent[]) => Promise<T>): Promise<T> {
    const events: EngineEvent[] = [];
    const result = await transact(db, stores, 'readwrite', (tx) => work(tx, events));
    for (const event of events) deps.publish(event);
    return result;
  }

  const read = <T>(stores: string[], work: (tx: Tx) => Promise<T>) => transact(db, stores, 'readonly', work);

  /** Wraps every public method so unexpected errors become safe EngineErrors. */
  function guard<A extends unknown[], R>(fn: (...args: A) => Promise<R>) {
    return async (...args: A): Promise<R> => {
      try {
        return await fn(...args);
      } catch (error) {
        throw toEngineFailure(error);
      }
    };
  }

  function setToken(next: string | null, remember = false) {
    token = next;
    deps.onToken?.(next, remember);
  }

  /**
   * Re-reads the session and account on every call (engine-api.md section 2).
   * A token whose session or account is gone fails with unauthenticated, clears
   * the tab's token and ends the session everywhere.
   */
  async function actor(
    tx: Tx,
    options: { duringPasswordChange?: boolean } = {},
  ): Promise<{ ctx: ActorContext; account: AccountRecord | null }> {
    if (!token) return { ctx: ANONYMOUS, account: null };
    const session = await tx.get<SessionRecord>('sessions', token);
    const account =
      session && session.expires_at > nowIso()
        ? await tx.get<AccountRecord>('accounts', session.account_id)
        : undefined;
    if (!session || !account) {
      const ended = session?.account_id;
      setToken(null);
      if (ended) deps.publish({ type: 'session.ended', account_id: ended });
      fail('unauthenticated');
    }
    // An account made with a temporary password must choose its own first (FR18 fit 5, FR20 fit 4).
    if (account.must_change_password && !options.duringPasswordChange) {
      fail('forbidden', 'Please choose a new password first.');
    }
    return { ctx: { account_id: account.id, role: account.role, stall_id: account.stall_id }, account };
  }

  function authorize(
    ctx: ActorContext,
    action: CoreAction,
    resource: { stall_id?: Id | null; customer_id?: Id | null } = {},
  ) {
    unwrap(
      core.authorize(ctx, action, { stall_id: resource.stall_id ?? null, customer_id: resource.customer_id ?? null }),
    );
  }

  async function settings(tx: Tx): Promise<PlatformSettings> {
    const record = await tx.get<SettingsRecord>('settings', 'platform');
    return record?.key === 'platform' ? record.value : { ...DEFAULT_SETTINGS, updated_at: nowIso() };
  }

  async function simulationSpeed(tx: Tx): Promise<number> {
    const record = await tx.get<SettingsRecord>('settings', 'simulation_speed');
    return record?.key === 'simulation_speed' ? record.value : 1;
  }

  async function loadStall(tx: Tx, stallId: Id): Promise<StallRecord> {
    const stall = await tx.get<StallRecord>('stalls', stallId);
    if (!stall) fail('not_found');
    return stall;
  }

  async function loadMenuRecord(tx: Tx, stallId: Id): Promise<MenuRecord> {
    return (
      (await tx.get<MenuRecord>('menus', stallId)) ?? {
        stall_id: stallId,
        sections: [],
        archived: [],
        updated_at: nowIso(),
      }
    );
  }

  /** The stall with its computed fields (open state, ETA, tags, rating) brought up to date. */
  function refreshStall(stall: StallRecord, menu: MenuRecord, platform: PlatformSettings): Stall {
    const items = menu.sections.flatMap((s) => s.items);
    const summary = core.stall_summary(stall, items, platform, nowIso());
    return { ...stall, ...summary };
  }

  async function loadMenu(tx: Tx, stallId: Id): Promise<Menu> {
    const [stall, record, platform] = await Promise.all([
      loadStall(tx, stallId),
      loadMenuRecord(tx, stallId),
      settings(tx),
    ]);
    return { stall: refreshStall(stall, record, platform), sections: record.sections, updated_at: record.updated_at };
  }

  async function loadCart(tx: Tx): Promise<Cart> {
    const record = await tx.get<CartRecord>('carts', DEVICE_CART_KEY);
    return core.sanitize_cart(record?.cart ?? null, nowIso());
  }

  const saveCart = (tx: Tx, cart: Cart) => tx.put<CartRecord>('carts', { device: DEVICE_CART_KEY, cart });

  async function findItemStall(tx: Tx, itemId: Id): Promise<Id> {
    const menus = await tx.getAll<MenuRecord>('menus');
    const menu = menus.find((m) => m.sections.some((s) => s.items.some((i) => i.id === itemId)));
    if (!menu) fail('item_unavailable', 'That dish is no longer on the menu.');
    return menu.stall_id;
  }

  async function loadOrder(tx: Tx, orderId: Id): Promise<Order> {
    const order = await tx.get<Order>('orders', orderId);
    if (!order) fail('not_found');
    return order;
  }

  async function createSession(tx: Tx, account: Account, remember: boolean): Promise<Session> {
    const created = clock.now();
    const expires = created + (remember ? REMEMBER_DAYS * 24 : SESSION_HOURS) * 3_600_000;
    const record: SessionRecord = {
      token: newToken(),
      account_id: account.id,
      created_at: new Date(created).toISOString(),
      expires_at: new Date(expires).toISOString(),
    };
    await tx.put('sessions', record);
    setToken(record.token, remember);
    return { account: publicAccount(account), expires_at: record.expires_at };
  }

  async function endSessions(tx: Tx, accountId: Id) {
    const sessions = await tx.getAllByIndex<SessionRecord>('sessions', 'by_account', accountId);
    for (const s of sessions) await tx.delete('sessions', s.token);
  }

  const emailKey = (email: string) => email.trim().toLowerCase();

  async function emailTaken(tx: Tx, email: string): Promise<boolean> {
    return (await tx.getAllByIndex<AccountRecord>('accounts', 'by_email', emailKey(email))).length > 0;
  }

  /** Shared by register, staff accounts and new stall owners. */
  async function newAccountRecords(
    input: { name: string; email: string; password: string },
    role: Account['role'],
    stallId: Id | null,
    temporaryPassword = false,
    /** The sample logins are fixed data, checked against the core's rules by a test, not on every load. */
    trusted = false,
  ) {
    if (!trusted) {
      unwrap(core.validate_registration({ name: input.name, email: input.email, password: input.password }));
    }
    const hash = await hashPassword(input.password, iterations);
    const account: AccountRecord = {
      id: uuidv7(clock.now()),
      role,
      name: input.name.trim(),
      email: input.email.trim(),
      email_key: emailKey(input.email),
      stall_id: stallId,
      created_at: nowIso(),
      must_change_password: temporaryPassword,
    };
    const credential: CredentialRecord = { account_id: account.id, hash };
    return { account, credential };
  }

  async function putAccount(tx: Tx, account: AccountRecord, credential: CredentialRecord) {
    if (await emailTaken(tx, account.email)) fail('email_taken', 'An account with that email already exists.');
    await tx.put('accounts', account);
    await tx.put('credentials', credential);
  }

  async function addressesOf(tx: Tx, accountId: Id): Promise<AddressRecord[]> {
    const list = await tx.getAllByIndex<AddressRecord>('addresses', 'by_account', accountId);
    return list.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  }

  async function setDefault(tx: Tx, accountId: Id, addressId: Id | null) {
    for (const address of await addressesOf(tx, accountId)) {
      const isDefault = address.id === addressId;
      if (address.is_default !== isDefault) await tx.put('addresses', { ...address, is_default: isDefault });
    }
  }

  /** Applies one order move with a version check and records its event. */
  async function move(
    tx: Tx,
    events: EngineEvent[],
    orderId: Id,
    action: TransitionAction,
    who: TransitionActor,
    expectedVersion: number | undefined,
    options: { reason?: RejectionReason } = {},
  ): Promise<Order> {
    const order = await loadOrder(tx, orderId);
    if (expectedVersion !== undefined && order.version !== expectedVersion) {
      fail('version_conflict', 'This order just changed on another screen.', { current: order });
    }
    const [stall, platform, speed] = await Promise.all([
      loadStall(tx, order.stall_id),
      settings(tx),
      simulationSpeed(tx),
    ]);
    const result = unwrap(
      core.transition(order, action, who, stall, platform, nowIso(), {
        reason: options.reason,
        expected_version: order.version,
        speed: action === 'mark_ready' ? speed : undefined,
      }),
    );
    await tx.putIfVersion('orders', order.id, result.order, order.version);
    events.push(result.event);
    return result.order;
  }

  async function kitchenMove(orderId: Id, action: TransitionAction, expectedVersion: number, reason?: RejectionReason) {
    return write(['sessions', 'accounts', 'orders', 'stalls', 'settings'], async (tx, events) => {
      const { ctx } = await actor(tx);
      const order = await loadOrder(tx, orderId);
      authorize(ctx, action, { stall_id: order.stall_id, customer_id: order.customer_id });
      return move(tx, events, orderId, action, ctx, expectedVersion, { reason });
    });
  }

  async function ownerStallId(tx: Tx, action: CoreAction): Promise<Id> {
    const { ctx } = await actor(tx);
    if (!ctx.stall_id) fail('forbidden');
    authorize(ctx, action, { stall_id: ctx.stall_id });
    return ctx.stall_id;
  }

  /** Edits a stall's menu in place and publishes menu.changed. */
  async function editMenu<T>(action: CoreAction, edit: (menu: MenuRecord, stallId: Id) => T): Promise<T> {
    return write(['sessions', 'accounts', 'menus', 'stalls'], async (tx, events) => {
      const stallId = await ownerStallId(tx, action);
      await loadStall(tx, stallId);
      const menu = await loadMenuRecord(tx, stallId);
      const result = edit(menu, stallId);
      menu.updated_at = nowIso();
      await tx.put('menus', menu);
      events.push({ type: 'menu.changed', stall_id: stallId, updated_at: menu.updated_at });
      return result;
    });
  }

  function findItem(menu: MenuRecord, itemId: Id): { section: MenuSection; index: number; item: MenuItem } {
    for (const section of menu.sections) {
      const index = section.items.findIndex((i) => i.id === itemId);
      if (index >= 0) return { section, index, item: section.items[index]! };
    }
    fail('not_found');
  }

  function findSection(menu: MenuRecord, sectionId: Id): MenuSection {
    const section = menu.sections.find((s) => s.id === sectionId);
    if (!section)
      fail('validation_failed', 'That section does not exist.', {
        field_errors: [{ field: 'section_id', message: 'Unknown section' }],
      });
    return section;
  }

  function buildItem(input: MenuItemInput, stallId: Id, existing: MenuItem | null): MenuItem {
    unwrap(core.validate_menu_item(input));
    const pool = Array.from({ length: core.ids_needed_for_item(input) }, () => uuidv7(clock.now()));
    return unwrap(core.build_menu_item(input, stallId, pool, existing));
  }

  async function adminCtx(tx: Tx, action: CoreAction) {
    const { ctx } = await actor(tx);
    authorize(ctx, action);
    return ctx;
  }

  async function centreStatus(tx: Tx): Promise<CentreStatus> {
    const [admins, stalls, sample] = await Promise.all([
      tx.getAll<AccountRecord>('accounts'),
      tx.getAll<StallRecord>('stalls'),
      tx.get('meta', 'sample_loaded'),
    ]);
    return {
      has_admin: admins.some((a) => a.role === 'admin'),
      has_stalls: stalls.length > 0,
      sample_loaded: !!sample,
    };
  }

  const engine: HostEngine = {
    async attachSession(next) {
      token = next;
    },

    async getEngineInfo() {
      return {
        host: deps.info?.host ?? 'main-thread',
        core: {
          ...(deps.info?.core ?? { kind: 'test-double', version: null }),
          functions,
          sample_price: functions.includes('format_myr') ? core.format_myr(1290) : null,
        },
        storage: { kind: 'indexeddb', schema_version: db.version },
      };
    },

    /* ----------------------------------------------------------- Accounts */

    async register(input: RegisterInput) {
      const { account, credential } = await newAccountRecords(input, 'customer', null);
      return write(['accounts', 'credentials', 'sessions'], async (tx) => {
        await putAccount(tx, account, credential);
        return createSession(tx, account, false);
      });
    },

    async signIn(input: SignInInput) {
      const found = await read(['accounts', 'credentials'], async (tx) => {
        const [account] = await tx.getAllByIndex<AccountRecord>('accounts', 'by_email', emailKey(input.email));
        const credential = account ? await tx.get<CredentialRecord>('credentials', account.id) : undefined;
        return account && credential ? { account, credential } : null;
      });
      // Hash even when the email is unknown, so timing doesn't reveal which emails exist (FR01).
      const ok = await verifyPassword(input.password, found?.credential.hash ?? (await dummyHash()));
      if (!found || !ok) fail('invalid_credentials');
      return write(['sessions', 'accounts'], async (tx) => {
        const account = await tx.get<AccountRecord>('accounts', found.account.id);
        if (!account) fail('invalid_credentials');
        return createSession(tx, account, input.remember === true);
      });
    },

    async signOut() {
      await write(['sessions', 'accounts'], async (tx, events) => {
        const { ctx } = await actor(tx, { duringPasswordChange: true });
        if (!ctx.account_id) fail('unauthenticated');
        await tx.delete('sessions', token!);
        events.push({ type: 'session.ended', account_id: ctx.account_id });
      });
      setToken(null);
    },

    async currentSession() {
      if (!token) return null;
      try {
        return await read(['sessions', 'accounts'], async (tx) => {
          const { account } = await actor(tx, { duringPasswordChange: true });
          const session = await tx.get<SessionRecord>('sessions', token!);
          return account && session ? { account: publicAccount(account), expires_at: session.expires_at } : null;
        });
      } catch (error) {
        if ((error as { code?: string }).code === 'unauthenticated') return null;
        throw error;
      }
    },

    async changePassword(current: string, next: string) {
      const account = await read(['sessions', 'accounts'], async (tx) => {
        const { account } = await actor(tx, { duringPasswordChange: true });
        if (!account) fail('unauthenticated');
        return account;
      });
      if (next === current) {
        fail('validation_failed', 'Choose a password you have not used here.', {
          field_errors: [{ field: 'next', message: 'Must differ from the current password' }],
        });
      }
      unwrap(core.validate_registration({ name: account.name, email: account.email, password: next }));
      const credential = await read(['credentials'], (tx) => tx.get<CredentialRecord>('credentials', account.id));
      if (!credential || !(await verifyPassword(current, credential.hash))) fail('invalid_credentials');
      const hash = await hashPassword(next, iterations);
      return write(['sessions', 'accounts', 'credentials'], async (tx) => {
        const { account: fresh } = await actor(tx, { duringPasswordChange: true });
        await tx.put<CredentialRecord>('credentials', { account_id: account.id, hash });
        const updated: AccountRecord = { ...fresh!, must_change_password: false };
        await tx.put('accounts', updated);
        // Other devices and tabs signed in as this account must sign in again.
        for (const s of await tx.getAllByIndex<SessionRecord>('sessions', 'by_account', account.id)) {
          if (s.token !== token) await tx.delete('sessions', s.token);
        }
        const session = await tx.get<SessionRecord>('sessions', token!);
        return { account: publicAccount(updated), expires_at: session!.expires_at };
      });
    },

    async deleteAccount(password: string) {
      const account = await read(['sessions', 'accounts'], async (tx) => {
        const { ctx, account } = await actor(tx);
        authorize(ctx, 'delete_account', { customer_id: ctx.account_id });
        return account!;
      });
      const credential = await read(['credentials'], (tx) => tx.get<CredentialRecord>('credentials', account.id));
      if (!credential || !(await verifyPassword(password, credential.hash))) fail('invalid_credentials');
      await write(ALL, async (tx, events) => {
        await endSessions(tx, account.id);
        await tx.delete('accounts', account.id);
        await tx.delete('credentials', account.id);
        for (const address of await addressesOf(tx, account.id)) await tx.delete('addresses', address.id);
        for (const order of await tx.getAllByIndex<Order>('orders', 'by_customer', account.id)) {
          await tx.put('orders', core.anonymise_order(order));
        }
        await saveCart(tx, core.cart_clear(nowIso()));
        events.push({ type: 'session.ended', account_id: account.id });
      });
      setToken(null);
    },

    /* ---------------------------------------------------------- Addresses */

    async listAddresses() {
      return read(['sessions', 'accounts', 'addresses'], async (tx) => {
        const { ctx } = await actor(tx);
        authorize(ctx, 'manage_addresses', { customer_id: ctx.account_id });
        return (await addressesOf(tx, ctx.account_id!)).map(publicAddress);
      });
    },

    async addAddress(input: AddressInput) {
      unwrap(core.validate_address(input));
      return write(['sessions', 'accounts', 'addresses'], async (tx) => {
        const { ctx } = await actor(tx);
        authorize(ctx, 'manage_addresses', { customer_id: ctx.account_id });
        const existing = await addressesOf(tx, ctx.account_id!);
        const record: AddressRecord = {
          id: uuidv7(clock.now()),
          account_id: ctx.account_id!,
          created_at: nowIso(),
          ...addressFields(input),
          is_default: false,
        };
        await tx.put('addresses', record);
        if (input.make_default || existing.length === 0) await setDefault(tx, ctx.account_id!, record.id);
        return publicAddress((await tx.get<AddressRecord>('addresses', record.id))!);
      });
    },

    async updateAddress(id: Id, input: AddressInput) {
      unwrap(core.validate_address(input));
      return write(['sessions', 'accounts', 'addresses'], async (tx) => {
        const { ctx } = await actor(tx);
        authorize(ctx, 'manage_addresses', { customer_id: ctx.account_id });
        const current = await tx.get<AddressRecord>('addresses', id);
        if (!current || current.account_id !== ctx.account_id) fail('not_found');
        await tx.put('addresses', { ...current, ...addressFields(input) });
        if (input.make_default) await setDefault(tx, ctx.account_id!, id);
        return publicAddress((await tx.get<AddressRecord>('addresses', id))!);
      });
    },

    async removeAddress(id: Id) {
      await write(['sessions', 'accounts', 'addresses'], async (tx) => {
        const { ctx } = await actor(tx);
        authorize(ctx, 'manage_addresses', { customer_id: ctx.account_id });
        const current = await tx.get<AddressRecord>('addresses', id);
        if (!current || current.account_id !== ctx.account_id) fail('not_found');
        await tx.delete('addresses', id);
        if (current.is_default) {
          const remaining = await addressesOf(tx, ctx.account_id!);
          const next = core.next_default_address(
            remaining.map(publicAddress),
            remaining.map((a) => a.id),
          );
          await setDefault(tx, ctx.account_id!, next);
        }
      });
    },

    async setDefaultAddress(id: Id) {
      return write(['sessions', 'accounts', 'addresses'], async (tx) => {
        const { ctx } = await actor(tx);
        authorize(ctx, 'manage_addresses', { customer_id: ctx.account_id });
        const current = await tx.get<AddressRecord>('addresses', id);
        if (!current || current.account_id !== ctx.account_id) fail('not_found');
        await setDefault(tx, ctx.account_id!, id);
        return publicAddress((await tx.get<AddressRecord>('addresses', id))!);
      });
    },

    /* ---------------------------------------------------------- Catalogue */

    async listStalls(query?: CatalogueQuery) {
      return read(['sessions', 'accounts', 'stalls', 'menus', 'settings'], async (tx) => {
        await actor(tx);
        const [stalls, menus, platform] = await Promise.all([
          tx.getAll<StallRecord>('stalls'),
          tx.getAll<MenuRecord>('menus'),
          settings(tx),
        ]);
        const visible: StallSummary[] = [];
        const visibleMenus: Menu[] = [];
        for (const stall of stalls) {
          if (stall.suspended) continue;
          const record = menus.find((m) => m.stall_id === stall.id);
          if (!record || !record.sections.some((s) => s.items.some((i) => i.available))) continue;
          const summary = core.stall_summary(
            stall,
            record.sections.flatMap((s) => s.items),
            platform,
            nowIso(),
          );
          visible.push(summary);
          visibleMenus.push({
            stall: { ...stall, ...summary },
            sections: record.sections,
            updated_at: record.updated_at,
          });
        }
        const ranked = core.rank_stalls(visible);
        return query && (query.text || query.cuisines?.length || query.dietary?.length)
          ? core.search_catalogue(ranked, visibleMenus, query)
          : ranked;
      });
    },

    async getMenu(stallId: Id) {
      return read(['sessions', 'accounts', 'stalls', 'menus', 'settings'], async (tx) => {
        const { ctx } = await actor(tx);
        const menu = await loadMenu(tx, stallId);
        const ownStaff = ctx.stall_id === stallId;
        if (menu.stall.suspended && ctx.role !== 'admin' && !ownStaff) fail('not_found');
        return menu;
      });
    },

    /* --------------------------------------------------------------- Cart */

    async getCart() {
      return read(['sessions', 'accounts', 'carts'], async (tx) => {
        const { ctx } = await actor(tx);
        authorize(ctx, 'use_cart');
        return loadCart(tx);
      });
    },

    async priceCart(): Promise<CartPricing> {
      return read(['sessions', 'accounts', 'carts', 'stalls', 'menus', 'settings', 'addresses'], async (tx) => {
        const { ctx } = await actor(tx);
        authorize(ctx, 'use_cart');
        const cart = await loadCart(tx);
        const menu = cart.stall_id && cart.lines.length ? await loadMenu(tx, cart.stall_id).catch(() => null) : null;
        const signedIn = ctx.role === 'customer';
        const hasAddress = signedIn && (await addressesOf(tx, ctx.account_id!)).length > 0;
        return core.price_cart(cart, menu, await settings(tx), signedIn, hasAddress, nowIso());
      });
    },

    async addToCart(input: AddToCartInput) {
      return write(['sessions', 'accounts', 'carts', 'stalls', 'menus', 'settings'], async (tx) => {
        const { ctx } = await actor(tx);
        authorize(ctx, 'use_cart');
        const menu = await loadMenu(tx, await findItemStall(tx, input.item_id));
        const cart = unwrap(core.cart_add(await loadCart(tx), menu, input, uuidv7(clock.now()), nowIso()));
        await saveCart(tx, cart);
        return cart;
      });
    },

    async setLineQuantity(lineId: Id, quantity: number) {
      return editCart((cart, now) => core.cart_set_quantity(cart, lineId, quantity, now));
    },

    async setLineNote(lineId: Id, note: string | null) {
      return editCart((cart, now) => core.cart_set_note(cart, lineId, note, now));
    },

    async removeLine(lineId: Id) {
      return editCart((cart, now) => core.cart_remove(cart, lineId, now));
    },

    async clearCart() {
      return editCart((_cart, now) => ({ ok: true, value: core.cart_clear(now) }));
    },

    /* ------------------------------------------------------------- Orders */

    async placeOrder(input: PlaceOrderInput) {
      if (!online()) fail('offline');
      return write(ALL, async (tx, events) => {
        const { ctx, account } = await actor(tx);
        authorize(ctx, 'place_order', { customer_id: ctx.account_id });

        const replay = await tx.get<IdempotencyRecord>('idempotency', input.idempotency_key);
        if (replay && replay.account_id === ctx.account_id && clock.now() - Date.parse(replay.at) < IDEMPOTENCY_MS) {
          return loadOrder(tx, replay.order_id);
        }

        const cart = await loadCart(tx);
        if (!cart.stall_id || cart.lines.length === 0) fail('validation_failed', 'Your cart is empty.');
        const address = await tx.get<AddressRecord>('addresses', input.address_id);
        if (!address || address.account_id !== ctx.account_id) fail('not_found', 'Pick one of your saved addresses.');

        const menu = await loadMenu(tx, cart.stall_id);
        const day = malaysiaDay(clock.now());
        const counterKey = `${cart.stall_id}:${day}`;
        const counter = (await tx.get<CounterRecord>('counters', counterKey))?.value ?? 0;

        const result = unwrap(
          core.place_order({
            cart,
            menu,
            settings: await settings(tx),
            actor: ctx,
            customer: publicAccount(account!),
            address: publicAddress(address),
            payment: input.payment,
            expected_total_sen: input.expected_total_sen,
            ids: { order_id: uuidv7(clock.now()), number: orderNumber(counter + 1) },
            now: nowIso(),
          }),
        );

        await tx.putIfVersion('orders', result.order.id, result.order, 0);
        await tx.put<CounterRecord>('counters', { key: counterKey, value: counter + 1 });
        await tx.put<IdempotencyRecord>('idempotency', {
          key: input.idempotency_key,
          account_id: ctx.account_id!,
          order_id: result.order.id,
          at: nowIso(),
        });
        await saveCart(tx, core.cart_clear(nowIso()));
        events.push(result.event);
        return result.order;
      });
    },

    async listMyOrders() {
      return read(['sessions', 'accounts', 'orders'], async (tx) => {
        const { ctx } = await actor(tx);
        authorize(ctx, 'place_order', { customer_id: ctx.account_id });
        const orders = await tx.getAllByIndex<Order>('orders', 'by_customer', ctx.account_id!);
        return orders.sort((a, b) => b.placed_at.localeCompare(a.placed_at));
      });
    },

    async getOrder(orderId: Id) {
      return read(['sessions', 'accounts', 'orders'], async (tx) => {
        const { ctx } = await actor(tx);
        const order = await loadOrder(tx, orderId);
        authorize(ctx, 'view_order', { stall_id: order.stall_id, customer_id: order.customer_id });
        return order;
      });
    },

    async cancelOrder(orderId: Id, expectedVersion: number) {
      return kitchenMove(orderId, 'cancel', expectedVersion);
    },

    async reorder(orderId: Id): Promise<ReorderResult> {
      return write(['sessions', 'accounts', 'orders', 'carts', 'stalls', 'menus', 'settings'], async (tx) => {
        const { ctx } = await actor(tx);
        const order = await loadOrder(tx, orderId);
        authorize(ctx, 'view_order', { stall_id: order.stall_id, customer_id: order.customer_id });
        authorize(ctx, 'use_cart');
        const menu = await loadMenu(tx, order.stall_id);
        const ids = order.lines.map(() => uuidv7(clock.now()));
        const result = core.reorder(order, menu, await loadCart(tx), ids, nowIso());
        await saveCart(tx, result.cart);
        return result;
      });
    },

    async rateOrder(orderId: Id, stars: number) {
      return write(['sessions', 'accounts', 'orders', 'stalls'], async (tx, events) => {
        const { ctx } = await actor(tx);
        const order = await loadOrder(tx, orderId);
        const stall = await loadStall(tx, order.stall_id);
        const result = unwrap(core.rate(order, stall, stars, ctx, nowIso()));
        await tx.putIfVersion('orders', order.id, result.order, order.version);
        await tx.put('stalls', result.stall);
        events.push(result.event);
        return result.order;
      });
    },

    /* ------------------------------------------------------------ Kitchen */

    async getKitchenQueue(): Promise<KitchenQueue> {
      return read(['sessions', 'accounts', 'orders'], async (tx) => {
        const { ctx } = await actor(tx);
        if (!ctx.stall_id) fail('forbidden');
        authorize(ctx, 'view_order', { stall_id: ctx.stall_id });
        const byStatus = async (status: OrderStatus) =>
          (await tx.getAllByIndex<Order>('orders', 'by_stall_status', [ctx.stall_id!, status])).sort((a, b) =>
            a.placed_at.localeCompare(b.placed_at),
          );
        return {
          stall_id: ctx.stall_id,
          new: await byStatus('placed'),
          accepted: await byStatus('accepted'),
          preparing: await byStatus('preparing'),
          ready: await byStatus('ready'),
          generated_at: nowIso(),
        };
      });
    },

    acceptOrder: (orderId, expectedVersion) => kitchenMove(orderId, 'accept', expectedVersion),
    rejectOrder: (orderId, expectedVersion, reason) => kitchenMove(orderId, 'reject', expectedVersion, reason),
    startPreparing: (orderId, expectedVersion) => kitchenMove(orderId, 'start_preparing', expectedVersion),
    markReady: (orderId, expectedVersion) => kitchenMove(orderId, 'mark_ready', expectedVersion),

    /* --------------------------------------------------- Stall management */

    async getMyStall() {
      return read(['sessions', 'accounts', 'stalls', 'menus', 'settings'], async (tx) =>
        loadMenu(tx, await ownerStallId(tx, 'manage_menu')),
      );
    },

    async updateStallSettings(input: StallSettingsInput) {
      unwrap(core.validate_stall_settings(input));
      return write(['sessions', 'accounts', 'stalls', 'menus', 'settings'], async (tx, events) => {
        const stallId = await ownerStallId(tx, 'manage_stall_settings');
        const stall = await loadStall(tx, stallId);
        const next: StallRecord = {
          ...stall,
          ...(input.opening_hours !== undefined && { opening_hours: input.opening_hours }),
          ...(input.prep_minutes !== undefined && { prep_minutes: input.prep_minutes }),
          ...(input.paused !== undefined && { paused: input.paused }),
        };
        await tx.put('stalls', next);
        events.push({ type: 'stall.changed', stall_id: stallId });
        return refreshStall(next, await loadMenuRecord(tx, stallId), await settings(tx));
      });
    },

    async createSection(input: SectionInput) {
      if (!input.name?.trim())
        fail('validation_failed', 'Give the section a name.', {
          field_errors: [{ field: 'name', message: 'Required' }],
        });
      return editMenu('manage_menu', (menu, stallId) => {
        const section: MenuSection = {
          id: uuidv7(clock.now()),
          stall_id: stallId,
          name: input.name.trim(),
          sort_order: input.sort_order ?? menu.sections.length,
          items: [],
        };
        menu.sections.push(section);
        menu.sections.sort((a, b) => a.sort_order - b.sort_order);
        return section;
      });
    },

    async updateSection(sectionId: Id, input: SectionInput) {
      if (!input.name?.trim())
        fail('validation_failed', 'Give the section a name.', {
          field_errors: [{ field: 'name', message: 'Required' }],
        });
      return editMenu('manage_menu', (menu) => {
        const section = findSection(menu, sectionId);
        section.name = input.name.trim();
        if (input.sort_order !== undefined) section.sort_order = input.sort_order;
        menu.sections.sort((a, b) => a.sort_order - b.sort_order);
        return section;
      });
    },

    async deleteSection(sectionId: Id) {
      await editMenu('manage_menu', (menu) => {
        const section = findSection(menu, sectionId);
        if (section.items.length > 0) fail('validation_failed', 'Move or delete the dishes in this section first.');
        menu.sections = menu.sections.filter((s) => s.id !== sectionId);
      });
    },

    async createItem(input: MenuItemInput) {
      return editMenu('manage_menu', (menu, stallId) => {
        const section = findSection(menu, input.section_id);
        const item = buildItem(input, stallId, null);
        section.items.push(item);
        section.items.sort((a, b) => a.sort_order - b.sort_order);
        return item;
      });
    },

    async updateItem(itemId: Id, input: MenuItemInput) {
      return editMenu('manage_menu', (menu, stallId) => {
        const found = findItem(menu, itemId);
        const item = buildItem(input, stallId, found.item);
        found.section.items.splice(found.index, 1);
        const target = findSection(menu, input.section_id);
        target.items.push(item);
        target.items.sort((a, b) => a.sort_order - b.sort_order);
        return item;
      });
    },

    async deleteItem(itemId: Id) {
      await editMenu('manage_menu', (menu) => {
        const found = findItem(menu, itemId);
        found.section.items.splice(found.index, 1);
        menu.archived.push(found.item);
      });
    },

    async setItemAvailability(itemId: Id, available: boolean) {
      return editMenu('manage_menu', (menu) => {
        const found = findItem(menu, itemId);
        const item = { ...found.item, available };
        found.section.items[found.index] = item;
        return item;
      });
    },

    /* ------------------------------------------------------ Staff accounts */

    async listStaffAccounts() {
      return read(['sessions', 'accounts'], async (tx) => {
        const stallId = await ownerStallId(tx, 'manage_staff');
        const staff = await tx.getAllByIndex<AccountRecord>('accounts', 'by_stall', stallId);
        return staff.filter((a) => a.role === 'kitchen').map(publicAccount);
      });
    },

    async createStaffAccount(input: CreateStaffInput) {
      const stallId = await read(['sessions', 'accounts'], (tx) => ownerStallId(tx, 'manage_staff'));
      const { account, credential } = await newAccountRecords(
        { name: input.name, email: input.email, password: input.temporary_password },
        'kitchen',
        stallId,
        true,
      );
      return write(['sessions', 'accounts', 'credentials'], async (tx) => {
        await ownerStallId(tx, 'manage_staff');
        await putAccount(tx, account, credential);
        return publicAccount(account);
      });
    },

    async removeStaffAccount(accountId: Id) {
      await write(['sessions', 'accounts', 'credentials'], async (tx, events) => {
        const stallId = await ownerStallId(tx, 'manage_staff');
        const staff = await tx.get<AccountRecord>('accounts', accountId);
        if (!staff || staff.stall_id !== stallId || staff.role !== 'kitchen') fail('not_found');
        await endSessions(tx, accountId);
        await tx.delete('accounts', accountId);
        await tx.delete('credentials', accountId);
        events.push({ type: 'session.ended', account_id: accountId });
      });
    },

    /* ------------------------------------------------------ Administration */

    async listAllStalls() {
      return read(['sessions', 'accounts', 'stalls', 'menus', 'settings'], async (tx) => {
        await adminCtx(tx, 'administer_stalls');
        const platform = await settings(tx);
        const stalls = await tx.getAll<StallRecord>('stalls');
        return Promise.all(stalls.map(async (s) => refreshStall(s, await loadMenuRecord(tx, s.id), platform)));
      });
    },

    async createStall(input: CreateStallInput) {
      await read(['sessions', 'accounts'], (tx) => adminCtx(tx, 'administer_stalls'));
      if (!input.name?.trim() || !input.cuisine?.trim()) {
        fail('validation_failed', 'A stall needs a name and a cuisine.', {
          field_errors: [
            ...(input.name?.trim() ? [] : [{ field: 'name', message: 'Required' }]),
            ...(input.cuisine?.trim() ? [] : [{ field: 'cuisine', message: 'Required' }]),
          ],
        });
      }
      if (!Number.isInteger(input.delivery_fee_sen) || input.delivery_fee_sen < 0 || input.delivery_fee_sen > 99_999) {
        fail('validation_failed', 'Delivery fee must be between RM 0.00 and RM 999.99.', {
          field_errors: [{ field: 'delivery_fee_sen', message: 'Out of range' }],
        });
      }
      const stallId = uuidv7(clock.now());
      const { account, credential } = await newAccountRecords(
        { name: input.owner.name, email: input.owner.email, password: input.owner.temporary_password },
        'owner',
        stallId,
        true,
      );
      return write(['sessions', 'accounts', 'credentials', 'stalls', 'menus', 'settings'], async (tx, events) => {
        await adminCtx(tx, 'administer_stalls');
        const stall = newStallRecord(stallId, input);
        const menu: MenuRecord = { stall_id: stallId, sections: [], archived: [], updated_at: nowIso() };
        await putAccount(tx, account, credential);
        await tx.put('stalls', stall);
        await tx.put('menus', menu);
        events.push({ type: 'stall.changed', stall_id: stallId });
        return refreshStall(stall, menu, await settings(tx));
      });
    },

    async setStallSuspended(stallId: Id, suspended: boolean) {
      return write(['sessions', 'accounts', 'stalls', 'menus', 'settings'], async (tx, events) => {
        await adminCtx(tx, 'administer_stalls');
        const stall = { ...(await loadStall(tx, stallId)), suspended };
        await tx.put('stalls', stall);
        events.push({ type: 'stall.changed', stall_id: stallId });
        return refreshStall(stall, await loadMenuRecord(tx, stallId), await settings(tx));
      });
    },

    async getPlatformSettings() {
      return read(['sessions', 'accounts', 'settings'], async (tx) => {
        await adminCtx(tx, 'manage_platform_settings');
        return settings(tx);
      });
    },

    async updatePlatformSettings(input: PlatformSettingsInput) {
      unwrap(core.validate_platform_settings(input));
      return write(['sessions', 'accounts', 'settings'], async (tx, events) => {
        await adminCtx(tx, 'manage_platform_settings');
        const current = await settings(tx);
        const next: PlatformSettings = {
          service_fee_sen: input.service_fee_sen ?? current.service_fee_sen,
          travel_minutes: input.travel_minutes ?? current.travel_minutes,
          updated_at: nowIso(),
        };
        await tx.put<SettingsRecord>('settings', { key: 'platform', value: next });
        events.push({ type: 'settings.changed', settings: next });
        return next;
      });
    },

    /* ----------------------------------------------------------- First run */

    async getCentreStatus() {
      return read(['meta', 'accounts', 'stalls'], centreStatus);
    },

    async setUpCentre(input: RegisterInput) {
      const { account, credential } = await newAccountRecords(input, 'admin', null);
      return write(['meta', 'accounts', 'credentials', 'sessions', 'stalls', 'settings'], async (tx) => {
        if ((await centreStatus(tx)).has_admin)
          fail('forbidden', 'This centre already has an administrator. Please sign in.');
        await putAccount(tx, account, credential);
        if (!(await tx.get('settings', 'platform'))) await tx.put('settings', defaultSettings(clock.now()));
        return createSession(tx, account, false);
      });
    },

    async loadSampleCentre() {
      const empty = await read(['meta', 'accounts', 'stalls'], centreStatus);
      if (empty.has_admin || empty.has_stalls) fail('forbidden', 'This browser already has a centre.');
      const now = clock.now();
      const stalls = buildSampleStalls(now);
      // Hash before the transaction opens (see transact in storage.ts).
      const accounts = await Promise.all(
        SAMPLE_LOGINS.map(async (login) => {
          const stallId = login.stall_name ? stalls.find((s) => s.stall.name === login.stall_name)!.stall.id : null;
          return newAccountRecords(
            { name: login.name, email: login.email, password: login.password },
            login.role,
            stallId,
            false,
            true,
          );
        }),
      );
      await write(['meta', 'accounts', 'credentials', 'stalls', 'menus', 'settings', 'addresses'], async (tx) => {
        const status = await centreStatus(tx);
        if (status.has_admin || status.has_stalls) fail('forbidden', 'This browser already has a centre.');
        for (const { stall, menu } of stalls) {
          await tx.put('stalls', stall);
          await tx.put('menus', menu);
        }
        for (const { account, credential } of accounts) await putAccount(tx, account, credential);
        const customer = accounts.find((a) => a.account.role === 'customer')!.account;
        const address: AddressRecord = {
          id: uuidv7(now),
          account_id: customer.id,
          created_at: new Date(now).toISOString(),
          ...addressFields(SAMPLE_CUSTOMER_ADDRESS),
          is_default: true,
        };
        await tx.put('addresses', address);
        await tx.put('settings', defaultSettings(now));
        await tx.put('meta', { key: 'sample_loaded', value: new Date(now).toISOString() });
      });
      return SAMPLE_LOGINS;
    },

    async removeSampleCentre() {
      await write(ALL, async (tx, events) => {
        await adminCtx(tx, 'administer_stalls');
        if (!(await centreStatus(tx)).sample_loaded) fail('forbidden', 'Only a sample centre can be removed.');
        for (const store of ALL) await tx.clear(store);
        // One event for every tab: sessions end and views go back to set-up (FR21).
        events.push({ type: 'centre.reset' });
      });
      setToken(null);
    },

    async getSampleLogins() {
      return (await read(['meta', 'accounts', 'stalls'], centreStatus)).sample_loaded ? SAMPLE_LOGINS : [];
    },

    async assignStallOwner(stallId: Id, input: CreateStaffInput) {
      await read(['sessions', 'accounts'], (tx) => adminCtx(tx, 'administer_stalls'));
      const { account, credential } = await newAccountRecords(
        { name: input.name, email: input.email, password: input.temporary_password },
        'owner',
        stallId,
        true,
      );
      return write(['sessions', 'accounts', 'credentials', 'stalls'], async (tx, events) => {
        await adminCtx(tx, 'administer_stalls');
        await loadStall(tx, stallId);
        const staff = await tx.getAllByIndex<AccountRecord>('accounts', 'by_stall', stallId);
        if (staff.some((a) => a.role === 'owner')) {
          fail('validation_failed', 'This stall already has an owner.', {
            field_errors: [{ field: 'stall_id', message: 'Already has an owner' }],
          });
        }
        await putAccount(tx, account, credential);
        events.push({ type: 'stall.changed', stall_id: stallId });
        return publicAccount(account);
      });
    },

    /* --------------------------------------------------------------- Demo */

    async setSimulationSpeed(factor: number) {
      if (!Number.isFinite(factor) || factor < 1 || factor > 600) {
        fail('validation_failed', 'Speed must be between 1 and 600.', {
          field_errors: [{ field: 'factor', message: 'Out of range' }],
        });
      }
      await write(['settings'], (tx) => tx.put<SettingsRecord>('settings', { key: 'simulation_speed', value: factor }));
    },

    /**
     * Simulated delivery provider. Every open tab calls this each second; each
     * due step is applied with a version check, so when two tabs race one wins
     * and the other's version_conflict is ignored. Plans whose times passed
     * while every tab was closed catch up in order.
     */
    async tickDelivery() {
      const candidates = await read(['orders'], async (tx) => {
        const lists = await Promise.all(
          DELIVERY_STATUSES.map((s) => tx.getAllByIndex<Order>('orders', 'by_status', s)),
        );
        return lists.flat();
      });
      let applied = 0;
      for (const candidate of candidates) {
        for (const action of core.due_delivery_steps(candidate, nowIso())) {
          try {
            await write(['orders', 'stalls', 'settings'], async (tx, events) => {
              const current = await loadOrder(tx, candidate.id);
              if (!core.due_delivery_steps(current, nowIso()).includes(action)) return;
              await move(tx, events, current.id, action, PROVIDER, current.version);
              applied += 1;
            });
          } catch (error) {
            const code = (error as { code?: string }).code;
            if (code === 'version_conflict' || code === 'invalid_transition') break;
            throw toEngineFailure(error);
          }
        }
      }
      return applied;
    },
  };

  async function editCart(edit: (cart: Cart, now: string) => ReturnType<FosCore['cart_remove']>): Promise<Cart> {
    return write(['sessions', 'accounts', 'carts'], async (tx) => {
      const { ctx } = await actor(tx);
      authorize(ctx, 'use_cart');
      const cart = unwrap(edit(await loadCart(tx), nowIso()));
      await saveCart(tx, cart);
      return cart;
    });
  }

  let dummy: Promise<string> | null = null;
  function dummyHash() {
    dummy ??= hashPassword('not-a-real-password', iterations);
    return dummy;
  }

  // Every public method is guarded so storage and unexpected errors reach the
  // views as EngineErrors with safe messages.
  const guarded = {} as HostEngine;
  for (const [name, fn] of Object.entries(engine) as [keyof HostEngine, (...a: unknown[]) => Promise<unknown>][]) {
    (guarded as unknown as Record<string, unknown>)[name] = guard(fn);
  }
  return guarded;
}

function publicAccount(account: Account | AccountRecord): Account & { must_change_password: boolean } {
  return {
    must_change_password: 'must_change_password' in account ? account.must_change_password === true : false,
    id: account.id,
    role: account.role,
    name: account.name,
    email: account.email,
    stall_id: account.stall_id,
    created_at: account.created_at,
  };
}

function publicAddress(address: Address | AddressRecord): Address {
  return {
    id: address.id,
    label: address.label,
    line1: address.line1,
    line2: address.line2,
    postcode: address.postcode,
    city: address.city,
    is_default: address.is_default,
  };
}

function addressFields(input: AddressInput) {
  return {
    label: input.label.trim(),
    line1: input.line1.trim(),
    line2: input.line2?.trim() || null,
    postcode: input.postcode.trim(),
    city: input.city.trim(),
  };
}

export function newStallRecord(
  id: Id,
  input: Pick<CreateStallInput, 'name' | 'cuisine' | 'delivery_fee_sen'>,
): StallRecord {
  return {
    id,
    name: input.name.trim(),
    slug: slugify(input.name),
    cuisine: input.cuisine.trim(),
    image_url: null,
    rating_avg_x100: null,
    rating_count: 0,
    rating_total: 0,
    delivery_fee_sen: input.delivery_fee_sen,
    eta_minutes: 0,
    open_state: { kind: 'closed', opens_at: null },
    dietary_tags: [],
    prep_minutes: 10,
    opening_hours: (['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const).map((day) => ({
      day,
      open: '10:00',
      close: '22:00',
    })),
    paused: false,
    suspended: false,
  };
}
