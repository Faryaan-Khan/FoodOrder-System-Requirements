# Engine contract

The system runs entirely in the browser (NFR09, ADR-0002). There is no HTTP API. The contract is the boundary between the React views and the order engine, written as TypeScript in [`engine-api.ts`](engine-api.ts). This page explains the behaviour behind each operation.

```mermaid
flowchart LR
    subgraph tab["Browser tab (one per open view)"]
        views["React views"] -- "OrderEngine (async RPC)" --> host
        views -. "EngineRules (sync, pure)" .-> rules["fos-engine.wasm<br/>(main thread copy)"]
        subgraph worker["Web Worker"]
            host["Engine host (TypeScript)"] -- "decide(...)" --> core["fos-engine.wasm<br/>Rust fos-core"]
        end
    end
    host <--> idb[("IndexedDB")]
    host <--> bus{{"BroadcastChannel<br/>fos-events"}}
    bus <--> other["Other tabs<br/>(customer, kitchen)"]
```

## 1. Three layers, two seams

| Layer | Language | Owns | Must not |
| --- | --- | --- | --- |
| Views | React + TypeScript | Rendering, motion, form input, card-form checks | Store data or decide business rules on their own |
| Engine host | TypeScript, in a Web Worker | IndexedDB, Web Crypto, BroadcastChannel, clock, sessions, the simulated delivery provider | Contain business rules; it asks the core |
| Core (`fos-core`) | Rust, compiled to WASM as `fos-engine` | Every business rule: pricing, cart rules, state machine, permissions, ETA, ranking, search, rating | Do any I/O, read the clock, or generate randomness |

- **Seam 1, `OrderEngine`:** async methods the views call. Implemented by the engine host and reached through a small RPC wrapper around `postMessage` (for example Comlink). Errors reject with `EngineError`.
- **Seam 2, core functions:** pure functions the host calls with plain JSON-compatible data and the current time. Listed in section 6. The same WASM package also exposes `EngineRules` so views can give instant feedback without a round trip.

## 2. Sessions and permissions

Each tab has its own session (token in `sessionStorage`; in `localStorage` too when `remember` is true). That lets a customer tab and a kitchen tab run side by side on one device for the NFR11 test.

The core checks every action against this matrix (NFR12). The view hides what a role cannot do, but the engine refuses it regardless, with `forbidden`.

| Operation group | Anonymous | Customer | Kitchen | Manager | Admin |
| --- | :-: | :-: | :-: | :-: | :-: |
| `register`, `signIn` | ✓ | | | | |
| `signOut`, `currentSession` | | ✓ | ✓ | ✓ | ✓ |
| `deleteAccount` | | ✓ | | | |
| Addresses | | ✓ | | | |
| `listRestaurants`, `getMenu` | ✓ | ✓ | ✓ | ✓ | ✓ |
| Cart (device-local) | ✓ | ✓ | | | |
| `placeOrder`, `listMyOrders`, `reorder`, `rateOrder` | | ✓ | | | |
| `getOrder` | | own | own restaurant | own restaurant | ✓ |
| `cancelOrder` | | own, while `placed` or `accepted` | | | |
| Kitchen queue and moves | | | own restaurant | own restaurant | |
| Menu, settings, `createKitchenStaff` | | | | own restaurant | |
| Restaurant administration | | | | | ✓ |

Suspended restaurants are invisible to customers and anonymous visitors (FR18). Their staff can still sign in and read past orders, but the core refuses new orders and kitchen moves for them.

## 3. Operations

Only behaviour that is not obvious from the types is listed.

### Accounts (FR01, FR11, NFR04, NFR05)
- `register`: name 1 to 80 characters, valid email, password at least 8 characters. The host hashes with PBKDF2-SHA-256, 16-byte random salt, 310 000 iterations (above the 210 000 floor in FR01), via Web Crypto. Duplicate email fails with `email_taken`; the message does not confirm the address exists to anyone signing in.
- `signIn`: wrong email or password both give `invalid_credentials`.
- `deleteAccount`: needs the password again. Removes the account, credential, addresses and cart. Past orders are kept for the restaurant with the customer name replaced by "Deleted customer" and the address removed (data minimisation, NFR05).
- Addresses: postcode must be exactly five digits. Removing the default makes the most recently added remaining address the default.

### Catalogue (FR02, FR03, FR07, FR17, FR18)
- `listRestaurants`: hides suspended restaurants and those with no available item. Order: open first, then closed and paused; within each, `rank_restaurants` (rating average descending, then rating count descending, then name ascending). Filters keep that order.
- `open_state` is computed by the core from `opening_hours`, `paused` and the current time in Asia/Kuala_Lumpur.

### Cart (FR04, FR08, FR13, NFR06)
- The cart belongs to the device, not the account, and works signed out. It is stored in IndexedDB; if the stored cart fails schema validation the host replaces it with an empty one and logs nothing personal (NFR06).
- `addToCart`: item must be available, its restaurant open, options must satisfy every group (`option_rules_violated` names the group), quantity 1 to 20. A cart holding another restaurant's items fails with `cart_other_restaurant` unless `replace_other_restaurant` is true. The same item with the same options adds to the existing line's quantity, capped at 20.
- `priceCart`: always re-prices from the current menu. Lines whose item became unavailable stay in the cart, marked `available: false`, and add an `item_unavailable` blocker.

### Placing an order (FR05, FR09)
1. Signed-in customer, address belongs to them, cart not empty, restaurant open and not suspended, every line available.
2. The core prices the cart. If `total_sen` differs from `expected_total_sen` the call fails with `price_changed` and carries the new pricing.
3. The host writes the order in one IndexedDB transaction with status `placed`, version 1, a per-restaurant daily number, line snapshots and an address snapshot, then empties the cart.
4. `payment.status` is `paid_simulated` for `card_simulated` and `due_on_delivery` for `cash_on_delivery`. No card data reaches the engine.
5. Publishes `order.placed`.
6. A repeated `idempotency_key` within 24 hours returns the first order unchanged.

### Service fee
`service_fee_sen` comes from the pricing policy in the core. The default is a flat 50 sen per order. The policy is one function, so a different rule from the requirements changes only `fos-core::pricing`.

### Order moves (FR06, FR12, FR14, FR15)
All moves go through the state machine in [05-order-state-machine.md](../05-order-state-machine.md):

| Call | From | To | Who |
| --- | --- | --- | --- |
| `acceptOrder` | placed | accepted | kitchen, manager |
| `rejectOrder` | placed | rejected | kitchen, manager; reason required |
| `startPreparing` | accepted | preparing | kitchen, manager |
| `markReady` | preparing | ready | kitchen, manager |
| `cancelOrder` | placed, accepted | cancelled | owning customer |
| (delivery provider) | ready | picked_up | system |
| (delivery provider) | picked_up | on_the_way | system |
| (delivery provider) | on_the_way | delivered | system |

- A wrong `expectedVersion` fails with `version_conflict` and returns the current order. A move not allowed from the current status fails with `invalid_transition`.
- Every move appends a `StatusEvent`, bumps `version`, recalculates `estimated_delivery_at` (section 5) and publishes `order.status_changed`.
- `markReady` also writes the `delivery_plan`.

### Simulated delivery provider (FR06)
The `DeliveryProvider` port has one simulated implementation in release 1. When an order becomes `ready`, the core computes a plan: picked up after 3 minutes, on the way 1 minute later, delivered after the restaurant's `delivery_minutes`. Every open tab runs a 1-second tick that asks the core which steps are due and applies each with a version check. If two tabs race, one wins and the other gets `version_conflict`, which it ignores. A plan whose times have passed while all tabs were closed is caught up in order on the next tick. `setSimulationSpeed(f)` divides the plan's durations by `f` for demos.

### Rating (FR19)
Only the owning customer, only `delivered` orders, once, within 7 days of `delivered`. Stars 1 to 5. Updates the restaurant's `rating_avg_x100` and `rating_count` in the same transaction and publishes `order.rated`.

### Management (FR16, FR17, FR18)
- Price must be 0 to 99 999 sen. A price change never touches existing orders, because orders hold snapshots.
- `setItemAvailability`, menu edits and settings changes publish `menu.changed` or `restaurant.changed`; open customer views re-fetch the menu, so a sold-out item greys out without a reload.
- `createRestaurant` creates the restaurant and its manager account in one transaction. The new restaurant appears to customers once it has an available item.
- `createKitchenStaff` is not yet a numbered requirement; it is included because FR14 needs kitchen accounts and seed data alone cannot add them.

## 4. Events and ordering (NFR11)

- The host publishes on `BroadcastChannel('fos-events')` after the IndexedDB transaction commits, and also delivers to listeners in its own tab.
- Order events carry the whole order. Each listener keeps the highest `version` seen per order id and drops any event whose version is not higher. This satisfies "never shows an earlier status after a later one" even if messages arrive out of order.
- When a tab becomes visible again, or when a gap is detected (version jumps by more than 1), it re-reads the order from IndexedDB.
- Target: event visible in the other tab within 1 s. BroadcastChannel delivery on one device is typically a few milliseconds.

## 5. Estimated delivery time (FR05, FR06, FR17)

`eta_minutes(status, restaurant)` in the core gives the minutes still to go from the moment of the status change. `estimated_delivery_at = changed_at + eta_minutes`.

| Status | Minutes to go |
| --- | --- |
| placed, accepted | `prep_minutes + 3 + delivery_minutes` |
| preparing | `prep_minutes + 3 + delivery_minutes` |
| ready | `3 + delivery_minutes` |
| picked_up, on_the_way | `delivery_minutes` |
| delivered, rejected, cancelled | 0 (estimate frozen) |

The 3 minutes is the courier pick-up allowance used by the simulated provider.

## 6. Functions `fos-core` exports through WASM

Pure. Every time-dependent function takes `now` as an argument. Inputs and outputs use the types in `engine-api.ts`.

| Function | Returns | Requirement |
| --- | --- | --- |
| `authorize(actor, action, resource)` | `Ok` or `forbidden` | NFR12 |
| `validate_registration(input)` | `Ok` or field errors | FR01 |
| `validate_address(input)` | `Ok` or field errors | FR11 |
| `open_state(restaurant, now)` | `OpenState` | FR02, FR17 |
| `rank_restaurants(list, now)` | sorted list | FR02 |
| `search_catalogue(list, menus, query)` | filtered list, rank kept | FR07 |
| `validate_option_selection(item, option_ids)` | `Ok` or group error | FR13 |
| `price_line(item, option_ids, qty)` | sen | FR13 |
| `cart_add(cart, menu, input, now)` | new cart or error | FR04, FR13 |
| `cart_set_quantity`, `cart_set_note`, `cart_remove`, `cart_clear` | new cart or error | FR08 |
| `price_cart(cart, menu, restaurant, now)` | `CartPricing` | FR05, NFR10 |
| `place_order(cart, menu, restaurant, customer, address, payment, expected_total, ids, now)` | new `Order` and `order.placed` event, or error | FR05, FR09 |
| `transition(order, action, actor, restaurant, now)` | new `Order` and event, or error | FR06, FR12, FR14, FR15 |
| `due_delivery_steps(order, now)` | list of due moves | FR06 |
| `eta_minutes(status, restaurant)` | minutes | FR06, FR17 |
| `rate(order, restaurant, stars, actor, now)` | new order and restaurant, or error | FR19 |
| `reorder(order, menu, cart, now)` | `ReorderResult` | FR10 |
| `validate_menu_item(input)` | `Ok` or field errors | FR16 |
| `luhn_valid`, `card_expiry_valid` | bool | FR09 |
| `format_myr(sen)` | `"RM 12.90"` | NFR10 |
| `allowed_actions(order, role, now)` | list of actions | FR12, FR14, FR19 |

IDs and order numbers are generated by the host (`crypto.randomUUID`-based UUIDv7, daily counter in IndexedDB) and passed in, so the core stays deterministic and testable.

## 7. Error codes

| Code | When |
| --- | --- |
| `unauthenticated` | No session, or it expired |
| `forbidden` | Role or restaurant does not allow the action |
| `not_found` | No such record, or not visible to this account |
| `validation_failed` | Input breaks a field rule; `field_errors` lists them |
| `email_taken` | Registration with an existing email |
| `invalid_credentials` | Wrong email or password |
| `cart_other_restaurant` | Adding from a second restaurant without `replace_other_restaurant` |
| `item_unavailable` | Item sold out, archived, or its restaurant suspended |
| `restaurant_closed` | Outside opening hours or paused |
| `option_rules_violated` | Option choice breaks a group's min or max |
| `quantity_out_of_range` | Quantity outside 1 to 20 |
| `price_changed` | Engine total differs from the total the customer saw |
| `invalid_transition` | Move not allowed from the current status |
| `version_conflict` | `expectedVersion` is stale; `current` carries the latest order |
| `already_rated` | Second rating for one order |
| `rating_window_closed` | More than 7 days after delivery |
| `offline` | An action that needs the network while offline (NFR13). Placing an order is blocked offline to match NFR13, even though the engine is local, so behaviour stays the same if a server is added later |
| `storage_failure` | IndexedDB unavailable or quota exceeded |
| `internal` | Bug; the message is generic |
