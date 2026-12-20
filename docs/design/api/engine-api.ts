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

export type Role = 'customer' | 'kitchen' | 'manager' | 'admin';

export type DietaryTag = 'halal' | 'vegetarian' | 'vegan' | 'spicy' | 'contains_nuts' | 'contains_seafood';

/* ---------------------------------------------------------------- Accounts */

export interface Account {
  id: Id;
  role: Role;
  name: string;
  email: string;
  /** Set for kitchen and manager accounts; null for customer and admin (NFR12). */
  restaurant_id: Id | null;
  created_at: IsoDateTime;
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

export interface RestaurantSummary {
  id: Id;
  name: string;
  slug: string;
  cuisine: string;
  image_url: string | null;
  /** Average rating x 100, integer (e.g. 437 = 4.37). Null when unrated. */
  rating_avg_x100: number | null;
  rating_count: number;
  delivery_fee_sen: Sen;
  /** prep_minutes + delivery_minutes, shown as "25 min" on the card (FR02). */
  eta_minutes: number;
  open_state: OpenState;
  /** Union of tags on available items, used by the filters (FR07). */
  dietary_tags: DietaryTag[];
}

export interface Restaurant extends RestaurantSummary {
  prep_minutes: number; // FR17
  delivery_minutes: number;
  opening_hours: OpeningPeriod[];
  paused: boolean;
  suspended: boolean; // visible only to admin and the restaurant's own staff (FR18)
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
  restaurant_id: Id;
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
  restaurant_id: Id;
  name: string;
  sort_order: number;
  items: MenuItem[];
}

export interface Menu {
  restaurant: Restaurant;
  sections: MenuSection[];
  updated_at: IsoDateTime;
}

export interface CatalogueQuery {
  /** Free text matched against restaurant, cuisine and dish names, case and accent insensitive (FR07). */
  text?: string;
  cuisines?: string[];
  dietary?: DietaryTag[];
}

/* -------------------------------------------------------------------- Cart */

export interface CartLine {
  line_id: Id;
  item_id: Id;
  option_ids: Id[]; // sorted; the same item with the same options merges into one line (FR13)
  quantity: number; // 1..20 (FR04)
  note: string | null; // <= 140 chars (FR08)
}

export interface Cart {
  restaurant_id: Id | null;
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

export type CheckoutBlocker = 'empty_cart' | 'restaurant_closed' | 'item_unavailable' | 'not_signed_in' | 'no_address';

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
  /** Must be true to replace a cart that holds another restaurant's items (FR04). */
  replace_other_restaurant?: boolean;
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

export type Actor = 'customer' | 'kitchen' | 'manager' | 'admin' | 'delivery_provider' | 'system';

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
  /** Short number shown to customer and kitchen, unique per restaurant per day, e.g. "A042". */
  number: string;
  customer_id: Id;
  customer_name: string;
  restaurant_id: Id;
  restaurant_name: string;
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
  skipped: { item_id: Id; name: string; reason: 'unavailable' | 'removed' | 'restaurant_closed' }[];
  cart: Cart;
}

export interface KitchenQueue {
  restaurant_id: Id;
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

export interface RestaurantSettingsInput {
  opening_hours?: OpeningPeriod[];
  prep_minutes?: number; // 1..120
  paused?: boolean;
}

export interface CreateRestaurantInput {
  name: string;
  cuisine: string;
  delivery_fee_sen: Sen;
  delivery_minutes: number;
  manager: { name: string; email: string; temporary_password: string };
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
  | { type: 'menu.changed'; restaurant_id: Id; updated_at: IsoDateTime }
  | { type: 'restaurant.changed'; restaurant_id: Id }
  | { type: 'session.ended'; account_id: Id };

export type Unsubscribe = () => void;

/* ------------------------------------------------------------------ Errors */

export type EngineErrorCode =
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'validation_failed'
  | 'email_taken'
  | 'invalid_credentials'
  | 'cart_other_restaurant'
  | 'item_unavailable'
  | 'restaurant_closed'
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
  // Session and account (FR01, NFR05)
  register(input: RegisterInput): Promise<Session>;
  signIn(input: SignInInput): Promise<Session>;
  signOut(): Promise<void>;
  currentSession(): Promise<Session | null>;
  deleteAccount(password: string): Promise<void>;

  // Addresses (FR11), customer only
  listAddresses(): Promise<Address[]>;
  addAddress(input: AddressInput): Promise<Address>;
  updateAddress(id: Id, input: AddressInput): Promise<Address>;
  removeAddress(id: Id): Promise<void>;
  setDefaultAddress(id: Id): Promise<Address>;

  // Catalogue (FR02, FR03, FR07), public
  listRestaurants(query?: CatalogueQuery): Promise<RestaurantSummary[]>;
  getMenu(restaurantId: Id): Promise<Menu>;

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

  // Kitchen (FR14, FR15), kitchen staff and manager of the restaurant
  getKitchenQueue(): Promise<KitchenQueue>;
  acceptOrder(orderId: Id, expectedVersion: number): Promise<Order>;
  rejectOrder(orderId: Id, expectedVersion: number, reason: RejectionReason): Promise<Order>;
  startPreparing(orderId: Id, expectedVersion: number): Promise<Order>;
  markReady(orderId: Id, expectedVersion: number): Promise<Order>;

  // Restaurant management (FR16, FR17), manager of the restaurant
  getMyRestaurant(): Promise<Menu>;
  updateRestaurantSettings(input: RestaurantSettingsInput): Promise<Restaurant>;
  createSection(input: SectionInput): Promise<MenuSection>;
  updateSection(sectionId: Id, input: SectionInput): Promise<MenuSection>;
  deleteSection(sectionId: Id): Promise<void>; // only when empty
  createItem(input: MenuItemInput): Promise<MenuItem>;
  updateItem(itemId: Id, input: MenuItemInput): Promise<MenuItem>;
  deleteItem(itemId: Id): Promise<void>; // soft delete; past orders keep their snapshot
  setItemAvailability(itemId: Id, available: boolean): Promise<MenuItem>;
  createKitchenStaff(input: CreateStaffInput): Promise<Account>;

  // Administration (FR18), admin only
  listAllRestaurants(): Promise<Restaurant[]>;
  createRestaurant(input: CreateRestaurantInput): Promise<Restaurant>;
  setRestaurantSuspended(restaurantId: Id, suspended: boolean): Promise<Restaurant>;

  // Live updates (NFR11)
  subscribe(listener: (event: EngineEvent) => void): Unsubscribe;

  // Demo control: speed of the simulated delivery provider (1 = real time)
  setSimulationSpeed(factor: number): Promise<void>;
}

/* ------------------------------------------------- Pure helpers for the views */

export type OrderAction = 'accept' | 'reject' | 'start_preparing' | 'mark_ready' | 'cancel' | 'rate';

/**
 * Exported by `fos-engine` (WASM) and safe to call on the main thread: no
 * storage, no permissions, just rules. Views use them for instant feedback; the
 * engine runs the same functions again before committing anything.
 */
export interface EngineRules {
  luhn_valid(cardNumber: string): boolean;
  card_expiry_valid(month: number, year: number, now: IsoDateTime): boolean;
  validate_option_selection(
    item: MenuItem,
    optionIds: Id[],
  ): { ok: true } | { ok: false; group_id: Id; message: string };
  price_line(item: MenuItem, optionIds: Id[], quantity: number): Sen;
  format_myr(sen: Sen): string; // "RM 12.90" (NFR10)
  allowed_actions(order: Order, role: Role, now: IsoDateTime): OrderAction[];
}
