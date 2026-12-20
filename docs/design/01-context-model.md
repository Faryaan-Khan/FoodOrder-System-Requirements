# 1. Context model

> Sommerville, *Software Engineering* (10th ed.), §5.1: a context model shows what lies inside the system boundary and which people and systems it exchanges data with.

## 1.1 System boundary

The **Food Order System** lets customers order from one food stall or small restaurant for pickup, dine-in or delivery, lets the kitchen run its queue from a live display, and lets a manager maintain the menu. Everything inside the dashed box is built in this repository. Everything outside it is an actor or an external system that the design must interface with but does not control.

```mermaid
flowchart LR
    customer(["👤 Customer"])
    kitchen(["👩‍🍳 Kitchen staff"])
    courier(["🛵 Courier"])
    manager(["🧾 Stall manager"])

    subgraph boundary["Food Order System"]
        direction TB
        web["Web client<br/>(React SPA)"]
        api["Order service<br/>(Rust)"]
        db[("PostgreSQL")]
        web <--> api
        api <--> db
    end

    gateway[["Payment gateway<br/>(card · FPX · e-wallet)"]]
    images[["Object storage<br/>(menu photos)"]]
    smtp[["Email / SMS provider<br/>(receipts, ready alerts)"]]

    customer -- "browse menu, place order,<br/>pay, track status" --> web
    kitchen -- "see queue, move status,<br/>mark item sold out" --> web
    courier -- "pick up, mark delivered" --> web
    manager -- "edit menu, prices,<br/>view orders" --> web

    api -- "charge / refund (token)" --> gateway
    gateway -- "result, reference" --> api
    api -- "store / serve photos" --> images
    api -. "notifications (later release)" .-> smtp
```

## 1.2 Actors

| Actor | Kind | Goals | Interface |
| --- | --- | --- | --- |
| Customer | Person | Find food quickly, customise it, pay safely, know when it is ready | Web client on a phone, often from a QR code on the table |
| Kitchen staff | Person | See new orders the moment they are paid, work them in order, call numbers | Kitchen display (same web client, kitchen role) on a tablet |
| Courier | Person | Know which delivery orders are ready and confirm hand-over | Web client, courier role |
| Stall manager | Person | Keep the menu, prices and availability correct; see what is happening | Web client, manager role |
| Payment gateway | External system | Authorise and capture payments; issue refunds | HTTPS API through the `PaymentGateway` port (mock in development) |
| Object storage | External system | Hold menu photos | S3-compatible API through the `ImageStore` port |
| Email / SMS provider | External system | Deliver receipts and "order ready" alerts | Through the `Notifier` port; out of scope for v0.x, interface reserved |

## 1.3 What is out of scope

- Multi-restaurant marketplace features (restaurant onboarding, commission, search across restaurants).
- Courier dispatch and route optimisation. A courier is assigned by hand.
- Inventory and supplier management beyond a per-item sold-out switch.
- Point-of-sale hardware such as receipt printers and cash drawers.

These boundaries are recorded so later requirements changes can be checked against them (Sommerville §4.6, requirements change).

## 1.4 Process context: one order, end to end

The context diagram shows structure. This activity diagram (Sommerville Fig. 5.2 style) shows how the system fits the stall's real process.

```mermaid
flowchart TD
    A([Customer opens menu]) --> B[Build cart and choose options]
    B --> C{Order type}
    C -- dine-in --> C1[Enter table number]
    C -- pickup --> C2[Confirm phone number]
    C -- delivery --> C3[Enter address]
    C1 & C2 & C3 --> D[Place order]
    D --> E[Pay through gateway]
    E -- declined --> E
    E -- approved --> F[Order appears on kitchen display]
    F --> G{Kitchen can make it?}
    G -- no --> R[Reject with reason, refund] --> Z([End])
    G -- yes --> H[Preparing]
    H --> I[Ready: number shown and called]
    I --> J{Order type}
    J -- pickup or dine-in --> K[Handed over] --> L[Completed] --> Z
    J -- delivery --> M[Courier collects: out for delivery] --> N[Delivered] --> L
```
