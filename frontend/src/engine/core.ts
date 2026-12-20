import type {
  Account,
  Actor,
  AddToCartInput,
  Address,
  AddressInput,
  Cart,
  CartPricing,
  CatalogueQuery,
  EngineError,
  EngineEvent,
  EngineRules,
  Id,
  IsoDateTime,
  Menu,
  MenuItemInput,
  OpenState,
  Order,
  OrderStatus,
  PaymentChoice,
  RegisterInput,
  ReorderResult,
  Restaurant,
  RestaurantSummary,
  Role,
  Sen,
} from './contract';

/**
 * The port the engine host calls: pure functions from the Rust core
 * (`fos-core`, WASM package `fos-engine`), as listed in section 6 of
 * docs/design/api/engine-api.md. The host does the I/O around them and holds
 * no business rules of its own.
 *
 * Fallible functions return a Result so errors cross the WASM boundary as
 * data, not exceptions.
 */
export type Result<T> = { ok: true; value: T } | { ok: false; error: EngineError };

export type CoreActor = { account_id: Id | null; role: Role | 'anonymous'; restaurant_id: Id | null };

export type CoreAction =
  'accept' | 'reject' | 'start_preparing' | 'mark_ready' | 'cancel' | 'pick_up' | 'set_on_the_way' | 'deliver';

export type TransitionInput = { action: CoreAction; reason?: string | null };

export type DueStep = { action: 'pick_up' | 'set_on_the_way' | 'deliver'; to: OrderStatus; at: IsoDateTime };

export type PlaceOrderIds = { order_id: Id; number: string };

export interface Core extends EngineRules {
  authorize(
    actor: CoreActor,
    action: string,
    resource: { restaurant_id?: Id | null; owner_id?: Id | null },
  ): Result<null>;
  validate_registration(input: RegisterInput): Result<null>;
  validate_address(input: AddressInput): Result<null>;
  open_state(restaurant: Restaurant, now: IsoDateTime): OpenState;
  rank_restaurants(list: RestaurantSummary[], now: IsoDateTime): RestaurantSummary[];
  search_catalogue(list: RestaurantSummary[], menus: Menu[], query: CatalogueQuery): RestaurantSummary[];
  cart_add(cart: Cart, menu: Menu, input: AddToCartInput, now: IsoDateTime, new_line_id: Id): Result<Cart>;
  cart_set_quantity(cart: Cart, line_id: Id, quantity: number, now: IsoDateTime): Result<Cart>;
  cart_set_note(cart: Cart, line_id: Id, note: string | null, now: IsoDateTime): Result<Cart>;
  cart_remove(cart: Cart, line_id: Id, now: IsoDateTime): Result<Cart>;
  cart_clear(cart: Cart, now: IsoDateTime): Cart;
  price_cart(cart: Cart, menu: Menu | null, signed_in: boolean, has_address: boolean, now: IsoDateTime): CartPricing;
  place_order(
    cart: Cart,
    menu: Menu,
    customer: Account,
    address: Address,
    payment: PaymentChoice,
    expected_total_sen: Sen,
    ids: PlaceOrderIds,
    now: IsoDateTime,
  ): Result<{ order: Order; event: EngineEvent }>;
  transition(
    order: Order,
    input: TransitionInput,
    actor: Actor,
    restaurant: Restaurant,
    now: IsoDateTime,
  ): Result<{
    order: Order;
    event: EngineEvent;
  }>;
  due_delivery_steps(order: Order, now: IsoDateTime, speed: number): DueStep[];
  eta_minutes(status: OrderStatus, restaurant: Restaurant): number;
  rate(
    order: Order,
    restaurant: Restaurant,
    stars: number,
    actor: CoreActor,
    now: IsoDateTime,
  ): Result<{
    order: Order;
    restaurant: Restaurant;
    event: EngineEvent;
  }>;
  reorder(order: Order, menu: Menu, cart: Cart, now: IsoDateTime, new_line_ids: Id[]): ReorderResult;
  validate_menu_item(input: MenuItemInput): Result<null>;
}
