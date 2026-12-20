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
- **Seam 2, core functions:** pure functions the host calls with plain JSON-compatible data and the current time. Their exact signatures are the `FosCore` interface in `engine-api.ts`; section 6 summarises them. Every fallible one returns `{ ok: true, value }` or `{ ok: false, error }` and never throws. The same WASM package also exposes `EngineRules` so views can give instant feedback without a round trip.

## 2. Sessions and permissions

Each tab has its own session (token in `sessionStorage`; in `localStorage` too when `remember` is true). That lets a customer tab and a kitchen tab run side by side on one device for the NFR11 test.

On **every** call the host re-reads the session record and the account from IndexedDB before building the `ActorContext`. If either is gone (signed out elsewhere, staff account removed under FR20, account deleted under NFR05, stall suspended for staff writes) the call fails with `unauthenticated`, the tab clears its token and publishes `session.ended`. Removing a staff account also deletes all its session records and publishes `session.ended` with that account id, so open kitchen tabs sign out at once (FR20).

The core checks every action against this matrix (NFR12). The view hides what a role cannot do, but the engine refuses it regardless, with `forbidden`.

| Operation group | Anonymous | Customer | Kitchen | Stall owner | Admin |
| --- | :-: | :-: | :-: | :-: | :-: |
| `getCentreStatus`, `getSampleLogins` | ✓ | ✓ | ✓ | ✓ | ✓ |
| `setUpCentre` (only while no administrator exists), `loadSampleCentre` (only while no administrator and no stall exist) | ✓ | | | | |
| `register`, `signIn` | ✓ | | | | |
| `signOut`, `currentSession`, `changePassword` | | ✓ | ✓ | ✓ | ✓ |
| `deleteAccount` | | ✓ | | | |
| Addresses | | ✓ | | | |
| `listStalls`, `getMenu` | ✓ | ✓ | ✓ | ✓ | ✓ |
| Cart (device-local) | ✓ | ✓ | | | |
| `placeOrder`, `listMyOrders`, `reorder`, `rateOrder` | | ✓ | | | |
| `getOrder` | | own | own stall | own stall | ✓ |
| `cancelOrder` | | own, while `placed` or `accepted` | | | |
| Kitchen queue and moves | | | own stall | own stall | |
| Menu, stall settings, staff accounts | | | | own stall | |
| Stall administration, platform settings, `removeSampleCentre` | | | | | ✓ |

Suspended stalls are invisible to customers and anonymous visitors (FR18). Their staff can still sign in and read past orders, but the core refuses new orders and kitchen moves for them.

## 3. Operations

Only behaviour that is not obvious from the types is listed.

### First run (FR21, UC-15)
Every browser starts with an empty database, so the first visit needs a way to create the first administrator. Nothing is seeded automatically.
- `getCentreStatus`: when `has_admin` is false the app opens on the set-up screen with two choices instead of the stall list.
- **Set up your centre** → `setUpCentre`: creates the first administrator (name, email, password, validated like registration) and signs the tab in. The core's `validate_centre_setup` refuses with `forbidden` once any administrator exists, so a second visitor cannot claim the role.
- The administrator then creates stalls with their owners (`createStall`), or gives a stall without an owner its owner (`assignStallOwner`, `validation_failed` if it already has one). Each owner creates kitchen staff (FR20). Owner and staff accounts get a temporary password from the person who creates them, and must change it at their first sign-in (FR18): their account has `must_change_password` set, and every call except `changePassword`, `signOut` and `currentSession` fails with `forbidden` and the message "Please choose a new password first." until they do. `changePassword` clears the flag and ends the account's other sessions. Sample accounts are not temporary.
- **Load sample centre** → `loadSampleCentre`: allowed only while there is no administrator and no stall (`can_load_sample`). Writes at least three sample stalls with menus and ratings, and sample accounts with made-up names and `example.com` emails: at least one per role, with an owner and a kitchen account for at least two stalls, and a customer with one saved address. The exact set is whatever `SampleCentreSeed` contains. It returns their sign-ins, which `getSampleLogins` also returns for the sign-in screen. The sample passwords are public by design and live only in the front end's `SampleCentreSeed` module, which is loaded only when this choice is made.
- Sample accounts are never asked to change their password.
- **Remove sample centre** → `removeSampleCentre`: administrator only, only while the sample centre is loaded (`can_remove_sample`). It deletes every record in this browser's database (sample data and anything created on top of it), ends all sessions and publishes `centre.reset`, so every open tab returns to the set-up screen.
- The choice is recorded in the `meta` store; nothing else differs afterwards.

### Accounts (FR01, FR11, NFR04, NFR05)
- `register`: name 1 to 80 characters, valid email, password at least 8 characters. The host hashes with PBKDF2-SHA-256, 16-byte random salt, 310 000 iterations (above the 210 000 floor in FR01), via Web Crypto. Duplicate email fails with `email_taken`; the message does not confirm the address exists to anyone signing in.
- `signIn`: wrong email or password both give `invalid_credentials`.
- `deleteAccount`: needs the password again. Removes the account, credential, addresses, cart and sessions. Past orders stay for the stall with only items, amounts and times: `anonymise_order` sets the customer name to "Deleted customer" and clears the address (NFR05).
- Addresses: postcode must be exactly five digits. Removing the default makes the most recently added remaining address the default.

### Catalogue (FR02, FR03, FR07, FR17, FR18)
- `listStalls`: hides suspended stalls and those with no available item. Order: open first, then closed and paused; within each, `rank_stalls` (rating average descending, then rating count descending, then name ascending). Filters keep that order.
- `open_state` is computed by the core from `opening_hours`, `paused` and the current time in Asia/Kuala_Lumpur.

### Cart (FR04, FR08, FR13, NFR06)
- The cart belongs to the device, not the account, and works signed out. It is stored in IndexedDB; if the stored cart fails schema validation the host replaces it with an empty one and logs nothing personal (NFR06).
- `addToCart`: item must be available, its stall open, options must satisfy every group (`option_rules_violated` names the group), quantity 1 to 20. A cart holding another stall's items fails with `cart_other_stall` unless `replace_other_stall` is true. The same item with the same options adds to the existing line's quantity; if the merged quantity would exceed 20 the call fails with `quantity_out_of_range` and the cart is unchanged (FR04). New lines get an id from the host (`new_line_id`).
- `priceCart`: always re-prices from the current menu. Lines whose item became unavailable stay in the cart, marked `available: false`, and add an `item_unavailable` blocker.

### Placing an order (FR05, FR09)
1. Signed-in customer, address belongs to them, cart not empty, stall open and not suspended, every line available.
2. The core prices the cart. If `total_sen` differs from `expected_total_sen` the call fails with `price_changed` and carries the new pricing.
3. The host writes the order in one IndexedDB transaction with status `placed`, version 1, a per-stall daily number, line snapshots and an address snapshot, then empties the cart.
4. `payment.status` is `paid_simulated` for `card_simulated` and `due_on_delivery` for `cash_on_delivery`. No card data reaches the engine.
5. Publishes `order.placed`.
6. A repeated `idempotency_key` within 24 hours returns the first order unchanged.

### Service fee and travel time (FR05)
Both are hawker-centre-wide `PlatformSettings` set by the administrator: a flat `service_fee_sen` per order (default 50 sen) and `travel_minutes` for the single delivery zone (default 15). The delivery fee is per stall. All totals are integer sen with no rounding step.

### Order moves (FR06, FR12, FR14, FR15)
All moves go through the state machine in [05-order-state-machine.md](../05-order-state-machine.md):

| Call | From | To | Who |
| --- | --- | --- | --- |
| `acceptOrder` | placed | accepted | kitchen, owner |
| `rejectOrder` | placed | rejected | kitchen, owner; reason required |
| `startPreparing` | accepted | preparing | kitchen, owner |
| `markReady` | preparing | ready | kitchen, owner |
| `cancelOrder` | placed, accepted | cancelled | owning customer |
| (delivery provider) | ready | picked_up | system |
| (delivery provider) | picked_up | on_the_way | system |
| (delivery provider) | on_the_way | delivered | system |

- A wrong `expectedVersion` fails with `version_conflict` and returns the current order. A move not allowed from the current status fails with `invalid_transition`.
- Every move appends a `StatusEvent`, bumps `version`, recalculates `estimated_delivery_at` (section 5) and publishes `order.status_changed`.
- `markReady` also writes the `delivery_plan`.

### Simulated delivery provider (FR06)
The `DeliveryProvider` port has one simulated implementation in release 1. When an order becomes `ready`, the core computes a plan inside the travel window: picked up after 20 percent of `travel_minutes`, on the way after 30 percent, delivered at 100 percent. Every open tab runs a 1-second tick that asks the core which steps are due and applies each with a version check. If two tabs race, one wins and the other gets `version_conflict`, which it ignores. A plan whose times have passed while all tabs were closed is caught up in order on the next tick. `setSimulationSpeed(f)` makes the host pass `speed: f` to `transition(..., 'mark_ready')`, which divides the plan and the estimate by `f` together, so the customer's estimate stays true in a demo.

### Rating (FR19)
Only the owning customer, only `delivered` orders, once, up to and including 604 800 seconds (7 days) after the Delivered event; one second later fails with `rating_window_closed`. Stars 1 to 5. Adds to the stall's `rating_total` and `rating_count` (the average is `rating_total / rating_count`, shown as `rating_avg_x100`) in the same transaction and publishes `order.rated`.

### Management (FR05, FR16, FR17, FR18, FR20)
- Price must be 0 to 99 999 sen. A price change never touches existing orders, because orders hold snapshots.
- `setItemAvailability`, menu edits and settings changes publish `menu.changed` or `stall.changed`; open customer views re-fetch the menu, so a sold-out item greys out without a reload.
- `createStall` (administrator) creates the stall and its owner account in one transaction. The new stall appears to customers once it has an available item. Only an administrator can create owner accounts (NFR12).
- Staff accounts (FR20): the owner lists, creates and removes kitchen accounts for their own stall only. Removal ends the account's sessions (section 2).
- `assignStallOwner` (administrator) creates the owner for a stall that has none; a stall that already has an owner fails with `validation_failed`.
- `updatePlatformSettings` (administrator) changes the service fee and travel time for new orders and publishes `settings.changed`; placed orders keep their amounts.

## 4. Events and ordering (NFR11)

- The host publishes on `BroadcastChannel('fos-events')` after the IndexedDB transaction commits, and also delivers to listeners in its own tab.
- Order events carry the whole order. Each listener keeps the highest `version` seen per order id and drops any event whose version is not higher. This satisfies "never shows an earlier status after a later one" even if messages arrive out of order.
- When a tab becomes visible again, or when a gap is detected (version jumps by more than 1), it re-reads the order from IndexedDB.
- Target: event visible in the other tab within 1 s. BroadcastChannel delivery on one device is typically a few milliseconds.

## 5. Estimated delivery time (FR05, FR06, FR17)

`eta_minutes(status, stall, settings)` gives the minutes still to go from the moment of the status change: the stall's preparation time plus the centre's simulated travel time, as FR05 defines it. `estimated_delivery_at = changed_at + eta_minutes`.

| Status | Minutes to go |
| --- | --- |
| placed, accepted, preparing | `prep_minutes + travel_minutes` |
| ready | `travel_minutes` (equals `delivery_plan.delivered_at`) |
| picked_up, on_the_way | time left until `delivery_plan.delivered_at` |
| delivered, rejected, cancelled | 0 (estimate frozen) |

At demo speed `f`, both terms are divided by `f`.

## 6. Functions `fos-core` exports through WASM

The exact signatures, argument order and result types are the `FosCore` interface in [`engine-api.ts`](engine-api.ts); Rust and TypeScript both build to it. Rules for all of them:

- Pure: time comes in as `now`, an ISO 8601 UTC string; new ids come in as arguments (`new_line_id`, `new_line_ids`, `{ order_id, number }`, `id_pool`); nothing reads storage, the clock or randomness.
- Every fallible function returns `{ ok: true, value }` or `{ ok: false, error: EngineError }` and never throws across the WASM boundary.
- The actor is `{ account_id, role, stall_id }` with role `customer`, `kitchen`, `owner`, `admin` or `anonymous`. The `delivery_provider` and `system` actors exist only as the actor of `transition`.
- Anything that depends on the service fee or travel time takes `PlatformSettings` (FR05).

| Function | Requirement |
| --- | --- |
| `validate_centre_setup`, `can_load_sample`, `can_remove_sample` | FR21, NFR12 |
| `validate_password_change` | FR18, FR20 |
| `authorize`, `allowed_actions` | NFR12, FR12, FR14, FR19 |
| `validate_registration`, `validate_address`, `next_default_address`, `anonymise_order` | FR01, FR11, NFR05 |
| `open_state`, `stall_summary`, `rank_stalls`, `search_catalogue` | FR02, FR03, FR07, FR17 |
| `validate_option_selection`, `price_line` | FR13 |
| `cart_add`, `cart_set_quantity`, `cart_set_note`, `cart_remove`, `cart_clear`, `sanitize_cart` | FR04, FR08, NFR06 |
| `price_cart(cart, menu \| null, settings, signed_in, has_address, now)` | FR05, NFR10 |
| `place_order` | FR05, FR09 |
| `transition`, `due_delivery_steps(order, now)`, `eta_minutes` | FR06, FR12, FR14, FR15, FR17 |
| `rate` | FR19 |
| `reorder(order, menu, cart, new_line_ids, now)` | FR10 |
| `validate_menu_item`, `ids_needed_for_item`, `build_menu_item`, `validate_stall_settings`, `validate_platform_settings` | FR05, FR16, FR17, FR18 |
| `luhn_valid`, `card_expiry_valid`, `format_myr` | FR09, NFR10 |

IDs and order numbers are generated by the host (UUIDv7 from `crypto.getRandomValues`, daily counter per stall in IndexedDB) and passed in, so the core stays deterministic and testable.

## 7. Error codes

| Code | When |
| --- | --- |
| `unauthenticated` | No session, or it expired |
| `forbidden` | Role or stall does not allow the action; also any call but `changePassword`, `signOut` and `currentSession` while `must_change_password` is set (FR18), `setUpCentre` once an administrator exists and `loadSampleCentre` once an administrator or a stall exists |
| `not_found` | No such record, or not visible to this account |
| `validation_failed` | Input breaks a field rule; `field_errors` lists them |
| `email_taken` | Registration with an existing email |
| `invalid_credentials` | Wrong email or password |
| `cart_other_stall` | Adding from a second stall without `replace_other_stall` |
| `item_unavailable` | Item sold out, archived, or its stall suspended |
| `stall_closed` | Outside opening hours or paused |
| `option_rules_violated` | Option choice breaks a group's min or max |
| `quantity_out_of_range` | Quantity outside 1 to 20 |
| `price_changed` | Engine total differs from the total the customer saw |
| `invalid_transition` | Move not allowed from the current status |
| `version_conflict` | `expectedVersion` is stale; `current` carries the latest order |
| `already_rated` | Second rating for one order |
| `rating_window_closed` | More than 604 800 seconds after Delivered |
| `offline` | An action that needs the network while offline (NFR13). Placing an order is blocked offline to match NFR13, even though the engine is local, so behaviour stays the same if a server is added later |
| `storage_failure` | IndexedDB unavailable or quota exceeded |
| `internal` | Bug; the message is generic |
