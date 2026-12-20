# 2. Interaction model: use cases

> Sommerville §5.2.1: use case modelling shows the tasks each actor carries out with the system. Each use case below has a short tabular description in the format of Sommerville Fig. 5.4, and the main ones are detailed further as sequence diagrams in [03-sequence-diagrams.md](03-sequence-diagrams.md).

## 2.1 Use case diagram

Mermaid has no native UML use case notation, so actors are drawn as rounded nodes and use cases as stadium shapes inside the system boundary. `«include»` and `«extend»` follow UML meaning.

```mermaid
flowchart LR
    customer(["👤 Customer"])
    kitchen(["👩‍🍳 Kitchen staff"])
    courier(["🛵 Courier"])
    manager(["🧾 Stall manager"])
    gateway[["Payment gateway"]]

    subgraph sys["Food Order System"]
        direction TB
        UC01(["UC-01 Browse menu"])
        UC02(["UC-02 Customise item and add to cart"])
        UC03(["UC-03 Place order"])
        UC04(["UC-04 Pay for order"])
        UC05(["UC-05 Track order live"])
        UC06(["UC-06 Cancel order"])
        UC07(["UC-07 View order history"])
        UC08(["UC-08 Register and sign in"])
        UC09(["UC-09 Work the kitchen queue"])
        UC10(["UC-10 Reject order"])
        UC11(["UC-11 Mark item sold out"])
        UC12(["UC-12 Deliver order"])
        UC13(["UC-13 Manage menu"])
        UC14(["UC-14 Monitor all orders"])
        UC15(["UC-15 Refund payment"])
    end

    customer --- UC01 & UC02 & UC03 & UC05 & UC06 & UC07 & UC08
    kitchen --- UC09 & UC10 & UC11
    courier --- UC12
    manager --- UC13 & UC14 & UC11 & UC06
    UC03 -. "«include»" .-> UC04
    UC04 --- gateway
    UC10 -. "«include»" .-> UC15
    UC06 -. "«extend» (if paid)" .-> UC15
    UC15 --- gateway
    UC03 -. "«include» (signed in)" .-> UC08
```

## 2.2 Use case descriptions

Requirement IDs refer to the specification in [`docs/requirements/`](../requirements/). The full mapping is in [08-traceability.md](08-traceability.md).

### UC-03 Place order

| Field | Value |
| --- | --- |
| Actors | Customer |
| Description | The customer turns the cart into an order for pickup, dine-in or delivery. |
| Preconditions | Customer is signed in. Cart has at least one item. |
| Data | Lines (item, quantity, options, note), order type, table number or address, contact phone, total shown on screen. |
| Stimulus | Customer taps **Place order**. |
| Main flow | 1. Client sends the cart with an `Idempotency-Key`. 2. Service re-prices every line from the current menu. 3. Service checks items and options are available and option rules are met. 4. Service saves the order as `pending_payment` with a short daily number. 5. Client moves to payment (UC-04). |
| Alternatives | 2a. Server total differs from `expected_total_sen`: reject with `price_changed`; client shows the new total. 3a. An item is sold out: reject with `item_unavailable` naming it; client removes or swaps it. 1a. Network drops and the client retries: the same key returns the first order, never a duplicate. |
| Response | The order with its number and total. |
| Postconditions | One order exists in `pending_payment`, prices frozen as line snapshots. |
| Comments | Unpaid orders expire to `cancelled` after 15 minutes. |

### UC-04 Pay for order

| Field | Value |
| --- | --- |
| Actors | Customer, Payment gateway |
| Description | The customer pays the order total with a one-time token from the gateway widget. |
| Preconditions | Order is `pending_payment` and belongs to the customer. |
| Data | Payment method, gateway token. |
| Stimulus | Customer confirms payment in the gateway widget. |
| Main flow | 1. Client sends the token with an `Idempotency-Key`. 2. Service charges the order total through the `PaymentGateway` port. 3. On approval the payment is `succeeded` and the order becomes `confirmed`. 4. The kitchen stream announces the order. |
| Alternatives | 3a. Declined: payment `declined`, order stays `pending_payment`, customer may retry. 2a. Gateway unreachable: 502, nothing charged, customer may retry with the same key. |
| Response | The payment record. |
| Postconditions | Paid orders are visible on the kitchen display within 2 seconds. |
| Comments | Card numbers never pass through this system (PCI scope stays with the gateway). |

### UC-05 Track order live

| Field | Value |
| --- | --- |
| Actors | Customer |
| Description | The customer watches the order move through the kitchen without refreshing. |
| Preconditions | Customer owns the order. |
| Stimulus | Customer opens the order page. |
| Main flow | 1. Client opens an SSE stream for the order. 2. Service sends a snapshot, then every status change and new estimate. 3. Client animates each step. |
| Alternatives | 2a. Connection drops: the browser reconnects with `Last-Event-ID` and missed events are replayed, or a fresh snapshot is sent. |
| Postconditions | None (read-only). |

### UC-06 Cancel order

| Field | Value |
| --- | --- |
| Actors | Customer, Stall manager |
| Preconditions | Customer: order is `pending_payment` or `confirmed` (not yet being prepared). Manager: any non-final order. |
| Main flow | 1. Actor asks to cancel with the current `version`. 2. Service checks the state machine allows it. 3. Order becomes `cancelled`. 4. If paid, a full refund is issued (UC-15). |
| Alternatives | 2a. Kitchen already started: 409 `invalid_transition`. 1a. Stale version: 409 `version_conflict`; client reloads. |

### UC-09 Work the kitchen queue

| Field | Value |
| --- | --- |
| Actors | Kitchen staff |
| Description | Staff see paid orders oldest first and move each to preparing and ready. |
| Preconditions | Signed in with kitchen role. |
| Main flow | 1. Display loads the queue and opens the kitchen stream. 2. New paid orders appear at the end of the queue. 3. Staff tap **Start**: `preparing`, with an estimate. 4. Staff tap **Ready**: `ready`; the customer's screen updates and the number is shown. 5. For pickup and dine-in, staff tap **Handed over**: `completed`. |
| Alternatives | 3a/4a. Two staff tap at once: the second gets 409 `version_conflict` and the card refreshes. |

### UC-10 Reject order

| Field | Value |
| --- | --- |
| Actors | Kitchen staff |
| Preconditions | Order is `confirmed` (not yet started). |
| Main flow | 1. Staff choose **Can't make it** and give a reason. 2. Order becomes `rejected`. 3. A full refund is issued (UC-15). 4. The customer sees the reason. |

### UC-11 Mark item sold out

| Field | Value |
| --- | --- |
| Actors | Kitchen staff, Stall manager |
| Main flow | 1. Actor toggles the item. 2. Menu shows it as sold out to everyone within 2 seconds. 3. New orders with it are refused with `item_unavailable`. |
| Comments | Orders already placed are not changed. |

### UC-12 Deliver order

| Field | Value |
| --- | --- |
| Actors | Courier |
| Preconditions | Delivery order is `ready`. |
| Main flow | 1. Courier collects: `out_for_delivery`, courier recorded on the order. 2. Courier hands over: `completed`. |

### UC-13 Manage menu

| Field | Value |
| --- | --- |
| Actors | Stall manager |
| Main flow | Create, edit, reorder and archive categories and items, with option groups and prices. |
| Postconditions | Price edits affect new orders only. Archived items stay on past orders. |

### UC-01, 02, 07, 08, 14, 15

These are simple CRUD or read paths and follow the operations of the same name in the [API contract](api/openapi.yaml): `getMenu` and `getMenuItem` (UC-01), client-side cart with server-side validation at UC-03 (UC-02), `listOrders` (UC-07, UC-14), `register` / `login` / `logout` / `getMe` (UC-08), and refunds issued inside cancel and reject (UC-15).
