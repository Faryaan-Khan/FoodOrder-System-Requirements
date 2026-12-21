# 2. Interaction model: use cases

> Sommerville §5.2.1: use case modelling shows the tasks each actor carries out with the system.

The use cases themselves, with their flows and acceptance criteria, are specified once in the requirements (`docs/requirements/use-cases.md`, UC-01 to UC-14). This page does not repeat them. It shows how the design realises each one: which engine operations carry it, which sequence diagram details it, and which system actors take part that the requirements view leaves implicit.

## 2.1 Use case diagram (design view)

Mermaid has no UML use case notation, so actors are rounded nodes and use cases are stadium shapes inside the system boundary. Dotted arrows carry UML `«include»` and `«extend»`. Compared with the requirements diagram, this one adds the two system actors the design depends on: the simulated `DeliveryProvider` and the `OrderEventBus` that links tabs on one device (NFR11).

```mermaid
flowchart LR
    visitor(["Visitor"])
    customer(["Customer"])
    kitchen(["Kitchen staff"])
    owner(["Stall owner"])
    admin(["Hawker centre administrator"])
    delivery[["DeliveryProvider (simulated)"]]
    bus[["OrderEventBus"]]

    subgraph sys["Food Ordering System"]
        direction TB
        UC01(["UC-01 Register and sign in"])
        UC02(["UC-02 Browse and search stalls"])
        UC03(["UC-03 View menu and customise item"])
        UC04(["UC-04 Manage cart"])
        UC05(["UC-05 Check out and pay"])
        UC06(["UC-06 Track order"])
        UC07(["UC-07 Cancel order"])
        UC08(["UC-08 View history and reorder"])
        UC09(["UC-09 Manage delivery addresses"])
        UC10(["UC-10 Process incoming orders"])
        UC11(["UC-11 Manage menu, hours and staff"])
        UC12(["UC-12 Manage stalls"])
        UC13(["UC-13 Rate delivered order"])
        UC14(["UC-14 Delete account"])
    end

    visitor --- UC01 & UC02 & UC03 & UC04
    customer --- UC05 & UC06 & UC07 & UC08 & UC09 & UC13 & UC14
    kitchen --- UC10
    owner --- UC10 & UC11
    admin --- UC12
    delivery --- UC06
    bus --- UC06 & UC10

    UC05 -. "«include»" .-> UC01
    UC05 -. "«include»" .-> UC09
    UC03 -. "«extend»" .-> UC04
    UC08 -. "«include»" .-> UC04
    UC07 -. "«extend»" .-> UC06
    UC13 -. "«extend»" .-> UC06
```

## 2.2 How each use case is realised

| Use case | Requirements | Engine operations (`OrderEngine`) | Core functions (`FosCore`) | Detailed in |
| --- | --- | --- | --- | --- |
| UC-15 Set up the centre or load the sample centre | FR21, NFR09, NFR12 | `getCentreStatus`, `setUpCentre`, `loadSampleCentre`, `getSampleLogins` | `validate_centre_setup`, `can_load_sample` | [3.7](03-sequence-diagrams.md#37-first-run-in-a-new-browser) |
| UC-01 Register and sign in | FR01, NFR04, NFR05 | `register`, `signIn`, `signOut`, `currentSession` | `validate_registration` | [3.5](03-sequence-diagrams.md#35-sign-in-per-tab-uc-01-fr01-nfr12) |
| UC-02 Browse and search stalls | FR02, FR07, NFR13 | `listStalls` | `open_state`, `stall_summary`, `rank_stalls`, `search_catalogue` | 4.1, ADR-0003 |
| UC-03 View menu and customise item | FR03, FR13 | `getMenu`, `addToCart` | `validate_option_selection`, `price_line`, `cart_add` | 4.1 |
| UC-04 Manage cart | FR04, FR08, FR13, NFR06 | `getCart`, `priceCart`, `setLineQuantity`, `setLineNote`, `removeLine`, `clearCart` | `cart_*`, `sanitize_cart`, `price_cart` | 4.1 |
| UC-05 Check out and pay | FR05, FR09, FR11, NFR04 | `priceCart`, `placeOrder` | `luhn_valid`, `card_expiry_valid` (view), `place_order` | [3.1](03-sequence-diagrams.md#31-place-order-uc-05-fr05-fr09) |
| UC-06 Track order | FR06, FR15, NFR11 | `getOrder`, `subscribe` | `transition`, `due_delivery_steps`, `eta_minutes` | [3.2](03-sequence-diagrams.md#32-kitchen-accepts-and-moves-an-order-uc-10-fr14-fr15-nfr11), [3.3](03-sequence-diagrams.md#33-simulated-delivery-uc-06-fr06) |
| UC-07 Cancel order | FR12 | `cancelOrder` | `transition` (cancel), `allowed_actions` | [3.4](03-sequence-diagrams.md#34-customer-cancels-while-the-kitchen-starts-uc-07-fr12) |
| UC-08 View history and reorder | FR10 | `listMyOrders`, `reorder` | `reorder` | 4.1 |
| UC-09 Manage delivery addresses | FR11 | `listAddresses`, `addAddress`, `updateAddress`, `removeAddress`, `setDefaultAddress` | `validate_address`, `next_default_address` | 4.1 |
| UC-10 Process incoming orders | FR14, FR15, NFR11, NFR12 | `getKitchenQueue`, `acceptOrder`, `rejectOrder`, `startPreparing`, `markReady`, `subscribe` | `authorize`, `transition`, `allowed_actions` | [3.2](03-sequence-diagrams.md#32-kitchen-accepts-and-moves-an-order-uc-10-fr14-fr15-nfr11), 5.4 |
| UC-11 Manage menu, hours and staff | FR16, FR17, FR20, NFR12 | `getMyStall`, `updateStallSettings`, section and item operations, `setItemAvailability`, staff account operations | `validate_menu_item`, `build_menu_item`, `validate_stall_settings`, `authorize` | [3.6](03-sequence-diagrams.md#36-owner-removes-a-staff-account-uc-11-fr20) |
| UC-12 Manage stalls | FR05, FR18, NFR12 | `listAllStalls`, `createStall`, `setStallSuspended`, `assignStallOwner`, `getPlatformSettings`, `updatePlatformSettings` | `authorize`, `validate_platform_settings` | 4.1 |
| UC-13 Rate delivered order | FR19 | `rateOrder` | `rate` | 5.1 |
| UC-14 Delete account | NFR05 | `deleteAccount` | `anonymise_order` | 4.1 |

## 2.3 Design decisions that shape the use cases

- **Sessions are per tab.** A visitor can be a customer in one tab and kitchen staff in another on the same device, which is how UC-06 and UC-10 are demonstrated together (assumption AS-02).
- **The cart works signed out.** UC-03 and UC-04 belong to the visitor; signing in is needed only at UC-05.
- **The system actors act through the same rules.** The simulated delivery provider moves orders with `transition`, so it cannot skip a status any more than kitchen staff can (FR06).
- **Views ask the core what is allowed.** Buttons for UC-07, UC-10 and UC-13 come from `allowed_actions`, so the view and the engine cannot disagree (NFR12).
