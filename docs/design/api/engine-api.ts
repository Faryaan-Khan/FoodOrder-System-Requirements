/**
 * Food Ordering System: engine contract.
 *
 * This file is the contract between the React views and the order engine.
 * The front end imports these types; the Rust core (`fos-core`) serialises to
 * exactly these shapes with serde (snake_case fields, tagged enums as shown),
 * and CI type-checks the generated `fos-engine` bindings against this file.
 *
 * Any change to the interface starts here, in its own reviewed pull request.
 * See docs/design/api/engine-api.md for behaviour, permissions and errors.
 *
 * Conventions
 * - Money is an integer number of sen (1 MYR = 100 sen). Names end in `_sen`.
 * - IDs are UUIDv7 strings. Times are ISO 8601 strings in UTC; views render
 *   them in Asia/Kuala_Lumpur (NFR10).
 * - Every state-changing call on an existing order takes `expectedVersion`.
 * - Every call either resolves with its result or rejects with `EngineError`.
 */

/* ------------------------------------------------------------------ Basics */

export type Id = string;
export type IsoDateTime = string;
export type Sen = number;

export type Role = 'customer' | 'kitchen' | 'owner' | 'admin';

export type DietaryTag = 'halal' | 'vegetarian' | 'vegan' | 'spicy' | 'contains_nuts' | 'contains_seafood';

/* ---------------------------------------------------------------- Accounts */

export interface Account {
  id: Id;
  role: Role;
  name: string;
  email: string;
  /** Set for kitchen and owner accounts; null for customer and admin (NFR12). */
  stall_id: Id | null;
  created_at: IsoDateTime;
  /**
   * True for accounts made by `createStall`, `createStaffAccount` and `assignStallOwner`,
   * which start with a temporary password (FR18 fit 5, FR20). While true, every call except
   * `changePassword`, `signOut` and `currentSession` fails with `forbidden` and the message
   * "Please choose a new password first."
   */
  must_change_password: boolean;
}

export interface Session {
  account: Account;
  expires_at: IsoDateTime;
}

export interface RegisterInput {
  name: string; // 1..80 chars
  email: string;
  password: string; // >= 8 chars (FR01); hashed with PBKDF2-SHA-256 in the engine host
}

export interface SignInInput {
  email: string;
  password: string;
  /** Keep the session after the tab closes. Default false (session per tab). */
  remember?: boolean;
}

export interface Address {
  id: Id;
  label: string; // e.g. "Hostel", "Faculty"
  line1: string;
  line2: string | null;
  postcode: string; // exactly 5 digits (FR11)
  city: string;
  is_default: boolean;
}

export interface AddressInput {
  label: string;
  line1: string;
  line2?: string | null;
  postcode: string;
  city: string;
  make_default?: boolean;
}

/* --------------------------------------------------------------- Catalogue */

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

/** Local Malaysian time, "HH:MM". A period may cross midnight (close < open). */
export interface OpeningPeriod {
  day: Weekday;
  open: string;
  close: string;
}

export type OpenState =
  | { kind: 'open'; closes_at: IsoDateTime }
  | { kind: 'closed'; opens_at: IsoDateTime | null }
  | { kind: 'paused' };

export interface StallSummary {
  id: Id;
  name: string;
  slug: string;
  cuisine: string;
  image_url: string | null;
  /** Average rating x 100, integer (e.g. 437 = 4.37). Null when unrated. */
  rating_avg_x100: number | null;
  rating_count: number;
  /** Sum of all stars given, so the average stays exact (avg = total / count). */
  rating_total: number;
  delivery_fee_sen: Sen;
  /** prep_minutes + the centre's travel_minutes, shown as "25 min" on the card (FR02, FR05). */
  eta_minutes: number;
  open_state: OpenState;
  /** Union of tags on available items, used by the filters (FR07). */
  dietary_tags: DietaryTag[];
  /**
   * When the stall joined the centre. The card marks it Baru (new) for its
   * first 30 days (FR02). Missing or null for stalls added before the date
   * was kept.
   */
  joined_at?: IsoDateTime | null;
}

export interface Stall extends StallSummary {
  prep_minutes: number; // FR17
  opening_hours: OpeningPeriod[];
  paused: boolean;
  suspended: boolean; // visible only to admin and the stall's own staff (FR18)
}

export interface OptionChoice {
  id: Id;
  name: string;
  price_delta_sen: Sen;
}

export interface OptionGroup {
  id: Id;
  name: string; // e.g. "Spice level"
  min_select: number; // 0 = optional
  max_select: number; // >= 1 and >= min_select
  choices: OptionChoice[];
}

export interface MenuItem {
  id: Id;
  stall_id: Id;
  section_id: Id;
  name: string;
  description: string | null;
  price_sen: Sen; // 0..99_999 (FR16)
  image_url: string | null;
  tags: DietaryTag[];
  available: boolean;
  option_groups: OptionGroup[];
  sort_order: number;
}

export interface MenuSection {
  id: Id;
  stall_id: Id;
  name: string;
  sort_order: number;
  items: MenuItem[];
}

export interface Menu {
  stall: Stall;
  sections: MenuSection[];
  updated_at: IsoDateTime;
}

export interface CatalogueQuery {
  /** Free text matched against stall, cuisine and dish names, case and accent insensitive (FR07). */
  text?: string;
  cuisines?: string[];
  dietary?: DietaryTag[];
}

/* -------------------------------------------------------------------- Cart */

export interface CartLine {
  /**
   * Id generated by the host when the line is first created. Adding the same
   * item with the same (sorted) options again grows this line instead (FR13).
   */
  line_id: Id;
  item_id: Id;
  option_ids: Id[]; // sorted; the same item with the same options merges into one line (FR13)
  quantity: number; // 1..20 (FR04)
  note: string | null; // <= 140 chars (FR08)
}

export interface Cart {
  stall_id: Id | null;
  lines: CartLine[];
  updated_at: IsoDateTime;
}

export interface PricedLine {
  line_id: Id;
  item_id: Id;
  name: string;
  option_names: string[];
  unit_price_sen: Sen; // base price plus chosen deltas (FR13)
  quantity: number;
  line_total_sen: Sen;
  available: boolean; // false if sold out since it was added
}

export type CheckoutBlocker = 'empty_cart' | 'stall_closed' | 'item_unavailable' | 'not_signed_in' | 'no_address';

export interface CartPricing {
  lines: PricedLine[];
  subtotal_sen: Sen;
  delivery_fee_sen: Sen;
  service_fee_sen: Sen;
  total_sen: Sen; // subtotal + delivery fee + service fee (FR05)
  can_checkout: boolean;
  blockers: CheckoutBlocker[];
}

export interface AddToCartInput {
  item_id: Id;
  option_ids: Id[];
  quantity: number;
  note?: string | null;
  /**
   * Must be true to replace a cart that holds another stall's items (FR04).
   * If the item merges into an existing line and the merged quantity would
   * exceed 20, the call fails with `quantity_out_of_range` and the cart is unchanged.
   */
  replace_other_stall?: boolean;
}

/* ------------------------------------------------------------------ Orders */

export type OrderStatus =
  | 'placed'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'picked_up'
  | 'on_the_way'
  | 'delivered'
  | 'rejected'
  | 'cancelled';

export const FINAL_STATUSES: readonly OrderStatus[] = ['delivered', 'rejected', 'cancelled'];

/** Fixed list for FR14. */
export type RejectionReason = 'sold_out' | 'too_busy' | 'closing_soon' | 'cannot_deliver_to_address';

export type PaymentMethod = 'cash_on_delivery' | 'card_simulated';

/**
 * Card data is validated in the view with `luhn_valid` and `card_expiry_valid`
 * and is never passed to the engine (FR09, NFR04). The engine only learns the method.
 */
export interface PaymentChoice {
  method: PaymentMethod;
}

export type PaymentStatus = 'due_on_delivery' | 'paid_simulated';

export type Actor = 'customer' | 'kitchen' | 'owner' | 'admin' | 'delivery_provider' | 'system';

export interface StatusEvent {
  from: OrderStatus | null;
  to: OrderStatus;
  actor: Actor;
  at: IsoDateTime;
  /** Rejection reason code, or a short free-text note for cancellation. */
  reason: string | null;
}

export interface OrderLine {
  item_id: Id;
  option_ids: Id[]; // sorted; used by reorder (FR10) instead of matching names
  name: string; // snapshot; later menu edits do not change it (FR16)
  option_names: string[];
  unit_price_sen: Sen;
  quantity: number;
  line_total_sen: Sen;
  note: string | null;
}

export interface DeliveryPlan {
  picked_up_at: IsoDateTime;
  on_the_way_at: IsoDateTime;
  delivered_at: IsoDateTime;
}

export interface AddressSnapshot {
  label: string;
  line1: string;
  line2: string | null;
  postcode: string;
  city: string;
}

export interface Order {
  id: Id;
  /** Short number shown to customer and kitchen, unique per stall per day, e.g. "A042". */
  number: string;
  customer_id: Id;
  customer_name: string;
  stall_id: Id;
  stall_name: string;
  status: OrderStatus;
  /** Starts at 1 and increases on every change. */
  version: number;
  lines: OrderLine[];
  subtotal_sen: Sen;
  delivery_fee_sen: Sen;
  service_fee_sen: Sen;
  total_sen: Sen;
  payment: { method: PaymentMethod; status: PaymentStatus };
  address: AddressSnapshot;
  placed_at: IsoDateTime;
  /** Recalculated on every status change (FR06). */
  estimated_delivery_at: IsoDateTime;
  /** Set when the order becomes ready; drives the simulated delivery provider. */
  delivery_plan: DeliveryPlan | null;
  history: StatusEvent[];
  rating: number | null; // 1..5 (FR19)
}

export interface PlaceOrderInput {
  address_id: Id;
  payment: PaymentChoice;
  /** The total the customer saw. A different engine total fails with `price_changed`. */
  expected_total_sen: Sen;
  /** Client-generated UUID; a repeat returns the first order (double tap, retry). */
  idempotency_key: Id;
}

export interface ReorderResult {
  added_lines: number;
  skipped: { item_id: Id; name: string; reason: 'unavailable' | 'removed' | 'stall_closed' }[];
  cart: Cart;
}

export interface KitchenQueue {
  stall_id: Id;
  /** Each list oldest first. "New" in the view is status `placed`. */
  new: Order[];
  accepted: Order[];
  preparing: Order[];
  ready: Order[];
  generated_at: IsoDateTime;
}

/* -------------------------------------------------------------- Management */

export interface SectionInput {
  name: string;
  sort_order?: number;
}

export interface OptionGroupInput {
  name: string;
  min_select: number;
  max_select: number;
  choices: { name: string; price_delta_sen: Sen }[];
}

export interface MenuItemInput {
  section_id: Id;
  name: string;
  description?: string | null;
  price_sen: Sen;
  image_url?: string | null;
  tags?: DietaryTag[];
  option_groups?: OptionGroupInput[];
  sort_order?: number;
}

export interface StallSettingsInput {
  opening_hours?: OpeningPeriod[];
  prep_minutes?: number; // 1..120
  paused?: boolean;
}

export interface CreateStallInput {
  name: string;
  cuisine: string;
  delivery_fee_sen: Sen;
  owner: { name: string; email: string; temporary_password: string };
}

/** What a fresh browser needs to know to show the set-up screen. */
export interface CentreStatus {
  /** False until "Set up your centre" or "Load sample centre" has run in this browser. */
  has_admin: boolean;
  has_stalls: boolean;
  /** True when the data came from "Load sample centre". */
  sample_loaded: boolean;
}

/** A published sample sign-in, shown on the sign-in screen when the sample centre is loaded. */
export interface SampleLogin {
  role: Role;
  name: string;
  email: string;
  password: string;
  stall_name: string | null;
}

/** Hawker-centre-wide settings, edited by the administrator. */
export interface PlatformSettings {
  /** Flat fee per order (FR05). Default 50 sen. */
  service_fee_sen: Sen;
  /** Simulated travel time for the single delivery zone, in minutes (FR05, AS-03). Default 15. */
  travel_minutes: number;
  updated_at: IsoDateTime;
}

export interface PlatformSettingsInput {
  service_fee_sen?: Sen; // 0..1_000
  travel_minutes?: number; // 1..120
}

export interface CreateStaffInput {
  name: string;
  email: string;
  temporary_password: string;
}

/* ------------------------------------------------------------------ Events */

/**
 * Published on the OrderEventBus (BroadcastChannel "fos-events") after the
 * change is committed. Listeners keep the highest `version` seen per order and
 * drop anything older or equal (NFR11).
 */
export type EngineEvent =
  | { type: 'order.placed'; order: Order }
  | { type: 'order.status_changed'; order: Order; from: OrderStatus; to: OrderStatus }
  | { type: 'order.rated'; order: Order }
  | { type: 'menu.changed'; stall_id: Id; updated_at: IsoDateTime }
  | { type: 'stall.changed'; stall_id: Id }
  | { type: 'settings.changed'; settings: PlatformSettings }
  | { type: 'session.ended'; account_id: Id }
  | { type: 'centre.reset' };

export type Unsubscribe = () => void;

/* ------------------------------------------------------------------ Errors */

export type EngineErrorCode =
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'validation_failed'
  | 'email_taken'
  | 'invalid_credentials'
  | 'cart_other_stall'
  | 'item_unavailable'
  | 'stall_closed'
  | 'option_rules_violated'
  | 'quantity_out_of_range'
  | 'price_changed'
  | 'invalid_transition'
  | 'version_conflict'
  | 'already_rated'
  | 'rating_window_closed'
  | 'offline'
  | 'storage_failure'
  | 'internal';

export interface EngineError {
  code: EngineErrorCode;
  /** Safe to show; never reveals whether an email is registered (FR01). */
  message: string;
  field_errors?: { field: string; message: string }[];
  /** For `price_changed`: the new pricing so the view can show it. */
  pricing?: CartPricing;
  /** For `version_conflict`: the current order so the view can refresh. */
  current?: Order;
}

/* --------------------------------------------------------- Engine interface */

/**
 * What the views call. Implemented by the engine host (a Web Worker, one per
 * tab) on top of the Rust core. Every method is permission-checked inside the
 * engine (NFR12), never only in the view.
 */
export interface OrderEngine {
  // First run (FR21): no server, so each browser starts empty
  getCentreStatus(): Promise<CentreStatus>; // public
  /** Anonymous, only while no administrator exists: creates the first administrator and signs the tab in. Otherwise `forbidden`. */
  setUpCentre(input: RegisterInput): Promise<Session>;
  /**
   * Anonymous, only while there is no administrator and no stall: writes the sample
   * stalls, menus and one account per role, and returns their sign-ins. Otherwise `forbidden`.
   */
  loadSampleCentre(): Promise<SampleLogin[]>;
  /** Public; empty unless the sample centre is loaded. */
  getSampleLogins(): Promise<SampleLogin[]>;
  /**
   * Administrator only, and only while `sample_loaded`: deletes every record in this
   * browser's database, ends all sessions and publishes `centre.reset`, so every tab
   * returns to the set-up screen (FR21).
   */
  removeSampleCentre(): Promise<void>;

  // Session and account (FR01, NFR05)
  register(input: RegisterInput): Promise<Session>;
  signIn(input: SignInInput): Promise<Session>;
  signOut(): Promise<void>;
  currentSession(): Promise<Session | null>;
  deleteAccount(password: string): Promise<void>;
  /**
   * Any signed-in role. `next` follows the FR01 rules (at least 8 characters) and must
   * differ from `current`. Clears `must_change_password` and ends the account's other sessions.
   */
  changePassword(current: string, next: string): Promise<Session>;

  // Addresses (FR11), customer only
  listAddresses(): Promise<Address[]>;
  addAddress(input: AddressInput): Promise<Address>;
  updateAddress(id: Id, input: AddressInput): Promise<Address>;
  removeAddress(id: Id): Promise<void>;
  setDefaultAddress(id: Id): Promise<Address>;

  // Catalogue (FR02, FR03, FR07), public
  listStalls(query?: CatalogueQuery): Promise<StallSummary[]>;
  getMenu(stallId: Id): Promise<Menu>;

  // Cart (FR04, FR08, FR13, NFR06), device-local, works signed out
  getCart(): Promise<Cart>;
  priceCart(): Promise<CartPricing>;
  addToCart(input: AddToCartInput): Promise<Cart>;
  setLineQuantity(lineId: Id, quantity: number): Promise<Cart>; // 0 removes the line
  setLineNote(lineId: Id, note: string | null): Promise<Cart>;
  removeLine(lineId: Id): Promise<Cart>;
  clearCart(): Promise<Cart>;

  // Customer orders (FR05, FR06, FR10, FR12, FR19)
  placeOrder(input: PlaceOrderInput): Promise<Order>;
  listMyOrders(): Promise<Order[]>; // newest first
  getOrder(orderId: Id): Promise<Order>;
  cancelOrder(orderId: Id, expectedVersion: number): Promise<Order>;
  reorder(orderId: Id): Promise<ReorderResult>;
  rateOrder(orderId: Id, stars: number): Promise<Order>;

  // Kitchen (FR14, FR15), kitchen staff and owner of the stall
  getKitchenQueue(): Promise<KitchenQueue>;
  acceptOrder(orderId: Id, expectedVersion: number): Promise<Order>;
  rejectOrder(orderId: Id, expectedVersion: number, reason: RejectionReason): Promise<Order>;
  startPreparing(orderId: Id, expectedVersion: number): Promise<Order>;
  markReady(orderId: Id, expectedVersion: number): Promise<Order>;

  // Stall management (FR16, FR17), owner of the stall
  getMyStall(): Promise<Menu>;
  updateStallSettings(input: StallSettingsInput): Promise<Stall>;
  createSection(input: SectionInput): Promise<MenuSection>;
  updateSection(sectionId: Id, input: SectionInput): Promise<MenuSection>;
  deleteSection(sectionId: Id): Promise<void>; // only when empty
  createItem(input: MenuItemInput): Promise<MenuItem>;
  updateItem(itemId: Id, input: MenuItemInput): Promise<MenuItem>;
  deleteItem(itemId: Id): Promise<void>; // soft delete; past orders keep their snapshot
  setItemAvailability(itemId: Id, available: boolean): Promise<MenuItem>;

  // Staff accounts (FR20), owner of the stall
  listStaffAccounts(): Promise<Account[]>;
  createStaffAccount(input: CreateStaffInput): Promise<Account>;
  removeStaffAccount(accountId: Id): Promise<void>; // also ends that account's sessions

  // Administration (FR05 service fee, FR18), admin only
  listAllStalls(): Promise<Stall[]>;
  createStall(input: CreateStallInput): Promise<Stall>;
  setStallSuspended(stallId: Id, suspended: boolean): Promise<Stall>;
  /** Creates the owner account for a stall that has none; `validation_failed` if it already has one. */
  assignStallOwner(stallId: Id, input: CreateStaffInput): Promise<Account>;
  getPlatformSettings(): Promise<PlatformSettings>;
  updatePlatformSettings(input: PlatformSettingsInput): Promise<PlatformSettings>;

  // Live updates (NFR11)
  subscribe(listener: (event: EngineEvent) => void): Unsubscribe;

  // Demo control: speed of the simulated delivery provider (1 = real time)
  setSimulationSpeed(factor: number): Promise<void>;
}

/* ------------------------------------------------ Seam 2: the Rust core (WASM) */

/**
 * Every fallible core function returns this JSON shape and never throws.
 * `error.code` is one of `EngineErrorCode`.
 */
export type CoreResult<T> = { ok: true; value: T } | { ok: false; error: EngineError };

/** Who is acting. The host builds it from the tab's session. */
export interface ActorContext {
  account_id: Id | null;
  role: Role | 'anonymous';
  /** Set for kitchen and owner; null otherwise. */
  stall_id: Id | null;
}

/** The simulated delivery provider and the system act only through `transition`. */
export type TransitionActor = ActorContext | { account_id: null; role: 'delivery_provider' | 'system'; stall_id: null };

export type TransitionAction =
  | 'accept'
  | 'reject'
  | 'start_preparing'
  | 'mark_ready'
  | 'cancel'
  | 'pick_up' // delivery provider: ready -> picked_up
  | 'depart' // delivery provider: picked_up -> on_the_way
  | 'deliver'; // delivery provider: on_the_way -> delivered

export type OrderAction = 'accept' | 'reject' | 'start_preparing' | 'mark_ready' | 'cancel' | 'rate';

export type CoreAction =
  | 'set_up_centre'
  | 'remove_sample_centre'
  | 'view_order'
  | 'place_order'
  | 'manage_addresses'
  | 'use_cart'
  | 'manage_menu'
  | 'manage_stall_settings'
  | 'manage_staff'
  | 'administer_stalls'
  | 'manage_platform_settings'
  | 'delete_account'
  | TransitionAction
  | 'rate';

export interface Transitioned {
  order: Order;
  event: EngineEvent;
}

export interface PlaceOrderCoreInput {
  cart: Cart;
  menu: Menu;
  settings: PlatformSettings;
  actor: ActorContext;
  customer: Account;
  address: Address;
  payment: PaymentChoice;
  expected_total_sen: Sen;
  /** New ids come from the host so the core stays deterministic. */
  ids: { order_id: Id; number: string };
  now: IsoDateTime;
}

/**
 * The functions `fos-core` exports through wasm-bindgen as package `fos-engine`.
 * All are pure: time comes in as `now` (ISO 8601 UTC string), new ids come in
 * as arguments, and nothing reads storage. Argument order is fixed by this
 * interface; Rust and TypeScript both build to it.
 */
export interface FosCore {
  // Permissions (NFR12)
  authorize(actor: ActorContext, action: CoreAction, resource: { stall_id: Id | null; customer_id: Id | null }): CoreResult<null>;
  allowed_actions(order: Order, actor: ActorContext, now: IsoDateTime): OrderAction[];

  // First run (FR21)
  /** `forbidden` when an administrator already exists; otherwise validates like registration. */
  validate_centre_setup(input: RegisterInput, has_admin: boolean): CoreResult<null>;
  /** `forbidden` unless there is no administrator and no stall. */
  can_load_sample(has_admin: boolean, has_stalls: boolean): CoreResult<null>;
  /** `forbidden` unless the actor is an administrator and the sample centre is loaded. */
  can_remove_sample(actor: ActorContext, sample_loaded: boolean): CoreResult<null>;

  // Accounts (FR01, FR11, NFR05, FR18, FR20)
  /** FR01 password rules plus "differs from the current password". */
  validate_password_change(new_password: string, same_as_current: boolean): CoreResult<null>;
  validate_registration(input: RegisterInput): CoreResult<null>;
  validate_address(input: AddressInput): CoreResult<null>;
  /** Default after removal: the most recently added remaining address (FR11). */
  next_default_address(remaining: Address[], created_order: Id[]): Id | null;
  anonymise_order(order: Order): Order; // NFR05: "Deleted customer", address cleared

  // Catalogue (FR02, FR03, FR07, FR17)
  open_state(stall: Stall, now: IsoDateTime): OpenState;
  stall_summary(stall: Stall, items: MenuItem[], settings: PlatformSettings, now: IsoDateTime): StallSummary;
  rank_stalls(summaries: StallSummary[]): StallSummary[];
  search_catalogue(summaries: StallSummary[], menus: Menu[], query: CatalogueQuery): StallSummary[];

  // Options and cart (FR04, FR08, FR13, NFR06)
  validate_option_selection(item: MenuItem, option_ids: Id[]): CoreResult<null>;
  price_line(item: MenuItem, option_ids: Id[], quantity: number): CoreResult<Sen>;
  /**
   * `new_line_id` is used only when no line has the same item and sorted options;
   * otherwise that line's quantity grows, and a merged quantity over 20 fails with
   * `quantity_out_of_range`, leaving the cart unchanged (FR04).
   */
  cart_add(cart: Cart, menu: Menu, input: AddToCartInput, new_line_id: Id, now: IsoDateTime): CoreResult<Cart>;
  cart_set_quantity(cart: Cart, line_id: Id, quantity: number, now: IsoDateTime): CoreResult<Cart>;
  cart_set_note(cart: Cart, line_id: Id, note: string | null, now: IsoDateTime): CoreResult<Cart>;
  cart_remove(cart: Cart, line_id: Id, now: IsoDateTime): CoreResult<Cart>;
  cart_clear(now: IsoDateTime): Cart;
  /** Parses stored data; anything invalid becomes an empty cart instead of an error (NFR06). */
  sanitize_cart(raw: unknown, now: IsoDateTime): Cart;
  /**
   * `menu` is null when the cart is empty. `settings` carries the service fee
   * the administrator sets (FR05). Totals are integer sen with no rounding step.
   */
  price_cart(
    cart: Cart,
    menu: Menu | null,
    settings: PlatformSettings,
    signed_in: boolean,
    has_address: boolean,
    now: IsoDateTime,
  ): CartPricing;

  // Orders (FR05, FR06, FR09, FR10, FR12, FR14, FR15, FR19)
  place_order(input: PlaceOrderCoreInput): CoreResult<Transitioned>;
  /**
   * `reason` is required for `reject`. `speed` (default 1) only matters for
   * `mark_ready`: it shortens the delivery plan and the estimate together, so
   * the time the customer sees matches the demo. Plans already written keep their times.
   */
  transition(
    order: Order,
    action: TransitionAction,
    actor: TransitionActor,
    stall: Stall,
    settings: PlatformSettings,
    now: IsoDateTime,
    options?: { reason?: RejectionReason; expected_version?: number; speed?: number },
  ): CoreResult<Transitioned>;
  due_delivery_steps(order: Order, now: IsoDateTime): TransitionAction[];
  eta_minutes(status: OrderStatus, stall: Stall, settings: PlatformSettings): number;
  /** Window: up to and including 604 800 s after Delivered (FR19). */
  rate(order: Order, stall: Stall, stars: number, actor: ActorContext, now: IsoDateTime): CoreResult<{ order: Order; stall: Stall; event: EngineEvent }>;
  /** `new_line_ids` holds one id per line of the order; unused ids are ignored. */
  reorder(order: Order, menu: Menu, cart: Cart, new_line_ids: Id[], now: IsoDateTime): ReorderResult;

  // Management (FR05, FR16, FR17, FR18)
  validate_menu_item(input: MenuItemInput): CoreResult<null>;
  /** Number of new ids `build_menu_item` needs: 1 + groups + choices. */
  ids_needed_for_item(input: MenuItemInput): number;
  build_menu_item(input: MenuItemInput, stall_id: Id, id_pool: Id[], existing: MenuItem | null): CoreResult<MenuItem>;
  validate_stall_settings(input: StallSettingsInput): CoreResult<null>;
  validate_platform_settings(input: PlatformSettingsInput): CoreResult<null>;

  // Payment and formatting (FR09, NFR10)
  luhn_valid(card_number: string): boolean;
  card_expiry_valid(month: number, year: number, now: IsoDateTime): boolean;
  format_myr(sen: Sen): string; // "RM 12.90"
}

/**
 * The subset the views may also call on the main thread for instant feedback.
 * The engine runs the same functions again before committing anything.
 */
export type EngineRules = Pick<
  FosCore,
  'luhn_valid' | 'card_expiry_valid' | 'validate_option_selection' | 'price_line' | 'format_myr' | 'allowed_actions'
>;
