# 2. Interaction model: use cases

> Sommerville §5.2.1: use case modelling shows the tasks each actor carries out with the system. Each main use case has a tabular description in the format of Sommerville Fig. 5.4, and the key ones are detailed as sequence diagrams in [03-sequence-diagrams.md](03-sequence-diagrams.md).

Use case IDs here are design-level. The requirement each one realises is named in every description and collected in [08-traceability.md](08-traceability.md).

## 2.1 Use case diagram

Mermaid has no UML use case notation, so actors are rounded nodes and use cases are stadium shapes inside the system boundary. Dotted arrows carry UML `«include»` and `«extend»`.

```mermaid
flowchart LR
    customer(["Customer"])
    kitchen(["Kitchen staff"])
    manager(["Restaurant manager"])
    admin(["Platform administrator"])
    delivery[["DeliveryProvider"]]

    subgraph sys["Food Ordering System"]
        direction TB
        UC01(["UC-01 Register and sign in"])
        UC02(["UC-02 Manage delivery addresses"])
        UC03(["UC-03 Browse and search restaurants"])
        UC04(["UC-04 View menu"])
        UC05(["UC-05 Customise item and add to cart"])
        UC06(["UC-06 Edit cart"])
        UC07(["UC-07 Place order"])
        UC08(["UC-08 Pay (simulated)"])
        UC09(["UC-09 Track order"])
        UC10(["UC-10 Cancel order"])
        UC11(["UC-11 View history and reorder"])
        UC12(["UC-12 Rate delivered order"])
        UC13(["UC-13 Delete account"])
        UC14(["UC-14 Work kitchen queue"])
        UC15(["UC-15 Reject order"])
        UC16(["UC-16 Manage menu and availability"])
        UC17(["UC-17 Set hours, pause, prep time"])
        UC18(["UC-18 Add kitchen staff"])
        UC19(["UC-19 Administer restaurants"])
        UC20(["UC-20 Advance delivery"])
    end

    customer --- UC01 & UC02 & UC03 & UC04 & UC05 & UC06 & UC07 & UC09 & UC10 & UC11 & UC12 & UC13
    kitchen --- UC14 & UC15
    manager --- UC14 & UC16 & UC17 & UC18
    admin --- UC19
    delivery --- UC20

    UC07 -. "«include»" .-> UC08
    UC07 -. "«include»" .-> UC01
    UC04 -. "«extend»" .-> UC05
    UC14 -. "«extend»" .-> UC15
    UC20 -. "«include»" .-> UC09
```

## 2.2 Use case descriptions

### UC-01 Register and sign in (FR01, NFR04)

| Field | Value |
| --- | --- |
| Actors | Customer (kitchen staff, managers and admins sign in only) |
| Preconditions | None |
| Main flow | 1. Visitor enters name, email and password. 2. Engine validates and hashes the password (PBKDF2-SHA-256, Web Crypto). 3. Account is created with role customer and the tab is signed in. |
| Alternatives | 2a. Email already used: refused without revealing account details. 2b. Password under 8 characters: inline message. Sign-in with wrong details: refused, no session created. |
| Postconditions | A session for this tab only, so other tabs keep their own role. |

### UC-03 Browse and search restaurants (FR02, FR07, FR17, FR18)

| Field | Value |
| --- | --- |
| Actors | Customer, anonymous visitor |
| Main flow | 1. App lists restaurants: open first, then by rating, rating count and name. 2. Visitor types a dish or restaurant name, or picks cuisine and diet filters. 3. List narrows within 100 ms and keeps the same order. |
| Alternatives | 3a. Nothing matches: empty state offers to clear filters. 1a. Offline after a first visit: cached list shown with an offline banner (NFR13). |
| Postconditions | None (read only). Suspended restaurants never appear. |

### UC-05 Customise item and add to cart (FR04, FR13)

| Field | Value |
| --- | --- |
| Actors | Customer |
| Preconditions | Item available, restaurant open. |
| Main flow | 1. Customer opens an item. 2. Picks options in each group; price updates live. 3. Sets quantity and an optional note. 4. Adds to cart. |
| Alternatives | 2a. A required group is empty or a maximum is exceeded: add is disabled and the engine would refuse it. 4a. Cart holds another restaurant: customer confirms replacing it or cancels. 4b. Same item with same options already in cart: quantity increases. |
| Postconditions | Cart saved on the device (NFR06). |

### UC-07 Place order (FR05, FR09, FR11)

| Field | Value |
| --- | --- |
| Actors | Customer |
| Preconditions | Signed in, cart not empty, an address chosen, online (NFR13). |
| Data | Address, payment method, total shown on screen, idempotency key. |
| Main flow | 1. Customer reviews totals (subtotal, delivery fee, service fee). 2. Chooses cash on delivery or simulated card; card form checks Luhn and expiry locally. 3. Taps Place order. 4. Engine re-prices, checks availability and opening hours, saves the order as Placed with line snapshots, empties the cart and publishes `order.placed`. 5. App shows order number and estimated delivery time. |
| Alternatives | 4a. Total changed: shown the new total to accept. 4b. Item sold out or restaurant closed meanwhile: told which, order not placed. 3a. Double tap or retry: the same key returns the same order. |
| Postconditions | Order is Placed and appears in the kitchen queue and in history. No card data is stored. |

### UC-09 Track order (FR06, NFR11)

| Field | Value |
| --- | --- |
| Actors | Customer |
| Main flow | 1. Customer opens the order. 2. View shows the status timeline with times and the estimated delivery time. 3. Each change from the kitchen or the delivery provider appears within 1 s without refresh. |
| Alternatives | 3a. Rejected: reason shown. 3b. Tab was hidden: on return it re-reads the order and shows the latest status. |

### UC-10 Cancel order (FR12)

| Field | Value |
| --- | --- |
| Actors | Customer |
| Preconditions | Order is Placed or Accepted. |
| Main flow | 1. Customer taps Cancel and confirms. 2. Engine checks the state machine and version. 3. Order becomes Cancelled; kitchen view removes it. |
| Alternatives | 2a. Kitchen started preparing in the meantime: refused, view refreshes to Preparing. |

### UC-14 Work kitchen queue (FR14, FR15)

| Field | Value |
| --- | --- |
| Actors | Kitchen staff, Restaurant manager |
| Preconditions | Signed in to a kitchen or manager account of this restaurant. |
| Main flow | 1. Queue shows New, Accepted, Preparing and Ready columns, oldest first, with items, options, notes and time since placing. 2. A new order raises an alert and optional sound. 3. Staff accept (one tap), then start preparing, then mark ready. 4. Each change appears on the customer's tracking view. |
| Alternatives | 3a. Two staff act on the same order: the second gets a conflict and the card refreshes. |
| Postconditions | Ready orders get a delivery plan and leave the kitchen's hands. |

### UC-15 Reject order (FR14)

| Field | Value |
| --- | --- |
| Actors | Kitchen staff, Restaurant manager |
| Preconditions | Order is Placed. |
| Main flow | 1. Staff choose Reject and a reason from the fixed list. 2. Order becomes Rejected and the customer sees the reason. |
| Alternatives | 1a. No reason chosen: not possible. |

### UC-16 Manage menu and availability (FR16)

| Field | Value |
| --- | --- |
| Actors | Restaurant manager |
| Main flow | Add, edit and remove sections, items and option groups; change prices; toggle sold out. Open customer menus update without reload. |
| Alternatives | Price outside RM 0.00 to RM 999.99: refused. Deleting a section that still has items: refused. |
| Postconditions | Orders already placed keep their prices. |

### UC-17 Set hours, pause and prep time (FR17)

| Field | Value |
| --- | --- |
| Actors | Restaurant manager |
| Main flow | Set weekly hours, pause or resume new orders, set average preparation time. |
| Postconditions | List shows the restaurant closed when outside hours or paused; new estimates use the new prep time; existing orders are unaffected. |

### UC-19 Administer restaurants (FR18)

| Field | Value |
| --- | --- |
| Actors | Platform administrator |
| Main flow | Create a restaurant with name, cuisine, delivery fee, delivery time and its manager account; suspend or reinstate a restaurant. |
| Postconditions | A suspended restaurant disappears from customer views at once and takes no new orders; its manager can still sign in and see past orders. |

### UC-20 Advance delivery (FR06)

| Field | Value |
| --- | --- |
| Actors | DeliveryProvider (simulated) |
| Preconditions | Order is Ready and has a delivery plan. |
| Main flow | At each planned time the provider moves the order to Picked up, On the way and Delivered. The estimate is recalculated each time. |
| Alternatives | All tabs were closed: the overdue steps are applied in order the next time any tab opens. |

### Simpler use cases

| Use case | Requirement | Engine operations |
| --- | --- | --- |
| UC-02 Manage delivery addresses | FR11 | `listAddresses`, `addAddress`, `updateAddress`, `removeAddress`, `setDefaultAddress` |
| UC-04 View menu | FR03 | `getMenu` |
| UC-06 Edit cart | FR08, NFR06 | `setLineQuantity`, `setLineNote`, `removeLine`, `clearCart`, `priceCart` |
| UC-08 Pay (simulated) | FR09, NFR04 | Card checks with `luhn_valid` and `card_expiry_valid` in the view; only the method reaches `placeOrder` |
| UC-11 View history and reorder | FR10 | `listMyOrders`, `reorder` |
| UC-12 Rate delivered order | FR19 | `rateOrder` |
| UC-13 Delete account | NFR05 | `deleteAccount` |
| UC-18 Add kitchen staff | Supports FR14 (assumption, see engine contract) | `createKitchenStaff` |
