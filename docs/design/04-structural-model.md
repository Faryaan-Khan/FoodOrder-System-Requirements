# 4. Structural model: classes

> Sommerville §5.3: structural models show how the system is organised in terms of its classes and their relationships. Here the domain model comes first, then the classes of the engine that act on it.

## 4.1 Domain model

These are the entities the requirements talk about and the rules that link them. Money attributes are integer sen (NFR10). In Rust each entity is a struct in `fos-core::domain`; in TypeScript the same shapes are in [`api/engine-api.ts`](api/engine-api.ts).

```mermaid
classDiagram
    direction LR

    class Account {
        +Id id
        +Role role
        +String name
        +String email
        +Id? stall_id
        +DateTime created_at
        +bool must_change_password
    }
    class Credential {
        +Id account_id
        +Bytes salt
        +Bytes hash
        +u32 iterations
    }
    class Role {
        <<enumeration>>
        customer
        kitchen
        owner
        admin
    }
    class Address {
        +Id id
        +String label
        +String line1
        +String? line2
        +Postcode postcode
        +String city
        +bool is_default
    }
    class Stall {
        +Id id
        +String name
        +String cuisine
        +Sen delivery_fee_sen
        +u16 prep_minutes
        +OpeningPeriod[] opening_hours
        +bool paused
        +bool suspended
        +u32 rating_total
        +u32 rating_count
        +open_state(now) OpenState
        +rating_avg_x100() u16?
    }
    class MenuSection {
        +Id id
        +String name
        +i32 sort_order
    }
    class MenuItem {
        +Id id
        +String name
        +String? description
        +Sen price_sen
        +DietaryTag[] tags
        +bool available
        +bool archived
    }
    class OptionGroup {
        +Id id
        +String name
        +u8 min_select
        +u8 max_select
        +validate(choice_ids) Result
    }
    class OptionChoice {
        +Id id
        +String name
        +Sen price_delta_sen
    }
    class Cart {
        +Id? stall_id
        +add(line) Result
        +set_quantity(line_id, qty) Result
        +price(menu, stall) CartPricing
    }
    class CartLine {
        +Id line_id
        +Id item_id
        +Id[] option_ids
        +u8 quantity
        +String? note
    }
    class Order {
        +Id id
        +OrderNumber number
        +OrderStatus status
        +u32 version
        +Sen subtotal_sen
        +Sen delivery_fee_sen
        +Sen service_fee_sen
        +Sen total_sen
        +PaymentMethod payment_method
        +PaymentStatus payment_status
        +AddressSnapshot address
        +DateTime placed_at
        +DateTime estimated_delivery_at
        +DeliveryPlan? delivery_plan
        +u8? rating
    }
    class OrderLine {
        +Id item_id
        +String name
        +String[] option_names
        +Sen unit_price_sen
        +u8 quantity
        +Sen line_total_sen
        +String? note
    }
    class StatusEvent {
        +OrderStatus? from
        +OrderStatus to
        +Actor actor
        +DateTime at
        +String? reason
    }
    class OrderStatus {
        <<enumeration>>
        placed
        accepted
        preparing
        ready
        picked_up
        on_the_way
        delivered
        rejected
        cancelled
    }
    class PlatformSettings {
        +Sen service_fee_sen
        +u16 travel_minutes
    }
    class DeliveryPlan {
        +DateTime picked_up_at
        +DateTime on_the_way_at
        +DateTime delivered_at
    }

    Account "1" -- "1" Credential
    Account --> Role
    Account "1" o-- "0..*" Address : customer has
    Stall "1" -- "0..*" Account : staff (kitchen, owner)
    Stall "1" *-- "0..*" MenuSection
    MenuSection "1" *-- "0..*" MenuItem
    MenuItem "1" *-- "0..*" OptionGroup
    OptionGroup "1" *-- "1..*" OptionChoice
    Cart "1" *-- "0..*" CartLine
    CartLine ..> MenuItem : refers to
    Cart ..> Stall : one stall only (FR04)
    Account "1" -- "0..*" Order : places
    Stall "1" -- "0..*" Order : receives
    Order "1" *-- "1..*" OrderLine : snapshot
    Order "1" *-- "1..*" StatusEvent : history
    Order --> OrderStatus
    Order "1" *-- "0..1" DeliveryPlan
    PlatformSettings ..> Order : fee and travel time at placing
```

### Rules the model encodes

| Rule | Where it lives | Requirement |
| --- | --- | --- |
| A cart holds items of one stall | `Cart::add` | FR04 |
| Quantity 1 to 20; note up to 140 characters | `CartLine` constructors | FR04, FR08 |
| Option choices satisfy each group's min and max | `OptionGroup::validate` | FR13 |
| Line price is base price plus chosen deltas | `pricing::price_line` | FR13 |
| Total is subtotal plus the stall's delivery fee plus the centre's flat service fee, integer sen, no rounding | `pricing::price_cart` | FR05 |
| A merged cart line over 20 is refused and the cart is unchanged | `Cart::add` | FR04 |
| An order copies names and prices at the time of ordering | `Order::place` creates `OrderLine` snapshots | FR16 |
| Status only moves along the state machine | `state_machine::transition` | FR06, FR12, FR15 |
| One rating per delivered order, up to 604 800 s after delivery | `Order::rate` | FR19 |
| Kitchen and owner accounts belong to exactly one stall; only admins create owners, only owners create kitchen staff | `Account` invariant, checked by `authorize` | NFR12, FR18, FR20 |
| Money is never a float | `Sen` newtype around `u32` with checked arithmetic | NFR10 |

## 4.2 Engine classes

The core follows the ports-and-adapters idea: domain rules in the middle, application services that use them, and ports that the TypeScript host implements. Rust has no classes, so "class" here means a struct with its `impl`, or a trait for an interface.

```mermaid
classDiagram
    direction TB

    namespace fos_core {
        class Sen {
            <<value object>>
            +u32 0
            +checked_add(Sen) Result~Sen~
            +times(u8) Result~Sen~
            +format_myr() String
        }
        class Pricing {
            <<module>>
            +price_line(item, option_ids, qty) Result~Sen~
            +price_cart(cart, menu, stall, now) CartPricing
            +service_fee(settings) Sen
        }
        class OrderStateMachine {
            <<module>>
            +allowed(from, action, actor) bool
            +transition(order, action, actor, stall, now) Result~Transitioned~
            +allowed_actions(order, role, now) Action[]
        }
        class Permission {
            <<module>>
            +authorize(actor, action, resource) Result
        }
        class Eta {
            <<module>>
            +eta_minutes(status, stall, settings) u16
        }
        class Catalogue {
            <<module>>
            +rank_stalls(list, now) Stall[]
            +search_catalogue(list, menus, query) Stall[]
        }
        class DeliveryPlanner {
            <<module>>
            +plan(order, settings, now, speed) DeliveryPlan
            +due_delivery_steps(order, now) Action[]
        }
        class Payment {
            <<module>>
            +luhn_valid(number) bool
            +card_expiry_valid(mm, yy, now) bool
        }
        class DomainError {
            <<enumeration>>
            Forbidden
            NotFound
            Validation
            CartOtherStall
            ItemUnavailable
            StallClosed
            OptionRulesViolated
            QuantityOutOfRange
            PriceChanged
            InvalidTransition
            AlreadyRated
            RatingWindowClosed
        }
    }

    namespace engine_host_ts {
        class EngineHost {
            +OrderEngine api
            -Session session
            -tick()
        }
        class Repository {
            <<interface>>
            +get(store, id)
            +putIfVersion(order, expected)
            +transaction(stores, fn)
        }
        class IndexedDbRepository
        class OrderEventBus {
            <<interface>>
            +publish(event)
            +subscribe(listener) Unsubscribe
        }
        class BroadcastChannelBus
        class DeliveryProvider {
            <<interface>>
            +onReady(order)
            +dueSteps(now) Step[]
        }
        class SimulatedDeliveryProvider
        class PasswordHasher {
            <<interface>>
            +hash(password) Credential
            +verify(password, credential) bool
        }
        class WebCryptoPbkdf2
        class Clock {
            <<interface>>
            +now() DateTime
        }
        class IdSource {
            <<interface>>
            +uuid7() Id
            +nextOrderNumber(stall, day) OrderNumber
        }
    }

    Pricing ..> Sen
    OrderStateMachine ..> Eta
    OrderStateMachine ..> DeliveryPlanner
    OrderStateMachine ..> Permission
    EngineHost ..> OrderStateMachine : via WASM
    EngineHost ..> Pricing : via WASM
    EngineHost ..> Catalogue : via WASM
    EngineHost --> Repository
    EngineHost --> OrderEventBus
    EngineHost --> DeliveryProvider
    EngineHost --> PasswordHasher
    EngineHost --> Clock
    EngineHost --> IdSource
    IndexedDbRepository ..|> Repository
    BroadcastChannelBus ..|> OrderEventBus
    SimulatedDeliveryProvider ..|> DeliveryProvider
    SimulatedDeliveryProvider ..> DeliveryPlanner : via WASM
    WebCryptoPbkdf2 ..|> PasswordHasher
```

### Why the ports matter

- **Testing (NFR08).** `fos-core` has no I/O, clock or randomness, so its unit tests run natively with `cargo test` and can reach the 85 percent line coverage target. The host's ports have in-memory fakes for front-end tests.
- **Swapping the delivery provider (FR06).** The views depend only on `OrderEngine` events. A real courier integration would be a new `DeliveryProvider` and nothing else changes.
- **Adding a server later.** `Repository` and `OrderEventBus` are the only adapters that assume one device. See [06-architecture.md](06-architecture.md) section 6.6.

## 4.3 View components (outline)

The React side is owned by the front end work; this outline names the components that requirements refer to so traceability has a target.

| Component | Purpose | Requirements |
| --- | --- | --- |
| `StallListView`, `SearchBar`, `FilterChips` | Ranked list, search and filters | FR02, FR07 |
| `MenuView`, `MenuItemCard`, `ItemCustomiserSheet` | Menu and option picking | FR03, FR13 |
| `CartDrawer` | Cart lines, quantities, notes, totals | FR04, FR08 |
| `CheckoutView`, `PaymentStep` | Address, payment, place order | FR05, FR09 |
| `TrackingView`, `RatingPrompt` | Status timeline, ETA, rating | FR06, FR12, FR19 |
| `HistoryView` | Past orders and reorder | FR10 |
| `SetupView` | "Set up your centre" or "Load sample centre" in a new browser | NFR09, NFR12 |
| `SignInView`, `RegisterView`, `ProfileView`, `AddressForm` | Accounts and addresses; the sign-in screen lists sample logins when the sample centre is loaded | FR01, FR11, NFR05 |
| `KitchenQueueView` | Queue columns and one-tap moves | FR14, FR15 |
| `MenuEditorView`, `StallSettingsView`, `StaffAccountsView` | Stall owner screens | FR16, FR17, FR20 |
| `AdminStallsView`, `PlatformSettingsView` | Administrator screens | FR05, FR18 |
| `RouteGuard` | Hides routes a role cannot use (the engine still enforces) | NFR12 |
| `OfflineBanner` | Offline notice | NFR13 |
| `MotionSystem` | Shared motion tokens, reduced-motion handling | NFR02, NFR03 |
